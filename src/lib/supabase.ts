import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://kdghzeypbmplteiadwrs.supabase.co';
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_ca1ekAWawOCQQ5c_Owjy1A_p9zHeIuI';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
