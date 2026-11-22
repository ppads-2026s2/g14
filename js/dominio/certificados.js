/* ============================================================
   certificados.js — RN09/RN10 — emissão e conferência de certificados.
   ============================================================ */
(function (DB) {
  const { atividade, certificadoDe, codigoCertificado, inscricoesDaAtividade, iso, log, notificar, save, state, temPresenca, temPresencaValidada, uid, usuario } = DB;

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

  function verificarCertificado(codigo) {
    const cod = (codigo || '').trim().toUpperCase();
    const c = state().certificados.find(x => x.codigo.toUpperCase() === cod);
    if (!c) return { valido: false, msg: 'Código não localizado na base da FCI.' };
    if (c.revogado) return { valido: false, msg: 'Certificado revogado.', certificado: c };
    return { valido: true, certificado: c, usuario: usuario(c.usuarioId), atividade: atividade(c.atividadeId) };
  }

  Object.assign(DB, {
    emitirCertificados, verificarCertificado
  });
})(DB);
