/* ============================================================
   permissoes.js — Perfis: menu lateral, permissões por user story e rotas liberadas
   ============================================================ */

Object.assign(App, {
  /* ---------- perfis (F01) ----------
     Três perfis: aluno, organizador (equipe de apoio) e professor (administrador/gestor).
     O professor concentra as funções de gestão; o organizador apoia a operação. */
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
        { r: '#/admin/checkin', ic: '📡', t: 'Presenças' },
        { r: '#/admin/ead',     ic: '📺', t: 'Participação EaD' }
      ]},
      { g: 'Registros', itens: [
        { r: '#/admin/certificados', ic: '📜', t: 'Conferir certificados' },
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
        { r: '#/admin/ead',          ic: '📺', t: 'Participação EaD' },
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
    ead:             ['professor', 'organizador'],  // participação EaD (transmissão no YouTube)
    certificados:    ['professor'],                 // US17 — emitir certificados
    verificarCertificados: ['professor', 'organizador'], // US19 — conferir autenticidade
    ac:              ['professor', 'organizador'],  // US20 — registrar AC/APO
    voluntarios:     ['professor', 'organizador'],  // US22 — registrar voluntários
    evidencias:      ['professor', 'organizador'],  // US23 — fotos do evento
    painel:          ['professor'],                 // US26 — indicadores
    relatorios:      ['professor']                  // US27 — histórico
  },

  pode(acao) {
    if (!this.usuario) return false;
    const lista = this.PODE[acao];
    if (lista && lista.includes(this.usuario.perfil)) return true;
    // Voluntário liberado pela equipe valida presença só nos eventos em que foi liberado.
    return acao === 'presencas' && this.validaPresencaComoVoluntario();
  },

  /** Aluno voluntário com a validação de presença ligada em ao menos um evento. */
  validaPresencaComoVoluntario() {
    return !!this.usuario && this.usuario.perfil === 'aluno' &&
      DB.eventosQueValida(this.usuario.id).length > 0;
  },

  menu() {
    if (!this.usuario) return [];
    const base = this.MENU[this.usuario.perfil] || this.MENU.aluno;
    if (!this.validaPresencaComoVoluntario()) return base;
    return base.concat([{ g: 'Voluntariado', itens: [
      { r: '#/admin/checkin', ic: '📡', t: 'Validar presenças' }
    ]}]);
  },

  ehProfessor() { return this.usuario && this.usuario.perfil !== 'aluno'; },
  ehAdmin() { return this.usuario && this.usuario.perfil === 'professor'; },

  rotasPermitidas() {
    if (!this.usuario) return [];
    if (!DB.perfilValido(this.usuario)) return [];   // autenticado sem perfil: nada liberado
    const comuns = ['catalogo', 'evento', 'atividade', 'certificado', 'avisos'];
    if (this.usuario.perfil === 'professor') return null;               // Administrador/Gestor: acesso total
    if (this.usuario.perfil === 'organizador')
      return comuns.concat(['admin_eventos', 'admin_agenda', 'admin_inscricoes',
                            'admin_checkin', 'admin_ead', 'admin_certificados', 'admin_ac', 'admin_evidencias']);
    return comuns.concat(['minhas'], this.validaPresencaComoVoluntario() ? ['admin_checkin'] : []);
  }
});
