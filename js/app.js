/* ============================================================
   app.js — Sessão, perfis, navegação e renderização (F01)
   ============================================================ */

const App = {
  usuario: null,
  filtros: { periodo: 'futuros' },
  aba: null,
  semana: null,
  agendaBusca: {},
  checkinAtv: null,
  checkinMetodo: 'nfc',
  dashEvento: '',
  relBusca: '',
  relFiltro: {},
  locaisFiltro: { q: '', tipo: '', sit: '' },   // filtros do cadastro de locais (US02)
  alertaDispensado: {},   // avisos de presença já fechados nesta sessão
  vigia: null,

  /* ---------- perfis (F01) ----------
     Somente dois: aluno e professor.
     O professor concentra as funções de organização, validação e gestão. */
  MENU: {
    aluno: [
      { g: 'Aluno', itens: [
        { r: '#/catalogo', ic: '🗓️', t: 'Eventos disponíveis' },
        { r: '#/minhas',   ic: '🎫', t: 'Minhas inscrições' },
        { r: '#/avisos',   ic: '🔔', t: 'Avisos' }
      ]}
    ],
    organizador: [
      { g: 'Apoio aos eventos', itens: [
        { r: '#/admin/eventos', ic: '📋', t: 'Eventos e atividades' },
        { r: '#/admin/agenda',  ic: '🏛️', t: 'Agenda e disponibilidade' }
      ]},
      { g: 'Durante o evento', itens: [
        { r: '#/admin/checkin', ic: '📡', t: 'Presenças' }
      ]},
      { g: 'Registros', itens: [
        { r: '#/admin/ac',         ic: '🧾', t: 'AC e voluntariado' },
        { r: '#/admin/evidencias', ic: '📷', t: 'Fotos dos eventos' }
      ]},
      { g: 'Como o aluno vê', itens: [
        { r: '#/catalogo', ic: '🗓️', t: 'Catálogo' }
      ]}
    ],
    professor: [
      { g: 'Organizar', itens: [
        { r: '#/admin/eventos', ic: '📋', t: 'Eventos e atividades' },
        { r: '#/admin/locais',  ic: '🏛️', t: 'Locais e auditórios' },
        { r: '#/admin/agenda',  ic: '📅', t: 'Agenda e ocupação' }
      ]},
      { g: 'Durante o evento', itens: [
        { r: '#/admin/checkin',      ic: '📡', t: 'Presenças' },
        { r: '#/admin/certificados', ic: '📜', t: 'Certificados' }
      ]},
      { g: 'Acompanhar', itens: [
        { r: '#/admin/dashboard',  ic: '📊', t: 'Painel' },
        { r: '#/admin/relatorios', ic: '🗂️', t: 'Relatórios' },
        { r: '#/admin/ac',         ic: '🧾', t: 'Horas de AC' },
        { r: '#/admin/evidencias', ic: '📷', t: 'Fotos dos eventos' }
      ]},
      { g: 'Como o aluno vê', itens: [
        { r: '#/catalogo', ic: '🗓️', t: 'Catálogo' }
      ]}
    ]
  },

  /* ---------- permissões por user story ----------
     professor  = Administrador/Gestor
     organizador = Organizador/Equipe de apoio (US03, US05, US06, US16, US20, US22, US23) */
  PODE: {
    locais:          ['professor'],                 // US02 — cadastrar/alterar/bloquear locais
    agenda:          ['professor', 'organizador'],  // US03 — consultar disponibilidade
    criarEvento:     ['professor'],                 // US04 — criar evento/atividade
    gerenciarEvento: ['professor', 'organizador'],  // US05 — alterar/encerrar
    cancelarEvento:  ['professor', 'organizador'],  // US06 — cancelar
    inscricoes:      ['professor', 'organizador'],  // operação das inscrições
    presencas:       ['professor', 'organizador'],  // US16 — validar check-in
    certificados:    ['professor'],                 // US17/US19 — emitir e conferir
    ac:              ['professor', 'organizador'],  // US20 — registrar AC/APO
    voluntarios:     ['professor', 'organizador'],  // US22 — registrar voluntários
    evidencias:      ['professor', 'organizador'],  // US23 — fotos do evento
    painel:          ['professor'],                 // US26 — indicadores
    relatorios:      ['professor']                  // US27 — histórico
  },

  pode(acao) {
    if (!this.usuario) return false;
    const lista = this.PODE[acao];
    return !!lista && lista.includes(this.usuario.perfil);
  },

  menu() { return this.usuario ? (this.MENU[this.usuario.perfil] || this.MENU.aluno) : []; },

  ehProfessor() { return this.usuario && this.usuario.perfil !== 'aluno'; },
  ehAdmin() { return this.usuario && this.usuario.perfil === 'professor'; },

  rotasPermitidas() {
    if (!this.usuario) return [];
    if (!DB.perfilValido(this.usuario)) return [];   // autenticado sem perfil: nada liberado
    const comuns = ['catalogo', 'evento', 'atividade', 'certificado', 'avisos'];
    if (this.usuario.perfil === 'professor') return null;               // Administrador/Gestor: acesso total
    if (this.usuario.perfil === 'organizador')
      return comuns.concat(['admin_eventos', 'admin_agenda', 'admin_inscricoes',
                            'admin_checkin', 'admin_ac', 'admin_evidencias']);
    return comuns.concat(['minhas']);
  },

  /* ---------- roteamento ---------- */
  rota() {
    const h = (location.hash || '#/catalogo').replace(/^#\/?/, '');
    const partes = h.split('/').filter(Boolean);
    if (!partes.length) return { nome: 'catalogo', params: {} };
    if (partes[0] === 'admin') return { nome: 'admin_' + (partes[1] || 'dashboard'), params: { id: partes[2] } };
    return { nome: partes[0], params: { id: partes[1] } };
  },

  ir(hash) { location.hash = hash; },

  /** US01 — entrada por credenciais institucionais. */
  entrarComCredenciais(email, senha) {
    const r = DB.autenticar(email, senha);
    if (!r.ok) return r;                       // mensagem genérica, sem revelar o campo
    this.entrar(r.usuario.id);
    return r;
  },

  entrar(uId) {
    this.usuario = DB.usuario(uId);
    DB.state().sessaoId = uId; DB.save();
    this.aba = null; this.alertaDispensado = {};
    if (!DB.perfilValido(this.usuario)) { this.render(); return; }
    const inicial = this.usuario.perfil === 'aluno' ? '#/catalogo' : '#/admin/eventos';
    if (location.hash === inicial) this.render(); else location.hash = inicial;

    const naoLidos = DB.avisosNaoLidos(uId);
    UI.toast('Bem-vindo(a), ' + this.usuario.nome.split(' ')[0] + '!', 'ok', this.usuario.cargo);
    if (naoLidos.length && !this.ehProfessor())
      setTimeout(() => UI.toast(naoLidos.length + ' aviso(s) não lido(s)', 'info', naoLidos[0].titulo), 900);
    setTimeout(() => this.verificarPresenca(), 1200);
  },

  sair() {
    this.usuario = null; DB.state().sessaoId = null; DB.save();
    this.alertaDispensado = {};
    this.render();
  },

  /* ============================================================
     Vigia de presença — quando chega a hora da atividade, o aluno
     recebe o alerta para confirmar presença com a carteirinha.
     ============================================================ */
  pendenciasDePresenca() {
    if (!this.usuario || this.ehProfessor()) return [];
    return DB.inscricoesDoUsuario(this.usuario.id).filter(i => {
      if (i.status !== 'confirmada') return false;
      const a = DB.atividade(i.atividadeId);
      if (!a || a.status === 'cancelada') return false;
      if (DB.presencaDe(a.id, this.usuario.id)) return false;
      return DB.janelaCheckin(a).aberta;
    });
  },

  verificarPresenca() {
    const pend = this.pendenciasDePresenca();
    if (!pend.length) return;
    const alvo = pend.find(i => !this.alertaDispensado[i.id]);
    if (!alvo) return;
    if (document.querySelector('.overlay')) return;   // não interrompe outro diálogo
    abrirConfirmacaoPresenca(alvo.id);
  },

  iniciarVigia() {
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = setInterval(() => {
      if (!this.usuario) return;
      this.verificarPresenca();
      const rel = document.getElementById('relogioTxt');
      if (rel) rel.textContent = textoRelogio();
    }, 15000);
  },

  /* ---------- render ---------- */
  render(preservarFoco) {
    const raiz = document.getElementById('root');
    const focado = preservarFoco && document.activeElement ? document.activeElement.id : null;
    const posCursor = focado && document.activeElement.selectionStart;

    if (!this.usuario) { raiz.innerHTML = telaLogin(); montarLogin(raiz); return; }

    /* US01 — autenticado, mas sem perfil associado: acesso restrito até um
       Administrador regularizar o cadastro. */
    if (!DB.perfilValido(this.usuario)) { raiz.innerHTML = telaSemPerfil(this.usuario); montarSemPerfil(raiz); return; }

    let { nome, params } = this.rota();
    const permitidas = this.rotasPermitidas();
    if (permitidas && !permitidas.includes(nome)) {
      UI.toast('Seu perfil não tem acesso a esta área.', 'warn',
        this.usuario.perfil === 'organizador'
          ? 'Esta função é do Administrador/Gestor.' : 'Área administrativa.');
      nome = this.usuario.perfil === 'aluno' ? 'catalogo' : 'admin_eventos';
    }
    const fabrica = Views[nome];
    if (!fabrica) { raiz.innerHTML = layout(UI.vazio('🧭', 'Página não encontrada'), { titulo: 'Ops' }); return; }

    const v = fabrica(params || {});
    const conteudo = typeof v.html === 'function' ? v.html() : v.html;
    raiz.innerHTML = layout(conteudo, v);

    const area = document.getElementById('conteudo');
    if (v.mount) v.mount(area);
    ligarNavegacao(raiz);
    this.verificarPresenca();

    if (focado) {
      const el = document.getElementById(focado);
      if (el) { el.focus(); if (posCursor != null && el.setSelectionRange) try { el.setSelectionRange(posCursor, posCursor); } catch (e) {} }
    }
  },

  iniciar() {
    DB.load();
    const s = DB.state();
    if (s.sessaoId) this.usuario = DB.usuario(s.sessaoId);
    window.addEventListener('hashchange', () => { this.aba = null; this.render(); });
    this.iniciarVigia();
    this.render();
  }
};

/* ============================================================
   Relógio do protótipo (permite demonstrar o alerta de presença)
   ============================================================ */
function textoRelogio() {
  const n = DB.agora();
  return DB.fmtDiaSemana(n) + ', ' + DB.fmtData(n) + ' · ' + DB.fmtHora(n);
}

function modalRelogio() {
  const s = DB.state();
  const proximas = s.atividades.filter(a => a.status !== 'cancelada')
    .sort((a, b) => a.inicio < b.inicio ? -1 : 1);
  const minhas = App.usuario && !App.ehProfessor()
    ? DB.inscricoesDoUsuario(App.usuario.id).filter(i => i.status === 'confirmada').map(i => i.atividadeId)
    : null;
  const sugeridas = proximas.filter(a => !minhas || minhas.includes(a.id)).slice(0, 6);

  UI.modal({
    titulo: 'Relógio do protótipo',
    sub: 'Simule outro momento para ver o sistema na hora do evento.',
    corpo:
      '<div class="janela ' + (s.relogio ? '' : 'aberta') + '" style="margin-bottom:14px"><span class="rel">🕐</span>' +
        '<div><b>Agora: ' + UI.esc(textoRelogio()) + '</b>' +
        '<div class="txt-sub">' + (s.relogio ? 'Horário simulado.' : 'Horário real do computador.') + '</div></div></div>' +
      (sugeridas.length ? '<div class="field"><label>Pular para o início de uma atividade</label><div class="stack">' +
        sugeridas.map(a => '<button class="btn btn-block" style="justify-content:flex-start;text-align:left" data-ir-hora="' + a.id + '">' +
          '<span>' + UI.cat(a.categoria).ic + '</span><span style="flex:1">' + UI.esc(a.titulo.length > 46 ? a.titulo.slice(0, 44) + '…' : a.titulo) +
          '<span class="txt-sub" style="display:block">' + DB.fmtData(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</span></span></button>').join('') +
        '</div></div>' : '') +
      '<div class="field"><label>Ou escolha data e hora</label><input type="datetime-local" id="relCustom" value="' +
        UI.paraInput(DB.iso(DB.agora())) + '"></div>',
    acoes: '<button class="btn" id="relReal">Voltar ao horário real</button>' +
           '<button class="btn" data-fechar>Fechar</button>' +
           '<button class="btn btn-primary" id="relOk">Aplicar horário</button>',
    aoAbrir: ov => {
      const aplicar = (iso) => {
        DB.definirRelogio(iso);
        App.alertaDispensado = {};
        UI.fecharModal();
        UI.toast(iso ? 'Horário simulado: ' + textoRelogio() : 'Voltou ao horário real.', 'ok');
        App.render();
      };
      ov.querySelectorAll('[data-ir-hora]').forEach(b => b.onclick = () => {
        const a = DB.atividade(b.dataset.irHora);
        const d = new Date(a.inicio); d.setMinutes(d.getMinutes() + 5);   // 5 min após começar
        aplicar(DB.iso(d));
      });
      ov.querySelector('#relOk').onclick = () => aplicar(ov.querySelector('#relCustom').value);
      ov.querySelector('#relReal').onclick = () => aplicar(null);
    }
  });
}

/* ============================================================
   Layout com barra lateral
   ============================================================ */
function layout(conteudo, v) {
  const u = App.usuario;
  const atual = location.hash || '#/catalogo';
  const naoLidos = DB.avisosNaoLidos(u.id).length;
  const pendPresenca = App.pendenciasDePresenca().length;

  let nav = '';
  App.menu().forEach(gp => {
    nav += '<div class="nav-group"><span>' + UI.esc(gp.g) + '</span>';
    gp.itens.forEach(it => {
      const ativo = atual === it.r || atual.indexOf(it.r) === 0;
      let contagem = '';
      if (it.r === '#/avisos' && naoLidos) contagem = '<span class="count alerta">' + naoLidos + '</span>';
      if (it.r === '#/minhas') {
        const n = DB.inscricoesDoUsuario(u.id).filter(i => i.status === 'confirmada').length;
        if (n) contagem = '<span class="count' + (pendPresenca ? ' alerta' : '') + '">' + n + '</span>';
      }
      if (it.r === '#/admin/checkin' && App.pode('presencas')) {
        const p = DB.state().presencas.filter(x => !x.validada).length;
        if (p) contagem = '<span class="count alerta">' + p + '</span>';
      }
      nav += '<a href="' + it.r + '" class="' + (ativo ? 'active' : '') + '"><span class="ico">' + it.ic + '</span>' +
        UI.esc(it.t) + contagem + '</a>';
    });
    nav += '</div>';
  });

  const perfilRotulo = { professor: 'Administrador / Gestor', organizador: 'Organizador / Equipe de apoio',
                         aluno: 'Aluno(a) — participante' }[u.perfil];
  const simulado = !!DB.state().relogio;

  return '<div class="app">' +
    '<aside class="sidebar no-print">' +
      '<div class="brand"><div class="mark"><div class="logo">FCI</div>' +
        '<div><div class="t1">Eventos &amp; Auditórios</div><div class="t2">Faculdade de Computação e Informática</div></div></div></div>' +
      '<nav class="nav">' + nav +
        '<div class="nav-group"><span>Protótipo</span>' +
        '<a href="#" id="btnReset"><span class="ico">↺</span>Restaurar demonstração</a></div>' +
      '</nav>' +
      '<div class="session"><div class="who"><div class="avatar">' + UI.iniciais(u.nome) + '</div>' +
        '<div><div class="nm">' + UI.esc(u.nome) + '</div><div class="rl">' + UI.esc(perfilRotulo) + '</div></div></div>' +
        '<button id="btnSair">Trocar de perfil</button></div>' +
    '</aside>' +
    '<div class="main">' +
      '<header class="topbar no-print">' +
        '<div><div class="crumb">' + UI.esc(v.crumb || '') + '</div><h1>' + UI.esc(v.titulo || '') + '</h1></div>' +
        '<div class="actions">' +
          '<button class="relogio ' + (simulado ? 'simulado' : '') + '" id="btnRelogio" title="Simular outro horário">' +
            '<span>🕐</span><span class="pt" id="relogioTxt">' + UI.esc(textoRelogio()) + '</span>' +
            (simulado ? '<span class="badge warn" style="padding:0 6px">simulado</span>' : '') + '</button>' +
          (v.acoes || '') +
        '</div>' +
      '</header>' +
      '<div class="content" id="conteudo">' +
        (v.sub ? '<p class="muted" style="margin:-6px 0 20px;max-width:72ch;font-size:13px">' + UI.esc(v.sub) + '</p>' : '') +
        conteudo +
      '</div>' +
    '</div></div>';
}

function ligarNavegacao(raiz) {
  raiz.querySelectorAll('[data-ir]').forEach(el => {
    el.onclick = (e) => { if (e.target.closest('a,button')) return; App.ir(el.dataset.ir); };
  });
  const sair = document.getElementById('btnSair');
  if (sair) sair.onclick = () => App.sair();
  const rel = document.getElementById('btnRelogio');
  if (rel) rel.onclick = () => modalRelogio();
  const reset = document.getElementById('btnReset');
  if (reset) reset.onclick = (e) => {
    e.preventDefault();
    UI.confirmar('Restaurar dados de demonstração',
      'As alterações feitas neste navegador serão descartadas e a base de exemplo volta ao estado inicial.',
      () => {
        const id = App.usuario.id; DB.reset();
        App.usuario = DB.usuario(id) || null;
        DB.state().sessaoId = App.usuario ? id : null; DB.save();
        App.alertaDispensado = {};
        UI.toast('Dados restaurados.', 'ok'); App.render();
      }, 'Restaurar', true);
  };
}

/* ============================================================
   F01 — Tela de acesso: dois perfis
   ============================================================ */
function telaLogin() {
  const aluno = DB.usuario('U5');
  const organizador = DB.usuario('U3');
  const professor = DB.usuario('U2');

  const cartao = (u, rotulo, poderes) =>
    '<button class="user-pick" data-entrar="' + u.id + '" style="align-items:flex-start;padding:15px">' +
      '<span class="av">' + UI.iniciais(u.nome) + '</span>' +
      '<span style="flex:1">' +
        '<span class="nm" style="display:block">' + UI.esc(rotulo) + ' · ' + UI.esc(u.nome) + '</span>' +
        '<span class="rl" style="display:block;margin-bottom:6px">' + UI.esc(u.cargo) + (u.ra ? ' · RA ' + UI.esc(u.ra) : '') + '</span>' +
        poderes.map(p => '<span class="tag" style="margin:2px 4px 0 0">' + UI.esc(p) + '</span>').join('') +
      '</span>' +
      '<span class="go">→</span></button>';

  return '<div class="login-wrap">' +
    '<div class="login-hero">' +
      '<div style="display:flex;align-items:center;gap:11px;margin-bottom:26px">' +
        '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,.12);display:grid;place-items:center;font-weight:800;font-size:14px">FCI</div>' +
        '<div><div style="font-weight:650">Universidade Presbiteriana Mackenzie</div>' +
        '<div style="color:#b0b6bf;font-size:12.5px">Faculdade de Computação e Informática</div></div></div>' +
      '<h1>Sistema de Gestão de Eventos e Auditórios</h1>' +
      '<p>Inscreva-se nos eventos da FCI, confirme presença e receba o certificado.</p>' +
      '<ul>' +
        '<li><span class="c">■</span> Inscrição e fila de espera</li>' +
        '<li><span class="c">■</span> Presença pela carteirinha</li>' +
        '<li><span class="c">■</span> Certificados e horas de AC</li>' +
      '</ul>' +
      '<p style="margin-top:32px;font-size:12.5px;color:#9aa1ab">Protótipo — os dados ficam só neste navegador.</p>' +
    '</div>' +
    '<div class="login-panel"><div class="inner">' +
      '<h1 style="margin-bottom:5px">Acessar o sistema</h1>' +
      '<p class="muted" style="margin-bottom:22px">Cada perfil vê apenas o que lhe compete.</p>' +
      cartao(aluno, 'Aluna', ['Ver eventos', 'Inscrever-se', 'Apresentar carteirinha', 'Certificados']) +
      cartao(organizador, 'Organizadora', ['Apoiar eventos', 'Validar presenças', 'Horas de AC', 'Voluntários', 'Fotos']) +
      cartao(professor, 'Professora', ['Tudo do organizador', '+ criar eventos', '+ locais', '+ certificados', '+ relatórios']) +
      '<details style="margin-top:20px"><summary class="txt-sub" style="cursor:pointer">Entrar com e-mail e senha</summary>' +
        '<div style="margin-top:12px">' +
          '<div id="logErro"></div>' +
          '<div class="field"><label>E-mail institucional</label>' +
            '<input type="email" id="logEmail" placeholder="nome.sobrenome@mackenzie.br" autocomplete="username"></div>' +
          '<div class="field"><label>Senha</label>' +
            '<input type="password" id="logSenha" placeholder="••••••••" autocomplete="current-password"></div>' +
          '<button class="btn btn-dark btn-block" id="logEntrar">Entrar</button>' +
          '<p class="txt-sub" style="margin-top:9px">Senha de demonstração: <b>' + DB.SENHA_DEMO + '</b>.</p>' +
        '</div>' +
      '</details>' +
      '<details style="margin-top:8px"><summary class="txt-sub" style="cursor:pointer">Trocar rapidamente de aluno</summary>' +
      '<div class="field" style="margin-top:10px"><select id="outroUsuario">' + UI.optUsuarios(null, 'aluno') + '</select></div>' +
      '<button class="btn btn-block" id="entrarOutro">Entrar</button></details>' +
    '</div></div></div>';
}

/* US01 — usuário autenticado sem perfil associado */
function telaSemPerfil(u) {
  return '<div class="login-wrap"><div class="login-hero">' +
      '<div style="display:flex;align-items:center;gap:11px;margin-bottom:26px">' +
        '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,.12);display:grid;place-items:center;font-weight:800;font-size:14px">FCI</div>' +
        '<div><div style="font-weight:650">Universidade Presbiteriana Mackenzie</div>' +
        '<div style="color:#b0b6bf;font-size:12.5px">Faculdade de Computação e Informática</div></div></div>' +
      '<h1>Cadastro em regularização</h1>' +
      '<p>Sua identificação foi reconhecida, mas ainda não há um perfil associado a ela neste sistema.</p>' +
    '</div>' +
    '<div class="login-panel"><div class="inner">' +
      '<div class="alert warn"><span class="ic">!</span><div>' +
        '<b>Acesso restrito</b><div>Você está autenticado como <b>' + UI.esc(u.nome) + '</b>' +
        (u.ra ? ' (RA ' + UI.esc(u.ra) + ')' : '') + ', mas sem perfil definido. ' +
        'Um Administrador precisa regularizar o cadastro.</div></div></div>' +
      '<dl class="kv" style="margin:16px 0"><dt>E-mail</dt><dd>' + UI.esc(u.email) + '</dd>' +
      '<dt>Unidade</dt><dd>' + UI.esc(u.unidade || '—') + '</dd>' +
      '<dt>Perfil</dt><dd><span class="badge warn">não atribuído</span></dd></dl>' +
      '<p class="txt-sub" style="margin-bottom:16px">Procure a Coordenação de Extensão da FCI.</p>' +
      '<button class="btn btn-block" id="spSair">Sair</button>' +
    '</div></div></div>';
}
function montarSemPerfil(raiz) {
  const b = document.getElementById('spSair');
  if (b) b.onclick = () => App.sair();
}

function montarLogin(raiz) {
  raiz.querySelectorAll('[data-entrar]').forEach(b => b.onclick = () => App.entrar(b.dataset.entrar));
  const bt = document.getElementById('entrarOutro');
  if (bt) bt.onclick = () => App.entrar(document.getElementById('outroUsuario').value);

  const entrar = () => {
    const r = App.entrarComCredenciais(
      document.getElementById('logEmail').value,
      document.getElementById('logSenha').value);
    if (!r.ok) {
      // mensagem única: não revela se o e-mail existe ou se a senha está errada
      document.getElementById('logErro').innerHTML = UI.alerta('danger', UI.esc(r.msg));
      document.getElementById('logSenha').value = '';
      document.getElementById('logSenha').focus();
    }
  };
  const be = document.getElementById('logEntrar');
  if (be) be.onclick = entrar;
  ['logEmail', 'logSenha'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.onkeydown = e => { if (e.key === 'Enter') entrar(); };
  });
}

document.addEventListener('DOMContentLoaded', () => App.iniciar());
