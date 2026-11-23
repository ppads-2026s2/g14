/* ============================================================
   evidencias-remoto.js — materiais dos eventos no Supabase.
   Arquivos no Storage (bucket privado "evidencias"); metadados na tabela
   public.evidencia. Nada disso passa pelo localStorage.
   Carregar DEPOIS de sincronizacao.js (usa DB.idBanco / DB.idLegadoDoBanco).
   ============================================================ */
(function (DB) {
  const BUCKET = 'evidencias';
  const TTL_CACHE = 60 * 1000;          // recarrega a lista depois de 60 s
  const VALIDADE_URL = 60 * 60;         // URLs assinadas valem 1 h

  let lista = [];
  let carregadoEm = 0;
  let chaveCarregada = null;
  let emAndamento = null;
  const miniaturas = new Map();         // id do material -> URL assinada (imagens)

  const armazenamento = () => supabaseClient.storage.from(BUCKET);
  const chaveUsuario = u => (u && u.id) || 'anon';

  function uuidUsuario(u) {
    if (!u) return null;
    try { return DB.idBanco('usuario', u.id); } catch (e) { return null; }
  }
  function novoUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  /* Nome seguro para a chave do Storage: sem acentos, espaços ou símbolos. */
  function nomeSeguro(nome) {
    const ext = DB.extensaoArquivo(nome);
    const base = String(nome).replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'arquivo';
    return base + (ext ? '.' + ext : '');
  }
  function semExtensao(nome) { return String(nome).replace(/\.[^.]+$/, ''); }

  function mapear(r) {
    return {
      id: r.id,
      eventoId: DB.idLegadoDoBanco('evento', r.evento_id) || r.evento_id,
      atividadeId: r.atividade_id ? (DB.idLegadoDoBanco('atividade', r.atividade_id) || r.atividade_id) : null,
      nome: r.nome, nomeOriginal: r.nome_original, tipo: r.tipo, tamanho: Number(r.tamanho) || 0,
      storagePath: r.storage_path, publicado: !!r.publicado, descricao: r.descricao || '',
      autorId: r.autor_id ? (DB.idLegadoDoBanco('usuario', r.autor_id) || r.autor_id) : null,
      criadaEm: r.criado_em, publicadoEm: r.publicado_em
    };
  }

  /* ---------- leitura ---------- */
  function materiaisDesatualizados(usuario) {
    return chaveCarregada !== chaveUsuario(usuario) || Date.now() - carregadoEm > TTL_CACHE;
  }
  function materiaisCarregados(usuario) { return chaveCarregada === chaveUsuario(usuario) && carregadoEm > 0; }

  async function carregarMateriais(usuario, opcoes) {
    if (emAndamento && !(opcoes && opcoes.forcar)) return emAndamento;
    emAndamento = (async () => {
      const { data, error } = await supabaseClient.rpc('listar_evidencias', { p_usuario: uuidUsuario(usuario) });
      if (error) throw new Error('Falha ao ler os materiais: ' + error.message);
      const novos = (data || []).map(mapear);

      // miniaturas: um lote só de URLs assinadas para as imagens visíveis
      const imagens = novos.filter(m => DB.grupoChave(m.tipo) === 'imagem' && !miniaturas.has(m.id));
      if (imagens.length) {
        const { data: urls } = await armazenamento().createSignedUrls(imagens.map(m => m.storagePath), VALIDADE_URL);
        (urls || []).forEach((u, i) => { if (u && u.signedUrl) miniaturas.set(imagens[i].id, u.signedUrl); });
      }
      lista = novos; carregadoEm = Date.now(); chaveCarregada = chaveUsuario(usuario);
      return lista;
    })();
    try { return await emAndamento; } finally { emAndamento = null; }
  }

  const todosMateriais = () => lista.slice();
  const materiaisDoEvento = (eventoId, soPublicados) =>
    lista.filter(m => m.eventoId === eventoId && (!soPublicados || m.publicado));
  const materiaisDaAtividade = (atividadeId, soPublicados) =>
    lista.filter(m => m.atividadeId === atividadeId && (!soPublicados || m.publicado));
  const materialPorId = id => lista.find(m => m.id === id) || null;
  const miniaturaMaterial = id => miniaturas.get(id) || null;

  /* ---------- URL de abrir / baixar (gerada na hora do clique) ---------- */
  async function urlMaterial(id, opcoes) {
    const m = materialPorId(id);
    if (!m) throw new Error('Material não encontrado.');
    const baixar = opcoes && opcoes.baixar;
    const { data, error } = await armazenamento().createSignedUrl(
      m.storagePath, VALIDADE_URL, baixar ? { download: m.nomeOriginal } : undefined);
    if (error || !data) throw new Error('Não foi possível gerar o link do arquivo' +
      (error ? ': ' + error.message : '.') + (!m.publicado ? ' Materiais em rascunho só ficam disponíveis após a publicação.' : ''));
    return data.signedUrl;
  }

  /* ---------- envio ---------- */
  /* o = { eventoId, atividadeId, titulo, descricao, publicado, arquivos: File[], aoProgresso(i, n, nome) }
     Retorna { enviados: [...], falhas: [{ arquivo, msg }] }. Cada arquivo é independente:
     um que falha não derruba os demais. */
  async function enviarMateriais(usuario, o) {
    const val = DB.validarEnvio(usuario, o);
    if (!val.ok) return { enviados: [], falhas: (o.arquivos || []).map(a => ({ arquivo: a, msg: val.msg })) };

    const autor = uuidUsuario(usuario);
    const evBanco = DB.idBanco('evento', o.eventoId);
    const atBanco = o.atividadeId ? DB.idBanco('atividade', o.atividadeId) : null;
    const publicar = !!o.publicado && DB.podePublicarMaterial(usuario);
    const res = { enviados: [], falhas: [] };
    const n = o.arquivos.length;

    for (let i = 0; i < n; i++) {
      const f = o.arquivos[i];
      if (o.aoProgresso) o.aoProgresso(i + 1, n, f.name);
      const v = DB.validarArquivo(f);
      if (!v.ok) { res.falhas.push({ arquivo: f, msg: v.msg }); continue; }

      const caminho = 'eventos/' + evBanco + '/' + novoUuid() + '-' + nomeSeguro(f.name);
      const up = await armazenamento().upload(caminho, f, { contentType: v.info.mime, upsert: false, cacheControl: '3600' });
      if (up.error) { res.falhas.push({ arquivo: f, msg: '"' + f.name + '": ' + up.error.message }); continue; }

      const nome = n === 1 && o.titulo ? o.titulo : semExtensao(f.name);
      const r = await supabaseClient.rpc('registrar_evidencia', {
        p_usuario: autor, p_evento: evBanco, p_atividade: atBanco, p_nome: nome, p_nome_original: f.name,
        p_tipo: v.info.mime, p_tamanho: f.size, p_storage_path: caminho,
        p_descricao: o.descricao || null, p_publicado: publicar
      });
      if (r.error || !r.data || !r.data.ok) {
        await armazenamento().remove([caminho]);   // desfaz o upload: não deixa arquivo sem registro
        res.falhas.push({ arquivo: f, msg: '"' + f.name + '": ' + ((r.error && r.error.message) || (r.data && r.data.msg) || 'falha ao registrar.') });
        continue;
      }
      res.enviados.push({ id: r.data.id, nome: nome, publicado: !!r.data.publicado });
    }
    if (res.enviados.length) {
      DB.log('Material enviado: ' + res.enviados.map(e => e.nome).join(', '));
      await carregarMateriais(usuario, { forcar: true });
    }
    return res;
  }

  /* ---------- publicar / ocultar / remover ---------- */
  async function alterarPublicacaoMaterial(usuario, id, publicado) {
    const { data, error } = await supabaseClient.rpc('alterar_publicacao_evidencia',
      { p_usuario: uuidUsuario(usuario), p_id: id, p_publicado: !!publicado });
    if (error) throw new Error(error.message);
    if (!data || !data.ok) throw new Error((data && data.msg) || 'Não foi possível alterar a publicação.');
    DB.log((publicado ? 'Material publicado: ' : 'Material ocultado: ') + ((materialPorId(id) || {}).nome || id));
    miniaturas.delete(id);
    await carregarMateriais(usuario, { forcar: true });
  }

  /* Remove o registro (exige administrador, conferido no banco) e depois o arquivo. */
  async function removerMaterial(usuario, id) {
    const nome = (materialPorId(id) || {}).nome || id;
    const { data, error } = await supabaseClient.rpc('remover_evidencia', { p_usuario: uuidUsuario(usuario), p_id: id });
    if (error) throw new Error(error.message);
    if (!data || !data.ok) throw new Error((data && data.msg) || 'Não foi possível remover o material.');
    const rm = await armazenamento().remove([data.storage_path]);
    miniaturas.delete(id);
    DB.log('Material removido: ' + nome);
    await carregarMateriais(usuario, { forcar: true });
    return { arquivoRemovido: !rm.error };
  }

  Object.assign(DB, {
    carregarMateriais, materiaisDesatualizados, materiaisCarregados,
    todosMateriais, materiaisDoEvento, materiaisDaAtividade, materialPorId, miniaturaMaterial,
    urlMaterial, enviarMateriais, alterarPublicacaoMaterial, removerMaterial
  });
})(DB);
