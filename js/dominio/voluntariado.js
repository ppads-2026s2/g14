/* ============================================================
   voluntariado.js — US22 — voluntários dos eventos.
   ============================================================ */
(function (DB) {
  const { agora, evento, iso, log, notificar, save, state, uid, usuario } = DB;

  /** US22 — o voluntariado precisa estar habilitado no evento. */
  function voluntariadoHabilitado(eventoId) {
    const ev = evento(eventoId);
    return !!(ev && ev.voluntariadoHabilitado);
  }

  const voluntariosDoEvento = evId => state().voluntarios.filter(v => v.eventoId === evId);
  const jaEhVoluntario = (evId, uId) => state().voluntarios.some(v => v.eventoId === evId && v.usuarioId === uId);

  /** US22 — registro em lote: mesma função/horas para várias pessoas. */
  function salvarVoluntariosEmLote(lista) {
    const res = { registrados: 0, repetidos: 0, erro: null };
    if (!lista || !lista.length) return res;
    if (!voluntariadoHabilitado(lista[0].eventoId)) {
      res.erro = 'O registro de voluntariado não está habilitado para este evento.';
      return res;
    }
    lista.forEach(d => {
      if (jaEhVoluntario(d.eventoId, d.usuarioId)) { res.repetidos++; return; }
      const r = salvarVoluntario(d);
      if (!r || !r.erro) res.registrados++;
    });
    return res;
  }
  function salvarVoluntario(dados) {
    const s = state();
    if (!voluntariadoHabilitado(dados.eventoId))
      return { erro: 'O registro de voluntariado não está habilitado para este evento. Habilite na edição do evento.' };
    if (!dados.id && jaEhVoluntario(dados.eventoId, dados.usuarioId))
      return { erro: (usuario(dados.usuarioId)?.nome || 'Esta pessoa') + ' já está registrada como voluntário neste evento.' };
    if (dados.id) { const v = s.voluntarios.find(x => x.id === dados.id); Object.assign(v, dados); save(); return v; }
    const v = Object.assign({ id: uid('V'), registradoEm: iso(agora()) }, dados);
    s.voluntarios.push(v); save();
    log('Voluntário registrado: ' + usuario(v.usuarioId)?.nome);
    notificar(v.usuarioId, { tipo: 'comunicado', titulo: 'Voluntariado registrado',
      texto: 'Sua atuação como "' + v.funcao + '" em ' + (evento(v.eventoId)?.titulo || 'um evento') +
             '" foi registrada' + (v.horas ? ' (' + v.horas + 'h)' : ' — as horas serão informadas depois') + '.',
      rota: '#/minhas' });
    return v;
  }
  function removerVoluntario(id) {
    state().voluntarios = state().voluntarios.filter(v => v.id !== id); save();
  }

  Object.assign(DB, {
    voluntariadoHabilitado, voluntariosDoEvento, jaEhVoluntario,
    salvarVoluntariosEmLote, salvarVoluntario, removerVoluntario
  });
})(DB);
