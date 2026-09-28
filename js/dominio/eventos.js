/* ============================================================
   eventos.js — US04–US06/US25 — eventos, atividades, cancelamentos, equipe e liberação de link.
   ============================================================ */
(function (DB) {
  const { agora, atividade, atividadesDoEvento, evento, fmtData, fmtHora, inscricoesDaAtividade, iso, local, log, notificar, notificarInscritos, promoverFila, save, state, uid, usuario } = DB;

  /* ============================================================
     US25 — Liberação do link da atividade digital
     Regra padrão: X minutos antes do início (definido pelo organizador).
     O organizador também pode liberar manualmente antes da hora.
     ============================================================ */
  function linkLiberado(atv) {
    if (!atv || atv.modalidade === 'presencial' || !atv.link) return { liberado: false, motivo: 'sem-link' };
    if (atv.linkLiberadoManualmente) return { liberado: true, motivo: 'manual' };
    const min = atv.liberarLinkMin === null || atv.liberarLinkMin === undefined ? 60 : Number(atv.liberarLinkMin);
    const abre = new Date(atv.inicio); abre.setMinutes(abre.getMinutes() - min);
    return { liberado: agora() >= abre, abre, minutos: min, motivo: 'regra' };
  }
  function liberarLinkAgora(atvId) {
    const a = atividade(atvId); if (!a) return 0;
    a.linkLiberadoManualmente = true; save();
    const n = notificarInscritos(atvId, { tipo: 'comunicado', prioridade: 'alta',
      titulo: 'Link de acesso liberado',
      texto: 'O link de "' + a.titulo + '" já está disponível na página da atividade.',
      rota: '#/atividade/' + atvId });
    log('Link liberado manualmente em "' + a.titulo + '"');
    return n;
  }

  /* ---------- equipe do evento (US22) ---------- */
  function organizadoresDoEvento(evId) {
    const ev = evento(evId);
    return ((ev && ev.organizadores) || []).map(id => usuario(id)).filter(Boolean);
  }
  function definirOrganizadores(evId, ids) {
    const ev = evento(evId); if (!ev) return;
    const antes = ev.organizadores || [];
    ev.organizadores = ids.slice(); save();
    ids.filter(id => antes.indexOf(id) < 0).forEach(id =>
      notificar(id, { tipo: 'comunicado', titulo: 'Você entrou na equipe de um evento',
        texto: 'Você foi incluído(a) como organizador(a) de "' + ev.titulo + '".',
        rota: '#/admin/eventos' }));
  }
  function salvarEvento(dados) {
    const s = state();
    if (dados.id) { const e = evento(dados.id); Object.assign(e, dados); save(); log('Evento atualizado: ' + e.titulo); return e; }
    const e = Object.assign({ status: 'publicado', cor: '#a8141f' }, dados, { id: uid('E') });
    s.eventos.push(e); save(); log('Evento criado: ' + e.titulo); return e;
  }
  /**
   * Salva a atividade e reage às alterações que afetam quem já está inscrito:
   *  - mudança de data/horário/local  → avisa todos e pede reconfirmação (RN17)
   *  - aumento de vagas               → promove automaticamente quem está na fila
   */
  function salvarAtividade(dados) {
    const s = state();

    if (!dados.id) {
      const nova = Object.assign({ status: 'aberta', convidados: '', exigePresencaParaCertificado: true }, dados, { id: uid('A') });
      s.atividades.push(nova); save(); log('Atividade criada: ' + nova.titulo);
      return { atividade: nova, mudancas: [], notificados: 0, promovidos: [] };
    }

    const a = atividade(dados.id);
    const antes = { inicio: a.inicio, fim: a.fim, localId: a.localId, modalidade: a.modalidade, vagas: a.vagas, link: a.link };
    Object.assign(a, dados); save();
    log('Atividade atualizada: ' + a.titulo);

    /* o que mudou para quem já estava inscrito */
    const mudancas = [];
    if (antes.inicio !== a.inicio || antes.fim !== a.fim)
      mudancas.push('data e horário (agora ' + fmtData(a.inicio) + ', ' + fmtHora(a.inicio) + '–' + fmtHora(a.fim) + ')');
    if (antes.localId !== a.localId)
      mudancas.push('local (agora ' + (local(a.localId) ? local(a.localId).nome : 'a definir') + ')');
    if (antes.modalidade !== a.modalidade)
      mudancas.push('modalidade (agora ' + a.modalidade + ')');
    if (antes.link !== a.link && a.modalidade !== 'presencial')
      mudancas.push('link de acesso');

    let notificados = 0;
    if (mudancas.length) {
      /* RN17 — alteração que afeta a participação exige reconfirmação do aluno */
      const exigeReconfirmar = antes.inicio !== a.inicio || antes.fim !== a.fim || antes.localId !== a.localId;
      state().inscricoes.filter(i => i.atividadeId === a.id && (i.status === 'confirmada' || i.status === 'espera'))
        .forEach(i => { if (exigeReconfirmar) { i.reconfirmacaoPendente = true; i.remarcadaEm = iso(agora()); } });
      notificados = notificarInscritos(a.id, {
        tipo: 'remarcacao', prioridade: 'alta',
        titulo: exigeReconfirmar ? 'Atividade remarcada — confirme se você ainda vai' : 'Informações da atividade foram atualizadas',
        texto: '"' + a.titulo + '" teve alteração de ' + mudancas.join(' e ') + '.' +
               (exigeReconfirmar ? ' Confirme se você ainda pode participar; se não puder, cancele para liberar a vaga.' : ''),
        rota: '#/atividade/' + a.id
      }, true);
      save();
    }

    /* aumento de vagas libera a fila de espera */
    const promovidos = [];
    if (antes.vagas !== a.vagas && (a.vagas === null || (antes.vagas !== null && a.vagas > antes.vagas))) {
      let prox;
      while ((prox = promoverFila(a.id))) promovidos.push(prox);
    }
    return { atividade: a, mudancas, notificados, promovidos };
  }

  /** Cancela a atividade, cancela as inscrições e avisa todo mundo (inclusive a fila). */
  function cancelarAtividade(atvId, motivo) {
    const a = atividade(atvId);
    if (!a) return 0;
    // US06 — um evento/atividade já realizado não pode ser cancelado
    if (a.status === 'realizada') return { erro: 'Esta atividade já foi marcada como realizada e não pode ser cancelada.' };
    const notificados = notificarInscritos(atvId, {
      tipo: 'cancelamento', prioridade: 'alta',
      titulo: 'Atividade cancelada',
      texto: '"' + a.titulo + '", prevista para ' + fmtData(a.inicio) + ' às ' + fmtHora(a.inicio) +
             ', foi cancelada pela organização.' + (motivo ? ' Motivo: ' + motivo : '') +
             ' Sua inscrição foi cancelada automaticamente.',
      rota: '#/catalogo'
    }, true);
    a.status = 'cancelada';
    a.motivoCancelamento = motivo || '';
    a.canceladaEm = iso(agora());
    inscricoesDaAtividade(atvId).forEach(i => {
      if (i.status !== 'cancelada') { i.status = 'cancelada'; i.canceladaEm = iso(agora()); i.posicao = null; }
    });
    save(); log('Atividade "' + a.titulo + '" cancelada' + (motivo ? ' — ' + motivo : ''));
    return notificados;
  }

  /** Cancela o evento inteiro: todas as atividades ainda não realizadas. */
  function cancelarEvento(evId, motivo) {
    const ev = evento(evId);
    let notificados = 0, atvs = 0;
    atividadesDoEvento(evId).forEach(a => {
      if (a.status === 'cancelada' || a.status === 'realizada') return;
      notificados += cancelarAtividade(a.id, motivo);
      atvs++;
    });
    ev.status = 'cancelado'; ev.motivoCancelamento = motivo || ''; save();
    log('Evento "' + ev.titulo + '" cancelado — ' + atvs + ' atividade(s)');
    return { atividades: atvs, notificados };
  }

  function mudarStatusAtividade(atvId, status, motivo) {
    if (status === 'cancelada') return cancelarAtividade(atvId, motivo);
    const a = atividade(atvId); a.status = status;
    save(); log('Atividade "' + a.titulo + '" marcada como ' + status);
    return 0;
  }

  Object.assign(DB, {
    linkLiberado, liberarLinkAgora, organizadoresDoEvento, definirOrganizadores,
    salvarEvento, salvarAtividade, cancelarAtividade, cancelarEvento,
    mudarStatusAtividade
  });
})(DB);
