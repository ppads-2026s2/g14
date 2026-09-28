/* Carrega dados remotos antes de abrir a interface. */
document.addEventListener('DOMContentLoaded', async () => {
  const raiz = document.getElementById('root');
  try {
    DB.load();
    await DB.sincronizarSupabase();
    App.iniciar();
  } catch (erro) {
    raiz.textContent = 'Não foi possível conectar ao Supabase. Verifique a conexão e as permissões das tabelas e recarregue a página. ' +
      (erro && erro.message ? erro.message : '');
  }
});
