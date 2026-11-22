/* Carrega dados remotos e valida a identidade antes de abrir a interface. */
document.addEventListener('DOMContentLoaded', async () => {
  const raiz = document.getElementById('root');

  try {
    DB.load();

    // Limpa a identidade em memória, sem disparar gravação prematura.
    App.usuario = null;
    DB.state().sessaoId = null;

    // Primeiro sincroniza os dados.
    await DB.sincronizarSupabase();

    // Depois recupera a identidade autenticada pelo Supabase.
    await App.restaurarSessao();

    // Por último, inicializa a interface.
    App.iniciar();

  } catch (erro) {
    App.usuario = null;
    DB.state().sessaoId = null;

    console.error('Erro na inicialização:', erro);

    raiz.textContent =
      'Não foi possível conectar ao Supabase. ' +
      'Verifique a conexão e as permissões das tabelas e recarregue a página. ' +
      (erro?.message || '');
  }
});