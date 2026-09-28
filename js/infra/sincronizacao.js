/* ============================================================
   sincronizacao.js — Ponte com o Supabase (ainda não usada pelas telas)
   Depende do cliente criado em infra/supabase-client.js.
   ============================================================ */
(function (DB) {
  async function sincronizarSupabase() {
    const { data, error } = await supabaseClient
      .from('usuario')
      .select('id, nome, email, perfil')
      .limit(10);

    if (error) {
      console.error('Erro ao sincronizar usuários:', error);
      return { ok: false, error };
    }

    console.log('Usuários vindos do Supabase:', data);

    return { ok: true, data };
  }

  Object.assign(DB, { sincronizarSupabase });
})(DB);
