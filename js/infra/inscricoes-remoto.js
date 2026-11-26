/* ============================================================
   inscricoes-remoto.js — Inscrições no Supabase (RN03–RN06).

   A decisão (vaga, fila, duplicidade, promoção) é tomada no BANCO, dentro de uma
   transação que trava a atividade — ver supabase/migrations/20261025_inscricoes.sql.
   Aqui o front-end só chama as funções (supabase.rpc), recarrega a fila da atividade
   e dispara os avisos locais.

   As versões síncronas de DB.inscrever / DB.cancelar (dominio/inscricoes.js) continuam
   existindo para os testes de regra, que rodam sem banco; a interface usa as versões
   *Remoto abaixo.
   ============================================================ */
(function (DB) {
  const { atividade, fmtData, fmtHora, log, notificar, state } = DB;

  /* Linha de public.inscricao -> inscrição do estado local.
     id = legacy_id (se houver) ou o UUID; bancoId é sempre o UUID, usado nas chamadas rpc. */
  function mapearInscricao(r) {
    const atividadeId = DB.idLegadoDoBanco('atividade', r.atividade_id);
    const usuarioId = DB.idLegadoDoBanco('usuario', r.usuario_id);
    if (!atividadeId || !usuarioId) return null;   // referência que o app não conhece
    const quando = v => v ? DB.iso(new Date(v)) : null;
    return {
      id: r.legacy_id || r.id, bancoId: r.id, atividadeId, usuarioId, status: r.status,
      criadaEm: quando(r.criada_em), posicao: r.posicao == null ? null : r.posicao,
      codigoCheckin: r.codigo_checkin, canceladaEm: quando(r.cancelada_em),
      promovidaEm: quando(r.promovida_em),
      reconfirmacaoPendente: !!r.reconfirmacao_pendente,
      reconfirmadaEm: quando(r.reconfirmada_em), remarcadaEm: quando(r.remarcada_em)
    };
  }
  const mapearInscricoes = linhas => linhas.map(mapearInscricao).filter(Boolean);

  async function chamar(funcao, args) {
    const { data, error } = await supabaseClient.rpc(funcao, args);
    if (error) return { ok: false, msg: 'Não foi possível concluir a operação: ' + error.message };
    return data || { ok: false, msg: 'Resposta vazia do servidor.' };
  }

  /** Relê do banco as inscrições de uma atividade (posições da fila mudam a cada operação). */
  async function recarregarAtividade(atvId) {
    const { data, error } = await supabaseClient.from('inscricao').select('*')
      .eq('atividade_id', DB.idBanco('atividade', atvId));
    if (error) throw new Error('Falha ao ler inscricao: ' + error.message);
    const s = state();
    s.inscricoes = s.inscricoes.filter(i => i.atividadeId !== atvId)
      .concat(mapearInscricoes(data || []));
  }

  /** Relê todas as inscrições (ex.: depois de restaurar os dados de demonstração). */
  async function recarregarInscricoes() {
    const { data, error } = await supabaseClient.from('inscricao').select('*');
    if (error) throw new Error('Falha ao ler inscricao: ' + error.message);
    state().inscricoes = mapearInscricoes(data || []);
    baseReconfirmacao = pendentesLocais();
    DB.save();
  }

  const porBancoId = id => state().inscricoes.find(i => i.bancoId === id) || null;
  const porId = id => state().inscricoes.find(i => i.id === id) || null;

  /* Quem está operando: o usuário da sessão. O banco confere o perfil dele de novo
     (p_ator) — a checagem local abaixo só antecipa a mensagem. */
  const atorAtual = () => state().sessaoId || null;
  const atorBanco = () => atorAtual() ? DB.idBanco('usuario', atorAtual()) : null;

  async function inscreverRemoto(atvId, uId) {
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Atividade não encontrada.' };
    const proibido = DB.autorizarInscricao('inscrever', atorAtual(), uId);
    if (proibido) return proibido;
    const r = await chamar('inscrever', {
      p_atividade: DB.idBanco('atividade', atvId),
      p_usuario: DB.idBanco('usuario', uId),
      p_agora: DB.agora().toISOString(),     // o protótipo permite simular a data
      p_ator: atorBanco()
    });
    await recarregarAtividade(atvId).catch(() => {});
    if (!r.ok) return r;

    const ins = porBancoId(r.inscricao_id);
    if (r.tipo === 'confirmada') {
      log('Inscrição confirmada em "' + atv.titulo + '"', uId);
      notificar(uId, { tipo: 'inscricao', titulo: 'Inscrição confirmada',
        texto: 'Sua inscrição em "' + atv.titulo + '" está confirmada para ' +
               fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
        rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    } else {
      log('Entrou na fila de espera (posição ' + r.posicao + ') de "' + atv.titulo + '"', uId);
      notificar(uId, { tipo: 'fila', prioridade: 'alta', titulo: 'Você entrou na fila de espera',
        texto: '"' + atv.titulo + '" está com todas as vagas preenchidas. Você é o ' + r.posicao +
               'º da fila e será promovido automaticamente se alguém cancelar.',
        rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    }
    return { ok: true, tipo: r.tipo, inscricao: ins, posicao: r.posicao, msg: r.msg };
  }

  async function cancelarRemoto(insId, porQuem) {
    const ins = porId(insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const atv = atividade(ins.atividadeId);
    const proibido = DB.autorizarInscricao('cancelar', atorAtual(), ins.usuarioId);
    if (proibido) return proibido;
    // presença ainda é local (não há tabela no banco): a checagem fica aqui
    if (DB.temPresenca(ins.atividadeId, ins.usuarioId))
      return { ok: false, msg: 'Não é possível cancelar: já existe presença registrada.' };

    const r = await chamar('cancelar_inscricao', {
      p_inscricao: ins.bancoId, p_origem: porQuem === 'participante' ? 'participante' : 'admin',
      p_ator: atorBanco()
    });
    await recarregarAtividade(ins.atividadeId).catch(() => {});
    if (!r.ok) return r;

    log('Inscrição cancelada em "' + atv.titulo + '"', ins.usuarioId);
    notificar(ins.usuarioId, { tipo: 'cancelamento', titulo: 'Inscrição cancelada',
      texto: 'Sua inscrição em "' + atv.titulo + '" foi cancelada e a vaga foi liberada.',
      rota: '#/minhas', atividadeId: atv.id });

    const promovido = r.promovido_id ? porBancoId(r.promovido_id) : null;
    if (promovido) avisarPromocao(promovido, atv);
    return { ok: true, msg: r.msg, promovido };
  }

  async function promoverRemoto(insId) {
    const ins = porId(insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const proibido = DB.autorizarInscricao('promover', atorAtual(), ins.usuarioId);
    if (proibido) return proibido;
    const r = await chamar('promover_inscricao', { p_inscricao: ins.bancoId, p_ator: atorBanco() });
    await recarregarAtividade(ins.atividadeId).catch(() => {});
    if (!r.ok) return r;
    const promovido = porBancoId(ins.bancoId);
    if (promovido) avisarPromocao(promovido, atividade(ins.atividadeId));
    return { ok: true, msg: r.msg, inscricao: promovido };
  }

  /* Aumento de vagas: dominio/eventos.js promove a fila na memória e já avisa as pessoas.
     Aqui a mesma promoção é levada ao banco — sem isso ela valia só até recarregar a página.
     Chamar depois de a atividade (com as novas vagas) ter sido gravada. */
  async function confirmarPromocoesRemotas(inscricoes) {
    const falhas = [];
    const atividades = new Set();
    for (const ins of inscricoes || []) {
      if (!ins || !ins.bancoId) continue;
      atividades.add(ins.atividadeId);
      const r = await chamar('promover_inscricao', { p_inscricao: ins.bancoId, p_ator: atorBanco() });
      if (!r.ok) falhas.push(r.msg);
    }
    for (const atvId of atividades) await recarregarAtividade(atvId).catch(() => {});
    return { ok: !falhas.length, falhas };
  }

  function avisarPromocao(ins, atv) {
    log('Promovido da fila de espera para confirmado em "' + atv.titulo + '"', ins.usuarioId);
    notificar(ins.usuarioId, { tipo: 'promocao', prioridade: 'alta',
      titulo: 'Abriu vaga — sua inscrição foi confirmada!',
      texto: 'Alguém cancelou e você saiu da fila de espera de "' + atv.titulo + '". Sua vaga está garantida para ' +
             fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
      rota: '#/atividade/' + atv.id, atividadeId: atv.id });
  }

  async function reconfirmarRemoto(insId) {
    const ins = porId(insId);
    if (!ins) return false;
    if (DB.autorizarInscricao('reconfirmar', atorAtual(), ins.usuarioId)) return false;
    const r = await chamar('reconfirmar_inscricao', { p_inscricao: ins.bancoId, p_ator: atorBanco() });
    await recarregarAtividade(ins.atividadeId).catch(() => {});
    if (r.ok) log('Participação reconfirmada em "' + atividade(ins.atividadeId).titulo + '"', ins.usuarioId);
    return !!r.ok;
  }

  /* ------------------------------------------------------------------
     Remarcação de atividade: dominio/eventos.js marca reconfirmacaoPendente localmente
     (código síncrono). Aqui esse marcador é levado ao banco junto com a gravação
     das demais entidades.
     ------------------------------------------------------------------ */
    const pendentesLocais = () => {
    const inscricoes = state()?.inscricoes;

    if (!Array.isArray(inscricoes)) {
      console.warn(
        'Lista local de inscrições indisponível para reconfirmação.'
      );
      return new Set();
    }

    return new Set(
      inscricoes
        .filter(i => i && i.bancoId && i.reconfirmacaoPendente)
        .map(i => i.bancoId)
    );
  };
  let baseReconfirmacao = new Set();

  async function persistirReconfirmacoes() {
    const novos = [...pendentesLocais()].filter(id => !baseReconfirmacao.has(id));
    for (const id of novos) {
      const { data, error } = await supabaseClient.rpc('marcar_reconfirmacao', { p_inscricoes: [id], p_ator: atorBanco() });
      if (error) throw new Error('Falha ao registrar reconfirmação: ' + error.message);
      if (data !== 1) throw new Error('O Supabase não confirmou a reconfirmação da inscrição.');
      baseReconfirmacao.add(id);
    }
  }

  DB.persistirReconfirmacoes = persistirReconfirmacoes;

  const sincronizarOriginal = DB.sincronizarSupabase;
  DB.sincronizarSupabase = async function (opcoes) {
    const r = await sincronizarOriginal(opcoes);
    if (!r.pendenciasPreservadas) baseReconfirmacao = pendentesLocais();
    return r;
  };

  Object.assign(DB, {
    mapearInscricoesSupabase: mapearInscricoes,
    inscreverRemoto, cancelarRemoto, promoverRemoto, reconfirmarRemoto, confirmarPromocoesRemotas,
    recarregarInscricoes, recarregarAtividade
  });
})(DB);
