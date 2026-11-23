/* Sincronização das entidades atualmente mantidas no Supabase. */
(function (DB) {
  const tabelas = ['usuario', 'local', 'bloqueio_local', 'evento', 'atividade', 'evento_organizador'];
  const ids = Object.fromEntries(tabelas.slice(0, 5).map(t => [t, { porLegado: new Map(), porBanco: new Map() }]));
  let baseRemota = null;
  let ativa = false;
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

  function registrarIds(payload) {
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
    if (!encontrado) throw new Error('Não foi possível relacionar ' + tabela + ' com o ID ' + id + '.');
    return encontrado;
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

  function canon(rows) {
    return (rows || []).map(r => Object.assign({}, r));
  }
  function chave(r) { return r.legacy_id || r.id; }
  function assinatura(tabela, r) {
    const padroesNulos = {
      ativo: true, stricto: false, voluntariado_habilitado: false,
      fila_habilitada: false, permite_cancelamento: true,
      exige_presenca_para_certificado: true
    };
    return JSON.stringify(Object.keys(r).filter(k => k !== 'id' && k !== 'legacy_id').sort().reduce((a, k) => {
      a[k] = tabela === 'evento' && (k === 'data_inicio' || k === 'data_fim')
        ? dataCalendario(r[k])
        : r[k] === null && Object.prototype.hasOwnProperty.call(padroesNulos, k) ? padroesNulos[k] : r[k];
      return a;
    }, {}));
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
  async function gravarLinhas(tabela, linhas) {
    if (!linhas.length) return;
    for (const linha of linhas) {
      const mapa = ids[tabela];
      const bancoId = mapa && mapa.porLegado.get(linha.legacy_id);
      const existente = (baseRemota[tabela] || []).find(r => r.id === bancoId);
      // Pessoas com legacy_id são gerenciadas no Supabase: o app não sobrescreve o cadastro.
      if (existente && existente.legacy_id && tabela === 'usuario') continue;
      if (existente && !existente.legacy_id) {
        const atualizacao = Object.assign({}, linha);
        delete atualizacao.legacy_id;
        const { error } = await supabaseClient.from(tabela).update(atualizacao).eq('id', existente.id);
        if (error) throw erroBanco('gravar', tabela, error);
        continue;
      }
      const { data, error } = await supabaseClient.from(tabela)
        .upsert([linha], { onConflict: 'legacy_id' }).select('id,legacy_id');
      if (error) throw erroBanco('gravar', tabela, error);
      (data || []).forEach(r => {
        const antigo = legado(r);
        if (mapa) { mapa.porLegado.set(antigo, r.id); mapa.porBanco.set(r.id, antigo); }
      });
    }
  }
  async function deletarAusentes(tabela, antigas, atuais) {
    const chaves = new Set(atuais.map(chave));
    for (const r of antigas) {
      const k = chave(r);
      if (chaves.has(k)) continue;
      // Pessoas com legacy_id são gerenciadas no Supabase: o app não as exclui.
      if (tabela === 'usuario' && r.legacy_id) continue;
      const coluna = r.legacy_id ? 'legacy_id' : 'id';
      const valor = r.legacy_id || r.id;
      if (valor === null || valor === undefined || valor === '')
        throw new Error('Não foi possível excluir de ' + tabela + ': registro sem legacy_id e sem id do Supabase.');
      const { error } = await supabaseClient.from(tabela).delete().eq(coluna, valor);
      if (error) throw erroBanco('excluir de', tabela, error);
      ids[tabela].porLegado.delete(k); ids[tabela].porBanco.delete(r.id);
    }
  }
  async function sincronizarRelacoes(antigas, atuais) {
    const chavePar = r => r.evento_id + '|' + r.usuario_id;
    const atuaisSet = new Set(atuais.map(chavePar)), antigasSet = new Set(antigas.map(chavePar));
    for (const r of antigas) if (!atuaisSet.has(chavePar(r))) {
      const { error } = await supabaseClient.from('evento_organizador').delete()
        .eq('evento_id', r.evento_id).eq('usuario_id', r.usuario_id);
      if (error) throw erroBanco('atualizar', 'evento_organizador', error);
    }
    const novos = atuais.filter(r => !antigasSet.has(chavePar(r)));
    if (novos.length) {
      const { error } = await supabaseClient.from('evento_organizador').insert(novos);
      if (error) throw erroBanco('atualizar', 'evento_organizador', error);
    }
  }
  /* BASE DE COMPARAÇÃO (baseRemota): o que ESTE cliente carregou + gravou.
     Nunca é relida do banco, senão registros de outras pessoas seriam excluídos
     ou sobrescritos pela cópia antiga deste cliente. Só sai daqui o que este
     cliente removeu e só entra o que ele alterou. */
  function recorteDoEstado() {
    // Cópia: a interface continua editando o estado enquanto as requisições
    // estão em andamento; o que foi gravado precisa ser exatamente o que
    // será registrado como "já salvo".
    const s = DB.state();
    return copia({
      usuarios: s.usuarios || [], locais: s.locais || [],
      eventos: s.eventos || [], atividades: s.atividades || []
    });
  }

  function construirBase(estado, anterior, organizadores) {
    const base = {};
    ['usuario', 'local', 'evento', 'atividade', 'bloqueio_local'].forEach(tabela => {
      const antigas = new Map((anterior[tabela] || []).map(r => [chave(r), r]));
      base[tabela] = mapearTabelaParaSupabase(tabela, estado).map(linha => {
        const anteriorLinha = antigas.get(linha.legacy_id);
        return Object.assign({}, linha, {
          id: ids[tabela].porLegado.get(linha.legacy_id),
          // linhas antigas do banco podem ter legacy_id nulo: preserva isso
          legacy_id: anteriorLinha ? anteriorLinha.legacy_id : linha.legacy_id
        });
      });
    });
    base.evento_organizador = copia(organizadores || []);
    return base;
  }

  async function persistirEstadoSupabase() {
    if (!ativa || !baseRemota) return;
    const estado = recorteDoEstado();
    const antigas = baseRemota;
    const precisa = (tabela, linhas) => {
      const old = new Map(canon(antigas[tabela]).map(r => [chave(r), assinatura(tabela, r)]));
      return canon(linhas).filter(r => old.get(chave(r)) !== assinatura(tabela, r));
    };

    // Grava primeiro os registros referenciados para já conhecer os UUIDs dos pais.
    for (const tabela of ['usuario', 'local', 'evento']) {
      const linhas = mapearTabelaParaSupabase(tabela, estado);
      await gravarLinhas(tabela, precisa(tabela, linhas));
    }

    // Só agora os IDs novos de evento/local/usuário estão disponíveis para FKs.
    const linhasAtividades = mapearTabelaParaSupabase('atividade', estado);
    const linhasBloqueios = mapearTabelaParaSupabase('bloqueio_local', estado);
    const linhasOrganizadores = mapearTabelaParaSupabase('evento_organizador', estado);
    await deletarAusentes('atividade', antigas.atividade || [], linhasAtividades);
    await deletarAusentes('bloqueio_local', antigas.bloqueio_local || [], linhasBloqueios);
    await sincronizarRelacoes(antigas.evento_organizador || [], linhasOrganizadores);
    for (const tabela of ['evento', 'local', 'usuario']) {
      const linhas = mapearTabelaParaSupabase(tabela, estado);
      await deletarAusentes(tabela, antigas[tabela] || [], linhas);
    }
    await gravarLinhas('atividade', precisa('atividade', linhasAtividades));
    await gravarLinhas('bloqueio_local', precisa('bloqueio_local', linhasBloqueios));

    // Tudo gravado: a nova base é o instantâneo gravado (e não o banco inteiro).
    baseRemota = construirBase(estado, antigas, linhasOrganizadores);
  }

  async function sincronizarSupabase() {
    const estado = DB.state();
    const remoto = await buscarTudo();
    registrarIds(remoto);
    const mapeado = mapearSupabaseParaLocal(remoto);
    Object.assign(estado, mapeado);
    baseRemota = construirBase(copia(mapeado), remoto, remoto.evento_organizador);
    ativa = true;
    if (DB.marcarEstadoLegadoMigrado) DB.marcarEstadoLegadoMigrado();
    DB.save();
    return { ok: true, entidades: mapeado };
  }

  DB.agendarGravacaoSupabase = persistirEstadoSupabase;
  Object.assign(DB, { sincronizarSupabase, mapearSupabaseParaLocal, mapearEstadoParaSupabase,
    idBanco, idLegadoDoBanco: (tabela, uuid) => ids[tabela] && ids[tabela].porBanco.get(uuid) });
})(DB);