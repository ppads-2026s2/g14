/* ============================================================
   ac.js — F11 — atividades complementares (AC/APO).
   ============================================================ */
(function (DB) {
  const { agora, atividade, certificadoDe, evento, iso, log, notificar, save, state, uid, usuario } = DB;

  /* ============================================================
     F11 — atividades complementares / APO / voluntariado
     ============================================================ */
  /** Consolida horas de participação (com presença) + voluntariado por usuário */
  function registrosAC(uId) {
    const linhas = [];
    state().presencas.filter(p => p.usuarioId === uId).forEach(p => {
      const atv = atividade(p.atividadeId); if (!atv) return;
      const ev = evento(atv.eventoId);
      linhas.push({
        tipo: atv.apo ? 'apo' : 'ac', origem: 'participacao',
        evento: ev ? ev.titulo : '—', atividade: atv.titulo,
        data: atv.inicio, horas: atv.cargaHoraria,
        comprovante: certificadoDe(p.atividadeId, uId)?.codigo || null
      });
    });
    (state().registrosAcManuais || []).filter(r => r.usuarioId === uId).forEach(r => {
      const atv = atividade(r.atividadeId);
      const ev = atv ? evento(atv.eventoId) : null;
      linhas.push({
        tipo: r.tipo, origem: 'manual', pendente: !!r.pendente,
        evento: ev ? ev.titulo : '—', atividade: (atv ? atv.titulo : 'Registro avulso'),
        data: r.registradoEm, horas: r.horas,
        comprovante: atv ? (certificadoDe(r.atividadeId, uId)?.codigo || null) : null
      });
    });
    state().voluntarios.filter(v => v.usuarioId === uId).forEach(v => {
      const ev = evento(v.eventoId);
      const atv = v.atividadeId ? atividade(v.atividadeId) : null;
      linhas.push({
        tipo: v.tipo, origem: 'voluntariado',
        evento: ev ? ev.titulo : '—', atividade: v.funcao + (atv ? ' — ' + atv.titulo : ''),
        data: v.registradoEm, horas: v.horas, comprovante: null,
        pendente: v.validada === false, validadaEm: v.validadaEm || null
      });
    });
    return linhas.sort((a, b) => a.data < b.data ? 1 : -1);
  }

  function totalHorasAC(uId, tipo) {
    return registrosAC(uId).filter(l => (!tipo || l.tipo === tipo) && !l.pendente)
      .reduce((s, l) => s + Number(l.horas || 0), 0);
  }

  /** US20 — lançamento manual de participação para fins de AC/APO. */
  function salvarRegistroAc(dados) {
    const s = state();
    s.registrosAcManuais = s.registrosAcManuais || [];
    if (dados.id) {
      const r = s.registrosAcManuais.find(x => x.id === dados.id);
      Object.assign(r, dados); save(); return r;
    }
    const r = Object.assign({ id: uid('RM'), registradoEm: iso(agora()), pendente: false }, dados);
    s.registrosAcManuais.push(r); save();
    const atv = atividade(r.atividadeId);
    log('Participação em AC registrada para ' + (usuario(r.usuarioId)?.nome || '') +
        (atv ? ' em "' + atv.titulo + '"' : ''));
    notificar(r.usuarioId, { tipo: 'certificado', titulo: 'Horas registradas',
      texto: r.horas + 'h de ' + (r.tipo === 'apo' ? 'APO' : 'atividade complementar') +
             (atv ? ' por "' + atv.titulo + '"' : '') + ' foram lançadas no seu extrato.',
      rota: '#/minhas' });
    return r;
  }
  function removerRegistroAc(id) {
    state().registrosAcManuais = (state().registrosAcManuais || []).filter(r => r.id !== id); save();
  }

  Object.assign(DB, {
    registrosAC, totalHorasAC, salvarRegistroAc, removerRegistroAc
  });
})(DB);
