/* ============================================================
   avisos.js — F16 — caixa de avisos dos usuários e comunicados.
   ============================================================ */
(function (DB) {
  const { agora, atividade, iso, log, save, state, uid } = DB;

  /* ============================================================
     F16 — Avisos aos alunos
     Sem servidor de e-mail/push: o aviso fica na caixa do usuário
     dentro do sistema, que é o canal previsto no escopo mínimo.
     ============================================================ */
  function notificar(usuarioId, dados) {
    if (!usuarioId) return null;
    const av = {
      id: uid('AV'), usuarioId,
      tipo: dados.tipo || 'geral',
      prioridade: dados.prioridade || 'normal',
      titulo: dados.titulo, texto: dados.texto,
      quando: iso(agora()), lida: false,
      rota: dados.rota || null, atividadeId: dados.atividadeId || null
    };
    state().avisos.unshift(av); save();
    return av;
  }

  /** Envia o mesmo aviso a todos os inscritos ativos de uma atividade. */
  function notificarInscritos(atvId, dados, incluirFila) {
    const alvos = state().inscricoes.filter(i => i.atividadeId === atvId &&
      (i.status === 'confirmada' || i.status === 'concluida' || (incluirFila && i.status === 'espera')));
    alvos.forEach(i => notificar(i.usuarioId, Object.assign({ atividadeId: atvId }, dados)));
    return alvos.length;
  }

  const avisosDoUsuario = uId => state().avisos.filter(a => a.usuarioId === uId);
  const avisosNaoLidos = uId => avisosDoUsuario(uId).filter(a => !a.lida);
  function marcarAvisoLido(id) { const a = state().avisos.find(x => x.id === id); if (a) { a.lida = true; save(); } }
  function marcarTodosLidos(uId) { avisosDoUsuario(uId).forEach(a => a.lida = true); save(); }
  function removerAviso(id) { state().avisos = state().avisos.filter(a => a.id !== id); save(); }

  /** Comunicado livre do professor para os inscritos de uma atividade. */
  function comunicar(atvId, titulo, texto, incluirFila) {
    const a = atividade(atvId);
    const n = notificarInscritos(atvId, {
      tipo: 'comunicado', prioridade: 'normal', titulo: titulo,
      texto: texto, rota: '#/atividade/' + atvId
    }, incluirFila);
    log('Comunicado enviado a ' + n + ' inscrito(s) de "' + a.titulo + '"');
    return n;
  }

  Object.assign(DB, {
    notificar, notificarInscritos, avisosDoUsuario, avisosNaoLidos, marcarAvisoLido,
    marcarTodosLidos, removerAviso, comunicar
  });
})(DB);
