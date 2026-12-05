// Test-only defaults. `src/lib/supabase.ts` builds a client at import time and
// throws "supabaseUrl is required" when the env is missing, so any test that
// reaches it through an unmocked import fails — but only in a checkout with no
// .env, and only when nothing else set the value first. That made the suite
// pass or fail on file order and on whether a developer had a .env. Setting
// harmless placeholders here removes the whole class of failure; tests that
// talk to Supabase still mock the client.
if (!import.meta.env.VITE_SUPABASE_URL) {
  import.meta.env.VITE_SUPABASE_URL = 'http://localhost:54321'
}
if (!import.meta.env.VITE_SUPABASE_ANON_KEY) {
  import.meta.env.VITE_SUPABASE_ANON_KEY = 'test-anon-key'
}
