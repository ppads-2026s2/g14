/* ============================================================
   inscricoes.js — RN03–RN06 — inscrição, fila de espera, cancelamento e reconfirmação.
   ============================================================ */
(function (DB) {
  const { agora, atividade, codigoCheckin, fmtData, fmtHora, inscricaoAtiva, iso, log, naFila, notificar, save, situacao, state, temPresenca, uid, usuario, vagasRestantes } = DB;

  /* ============================================================
     Permissão no domínio (e não só na rota): quem pode operar a inscrição.
     A mesma regra é aplicada no banco (supabase/migrations/20261026_inscricoes_permissoes_conflito.sql).
       aluno        — só a própria inscrição (inscrever, cancelar, reconfirmar)
       equipe       — professor/organizador: qualquer inscrição, inclusive promover da fila
     atorId ausente = rotina interna (seed, testes de regra); a interface sempre informa o ator.
     ============================================================ */
  const EQUIPE = ['professor', 'organizador'];
  const negado = msg => ({ ok: false, rn: 'PERM', msg });

  function autorizarInscricao(acao, atorId, donoId) {
    if (atorId === undefined) return null;
    const ator = atorId && usuario(atorId);
    if (!ator || !DB.perfilValido(ator)) return negado('Seu perfil não permite operar inscrições.');
    const equipe = EQUIPE.includes(ator.perfil);
    if (acao === 'inscrever') {
      // só aluno é inscrito: nem a organização inscreve a si mesma ou a outro membro, nem alguém sem perfil
      const alvo = donoId && usuario(donoId);
      if (!alvo || alvo.perfil !== 'aluno') return negado('Somente alunos podem ser inscritos em atividades.');
      if (!equipe && atorId !== donoId) return negado('Você só pode se inscrever em seu próprio nome.');
      return null;
    }
    if (acao === 'promover')
      return equipe ? null : negado('Somente a organização pode promover alguém da fila de espera.');
    if (acao === 'reconfirmar')
      return atorId === donoId ? null : negado('Só quem está inscrito pode reconfirmar a própria participação.');
    // cancelar: o dono ou a organização
    return equipe || atorId === donoId ? null : negado('Esta inscrição não pertence a você.');
  }

  /* Conflito de horário: o aluno não pode ter, ao mesmo tempo, inscrição ativa (confirmada ou
     na fila) em duas atividades que se sobrepõem. Atividades canceladas não contam. */
  function conflitoDeHorario(atvId, uId) {
    const atv = atividade(atvId);
    if (!atv) return null;
    const ini = new Date(atv.inicio), fim = new Date(atv.fim);
    const i = state().inscricoes.find(x => {
      if (x.usuarioId !== uId || x.atividadeId === atvId) return false;
      if (x.status !== 'confirmada' && x.status !== 'espera') return false;
      const outra = atividade(x.atividadeId);
      return outra && outra.status !== 'cancelada' &&
        new Date(outra.inicio) < fim && new Date(outra.fim) > ini;
    });
    return i ? atividade(i.atividadeId) : null;
  }

  /* ============================================================
     RN03 / RN04 / RN05 / RN06 — inscrição, fila e cancelamento
     ============================================================ */
  function inscrever(atvId, uId, atorId) {
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Atividade não encontrada.' };
    const proibido = autorizarInscricao('inscrever', atorId, uId);
    if (proibido) return proibido;

    const sit = situacao(atv);
    if (['encerrada', 'realizada', 'cancelada', 'rascunho'].includes(sit))
      return { ok: false, rn: 'F06', msg: 'Esta atividade está ' + sit + ' e não aceita novas inscrições.' };

    // RN06 — uma inscrição ativa por atividade
    if (inscricaoAtiva(atvId, uId))
      return { ok: false, rn: 'RN06', msg: 'Você já possui uma inscrição ativa nesta atividade.' };

    const conflito = conflitoDeHorario(atvId, uId);
    if (conflito)
      return { ok: false, rn: 'HORARIO', msg: 'Conflito de horário: você já está inscrito(a) em "' +
        conflito.titulo + '" (' + fmtData(conflito.inicio) + ', ' + fmtHora(conflito.inicio) + '–' + fmtHora(conflito.fim) + ').' };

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

  function cancelar(insId, porQuem, atorId) {
    const ins = state().inscricoes.find(i => i.id === insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const proibido = autorizarInscricao('cancelar', atorId, ins.usuarioId);
    if (proibido) return proibido;
    // aluno não "vira" admin só por passar outra origem: vale a regra do participante
    if (atorId && !EQUIPE.includes(usuario(atorId).perfil)) porQuem = 'participante';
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

  /** Promoção manual pela organização: só quem está na fila e só se houver vaga livre. */
  function promover(insId, atorId) {
    const ins = state().inscricoes.find(i => i.id === insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const proibido = autorizarInscricao('promover', atorId, ins.usuarioId);
    if (proibido) return proibido;
    if (ins.status !== 'espera') return { ok: false, msg: 'Só é possível promover quem está na fila de espera.' };
    const restantes = vagasRestantes(atividade(ins.atividadeId));
    if (restantes !== null && restantes <= 0) return { ok: false, msg: 'Não há vagas livres para promover.' };
    ins.status = 'confirmada'; ins.posicao = null; ins.promovidaEm = iso(new Date());
    reordenarFila(ins.atividadeId);
    return { ok: true, msg: 'Inscrição promovida.', inscricao: ins };
  }

  /** Aluno reconfirma que continua participando após uma remarcação. */
  function reconfirmar(insId, atorId) {
    const i = state().inscricoes.find(x => x.id === insId);
    if (!i) return false;
    if (autorizarInscricao('reconfirmar', atorId, i.usuarioId)) return false;
    i.reconfirmacaoPendente = false; i.reconfirmadaEm = iso(agora()); save();
    const a = atividade(i.atividadeId);
    log('Participação reconfirmada em "' + a.titulo + '"', i.usuarioId);
    return true;
  }

  Object.assign(DB, {
    inscrever, cancelar, reordenarFila, promoverFila, promover, reconfirmar,
    autorizarInscricao, conflitoDeHorario
  });
})(DB);
