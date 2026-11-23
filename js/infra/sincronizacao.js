/* Sincronização das entidades atualmente mantidas no Supabase. */
(function (DB) {
  const tabelas = ['usuario', 'local', 'bloqueio_local', 'evento', 'atividade', 'evento_organizador'];
  const ids = Object.fromEntries(tabelas.slice(0, 5).map(t => [t, { porLegado: new Map(), porBanco: new Map() }]));
  const copia = x => JSON.parse(JSON.stringify(x));
  const legado = r => r.legacy_id || r.id;

  // RLS sem política de UPDATE/DELETE: o upsert de uma linha existente cai no UPDATE.
  function erroBanco(acao, tabela, error) {
    const detalhe = (error && error.message) || 'erro desconhecido';
    const dica = (error && error.code === '42501') || /row-level security/i.test(detalhe)
      ? ' Rode supabase/migrations/20261122_politicas_escrita.sql no SQL Editor do Supabase.' : '';
    return new Error('Falha ao ' + acao + ' ' + tabela + ': ' + detalhe + dica);
  }

  function dataCalendario(valor) {
    if (!valor) return valor;
    const texto = String(valor);
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
    const data = new Date(texto);
    if (Number.isNaN(data.getTime())) return texto.slice(0, 10);
    return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'),
      String(data.getDate()).padStart(2, '0')].join('-');
  }
  function instanteLocal(valor) {
    if (!valor) return valor;
    const texto = String(valor);
    const data = new Date(texto);
    if (Number.isNaN(data.getTime())) throw new Error('Data/hora inválida: ' + texto);
    return data.toISOString();
  }
  function instanteDataCalendario(valor) {
    const data = dataCalendario(valor);
    return data ? instanteLocal(data + 'T00:00') : data;
  }
  function instanteFimCalendario(valor) {
    const data = dataCalendario(valor);
    return data ? instanteLocal(data + 'T23:59:59.999') : data;
  }

  // Referências existentes no banco, mesmo quando o perfil está oculto pela RLS.
  const usuariosReferenciadosNoBanco = new Set();

  function registrarIds(payload) {
    usuariosReferenciadosNoBanco.clear();

    (payload.evento || []).forEach(e => {
      if (e.responsavel_id)
        usuariosReferenciadosNoBanco.add(e.responsavel_id);
    });

    (payload.evento_organizador || []).forEach(eo => {
      if (eo.usuario_id)
        usuariosReferenciadosNoBanco.add(eo.usuario_id);
    });
    ['usuario', 'local', 'bloqueio_local', 'evento', 'atividade'].forEach(t => {
      const mapa = ids[t]; mapa.porLegado.clear(); mapa.porBanco.clear();
      (payload[t] || []).forEach(r => {
        const antigo = legado(r);
        mapa.porLegado.set(antigo, r.id);
        mapa.porBanco.set(r.id, antigo);
      });
    });
  }
  function idBanco(tabela, id) {
    if (id === null || id === undefined || id === '') return null;
    const mapa = ids[tabela];
    const encontrado = mapa && (mapa.porLegado.get(id) || mapa.porLegado.get(String(id)));
    if (encontrado) return encontrado;

    // Preserva somente referências recebidas do próprio Supabase.
    // UUIDs desconhecidos continuam sendo recusados.
    if (tabela === 'usuario' &&
        usuariosReferenciadosNoBanco.has(id)) return id;

    throw new Error('Não foi possível relacionar ' + tabela + ' com o ID ' + id + '.');
  }
  function idLegado(tabela, id) {
    if (id === null || id === undefined) return null;
    const mapa = ids[tabela];
    return mapa && (mapa.porBanco.get(id) || id);
  }

  function mapearSupabaseParaLocal(payload) {
    registrarIds(payload);
    const usuarios = (payload.usuario || []).map(u => ({
      id: legado(u), nome: u.nome, email: u.email, perfil: u.perfil,
      authUserId: u.auth_user_id || null,
      ra: u.identificacao_institucional, cargo: u.cargo || '', unidade: u.unidade || '',
      cracha: u.cracha || '', stricto: !!u.stricto
    }));
    const usuariosPorBanco = new Map((payload.usuario || []).map(u => [u.id, legado(u)]));
    const bloqueiosPorLocal = new Map();
    (payload.bloqueio_local || []).forEach(b => {
      const localId = idLegado('local', b.local_id);
      if (!localId) return;
      if (!bloqueiosPorLocal.has(localId)) bloqueiosPorLocal.set(localId, []);
      bloqueiosPorLocal.get(localId).push({
        id: legado(b), inicio: b.data_inicio, fim: b.data_fim, motivo: b.motivo || ''
      });
    });
    const locais = (payload.local || []).map(l => ({
      id: legado(l), nome: l.nome, tipo: l.tipo || (l.capacidade == null ? 'digital' : 'fisico'),
      capacidade: l.capacidade, recursos: l.recursos || '', ativo: l.ativo !== false,
      predio: l.predio || '', edificio: l.edificio || '', sala: l.sala || '',
      bloqueios: bloqueiosPorLocal.get(legado(l)) || []
    }));
    const organizadoresPorEvento = new Map();
    (payload.evento_organizador || []).forEach(rel => {
      const eventoId = idLegado('evento', rel.evento_id);
      const usuarioId = usuariosPorBanco.get(rel.usuario_id) || idLegado('usuario', rel.usuario_id);
      if (!eventoId || !usuarioId) return;
      if (!organizadoresPorEvento.has(eventoId)) organizadoresPorEvento.set(eventoId, []);
      organizadoresPorEvento.get(eventoId).push(usuarioId);
    });
    const eventos = (payload.evento || []).map(e => {
      const orgs = organizadoresPorEvento.get(legado(e)) || [];
      const responsavel = usuariosPorBanco.get(e.responsavel_id) || idLegado('usuario', e.responsavel_id);
      if (responsavel && !orgs.includes(responsavel)) orgs.unshift(responsavel);
      return {
        id: legado(e), titulo: e.titulo, descricao: e.descricao || '', sigla: e.sigla || '',
        modalidade: e.modalidade, voluntariadoHabilitado: !!e.voluntariado_habilitado,
        dataInicio: dataCalendario(e.data_inicio), dataFim: dataCalendario(e.data_fim), status: e.status,
        organizadorId: responsavel || orgs[0] || null, organizadores: orgs,
        cor: e.cor || '#a8141f', publico: e.publico || ''
      };
    });
    const atividades = (payload.atividade || []).map(a => ({
      id: legado(a), eventoId: idLegado('evento', a.evento_id), localId: idLegado('local', a.local_id),
      titulo: a.titulo, descricao: a.descricao || '', inicio: a.data_inicio, fim: a.data_fim,
      categoria: a.categoria, modalidade: a.modalidade, link: a.link || '', vagas: a.vagas,
      cargaHoraria: a.carga_horaria, filaHabilitada: !!a.fila_habilitada,
      permiteCancelamento: a.permite_cancelamento !== false, status: a.status,
      liberarLinkMin: a.liberar_link_min, convidados: a.convidados || '',
      exigePresencaParaCertificado: a.exige_presenca_para_certificado !== false
    }));
    // inscrições: mapeamento em inscricoes-remoto.js (carregado logo após este arquivo)
    const inscricoes = DB.mapearInscricoesSupabase(payload.inscricao || []);
    return { usuarios, locais, eventos, atividades, inscricoes };
  }

  function linhasUsuario(estado) {
    return (estado.usuarios || []).map(u => ({
      legacy_id: u.id, identificacao_institucional: u.ra || null, nome: u.nome,
      email: u.email, perfil: u.perfil, cargo: u.cargo || null, unidade: u.unidade || null,
      cracha: u.cracha || null, stricto: !!u.stricto
    }));
  }
  function linhasLocal(estado) {
    return (estado.locais || []).map(l => ({
      legacy_id: l.id, nome: l.nome, capacidade: l.capacidade, recursos: l.recursos || '',
      ativo: l.ativo !== false, tipo: l.tipo || (l.capacidade == null ? 'digital' : 'fisico'),
      predio: l.predio || null, edificio: l.edificio || null, sala: l.sala || null
    }));
  }
  function linhasBloqueio(estado) {
    return (estado.locais || []).flatMap(l => (l.bloqueios || []).map(b => ({
      legacy_id: b.id, local_id: idBanco('local', l.id), data_inicio: instanteLocal(b.inicio),
      data_fim: instanteLocal(b.fim), motivo: b.motivo || ''
    })));
  }
  function linhasEvento(estado) {
    return (estado.eventos || []).map(e => ({
      legacy_id: e.id, titulo: e.titulo, descricao: e.descricao || '',
      data_inicio: instanteDataCalendario(e.dataInicio), data_fim: instanteFimCalendario(e.dataFim),
      responsavel_id: idBanco('usuario', e.organizadorId || (e.organizadores || [])[0]),
      sigla: e.sigla || '', modalidade: e.modalidade, status: e.status,
      publico: e.publico || '', cor: e.cor || '#a8141f',
      voluntariado_habilitado: !!e.voluntariadoHabilitado
    }));
  }
  function linhasAtividade(estado) {
    return (estado.atividades || []).map(a => ({
      legacy_id: a.id, evento_id: idBanco('evento', a.eventoId), local_id: idBanco('local', a.localId),
      titulo: a.titulo, descricao: a.descricao || '', data_inicio: instanteLocal(a.inicio), data_fim: instanteLocal(a.fim),
      categoria: a.categoria, modalidade: a.modalidade, link: a.link || '', vagas: a.vagas,
      carga_horaria: a.cargaHoraria, fila_habilitada: !!a.filaHabilitada,
      permite_cancelamento: a.permiteCancelamento !== false, status: a.status,
      liberar_link_min: a.liberarLinkMin, convidados: a.convidados || '',
      exige_presenca_para_certificado: a.exigePresencaParaCertificado !== false
    }));
  }
  function linhasOrganizadores(estado) {
    return (estado.eventos || []).flatMap(e => (e.organizadores || []).map(usuarioId => ({
      evento_id: idBanco('evento', e.id), usuario_id: idBanco('usuario', usuarioId)
    })));
  }
  function mapearEstadoParaSupabase(estado) {
    return {
      usuario: linhasUsuario(estado), local: linhasLocal(estado),
      bloqueio_local: linhasBloqueio(estado), evento: linhasEvento(estado),
      atividade: linhasAtividade(estado), evento_organizador: linhasOrganizadores(estado)
    };
  }

  function mapearTabelaParaSupabase(tabela, estado) {
    return {
      usuario: linhasUsuario, local: linhasLocal, evento: linhasEvento,
      atividade: linhasAtividade, bloqueio_local: linhasBloqueio,
      evento_organizador: linhasOrganizadores
    }[tabela](estado);
  }

  async function buscar(tabela) {
    const { data, error } = await supabaseClient.from(tabela).select('*');
    if (error) throw new Error('Falha ao ler ' + tabela + ': ' + error.message);
    return data || [];
  }
  // 'inscricao' é só lida: quem escreve nela são as funções do banco (inscricoes-remoto.js).
  const tabelasLeitura = tabelas.concat('inscricao');
  async function buscarTudo() {
    const valores = await Promise.all(tabelasLeitura.map(buscar));
    return Object.fromEntries(tabelasLeitura.map((t, i) => [t, valores[i]]));
  }
  // A base normalizada detecta edições locais. As linhas do servidor protegem
  // cada escrita contra alterações concorrentes e só avançam após confirmação.
  let baseRemota = null;
  let linhasRemotas = null;
  let ativa = false;
  let donoPendencias = null;
  const exclusoes = new Map();
  const gravaveis = ['local', 'evento', 'atividade', 'bloqueio_local'];
  const chave = r => r.legacy_id || r.id;
  const chavePar = r => r.evento_id + '|' + r.usuario_id;

  function solicitarExclusao(tabela, id) {
    if (!exclusoes.has(tabela)) exclusoes.set(tabela, new Set());
    exclusoes.get(tabela).add(id);
  }

  function recorteDoEstado() {
    const s = DB.state();
    return copia({ locais: s.locais || [], eventos: s.eventos || [], atividades: s.atividades || [] });
  }

  async function gravarTabela(tabela, estado) {
    for (const atual of mapearTabelaParaSupabase(tabela, estado)) {
      const k = atual.legacy_id;
      const anterior = baseRemota[tabela].get(k);
      const remoto = linhasRemotas[tabela].get(k);
      const campos = Object.entries(atual).filter(([campo, valor]) =>
        campo !== 'legacy_id' && valor !== undefined && (!anterior || valor !== anterior[campo]));
      if (anterior && !campos.length) continue;
      const dados = Object.fromEntries(campos);
      if (!anterior) dados.legacy_id = k;
      const gravado = await DB.escritasSupabase.gravar(tabela, dados, remoto);
      ids[tabela].porLegado.set(k, gravado.id);
      ids[tabela].porBanco.set(gravado.id, k);
      linhasRemotas[tabela].set(k, gravado);
      baseRemota[tabela].set(k, atual);
    }
  }

  async function excluirTabela(tabela, estado) {
    const pendentes = exclusoes.get(tabela);
    if (!pendentes?.size) return;
    const atuais = new Set(mapearTabelaParaSupabase(tabela, estado).map(chave));
    for (const k of pendentes) {
      const anterior = linhasRemotas[tabela].get(k);
      if (!atuais.has(k) && anterior) {
        await DB.escritasSupabase.excluir(tabela, anterior);
        ids[tabela].porLegado.delete(k);
        ids[tabela].porBanco.delete(anterior.id);
        linhasRemotas[tabela].delete(k);
        baseRemota[tabela].delete(k);
      }
      pendentes.delete(k);
    }
  }

  async function sincronizarRelacoes(estado) {
    const tabela = 'evento_organizador';
    const atuais = new Map(linhasOrganizadores(estado).map(r => [chavePar(r), r]));
    const anterior = baseRemota[tabela];
    const remoto = linhasRemotas[tabela];
    const eventos = new Set(estado.eventos.map(e => idBanco('evento', e.id)));
    for (const [k, linha] of anterior) {
      if (atuais.has(k) || (!eventos.has(linha.evento_id) &&
          !exclusoes.get('evento')?.has(idLegado('evento', linha.evento_id)))) continue;
      if (remoto.has(k)) await DB.escritasSupabase.excluir(tabela, remoto.get(k));
      remoto.delete(k);
      anterior.delete(k);
    }
    for (const [k, linha] of atuais) {
      if (anterior.has(k)) continue;
      remoto.set(k, await DB.escritasSupabase.gravar(tabela, linha));
      anterior.set(k, linha);
    }
  }

  async function persistirEstadoSupabase() {
    if (!ativa) return { confirmado: false };
    const { data, error } = await supabaseClient.auth.getUser();
    const authId = data?.user?.id;
    const ator = authId && (DB.state().usuarios || []).find(u => u.authUserId === authId);
    if (error || !ator || !['professor', 'organizador'].includes(ator.perfil) ||
        (donoPendencias && donoPendencias !== authId)) return { confirmado: false };

    const estado = recorteDoEstado();
    donoPendencias = authId;
    for (const tabela of gravaveis) await gravarTabela(tabela, estado);
    await sincronizarRelacoes(estado);
    for (const tabela of ['atividade', 'bloqueio_local', 'evento', 'local']) {
      await excluirTabela(tabela, estado);
    }
    await DB.persistirReconfirmacoes?.();
    donoPendencias = null;
    return { confirmado: true };
  }

  async function sincronizarSupabase({ descartarPendencias = false } = {}) {
    const estado = DB.state();
    if (donoPendencias && !descartarPendencias) {
      const { data, error } = await supabaseClient.auth.getUser();
      if (error) throw new Error('Não foi possível validar a sessão para atualizar os dados.');
      if (donoPendencias === data?.user?.id) return { ok: true, entidades: estado, pendenciasPreservadas: true };
    }
    const remoto = await buscarTudo();
    const mapeado = mapearSupabaseParaLocal(remoto);
    const relacoes = 'evento_organizador';
    linhasRemotas = Object.fromEntries(gravaveis.map(t => [t, new Map(remoto[t].map(r => [chave(r), r]))]));
    linhasRemotas[relacoes] = new Map(remoto[relacoes].map(r => [chavePar(r), r]));
    baseRemota = Object.fromEntries(gravaveis.map(t => [t,
      new Map(mapearTabelaParaSupabase(t, mapeado).map(r => [chave(r), r]))]));
    baseRemota[relacoes] = new Map(linhasOrganizadores(mapeado).map(r => [chavePar(r), r]));
    exclusoes.clear();
    donoPendencias = null;
    Object.assign(estado, mapeado);
    ativa = true;
    if (DB.marcarEstadoLegadoMigrado) DB.marcarEstadoLegadoMigrado();
    if (DB.saveLocal) DB.saveLocal();
    return { ok: true, entidades: mapeado };
  }

  DB.agendarGravacaoSupabase = persistirEstadoSupabase;
  Object.assign(DB, { sincronizarSupabase, mapearSupabaseParaLocal, mapearEstadoParaSupabase,
    solicitarExclusaoSupabase: solicitarExclusao, idBanco,
    idLegadoDoBanco: (tabela, uuid) => ids[tabela] && ids[tabela].porBanco.get(uuid) });
})(DB);
