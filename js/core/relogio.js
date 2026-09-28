/* ============================================================
   relogio.js — Relógio do sistema (com simulação para demonstração) e janela de check-in.
   ============================================================ */
(function (DB) {
  const { save, state } = DB;

  /* Janela em que o check-in é aceito: o aluno só confirma presença se estiver
     no horário da atividade (é isso que evidencia que ele esteve na palestra). */
  const JANELA_ANTES = 30;    // minutos antes do início
  const JANELA_DEPOIS = 30;   // minutos após o término

  /** "Agora" do sistema. O protótipo permite simular outro horário para demonstração. */
  function agora() {
    const r = state().relogio;
    return r ? new Date(r) : new Date();
  }
  function definirRelogio(isoOuNulo) { state().relogio = isoOuNulo || null; save(); }

  function janelaCheckin(atv) {
    const abre = new Date(atv.inicio); abre.setMinutes(abre.getMinutes() - JANELA_ANTES);
    const fecha = new Date(atv.fim);   fecha.setMinutes(fecha.getMinutes() + JANELA_DEPOIS);
    const n = agora();
    return {
      abre, fecha, aberta: n >= abre && n <= fecha,
      antesDaHora: n < abre, encerrada: n > fecha,
      minutosParaAbrir: Math.round((abre - n) / 60000)
    };
  }

  Object.assign(DB, {
    JANELA_ANTES, JANELA_DEPOIS, agora, definirRelogio, janelaCheckin
  });
})(DB);
