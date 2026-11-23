/* ============================================================
   ui.js — Componentes e utilitários de interface
   ============================================================ */

const UI = (function () {

  /* ---------- escape / template ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  const $  = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- toasts ---------- */
  function toast(msg, tipo, sub) {
    let box = $('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
    const ic = { ok: '✓', danger: '✕', warn: '!', info: 'i' }[tipo || 'info'];
    const t = document.createElement('div');
    t.className = 'toast ' + (tipo || '');
    t.innerHTML = '<span class="ic">' + ic + '</span><span>' + esc(msg) +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>';
    box.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .25s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 260); }, 4200);
  }

  async function persistirSupabase() {
    try {
      await DB.aguardarPersistencia();
      return true;
    } catch (e) {
      toast('Não foi possível salvar no Supabase.', 'danger', e && e.message ? e.message : 'Confira a conexão e as permissões das tabelas.');
      return false;
    }
  }

  /* ---------- modal ---------- */
  let modalEl = null;
  function modal({ titulo, sub, corpo, acoes, largura, aoAbrir }) {
    fecharModal();
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML =
      '<div class="modal ' + (largura || '') + '">' +
        '<div class="modal-head"><div><h2>' + esc(titulo) + '</h2>' +
          (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div>' +
          '<button class="x" data-fechar>&times;</button></div>' +
        '<div class="modal-body">' + corpo + '</div>' +
        (acoes ? '<div class="modal-foot">' + acoes + '</div>' : '') +
      '</div>';
    document.body.appendChild(ov);
    modalEl = ov;
    ov.addEventListener('click', e => { if (e.target === ov || e.target.hasAttribute('data-fechar')) fecharModal(); });
    document.addEventListener('keydown', escFechar);
    if (aoAbrir) aoAbrir(ov);
    const f = ov.querySelector('input,select,textarea'); if (f) setTimeout(() => f.focus(), 40);
    return ov;
  }
  function escFechar(e) { if (e.key === 'Escape') fecharModal(); }
  function fecharModal() {
    if (modalEl) { modalEl.remove(); modalEl = null; document.removeEventListener('keydown', escFechar); }
  }
  function confirmar(titulo, texto, onSim, rotuloSim, perigo) {
    modal({
      titulo, largura: 'narrow',
      corpo: '<p style="font-size:13.5px;color:var(--ink-2);line-height:1.6">' + texto + '</p>',
      acoes: '<button class="btn" data-fechar>Voltar</button>' +
             '<button class="btn ' + (perigo ? 'btn-primary' : 'btn-dark') + '" id="mSim">' + esc(rotuloSim || 'Confirmar') + '</button>',
      aoAbrir: ov => ov.querySelector('#mSim').onclick = () => { fecharModal(); onSim(); }
    });
  }

  /* ---------- QR simulado ---------- */
  /* Protótipo: gera uma matriz determinística a partir do texto (não é um QR
     decodificável por leitores reais — a validação no sistema é feita pelo código). */
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function qrSvg(texto, tamanho, cor) {
    const N = 25, px = 4, quiet = 2, total = (N + quiet * 2) * px;
    let seed = hash(texto || 'x');
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const grid = Array.from({ length: N }, () => Array(N).fill(0));
    const finder = (r, c) => {
      for (let i = -1; i <= 7; i++) for (let j = -1; j <= 7; j++) {
        const y = r + i, x = c + j; if (y < 0 || x < 0 || y >= N || x >= N) continue;
        const borda = (i === 0 || i === 6 || j === 0 || j === 6);
        const miolo = (i >= 2 && i <= 4 && j >= 2 && j <= 4);
        grid[y][x] = (i >= 0 && i <= 6 && j >= 0 && j <= 6 && (borda || miolo)) ? 1 : 0;
        if (i < 0 || j < 0 || i > 6 || j > 6) grid[y][x] = 0;
      }
    };
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) grid[r][c] = rnd() > 0.5 ? 1 : 0;
    // zonas reservadas dos localizadores
    const limpar = (r, c) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const y = r + i, x = c + j; if (y < N && x < N && y >= 0 && x >= 0) grid[y][x] = 0; } };
    limpar(0, 0); limpar(0, N - 8); limpar(N - 8, 0);
    finder(0, 0); finder(0, N - 7); finder(N - 7, 0);
    // padrão de alinhamento
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const b = (i === 0 || i === 4 || j === 0 || j === 4) || (i === 2 && j === 2);
      grid[N - 9 + i][N - 9 + j] = b ? 1 : 0;
    }
    // linhas de temporização
    for (let i = 8; i < N - 8; i++) { grid[6][i] = i % 2 ? 0 : 1; grid[i][6] = i % 2 ? 0 : 1; }

    let rects = '';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c])
      rects += '<rect x="' + ((c + quiet) * px) + '" y="' + ((r + quiet) * px) + '" width="' + px + '" height="' + px + '"/>';
    return '<svg class="qr" viewBox="0 0 ' + total + ' ' + total + '" width="' + (tamanho || 168) + '" height="' + (tamanho || 168) +
      '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Código ' + esc(texto) + '">' +
      '<rect width="' + total + '" height="' + total + '" fill="#fff"/>' +
      '<g fill="' + (cor || '#15171c') + '">' + rects + '</g></svg>';
  }

  /* ---------- badges de estado ---------- */
  const SIT = {
    aberta:    { cls: 'ok',      txt: 'Inscrições abertas' },
    lotada:    { cls: 'warn',    txt: 'Lotada' },
    encerrada: { cls: '',        txt: 'Encerrada' },
    realizada: { cls: 'info',    txt: 'Realizada' },
    cancelada: { cls: 'danger',  txt: 'Cancelada' },
    rascunho:  { cls: '',        txt: 'Rascunho' }
  };
  const INS = {
    confirmada: { cls: 'ok',     txt: 'Confirmada' },
    espera:     { cls: 'warn',   txt: 'Em espera' },
    cancelada:  { cls: 'danger', txt: 'Cancelada' },
    concluida:  { cls: 'info',   txt: 'Concluída' }
  };
  function badgeSituacao(s) { const d = SIT[s] || SIT.aberta; return '<span class="badge ' + d.cls + '"><i class="dot"></i>' + d.txt + '</span>'; }
  function badgeInscricao(s) { const d = INS[s] || INS.confirmada; return '<span class="badge ' + d.cls + '"><i class="dot"></i>' + d.txt + '</span>'; }

  const CATEGORIAS = {
    palestra:  { ic: '🎤', nome: 'Palestra' },
    workshop:  { ic: '🛠️', nome: 'Workshop' },
    oficina:   { ic: '✏️', nome: 'Oficina' },
    hackathon: { ic: '⚡', nome: 'Hackathon' },
    curso:     { ic: '📚', nome: 'Curso' },
    seminario: { ic: '🎓', nome: 'Seminário' }
  };
  const MODALIDADES = {
    presencial: { ic: '📍', nome: 'Presencial' },
    digital:    { ic: '💻', nome: 'Digital' },
    hibrido:    { ic: '🔗', nome: 'Híbrido' }
  };
  const cat = c => CATEGORIAS[c] || { ic: '•', nome: c };
  const mod = m => MODALIDADES[m] || { ic: '•', nome: m };

  /* ---------- barra de vagas ---------- */
  function barraVagas(atv) {
    const conf = DB.confirmadas(atv.id);
    if (atv.vagas === null || atv.vagas === undefined)
      return '<div class="txt-sub">' + conf + ' inscritos · <b>sem limite de vagas</b></div>';
    const pct = Math.min(100, Math.round(conf / atv.vagas * 100));
    const cls = pct >= 100 ? 'full' : (pct >= 75 ? 'mid' : '');
    const rest = Math.max(0, atv.vagas - conf);
    return '<div class="txt-sub">' + conf + '/' + atv.vagas + ' vagas · ' +
      (rest ? '<b>' + rest + ' disponíveis</b>' : '<b>lotada</b>') + '</div>' +
      '<div class="vagas-bar ' + cls + '"><i style="width:' + pct + '%"></i></div>';
  }

  function iniciais(nome) {
    const p = (nome || '?').trim().split(/\s+/);
    return ((p[0] || '')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  }

  function vazio(icone, titulo, texto) {
    return '<div class="empty"><div class="ic">' + icone + '</div><div class="t">' + esc(titulo) + '</div>' +
      (texto ? '<div>' + esc(texto) + '</div>' : '') + '</div>';
  }

  /* O terceiro parâmetro (código da regra) é aceito por compatibilidade,
     mas não é exibido: a mensagem em português já explica o que aconteceu. */
  function alerta(tipo, texto) {
    const ic = { info: 'i', ok: '✓', warn: '!', danger: '✕' }[tipo] || 'i';
    return '<div class="alert ' + tipo + '"><span class="ic">' + ic + '</span><div>' + texto + '</div></div>';
  }

  function local(atv) {
    if (atv.modalidade === 'digital') return 'Online' + (atv.link ? '' : '');
    const l = DB.local(atv.localId);
    if (!l) return '—';
    return l.nome + ' · ' + l.predio;
  }

  /* ---------- seletores reutilizáveis ---------- */
  function optLocais(sel, incluirDigital) {
    return DB.state().locais.filter(l => l.ativo && (incluirDigital || l.tipo === 'fisico'))
      .map(l => '<option value="' + l.id + '"' + (sel === l.id ? ' selected' : '') + '>' + esc(l.nome) +
        (l.capacidade ? ' (' + l.capacidade + ' lugares)' : ' (digital)') + '</option>').join('');
  }
  function optEventos(sel) {
    return DB.state().eventos.map(e => '<option value="' + e.id + '"' + (sel === e.id ? ' selected' : '') + '>' + esc(e.titulo) + '</option>').join('');
  }
  function optAtividades(sel, filtro) {
    return DB.state().atividades.filter(a => !filtro || filtro(a))
      .sort((a, b) => a.inicio < b.inicio ? -1 : 1)
      .map(a => '<option value="' + a.id + '"' + (sel === a.id ? ' selected' : '') + '>' +
        DB.fmtDataCurta(a.inicio) + ' — ' + esc(a.titulo) + '</option>').join('');
  }
  /** filtro: nome de perfil, lista de perfis, função de teste — ou nada (todos). */
  function optUsuarios(sel, filtro) {
    const passa = typeof filtro === 'function' ? filtro
      : Array.isArray(filtro) ? (u => filtro.indexOf(u.perfil) >= 0)
      : filtro ? (u => u.perfil === filtro) : (u => DB.perfilValido(u));
    return DB.state().usuarios.filter(passa)
      .map(u => '<option value="' + u.id + '"' + (sel === u.id ? ' selected' : '') + '>' + esc(u.nome) +
        (u.ra ? ' — RA ' + u.ra : (u.cargo ? ' — ' + u.cargo : '')) + '</option>').join('');
  }

  /* ---------- datas locais para campos HTML de data e hora ---------- */
  function paraInputData(valor) {
    if (!valor) return '';
    const texto = String(valor);
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
    const data = new Date(texto);
    if (Number.isNaN(data.getTime())) return texto.slice(0, 10);
    return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0')].join('-');
  }
  function dataCalendario(valor, curta) {
    const data = paraInputData(valor);
    if (!data) return '';
    const meioDiaLocal = data + 'T12:00:00';
    return curta ? DB.fmtDataCurta(meioDiaLocal) : DB.fmtData(meioDiaLocal);
  }
  function paraInput(iso) {
    if (!iso) return '';
    const data = new Date(iso);
    if (Number.isNaN(data.getTime())) return String(iso).slice(0, 16);
    return paraInputData(data.toISOString()) + 'T' + String(data.getHours()).padStart(2, '0') + ':' + String(data.getMinutes()).padStart(2, '0');
  }
  function deInputDataHora(valor) {
    if (!valor) return '';
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? '' : data.toISOString();
  }

  /* ---------- PDF do certificado ----------
     Usa o jsPDF carregado por CDN no index.html. Devolve o nome do arquivo gerado;
     devolve null quando a biblioteca não está disponível para a view cair na impressão. */
  function baixarPdfCertificado(id) {
    const c = DB.certificado(id);
    const Pdf = window.jspdf && window.jspdf.jsPDF;
    if (!c || !Pdf) return null;
    const a = DB.atividade(c.atividadeId);
    const pessoa = c.usuarioId ? DB.usuario(c.usuarioId) : { nome: c.nome, ra: c.ra || '' };
    if (!a || !pessoa) return null;

    const doc = new Pdf({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const H = (doc.internal.pageSize.getHeight && doc.internal.pageSize.getHeight()) || 210;
    const limpo = s => String(s === null || s === undefined ? '' : s)
      .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ' ').replace(/[ \t]+/g, ' ').trim();
    const texto = (s, x, y, size, align, bold) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      const val = Array.isArray(s) ? s.map(limpo) : limpo(s);
      doc.text(val, x, y, { align: align || 'left', lineHeightFactor: 1.4 });
    };
    const ePalestrante = c.tipo === 'palestrante';
    const ev = DB.evento(a.eventoId);
    const local = a.modalidade === 'digital' ? 'Online'
      : (DB.local(a.localId) ? DB.local(a.localId).nome : 'local a definir');
    const corpo = (pessoa.ra ? 'RA ' + pessoa.ra + ', ' : '') +
      (ePalestrante ? 'palestrou na atividade ' : 'participou da atividade ') + '"' + a.titulo + '"' +
      (ev ? ', integrante do evento "' + ev.titulo + '"' : '') +
      ', realizada em ' + DB.fmtData(a.inicio) + ', na modalidade ' + mod(a.modalidade).nome.toLowerCase() +
      ' (' + local + '), com carga horária de ' + c.cargaHoraria + ' hora(s).';

    doc.setDrawColor(168, 20, 31);
    doc.setLineWidth(0.8);
    doc.rect(10, 10, W - 20, H - 20);
    doc.setDrawColor(215, 200, 200);
    doc.setLineWidth(0.3);
    doc.rect(13, 13, W - 26, H - 26);

    texto('UNIVERSIDADE PRESBITERIANA MACKENZIE', W / 2, 28, 12, 'center', true);
    texto('FACULDADE DE COMPUTAÇÃO E INFORMÁTICA', W / 2, 35, 9.5, 'center', true);
    doc.setDrawColor(168, 20, 31);
    doc.setLineWidth(0.5);
    doc.line(W / 2 - 40, 40, W / 2 + 40, 40);

    texto(ePalestrante ? 'Certificado de Palestrante' : 'Certificado de Participação', W / 2, 53, 18, 'center', true);
    texto('Certificamos que', W / 2, 67, 11, 'center');
    texto(pessoa.nome, W / 2, 79, 16, 'center', true);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    const linhas = doc.splitTextToSize(limpo(corpo), W - 60);
    texto(linhas, W / 2, 94, 11, 'center');

    doc.setDrawColor(120, 120, 120);
    doc.setLineWidth(0.4);
    doc.line(35, 145, 110, 145);
    doc.line(W - 110, 145, W - 35, 145);
    texto('Profa. Daniela Ferreira', 72.5, 151, 10, 'center', true);
    texto('Diretora da FCI', 72.5, 156, 8.5, 'center');
    texto('Profa. Cássia Moreira', W - 72.5, 151, 10, 'center', true);
    texto('Coordenação de Extensão', W - 72.5, 156, 8.5, 'center');

    if (doc.setFillColor) doc.setFillColor(252, 252, 253);
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.3);
    doc.rect(24, 168, W - 48, 27);
    texto('Código único de verificação', W / 2, 176, 8, 'center');
    texto(c.codigo, W / 2, 184, 12, 'center', true);
    texto('Emitido em ' + DB.fmtDataHora(c.emitidoEm) + ' · São Paulo/SP · Autenticidade conferida pela FCI Mackenzie', W / 2, 191, 8, 'center');

    const nome = 'certificado-' + c.codigo + '.pdf';
    doc.save(nome);
    return nome;
  }

  return { esc, $, $$, toast, persistirSupabase, modal, fecharModal, confirmar, qrSvg, hash,
           badgeSituacao, badgeInscricao, cat, mod, CATEGORIAS, MODALIDADES,
           barraVagas, iniciais, vazio, alerta, local, optLocais, optEventos,
           optAtividades, optUsuarios, paraInput, paraInputData, dataCalendario, deInputDataHora,
           baixarPdfCertificado };
})();
