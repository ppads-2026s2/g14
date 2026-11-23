/* ============================================================
   certificados.js — RN09/RN10 — emissão e conferência de certificados.
   ============================================================ */
(function (DB) {
  const { atividade, certificadoDe, codigoCertificado, inscricoesDaAtividade, iso, log, notificar,
          save, situacao, state, temPresenca, temPresencaValidada, textoChave, uid, usuario } = DB;

  /* ============================================================
     RN09 / RN10 — certificados
     ============================================================ */
  function emitirCertificados(atvId) {
    const atv = atividade(atvId);
    const res = { emitidos: 0, emitidosEad: 0, jaExistiam: 0, semPresenca: 0, pendentesValidacao: 0, erro: null };
    if (!atv) return res;
    // US17 — carga horária é campo obrigatório do certificado
    if (!atv.cargaHoraria || Number(atv.cargaHoraria) <= 0) {
      res.erro = 'Defina a carga horária da atividade antes de emitir os certificados.';
      return res;
    }

    function emitir(usuarioId) {
      state().certificados.push({
        id: uid('C'), codigo: codigoCertificado(),  // RN10 — identificador único
        atividadeId: atvId, usuarioId,
        emitidoEm: iso(new Date()), cargaHoraria: atv.cargaHoraria, revogado: false
      });
      notificar(usuarioId, { tipo: 'certificado', titulo: 'Certificado disponível',
        texto: 'Seu certificado de "' + atv.titulo + '" (' + atv.cargaHoraria + 'h) já pode ser baixado.',
        rota: '#/minhas', atividadeId: atv.id });
      res.emitidos++;
    }

    const tratados = {};
    inscricoesDaAtividade(atvId).forEach(ins => {
      if (ins.status === 'cancelada' || ins.status === 'espera') return;
      tratados[ins.usuarioId] = true;
      const presente = temPresencaValidada(atvId, ins.usuarioId);
      // RN09 — somente com presença registrada E validada (salvo regra explícita da atividade)
      if (!presente && atv.exigePresencaParaCertificado) {
        if (temPresenca(atvId, ins.usuarioId)) res.pendentesValidacao++; else res.semPresenca++;
        return;
      }
      if (certificadoDe(atvId, ins.usuarioId)) { res.jaExistiam++; return; }
      emitir(ins.usuarioId);
      if (ins.status === 'confirmada') ins.status = 'concluida';
    });

    /* Participação EaD: quem acompanhou pela transmissão não ocupa vaga na sala e pode
       não ter inscrição — o certificado sai da própria participação, desde que validada. */
    state().presencas.filter(p => p.atividadeId === atvId && p.metodo === 'ead' && !tratados[p.usuarioId]).forEach(p => {
      if (!p.validada) { res.pendentesValidacao++; return; }
      if (certificadoDe(atvId, p.usuarioId)) { res.jaExistiam++; return; }
      emitir(p.usuarioId);
      res.emitidosEad++;
    });
    save();
    if (res.emitidos) log(res.emitidos + ' certificado(s) emitido(s) para "' + atv.titulo + '"');
    return res;
  }

  /* Nome/RA para certificados de usuários e de convidados sem login no sistema. */
  function nomeCertificado(c) {
    if (!c) return '—';
    if (c.nome) return c.nome;
    const u = usuario(c.usuarioId);
    return u ? u.nome : '—';
  }
  function raCertificado(c) {
    if (!c) return '';
    if (c.ra) return c.ra;
    const u = usuario(c.usuarioId);
    return u ? (u.ra || '') : '';
  }

  /* Palestrantes são citados no campo livre "convidados" da atividade. Mantemos o
     nome digitado para o documento e a chave normalizada só para evitar duplicidade. */
  function convidadosDaAtividade(atv) {
    return String((atv && atv.convidados) || '')
      .replace(/\([^)]*\)/g, ' ')
      .split(/[;,\/|]|\be\b/i)
      .map(p => p.replace(/\s+/g, ' ').trim())
      .filter(p => p.length >= 4)
      // Descarta textos que descrevem um grupo, não uma pessoa (ex.: "Bancas: Itaú").
      .filter(p => !/^(bancas?|programa|convidados?|equipe|painel|mesa|presença)\b/i.test(p))
      .filter(p => p.replace(/^(dra?|prof[a]?|eng|sr[a]?|me|msc|phd)\.?\s+/i, '').trim().split(/\s+/).length >= 2);
  }

  function emitirCertificadosPalestrantes(atvId) {
    const atv = atividade(atvId);
    const res = { emitidos: 0, jaExistiam: 0, erro: null };
    if (!atv) return res;
    if (!atv.cargaHoraria || Number(atv.cargaHoraria) <= 0) {
      res.erro = 'Defina a carga horária da atividade antes de emitir os certificados.';
      return res;
    }
    convidadosDaAtividade(atv).forEach(nome => {
      const chave = textoChave(nome);
      const existe = state().certificados.some(c => c.tipo === 'palestrante' &&
        c.atividadeId === atvId && !c.revogado && textoChave(c.nome || '') === chave);
      if (existe) { res.jaExistiam++; return; }
      state().certificados.push({
        id: uid('C'), codigo: codigoCertificado(), atividadeId: atvId,
        usuarioId: null, tipo: 'palestrante', nome: nome,
        emitidoEm: iso(new Date()), cargaHoraria: atv.cargaHoraria, revogado: false
      });
      res.emitidos++;
    });
    save();
    if (res.emitidos) log(res.emitidos + ' certificado(s) de palestrante emitido(s) para "' + atv.titulo + '"');
    return res;
  }

  /* US17 — emissão automática ao encerrar a atividade. Roda uma vez na abertura
     do sistema; o botão manual continua disponível como exceção. */
  function emitirCertificadosAutomaticos() {
    let total = 0;
    state().atividades.forEach(a => {
      if (['encerrada', 'realizada'].indexOf(situacao(a)) < 0) return;
      total += emitirCertificados(a.id).emitidos;
      total += emitirCertificadosPalestrantes(a.id).emitidos;
    });
    if (total) log(total + ' certificado(s) emitido(s) automaticamente.');
    return total;
  }

  function verificarCertificado(codigo) {
    const cod = (codigo || '').trim().toUpperCase();
    const c = state().certificados.find(x => x.codigo.toUpperCase() === cod);
    if (!c) return { valido: false, msg: 'Código não localizado na base da FCI.' };
    if (c.revogado) return { valido: false, msg: 'Certificado revogado.', certificado: c };
    const pessoa = c.usuarioId ? usuario(c.usuarioId) : { nome: c.nome, ra: c.ra || '' };
    return { valido: true, certificado: c, usuario: pessoa, atividade: atividade(c.atividadeId) };
  }

  Object.assign(DB, {
    emitirCertificados, emitirCertificadosPalestrantes, emitirCertificadosAutomaticos,
    nomeCertificado, raCertificado, verificarCertificado
  });
})(DB);
