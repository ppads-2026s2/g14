/* Carrega dados remotos e valida a identidade antes de abrir a interface. */
document.addEventListener('DOMContentLoaded', async () => {
  // Abre o seletor nativo de data/hora no Chrome ao clicar no campo
  document.addEventListener('click', e => {
    const el = e.target && e.target.closest && e.target.closest('input[type="date"], input[type="datetime-local"], input[type="time"]');
    if (el && typeof el.showPicker === 'function') {
      try { el.showPicker(); } catch (_) {}
    }
  });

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

    // Inicializa coleções ausentes antes de renderizar a interface.
    // Não substitui dados já carregados do Supabase.
    const estadoInicial = DB.state();

    const colecoes = [
      'usuarios',
      'locais',
      'eventos',
      'atividades',
      'inscricoes',
      'presencas',
      'certificados'
    ];

    for (const nome of colecoes) {
      if (estadoInicial[nome] == null) {
        estadoInicial[nome] = [];
      }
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