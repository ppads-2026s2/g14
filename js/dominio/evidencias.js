/* ============================================================
   evidencias.js — US23 — materiais dos eventos (fotos, slides, PDFs, vídeos).
   Regras de domínio: tipos e tamanhos aceitos, permissões e formatação.
   O envio/armazenamento (Supabase) fica em infra/evidencias-remoto.js.
   As funções salvarEvidencia/removerEvidencia abaixo são do protótipo antigo
   (fotos em localStorage) e continuam só para os registros legados.
   ============================================================ */
(function (DB) {
  const { iso, log, save, state, uid } = DB;

  const MB = 1024 * 1024;
  const LIMITE_ABSOLUTO = 50 * MB;   // teto do plano gratuito do Supabase e do bucket

  const GRUPOS = {
    imagem:    { nome: 'Imagem',    ic: '🖼️' },
    pdf:       { nome: 'PDF',       ic: '📕' },
    slides:    { nome: 'Slides',    ic: '📊' },
    documento: { nome: 'Documento', ic: '📄' },
    planilha:  { nome: 'Planilha',  ic: '📈' },
    video:     { nome: 'Vídeo',     ic: '🎞️' }
  };

  /* Extensões aceitas. Ajuste aqui os formatos e limites por tipo
     (mantenha a migration — lista de MIME e 10 MB p/ imagem — em sincronia). */
  const EXTENSOES = {
    jpg:  { mime: 'image/jpeg', grupo: 'imagem', max: 10 * MB },
    jpeg: { mime: 'image/jpeg', grupo: 'imagem', max: 10 * MB },
    png:  { mime: 'image/png',  grupo: 'imagem', max: 10 * MB },
    webp: { mime: 'image/webp', grupo: 'imagem', max: 10 * MB },
    gif:  { mime: 'image/gif',  grupo: 'imagem', max: 10 * MB },
    pdf:  { mime: 'application/pdf', grupo: 'pdf', max: LIMITE_ABSOLUTO },
    ppt:  { mime: 'application/vnd.ms-powerpoint', grupo: 'slides', max: LIMITE_ABSOLUTO },
    pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', grupo: 'slides', max: LIMITE_ABSOLUTO },
    doc:  { mime: 'application/msword', grupo: 'documento', max: LIMITE_ABSOLUTO },
    docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', grupo: 'documento', max: LIMITE_ABSOLUTO },
    xls:  { mime: 'application/vnd.ms-excel', grupo: 'planilha', max: LIMITE_ABSOLUTO },
    xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', grupo: 'planilha', max: LIMITE_ABSOLUTO },
    mp4:  { mime: 'video/mp4',  grupo: 'video', max: LIMITE_ABSOLUTO },
    webm: { mime: 'video/webm', grupo: 'video', max: LIMITE_ABSOLUTO }
  };
  const GRUPO_POR_MIME = Object.keys(EXTENSOES).reduce((m, k) => { m[EXTENSOES[k].mime] = EXTENSOES[k].grupo; return m; }, {});

  /* ---------- arquivos ---------- */
  function extensao(nome) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(nome || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function fmtTamanho(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < MB) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1024 * MB) return (n / MB).toFixed(1).replace('.', ',') + ' MB';
    return (n / (1024 * MB)).toFixed(1).replace('.', ',') + ' GB';
  }
  function formatosAceitos() {
    return Object.keys(EXTENSOES).filter(e => e !== 'jpeg').map(e => e.toUpperCase()).join(', ');
  }
  function acceptMaterial() {
    return Object.keys(EXTENSOES).map(e => '.' + e).join(',');
  }
  function grupoDoTipo(mime) { return GRUPOS[GRUPO_POR_MIME[mime]] || { nome: 'Arquivo', ic: '📎' }; }
  function grupoChave(mime) { return GRUPO_POR_MIME[mime] || null; }

  /* A validação usa a extensão (o navegador às vezes deixa file.type vazio para .pptx). */
  function validarArquivo(file) {
    const nome = file && file.name ? file.name : 'arquivo';
    const info = EXTENSOES[extensao(nome)];
    if (!info)
      return { ok: false, msg: '"' + nome + '" não é um formato aceito. Use: ' + formatosAceitos() + '.' };
    if (!file.size)
      return { ok: false, msg: '"' + nome + '" está vazio.' };
    if (file.size > info.max)
      return { ok: false, msg: '"' + nome + '" tem ' + fmtTamanho(file.size) + ' e passa do limite de ' +
        fmtTamanho(info.max) + ' para ' + GRUPOS[info.grupo].nome.toLowerCase() + '.' };
    return { ok: true, info: info };
  }

  /* ---------- permissões ---------- */
  // 'professor' é o perfil administrativo no app (ver 20260929_align_user_profiles.sql).
  function ehAdminMaterial(u) { return !!u && u.perfil === 'professor'; }
  function ehOrganizadorMaterial(u) { return !!u && u.perfil === 'organizador'; }
  function podeEnviarMaterial(u, eventoId) {
    if (ehAdminMaterial(u)) return true;
    if (!ehOrganizadorMaterial(u)) return false;
    const ev = eventoId ? DB.evento(eventoId) : null;
    if (!eventoId) return true;   // ainda sem evento escolhido: decide na seleção
    return !!ev && (ev.organizadorId === u.id || (ev.organizadores || []).includes(u.id));
  }
  function podePublicarMaterial(u) { return ehAdminMaterial(u); }       // publicar, ocultar e remover
  function eventosParaEnvio(u) {
    return state().eventos.filter(ev => podeEnviarMaterial(u, ev.id));
  }

  /* Validação do formulário de envio (a associação ao evento é obrigatória). */
  function validarEnvio(u, o) {
    if (!podeEnviarMaterial(u, null)) return { ok: false, msg: 'Seu perfil não permite enviar materiais.' };
    if (!o.eventoId) return { ok: false, msg: 'Selecione o evento do material.' };
    if (!podeEnviarMaterial(u, o.eventoId)) return { ok: false, msg: 'Você só pode enviar materiais para eventos que organiza.' };
    if (o.atividadeId) {
      const a = DB.atividade(o.atividadeId);
      if (!a || a.eventoId !== o.eventoId) return { ok: false, msg: 'A atividade não pertence ao evento selecionado.' };
    }
    if (!o.arquivos || !o.arquivos.length) return { ok: false, msg: 'Selecione ao menos um arquivo.' };
    return { ok: true };
  }

  /* ---------- registros legados (protótipo antigo, localStorage) ---------- */
  function salvarEvidencia(dados) {
    const e = Object.assign({ id: uid('EV'), criadaEm: iso(new Date()) }, dados);
    state().evidencias.push(e); save(); log('Evidência anexada: ' + e.nome); return e;
  }
  function removerEvidencia(id) {
    state().evidencias = state().evidencias.filter(e => e.id !== id); save();
  }

  /* Leitura de materiais: quem responde de verdade é infra/evidencias-remoto.js, que
     substitui estas funções ao carregar. Até lá (e nos testes, que não carregam a
     integração) as telas veem "nada carregado" em vez de quebrar. */
  const semMateriais = {
    materiaisCarregados: () => false, materiaisDesatualizados: () => false,
    todosMateriais: () => [], materiaisDoEvento: () => [], materiaisDaAtividade: () => [],
    materialPorId: () => null
  };

  Object.assign(DB, semMateriais, {
    salvarEvidencia, removerEvidencia,
    EXTENSOES_MATERIAL: EXTENSOES, LIMITE_MATERIAL: LIMITE_ABSOLUTO,
    extensaoArquivo: extensao, fmtTamanho, formatosAceitos, acceptMaterial,
    grupoDoTipo, grupoChave, validarArquivo,
    ehAdminMaterial, podeEnviarMaterial, podePublicarMaterial, eventosParaEnvio, validarEnvio
  });
})(DB);
