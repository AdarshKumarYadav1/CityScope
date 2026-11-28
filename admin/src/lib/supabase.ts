import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const UNCONFIGURED_SUPABASE_URL = 'https://unconfigured.supabase.co';

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : createClient(UNCONFIGURED_SUPABASE_URL, 'unconfigured-anon-key');
