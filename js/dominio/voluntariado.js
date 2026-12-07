/* ============================================================
   voluntariado.js — US22 — voluntários dos eventos.
   ============================================================ */
(function (DB) {
  const { agora, atividade, evento, iso, log, notificar, save, state, uid, usuario } = DB;

  /** US22 — o voluntariado precisa estar habilitado no evento. */
  function voluntariadoHabilitado(eventoId) {
    const ev = evento(eventoId);
    return !!(ev && ev.voluntariadoHabilitado);
  }

  const voluntariosDoEvento = evId => state().voluntarios.filter(v => v.eventoId === evId);
  const jaEhVoluntario = (evId, uId) => state().voluntarios.some(v => v.eventoId === evId && v.usuarioId === uId);
  const voluntarioDe = (evId, uId) => state().voluntarios.find(v => v.eventoId === evId && v.usuarioId === uId) || null;

  /** Horas ainda sem validação. Registros antigos, sem o campo, contam como validados. */
  const horasPendentes = v => !!v && v.validada === false && Number(v.horas || 0) > 0;
  const voluntariosPendentesDoEvento = evId => voluntariosDoEvento(evId).filter(v => v.validada === false);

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
    if (dados.id) {
      const v = s.voluntarios.find(x => x.id === dados.id);
      const mudouHoras = dados.horas !== undefined && Number(dados.horas || 0) !== Number(v.horas || 0);
      Object.assign(v, dados);
      // Horas alteradas precisam passar de novo pela validação do professor.
      if (mudouHoras) { v.validada = false; v.validadaPor = null; v.validadaEm = null; }
      save(); return v;
    }
    const v = Object.assign({
      id: uid('V'), registradoEm: iso(agora()),
      validada: false, validadaPor: null, validadaEm: null
    }, dados);
    s.voluntarios.push(v); save();
    log('Voluntário registrado: ' + usuario(v.usuarioId)?.nome);
    notificar(v.usuarioId, { tipo: 'voluntariado', titulo: 'Voluntariado registrado',
      texto: 'Sua atuação como "' + v.funcao + '" em ' + (evento(v.eventoId)?.titulo || 'um evento') +
             '" foi registrada' + (v.horas
               ? ' (' + v.horas + 'h, aguardando validação do professor)'
               : ' — as horas serão informadas depois') + '.',
      rota: '#/minhas/ac' });
    return v;
  }
  function removerVoluntario(id) {
    const v = state().voluntarios.find(x => x.id === id);
    state().voluntarios = state().voluntarios.filter(x => x.id !== id);
    // Quem deixa de ser voluntário do evento deixa também de validar presença nele.
    if (v && !jaEhVoluntario(v.eventoId, v.usuarioId)) retirarValidador(v.eventoId, v.usuarioId);
    save();
  }

  /* ---------- voluntário que valida presença ----------
     A equipe libera (e retira) a validação de presença para um voluntário do evento.
     Cada item: { eventoId, usuarioId, ativadoPor, ativadoEm }. */
  const EQUIPE = ['professor', 'organizador'];
  const validadores = () => state().validadoresPresenca || (state().validadoresPresenca = []);
  const validaPresenca = (evId, uId) => validadores().some(x => x.eventoId === evId && x.usuarioId === uId);
  const eventosQueValida = uId => validadores().filter(x => x.usuarioId === uId).map(x => x.eventoId);
  function podeValidarPresenca(uId, atvId) {
    const atv = atividade(atvId);
    return !!atv && validaPresenca(atv.eventoId, uId);
  }
  function retirarValidador(evId, uId) {
    state().validadoresPresenca = validadores().filter(x => !(x.eventoId === evId && x.usuarioId === uId));
  }

  /** Devolve o motivo da recusa, ou null quando a equipe pode mexer nessa liberação. */
  function autorizarValidacaoPresenca(evId, uId, atorId) {
    const ator = usuario(atorId);
    if (!ator || !EQUIPE.includes(ator.perfil))
      return 'Somente professor ou organizador pode liberar a validação de presença.';
    if (!evento(evId)) return 'Evento não encontrado.';
    const alvo = usuario(uId);
    if (!alvo) return 'Voluntário não encontrado.';
    if (alvo.perfil !== 'aluno') return alvo.nome + ' já valida presenças pelo próprio perfil.';
    if (!jaEhVoluntario(evId, uId)) return 'Só um voluntário registrado neste evento pode validar presença.';
    return null;
  }

  /** Liga (ativo = true) ou desliga a validação de presença do voluntário no evento. */
  function definirValidacaoPresenca(evId, uId, ativo, atorId) {
    const negado = autorizarValidacaoPresenca(evId, uId, atorId);
    if (negado) return { ok: false, msg: negado };
    const nome = usuario(uId).nome, ev = evento(evId);
    if (!!ativo === validaPresenca(evId, uId)) return { ok: true, mudou: false, ativo: !!ativo };
    if (ativo) validadores().push({ eventoId: evId, usuarioId: uId, ativadoPor: atorId, ativadoEm: iso(agora()) });
    else retirarValidador(evId, uId);
    save();
    log('Validação de presença ' + (ativo ? 'liberada para ' : 'retirada de ') + nome + ' em "' + ev.titulo + '"', uId);
    notificar(uId, ativo
      ? { tipo: 'voluntariado', titulo: 'Você pode validar presenças',
          texto: 'Como voluntário em "' + ev.titulo + '", você foi liberado para registrar e validar a presença dos participantes.',
          rota: '#/admin/checkin' }
      : { tipo: 'voluntariado', titulo: 'Validação de presença encerrada',
          texto: 'Sua liberação para validar presenças em "' + ev.titulo + '" foi retirada.',
          rota: '#/avisos' });
    return { ok: true, mudou: true, ativo: !!ativo,
      msg: ativo ? nome + ' agora pode validar presenças neste evento.'
                 : nome + ' não valida mais presenças neste evento.' };
  }

  /** US22 — o professor confirma as horas, como faz com a presença. */
  function validarHorasVoluntario(id, professorId) {
    const v = state().voluntarios.find(x => x.id === id);
    if (!v || !Number(v.horas || 0)) return false;
    v.validada = true; v.validadaPor = professorId || null; v.validadaEm = iso(agora()); save();
    const ev = evento(v.eventoId);
    const atv = v.atividadeId ? atividade(v.atividadeId) : null;
    log('Horas de voluntariado validadas: ' + (usuario(v.usuarioId)?.nome || '') + ' (' + v.horas + 'h)', v.usuarioId);
    notificar(v.usuarioId, { tipo: 'voluntariado', titulo: 'Horas de voluntariado validadas',
      texto: v.horas + 'h de ' + (v.tipo === 'apo' ? 'APO' : 'AC') + ' pelo voluntariado como "' + v.funcao + '"' +
             (ev ? ' em ' + ev.titulo : '') + ' foram validadas pelo professor e já contam no seu extrato.',
      rota: '#/minhas/ac', atividadeId: atv ? atv.id : null });
    return true;
  }
  function validarTodasHorasVoluntario(evId, professorId) {
    let n = 0;
    voluntariosDoEvento(evId).filter(horasPendentes)
      .forEach(v => { if (validarHorasVoluntario(v.id, professorId)) n++; });
    return n;
  }

  Object.assign(DB, {
    voluntariadoHabilitado, voluntariosDoEvento, jaEhVoluntario, voluntarioDe,
    horasPendentes, voluntariosPendentesDoEvento,
    salvarVoluntariosEmLote, salvarVoluntario, removerVoluntario,
    validarHorasVoluntario, validarTodasHorasVoluntario,
    validaPresenca, eventosQueValida, podeValidarPresenca,
    autorizarValidacaoPresenca, definirValidacaoPresenca
  });
})(DB);
