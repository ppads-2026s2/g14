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
    t.setAttribute('role', tipo === 'danger' || tipo === 'warn' ? 'alert' : 'status');
    t.innerHTML = '<span class="ic">' + ic + '</span><span>' + esc(msg) +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>' +
      '<button type="button" class="toast-x" aria-label="Fechar aviso">&times;</button>';
    /* como erro fica mais tempo na tela, a pilha é limitada: o mesmo aviso não se repete
       e só os 3 mais recentes ficam visíveis */
    const chave = String(msg) + '|' + String(sub || '');
    t.dataset.chave = chave;
    Array.from(box.children).forEach(o => { if (o.dataset && o.dataset.chave === chave) o.remove(); });
    while (box.children.length >= 3) box.firstElementChild.remove();
    box.appendChild(t);
    const sumir =() => { t.style.transition = 'opacity .25s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 260); };
    t.querySelector('.toast-x').onclick = sumir;
    /* erro e alerta ficam mais tempo, e mais ainda quando o texto é longo: dá para ler antes de sumir */
    const base = tipo === 'danger' || tipo === 'warn' ? 8000 : 4200;
    setTimeout(sumir, base + Math.min(6000, Math.max(0, (String(msg) + String(sub || '')).length - 60) * 45));
  }

  /* Acessibilidade: liga cada rótulo ao seu campo e dá nome aos campos que só têm contexto visual.
     Feito num lugar só (depois de cada render e de cada modal) para valer em todas as telas. */
  let seqCampo = 0;
  function acessibilizar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    raiz.querySelectorAll('input, select, textarea').forEach(c => {
      if (c.type === 'hidden' || c.getAttribute('aria-label') || c.closest('label')) return;
      if (c.id && raiz.querySelector('label[for="' + c.id + '"]')) return;
      const campo = c.closest('.field');
      const rotulo = campo && campo.querySelector('label:not([for])');
      if (rotulo && campo.querySelectorAll('input, select, textarea').length === 1) {
        if (!c.id) c.id = 'campo-' + (++seqCampo);
        rotulo.htmlFor = c.id;
        return;
      }
      const nome = (rotulo && rotulo.textContent) || c.placeholder ||
        (c.tagName === 'SELECT' && c.options.length ? c.options[0].textContent : '') || c.title;
      if (nome && nome.trim()) c.setAttribute('aria-label', nome.trim());
    });
  }

  let avisoPersistencia = null;
  let tentativaPendente = null;

  function limparAvisoPersistencia() {
    tentativaPendente = null;
    avisoPersistencia?.remove();
    avisoPersistencia = null;
  }

  async function persistirSupabase(tentarNovamente = false) {
    const tentativa = tentarNovamente ? DB.tentarPersistencia() : DB.aguardarPersistencia();
    tentativaPendente = tentativa;
    try {
      const resultado = await tentativa;
      if (!resultado?.confirmado) throw new Error('Verifique sua sessão e as permissões do seu perfil.');
      if (tentativaPendente === tentativa) limparAvisoPersistencia();
      return true;
    } catch (e) {
      if (tentativaPendente !== tentativa) return false;
      avisoPersistencia?.remove();
      const aviso = document.createElement('div');
      aviso.className = 'toasts';
      aviso.setAttribute('role', 'status');
      aviso.innerHTML = '<div class="toast danger"><span>Alterações pendentes de confirmação no Supabase.' +
        '<span class="sub">' + esc(e.message) + '</span> ' +
        '<button type="button" class="btn">Tentar novamente</button></span></div>';
      aviso.querySelector('button').onclick = async (evento) => {
        evento.currentTarget.disabled = true;
        if (await persistirSupabase(true)) {
          toast('Alterações confirmadas pelo Supabase.', 'ok');
          if (typeof App !== 'undefined') App.render();
        }
      };
      document.body.appendChild(aviso);
      avisoPersistencia = aviso;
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
    /* clicar fora só fecha se nada foi digitado: um clique sem querer não joga o formulário fora.
       O "×", o Cancelar e o Esc continuam fechando. */
    let alterado = false;
    ov.addEventListener('input', () => { alterado = true; });
    ov.addEventListener('change', () => { alterado = true; });
    ov.addEventListener('click', e => {
      if (e.target.hasAttribute('data-fechar') || (e.target === ov && !alterado)) fecharModal();
    });
    document.addEventListener('keydown', escFechar);
    if (aoAbrir) aoAbrir(ov);
    acessibilizar(ov);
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

  /* ---------- QR Code legível por câmera ---------- */
  // Mantém a função hash por compatibilidade com outras versões da interface.
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function qrSvg(texto, tamanho) {
    const codigo = String(texto || '').trim();
    if (!codigo) return '<span class="txt-sub">Código de check-in indisponível.</span>';
    // qrcode-generator gera uma matriz ISO QR de verdade; o desenho antigo
    // era decorativo e não podia ser lido por um scanner.
    if (typeof qrcode !== 'function') {
      return '<span class="txt-sub">QR temporariamente indisponível. Código: <b>' + esc(codigo) + '</b></span>';
    }
    try {
      const qr = qrcode(0, 'M');
      qr.addData(codigo);
      qr.make();
      const px = Math.max(80, Math.min(320, Number(tamanho) || 168));
      const svg = qr.createSvgTag(4, 16); // margem em px: 16 = 4 módulos (zona de silêncio da norma)
      return svg.replace('<svg ', '<svg class="qr" role="img" aria-label="QR Code do check-in" ' +
        'style="width:' + px + 'px;height:' + px + 'px;max-width:100%" ');
    } catch (erro) {
      return '<span class="txt-sub">Não foi possível gerar QR. Código: <b>' + esc(codigo) + '</b></span>';
    }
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
    return DB.eventosPorData().map(e => '<option value="' + e.id + '"' + (sel === e.id ? ' selected' : '') + '>' + esc(e.titulo) + '</option>').join('');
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

  return { esc, $, $$, toast, acessibilizar, persistirSupabase, limparAvisoPersistencia, modal, fecharModal, confirmar, qrSvg, hash,
           badgeSituacao, badgeInscricao, cat, mod, CATEGORIAS, MODALIDADES,
           barraVagas, iniciais, vazio, alerta, local, optLocais, optEventos,
           optAtividades, optUsuarios, paraInput, paraInputData, dataCalendario, deInputDataHora };
})();
