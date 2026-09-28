/* ============================================================
   inscricoes.js — RN03–RN06 — inscrição, fila de espera, cancelamento e reconfirmação.
   ============================================================ */
(function (DB) {
  const { agora, atividade, codigoCheckin, fmtData, fmtHora, inscricaoAtiva, iso, log, naFila, notificar, save, situacao, state, temPresenca, uid, vagasRestantes } = DB;

  /* ============================================================
     RN03 / RN04 / RN05 / RN06 — inscrição, fila e cancelamento
     ============================================================ */
  function inscrever(atvId, uId) {
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Atividade não encontrada.' };

    const sit = situacao(atv);
    if (['encerrada', 'realizada', 'cancelada', 'rascunho'].includes(sit))
      return { ok: false, rn: 'F06', msg: 'Esta atividade está ' + sit + ' e não aceita novas inscrições.' };

    // RN06 — uma inscrição ativa por atividade
    if (inscricaoAtiva(atvId, uId))
      return { ok: false, rn: 'RN06', msg: 'Você já possui uma inscrição ativa nesta atividade.' };

    const restantes = vagasRestantes(atv);

    // RN11 — digital sem limite / RN03 — respeita as vagas
    if (restantes === null || restantes > 0) {
      const i = {
        id: uid('I'), atividadeId: atvId, usuarioId: uId, status: 'confirmada',
        criadaEm: iso(new Date()), posicao: null, codigoCheckin: codigoCheckin(),
        canceladaEm: null, promovidaEm: null
      };
      state().inscricoes.push(i); save();
      log('Inscrição confirmada em "' + atv.titulo + '"', uId);
      notificar(uId, { tipo: 'inscricao', titulo: 'Inscrição confirmada',
        texto: 'Sua inscrição em "' + atv.titulo + '" está confirmada para ' +
               fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
        rota: '#/atividade/' + atv.id, atividadeId: atv.id });
      return { ok: true, tipo: 'confirmada', inscricao: i, msg: 'Inscrição confirmada!' };
    }

    // RN04 — sem vagas: fila de espera, se habilitada
    if (!atv.filaHabilitada)
      return { ok: false, rn: 'RN03', msg: 'Atividade lotada e sem fila de espera habilitada.' };

    const fila = naFila(atvId);
    const pos = fila.length ? Math.max(...fila.map(f => f.posicao || 0)) + 1 : 1;
    const i = {
      id: uid('I'), atividadeId: atvId, usuarioId: uId, status: 'espera',
      criadaEm: iso(new Date()), posicao: pos, codigoCheckin: codigoCheckin(),
      canceladaEm: null, promovidaEm: null
    };
    state().inscricoes.push(i); save();
    log('Entrou na fila de espera (posição ' + pos + ') de "' + atv.titulo + '"', uId);
    notificar(uId, { tipo: 'fila', prioridade: 'alta', titulo: 'Você entrou na fila de espera',
      texto: '"' + atv.titulo + '" está com todas as vagas preenchidas. Você é o ' + pos +
             'º da fila e será promovido automaticamente se alguém cancelar.',
      rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    return { ok: true, tipo: 'espera', inscricao: i, posicao: pos,
      msg: 'Atividade lotada — você entrou na fila de espera na posição ' + pos + '.' };
  }

  function cancelar(insId, porQuem) {
    const ins = state().inscricoes.find(i => i.id === insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const atv = atividade(ins.atividadeId);
    if (!atv.permiteCancelamento && porQuem === 'participante')
      return { ok: false, msg: 'O organizador não permite cancelamento nesta atividade.' };
    if (ins.status === 'cancelada') return { ok: false, msg: 'Esta inscrição já está cancelada.' };
    if (temPresenca(ins.atividadeId, ins.usuarioId))
      return { ok: false, msg: 'Não é possível cancelar: já existe presença registrada.' };

    const eraConfirmada = ins.status === 'confirmada';
    ins.status = 'cancelada';
    ins.canceladaEm = iso(new Date());
    ins.posicao = null;
    reordenarFila(ins.atividadeId);
    save();
    log('Inscrição cancelada em "' + atv.titulo + '"', ins.usuarioId);
    notificar(ins.usuarioId, { tipo: 'cancelamento', titulo: 'Inscrição cancelada',
      texto: 'Sua inscrição em "' + atv.titulo + '" foi cancelada e a vaga foi liberada.',
      rota: '#/minhas', atividadeId: atv.id });

    let promovido = null;
    if (eraConfirmada) promovido = promoverFila(ins.atividadeId);   // RN04/RN05 — Fluxo E
    return { ok: true, msg: 'Inscrição cancelada.', promovido };
  }

  function reordenarFila(atvId) {
    naFila(atvId).forEach((i, k) => { i.posicao = k + 1; });
    save();
  }

  /** RN05 — promove o primeiro elegível da fila quando abre vaga */
  function promoverFila(atvId) {
    const atv = atividade(atvId);
    if (!atv) return null;
    const restantes = vagasRestantes(atv);
    if (restantes !== null && restantes <= 0) return null;
    const fila = naFila(atvId);
    if (!fila.length) return null;
    const prim = fila[0];
    prim.status = 'confirmada';
    prim.posicao = null;
    prim.promovidaEm = iso(new Date());
    reordenarFila(atvId);
    save();
    log('Promovido da fila de espera para confirmado em "' + atv.titulo + '"', prim.usuarioId);
    notificar(prim.usuarioId, { tipo: 'promocao', prioridade: 'alta',
      titulo: 'Abriu vaga — sua inscrição foi confirmada!',
      texto: 'Alguém cancelou e você saiu da fila de espera de "' + atv.titulo + '". Sua vaga está garantida para ' +
             fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
      rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    return prim;
  }

  /** Aluno reconfirma que continua participando após uma remarcação. */
  function reconfirmar(insId) {
    const i = state().inscricoes.find(x => x.id === insId);
    if (!i) return false;
    i.reconfirmacaoPendente = false; i.reconfirmadaEm = iso(agora()); save();
    const a = atividade(i.atividadeId);
    log('Participação reconfirmada em "' + a.titulo + '"', i.usuarioId);
    return true;
  }

  Object.assign(DB, {
    inscrever, cancelar, reordenarFila, promoverFila, reconfirmar
  });
})(DB);
