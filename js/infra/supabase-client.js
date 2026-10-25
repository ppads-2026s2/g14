/* ============================================================
   supabase-client.js — Cliente do Supabase (SDK carregado por CDN no index.html)
   A chave "publishable" é feita para ficar no front-end; quem protege
   os dados são as políticas RLS configuradas no próprio Supabase.
   ============================================================ */
const SUPABASE_URL = 'https://kxibgeqayhezaefdwldw.supabase.co/rest/v1/';
const SUPABASE_KEY = 'sb_publishable_ehvdZvKko6VcfAY21-Kpgg_xZdpTpL5';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);
