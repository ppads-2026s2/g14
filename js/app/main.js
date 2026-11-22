/* Carrega dados remotos e valida a identidade antes de abrir a interface. */
document.addEventListener('DOMContentLoaded', async () => {
  const raiz = document.getElementById('root');

  try {
    DB.load();

    // Limpa a identidade em memória, sem disparar gravação prematura.
    App.usuario = null;
    DB.state().sessaoId = null;

    // Visitantes abrem a tela de acesso sem consultar dados protegidos.
    const { data } = await supabaseClient.auth.getUser();
    if (data?.user?.id) {
      await DB.sincronizarSupabase();
      await App.restaurarSessao();
    } else {
      DB.saveLocal();
    }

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