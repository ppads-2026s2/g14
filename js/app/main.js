/* Carrega dados remotos antes de abrir a interface. */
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
    await DB.sincronizarSupabase();
    App.iniciar();
  } catch (erro) {
    raiz.textContent = 'Não foi possível conectar ao Supabase. Verifique a conexão e as permissões das tabelas e recarregue a página. ' +
      (erro && erro.message ? erro.message : '');
  }
});
