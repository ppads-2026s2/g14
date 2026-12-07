/* ============================================================
   presencas.js — RN07/RN08 — check-in e validação de presenças.
   ============================================================ */
(function (DB) {
  const { JANELA_ANTES, agora, atividade, fmtHora, iso, janelaCheckin, log, notificar, save, state, uid, usuario } = DB;

  /* ============================================================
     RN07 / RN08 — check-in
     ============================================================ */
  /** identificador: código de check-in (QR), UID do crachá (NFC) ou RA (manual) */
  function checkin(atvId, identificador, metodo, operadorId, opts) {
    opts = opts || {};
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Selecione uma atividade.' };
    const idt = (identificador || '').trim().toUpperCase();
    if (!idt) return { ok: false, msg: 'Informe ou leia um identificador.' };

    let ins = null, usr = null;

    /* escolhe a inscrição mais relevante do participante nesta atividade:
       ativa > em espera > qualquer outra (evita cair numa inscrição cancelada antiga) */
    function inscricaoRelevante(uId) {
      const c = state().inscricoes.filter(i => i.atividadeId === atvId && i.usuarioId === uId);
      return c.find(i => i.status === 'confirmada' || i.status === 'concluida') ||
             c.find(i => i.status === 'espera') || c[0] || null;
    }

    if (metodo === 'qr') {
      ins = state().inscricoes.find(i => (i.codigoCheckin || '').toUpperCase() === idt);
      if (!ins) return { ok: false, rn: 'RN07', msg: 'Código não reconhecido.', detalhe: idt };
      usr = usuario(ins.usuarioId);
    } else if (metodo === 'nfc') {
      usr = state().usuarios.find(u => (u.cracha || '').toUpperCase() === idt);
      if (!usr) return { ok: false, rn: 'RN07', msg: 'Crachá MIFARE/NFC não vinculado a nenhum usuário.', detalhe: idt };
      ins = inscricaoRelevante(usr.id);
    } else {
      usr = state().usuarios.find(u => (u.ra || '') === idt);
      if (!usr) return { ok: false, rn: 'RN07', msg: 'RA não encontrado.', detalhe: idt };
      ins = inscricaoRelevante(usr.id);
    }

    // RN07 — precisa estar inscrito na atividade correspondente
    if (!ins || ins.atividadeId !== atvId)
      return { ok: false, rn: 'RN07', msg: (usr ? usr.nome : 'Participante') + ' não está inscrito nesta atividade.', usuario: usr };
    if (ins.status === 'cancelada')
      return { ok: false, rn: 'RN07', msg: 'Inscrição cancelada — check-in recusado.', usuario: usr };
    if (ins.status === 'espera')
      return { ok: false, rn: 'RN07', msg: usr.nome + ' está na fila de espera (posição ' + ins.posicao + '), sem vaga confirmada.', usuario: usr };

    // RN08 — não contabilizar duas vezes
    const jaTem = state().presencas.find(p => p.atividadeId === atvId && p.usuarioId === ins.usuarioId);
    if (jaTem)
      return { ok: false, rn: 'RN08', msg: 'Presença já registrada às ' + fmtHora(jaTem.horario) + '. Reutilização recusada.', usuario: usr, duplicado: true };

    // RN16 — a presença só vale dentro do horário da atividade.
    // É isso que evidencia que o aluno esteve de fato na palestra.
    const j = janelaCheckin(atv);
    if (!j.aberta && !opts.ignorarJanela) {
      return { ok: false, rn: 'RN16', usuario: usr, foraDaJanela: true,
        msg: j.antesDaHora
          ? 'Ainda não é hora: o check-in abre às ' + fmtHora(j.abre) + ' (' + JANELA_ANTES + ' min antes do início).'
          : 'A janela de check-in desta atividade encerrou às ' + fmtHora(j.fecha) + '.' };
    }

    const p = {
      id: uid('P'), atividadeId: atvId, usuarioId: ins.usuarioId, inscricaoId: ins.id,
      horario: iso(agora()), metodo, operadorId: operadorId || null,
      origem: opts.origem || (operadorId && operadorId !== ins.usuarioId ? 'operador' : 'aluno'),
      // quem registra pelo próprio celular/carteirinha entra como pendente de validação do professor
      validada: opts.origem === 'aluno' ? false : true,
      validadaPor: opts.origem === 'aluno' ? null : (operadorId || null),
      foraDaJanela: !j.aberta
    };
    state().presencas.push(p); save();
    log('Check-in registrado (' + metodo.toUpperCase() + ') em "' + atv.titulo + '"', ins.usuarioId);
    if (p.validada) {
      notificar(ins.usuarioId, { tipo: 'presenca', titulo: 'Presença confirmada',
        texto: 'Sua presença em "' + atv.titulo + '" foi registrada às ' + fmtHora(p.horario) + '.',
        rota: '#/minhas', atividadeId: atv.id });
    }
    return { ok: true, msg: p.validada ? 'Presença registrada.' : 'Presença registrada — aguardando validação do professor.',
             usuario: usr, presenca: p, inscricao: ins, pendente: !p.validada };
  }


  /* Registra a presença de participantes sem inscrição prévia.*/
   function registrarParticipanteAvulso(atvId, dados, operadorId, opts) {
     dados = dados || {};
     opts = opts || {};

     const atv = atividade(atvId);

     if (!atv) {
       return { ok: false, msg: 'Atividade não encontrada.' };
     }

     if (['cancelada', 'rascunho'].includes(atv.status)) {
       return { ok: false, msg: 'Atividade não permite presença.' };
     }

     const operador = usuario(operadorId);

     const voluntarioLiberado = !!operador && !!DB.podeValidarPresenca && DB.podeValidarPresenca(operador.id, atvId);
     if (!operador || (!['professor', 'organizador'].includes(operador.perfil) && !voluntarioLiberado)) {
       return { ok: false, msg: 'Sem permissão para registrar presença.' };
     }

     const nome = String(dados.nome || '').trim().replace(/\s+/g, ' ');
     const email = String(dados.email || '').trim().toLowerCase();
     const ra = String(dados.ra || '').trim().toUpperCase();

     if (nome.length < 3 || nome.length > 150) {
       return { ok: false, msg: 'Informe um nome válido.' };
     }

     if (!email && !ra) {
       return { ok: false, msg: 'Informe e-mail ou RA.' };
     }

     if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
       return { ok: false, msg: 'E-mail inválido.' };
     }

     if (ra && !/^[A-Z0-9-]{4,30}$/.test(ra)) {
       return { ok: false, msg: 'RA inválido.' };
     }

     const presencas = state().presencas.filter(
       p => p.atividadeId === atvId
     );

     const existente = presencas.find(p =>
       p.avulso && (
         (email && p.avulso.email === email) ||
         (ra && p.avulso.ra === ra)
       )
     );

     if (existente) {
       return { ok: false, msg: 'Participante já registrado nesta atividade.' };
     }

     const usr = state().usuarios.find(u =>
       (email && String(u.email || '').toLowerCase() === email) ||
       (ra && String(u.ra || '').toUpperCase() === ra)
     );

     if (usr) {
       if (presencas.some(p => p.usuarioId === usr.id)) {
         return { ok: false, msg: 'Participante já possui presença registrada.' };
       }

       const inscrito = state().inscricoes.some(i =>
         i.atividadeId === atvId &&
         i.usuarioId === usr.id &&
         ['confirmada', 'concluida'].includes(i.status)
       );

       if (inscrito) {
         return { ok: false, msg: 'Participante já inscrito. Utilize o check-in normal.' };
       }
     }

     const janela = janelaCheckin(atv);

     if (!janela.aberta && !opts.ignorarJanela) {
       return { ok: false, msg: 'Check-in fora do horário permitido.' };
     }

     if (atv.vagas != null && presencas.length >= atv.vagas) {
       return { ok: false, msg: 'Capacidade da atividade atingida.' };
     }

     const presenca = {
       id: uid('P'),
       atividadeId: atvId,
       usuarioId: null,
       inscricaoId: null,
       avulso: { nome, email, ra },
       horario: iso(agora()),
       metodo: 'avulso',
       operadorId: operadorId,
       origem: 'operador',
       validada: true,
       validadaPor: operadorId,
       foraDaJanela: !janela.aberta
     };

     state().presencas.push(presenca);
     save();

     return {
       ok: true,
       msg: 'Participante cadastrado e presença confirmada.',
       presenca: presenca
     };
   }


  /** Professor confirma que a presença registrada é legítima. */
  function validarPresenca(presencaId, professorId) {
    const p = state().presencas.find(x => x.id === presencaId);
    if (!p) return false;
    p.validada = true; p.validadaPor = professorId || null; save();
    const atv = atividade(p.atividadeId);
    log('Presença validada em "' + (atv ? atv.titulo : '') + '"', p.usuarioId);
    notificar(p.usuarioId, { tipo: 'presenca', titulo: 'Presença validada',
      texto: 'O professor validou sua presença em "' + (atv ? atv.titulo : '') + '".',
      rota: '#/minhas', atividadeId: p.atividadeId });
    return true;
  }
  function validarTodasPresencas(atvId, professorId) {
    let n = 0;
    state().presencas.filter(p => p.atividadeId === atvId && !p.validada)
      .forEach(p => { if (validarPresenca(p.id, professorId)) n++; });
    return n;
  }

  function removerPresenca(presencaId) {
    const idx = state().presencas.findIndex(p => p.id === presencaId);
    if (idx < 0) return false;
    state().presencas.splice(idx, 1); save();
    return true;
  }

  Object.assign(DB, {
    checkin, registrarParticipanteAvulso, validarPresenca, validarTodasPresencas, removerPresenca
  });
})(DB);
