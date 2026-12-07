/* ============================================================
   consultas.js — Consultas somente-leitura sobre o estado (busca por id, listagens, vagas e situação).
   ============================================================ */
(function (DB) {
  const { agora, state } = DB;

  /* ============================================================
     Consultas
     ============================================================ */
  const usuario = id => (state().usuarios || []).find(u => u.id === id);
  const local   = id => state().locais.find(l => l.id === id);
  const evento  = id => state().eventos.find(e => e.id === id);
  const atividade = id => state().atividades.find(a => a.id === id);
  const certificado = id => state().certificados.find(c => c.id === id);

  const atividadesDoEvento = evId =>
    state().atividades.filter(a => a.eventoId === evId).sort((a, b) => a.inicio < b.inicio ? -1 : 1);

  const inscricoesDaAtividade = (atvId, status) =>
    state().inscricoes.filter(i => i.atividadeId === atvId && (!status || i.status === status));

  const inscricoesDoUsuario = uId =>
    state().inscricoes.filter(i => i.usuarioId === uId)
      .sort((a, b) => (atividade(a.atividadeId)?.inicio || '') < (atividade(b.atividadeId)?.inicio || '') ? 1 : -1);

  /* Uma linha por atividade, para a área do aluno: quem cancelou e voltou a se inscrever
     vê só a inscrição vigente. A cancelada só aparece se for a única (a mais recente). */
  function inscricoesPorAtividadeDoUsuario(uId) {
    const ativa = i => i.status !== 'cancelada';
    const recente = i => i.canceladaEm || i.criadaEm || '';
    const porAtividade = new Map();
    inscricoesDoUsuario(uId).forEach(i => {
      const atual = porAtividade.get(i.atividadeId);
      if (!atual || (ativa(i) && !ativa(atual)) ||
          (ativa(i) === ativa(atual) && recente(i) > recente(atual))) porAtividade.set(i.atividadeId, i);
    });
    return inscricoesDoUsuario(uId).filter(i => porAtividade.get(i.atividadeId) === i);
  }

  /* Gestão da atividade: um participante aparece uma vez (a inscrição vigente; a cancelada antiga
     só se for a única). */
  function inscricoesVigentesDaAtividade(atvId) {
    const ativa = i => i.status !== 'cancelada';
    const recente = i => i.canceladaEm || i.criadaEm || '';
    const porUsuario = new Map();
    inscricoesDaAtividade(atvId).forEach(i => {
      const atual = porUsuario.get(i.usuarioId);
      if (!atual || (ativa(i) && !ativa(atual)) ||
          (ativa(i) === ativa(atual) && recente(i) > recente(atual))) porUsuario.set(i.usuarioId, i);
    });
    return inscricoesDaAtividade(atvId).filter(i => porUsuario.get(i.usuarioId) === i);
  }

  const confirmadas = atvId =>
    state().inscricoes.filter(i => i.atividadeId === atvId && (i.status === 'confirmada' || i.status === 'concluida')).length;

  const naFila = atvId =>
    state().inscricoes.filter(i => i.atividadeId === atvId && i.status === 'espera')
      .sort((a, b) => (a.posicao || 0) - (b.posicao || 0));

  const presencasDaAtividade = atvId => state().presencas.filter(p => p.atividadeId === atvId);
  const temPresenca = (atvId, uId) => state().presencas.some(p => p.atividadeId === atvId && p.usuarioId === uId);
  const certificadosDoUsuario = uId => state().certificados.filter(c => c.usuarioId === uId && !c.revogado);
  const certificadoDe = (atvId, uId) => state().certificados.find(c => c.atividadeId === atvId && c.usuarioId === uId && !c.revogado);
  const inscricaoAtiva = (atvId, uId) =>
    state().inscricoes.find(i => i.atividadeId === atvId && i.usuarioId === uId &&
      (i.status === 'confirmada' || i.status === 'espera' || i.status === 'concluida'));

  /* vagas restantes — null = ilimitado (RN11) */
  function vagasRestantes(atv) {
    if (atv.vagas === null || atv.vagas === undefined) return null;
    return Math.max(0, atv.vagas - confirmadas(atv.id));
  }

  /* estado efetivo: aberta / lotada / encerrada / realizada / cancelada */
  function situacao(atv) {
    if (atv.status === 'cancelada') return 'cancelada';
    if (atv.status === 'realizada') return 'realizada';
    if (atv.status === 'rascunho') return 'rascunho';
    if (atv.status === 'encerrada') return 'encerrada';
    if (new Date(atv.fim) < agora()) return 'encerrada';
    const v = vagasRestantes(atv);
    if (v !== null && v <= 0) return 'lotada';
    return 'aberta';
  }
  const presencasPendentes = atvId =>
    state().presencas.filter(p => p.atividadeId === atvId && !p.validada);
  const temPresencaValidada = (atvId, uId) =>
    state().presencas.some(p => p.atividadeId === atvId && p.usuarioId === uId && p.validada);
  const presencaDe = (atvId, uId) =>
    state().presencas.find(p => p.atividadeId === atvId && p.usuarioId === uId);

  /** Eventos em ordem de data: mais recentes primeiro, ou (crescente = true) os mais próximos primeiro.
      Devolve uma cópia; a ordem guardada no estado não muda. */
  function eventosPorData(lista, crescente) {
    const quando = e => { const t = new Date(e.dataInicio || e.dataFim || 0).getTime(); return Number.isNaN(t) ? 0 : t; };
    const sentido = crescente ? 1 : -1;
    return (lista || state().eventos).slice().sort((a, b) =>
      (quando(a) - quando(b)) * sentido || String(a.titulo || '').localeCompare(String(b.titulo || '')));
  }

  Object.assign(DB, {
    eventosPorData,
    usuario, local, evento, atividade, certificado, atividadesDoEvento,
    inscricoesDaAtividade, inscricoesDoUsuario, inscricoesPorAtividadeDoUsuario, inscricoesVigentesDaAtividade, confirmadas, naFila,
    presencasDaAtividade, temPresenca, certificadosDoUsuario, certificadoDe,
    inscricaoAtiva, vagasRestantes, situacao, presencasPendentes, temPresencaValidada,
    presencaDe
  });
})(DB);
