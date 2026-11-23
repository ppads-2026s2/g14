/* ============================================================
   indicadores.js — US26 — indicadores do painel gerencial.
   ============================================================ */
(function (DB) {
  const { atividade, situacao, state } = DB;

  /* ============================================================
     Indicadores (F13)
     ============================================================ */
  function indicadores(eventoId) {
    const atvs = state().atividades.filter(a => !eventoId || a.eventoId === eventoId);
    const ids = atvs.map(a => a.id);
    const ins = state().inscricoes.filter(i => ids.includes(i.atividadeId));
    const pres = state().presencas.filter(p => ids.includes(p.atividadeId));
    const certs = state().certificados.filter(c => ids.includes(c.atividadeId) && !c.revogado);
    const confirm = ins.filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
    const vagasTotais = atvs.reduce((s, a) => s + (a.vagas || 0), 0);
    const alcancados = new Set(pres.map(p => p.usuarioId)).size;
    /* participação EaD sem inscrição não entra na taxa de comparecimento dos inscritos */
    const presEad = pres.filter(p => p.metodo === 'ead');
    const presInscritos = pres.filter(p => p.metodo !== 'ead' || p.inscricaoId);
    const realizadas = atvs.filter(a => situacao(a) === 'realizada' || situacao(a) === 'encerrada').length;

    return {
      eventos: eventoId ? 1 : state().eventos.length,
      atividades: atvs.length,
      realizadas,
      inscricoes: confirm,
      espera: ins.filter(i => i.status === 'espera').length,
      cancelamentos: ins.filter(i => i.status === 'cancelada').length,
      presentes: pres.length,
      presentesEad: presEad.length,
      alunosAlcancados: alcancados,
      certificados: certs.length,
      vagasTotais,
      ocupacao: vagasTotais ? Math.round(confirm / vagasTotais * 100) : 0,
      comparecimento: confirm ? Math.round(presInscritos.length / confirm * 100) : 0,
      horasAC: state().voluntarios.filter(v => v.validada !== false).reduce((s, v) => s + Number(v.horas || 0), 0) +
               pres.reduce((s, p) => s + Number(atividade(p.atividadeId)?.cargaHoraria || 0), 0),
      evidencias: state().evidencias.filter(e => !eventoId || e.eventoId === eventoId).length,
      voluntarios: state().voluntarios.filter(v => !eventoId || v.eventoId === eventoId).length,
      presencasPendentes: pres.filter(p => !p.validada).length,
      reconfirmacoesPendentes: ins.filter(i => i.reconfirmacaoPendente).length,
      canceladas: atvs.filter(a => a.status === 'cancelada').length
    };
  }

  Object.assign(DB, {
    indicadores
  });
})(DB);
