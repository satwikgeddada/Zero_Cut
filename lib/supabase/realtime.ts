import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function createBrowserRealtimeClient(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
