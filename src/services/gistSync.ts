import type { Account, Expense, Payout } from '../types';
import { parseBackupJson } from './storage';

export const GIST_CONFIG_KEY = 'propfirm_tracker_gist_config';
export const GIST_FILENAME = 'propfirm-tracker-data.json';
export const GIST_DESCRIPTION = 'PropFirm Tracker — Private Cloud Sync Data';

export type SyncStatus = 'disconnected' | 'syncing' | 'synced' | 'error';

export interface GistConfig {
  token: string;
  gistId: string;
  username: string;
  htmlUrl: string;
}

export interface SyncPayload {
  accounts: Account[];
  expenses: Expense[];
  payouts: Payout[];
  updatedAt: string;
}

export function loadGistConfig(): GistConfig | null {
  try {
    const raw = localStorage.getItem(GIST_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.token === 'string' && parsed.token && typeof parsed?.gistId === 'string' && parsed.gistId) {
      return {
        token: parsed.token,
        gistId: parsed.gistId,
        username: String(parsed.username || ''),
        htmlUrl: String(parsed.htmlUrl || `https://gist.github.com/${parsed.gistId}`),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGistConfig(cfg: GistConfig): void {
  localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(cfg));
}

export function clearGistConfig(): void {
  localStorage.removeItem(GIST_CONFIG_KEY);
}

function ghHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.message === 'string' && body.message) {
      if (res.status === 401) return 'Invalid or expired GitHub token.';
      if (res.status === 403) return 'Token is missing the "gist" permission.';
      if (res.status === 404) return 'Secret Gist not found (or token lacks access).';
      return body.message;
    }
  } catch {
    // ignore JSON parse errors
  }
  return fallback;
}

export async function verifyGitHubToken(token: string): Promise<{ username: string | null; error: string | null }> {
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: ghHeaders(token),
    });
    if (!res.ok) {
      return { username: null, error: await parseErrorMessage(res, 'Could not verify GitHub token.') };
    }
    const data = await res.json();
    return { username: String(data?.login || ''), error: null };
  } catch {
    return { username: null, error: 'Network error reaching GitHub API.' };
  }
}

export async function findExistingSyncGist(
  token: string
): Promise<{ gistId: string | null; htmlUrl: string | null; error: string | null }> {
  try {
    const res = await fetch('https://api.github.com/gists?per_page=100', {
      headers: ghHeaders(token),
    });
    if (!res.ok) {
      return {
        gistId: null,
        htmlUrl: null,
        error: await parseErrorMessage(res, 'Could not list your GitHub Gists.'),
      };
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gists: any[] = await res.json();
    const match = gists.find((g) => g?.files && Object.prototype.hasOwnProperty.call(g.files, GIST_FILENAME));
    if (!match) return { gistId: null, htmlUrl: null, error: null };
    return {
      gistId: String(match.id),
      htmlUrl: String(match.html_url || `https://gist.github.com/${match.id}`),
      error: null,
    };
  } catch {
    return { gistId: null, htmlUrl: null, error: 'Network error searching GitHub Gists.' };
  }
}

export async function createSecretSyncGist(
  token: string,
  payload: SyncPayload
): Promise<{ gistId: string | null; htmlUrl: string | null; error: string | null }> {
  try {
    const content = JSON.stringify({ version: 2, ...payload }, null, 2);
    const res = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: ghHeaders(token),
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!res.ok) {
      return {
        gistId: null,
        htmlUrl: null,
        error: await parseErrorMessage(res, 'Failed to create private GitHub Gist.'),
      };
    }
    const created = await res.json();
    return {
      gistId: String(created.id),
      htmlUrl: String(created.html_url || `https://gist.github.com/${created.id}`),
      error: null,
    };
  } catch {
    return { gistId: null, htmlUrl: null, error: 'Network error creating GitHub Gist.' };
  }
}

export async function pullFromGist(
  token: string,
  gistId: string
): Promise<{ data: SyncPayload | null; error: string | null }> {
  try {
    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      headers: ghHeaders(token),
      cache: 'no-store',
    });
    if (!res.ok) {
      return { data: null, error: await parseErrorMessage(res, 'Failed to fetch data from GitHub Gist.') };
    }
    const gist = await res.json();
    const file = gist?.files?.[GIST_FILENAME];
    if (!file) {
      return { data: null, error: `Gist does not contain ${GIST_FILENAME}.` };
    }

    let rawContent = typeof file.content === 'string' ? file.content : '';
    if (file.truncated && typeof file.raw_url === 'string') {
      const rawRes = await fetch(file.raw_url, { cache: 'no-store' });
      if (rawRes.ok) rawContent = await rawRes.text();
    }

    const parsed = parseBackupJson(rawContent);
    if (parsed.error || !parsed.data) {
      return { data: null, error: parsed.error || 'Could not read sync data from Gist.' };
    }

    return {
      error: null,
      data: {
        accounts: parsed.data.accounts,
        expenses: parsed.data.expenses,
        payouts: parsed.data.payouts,
        updatedAt: parsed.data.updatedAt || String(gist.updated_at || new Date().toISOString()),
      },
    };
  } catch {
    return { data: null, error: 'Network error fetching GitHub Gist.' };
  }
}

export async function pushToGist(
  token: string,
  gistId: string,
  payload: SyncPayload
): Promise<{ error: string | null }> {
  try {
    const content = JSON.stringify({ version: 2, ...payload }, null, 2);
    const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      headers: ghHeaders(token),
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!res.ok) {
      return { error: await parseErrorMessage(res, 'Failed to push data to GitHub Gist.') };
    }
    return { error: null };
  } catch {
    return { error: 'Network error syncing to GitHub Gist.' };
  }
}
