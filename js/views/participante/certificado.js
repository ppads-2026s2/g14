/* ============================================================
   F10 — Certificado para impressão
   ============================================================ */
/* ============================================================
   F10 — Certificado (visualização / impressão em PDF)
   ============================================================ */
Views.certificado = function (params) {
  const c = DB.certificado(params.id);
  if (!c) return { titulo: 'Certificado', html: () => UI.vazio('❓', 'Certificado não encontrado') };

  /* US18 — cada participante só acessa os próprios certificados.
     A organização (Administrador/Gestor ou equipe de apoio) abre qualquer documento para conferência (US19). */
  if (!(App.usuario && App.usuario.id === c.usuarioId) && !App.pode('verificarCertificados')) {
    return {
      titulo: 'Certificado',
      html: () => UI.vazio('🔒', 'Acesso restrito', 'Este certificado pertence a outra pessoa.')
    };
  }

  const u = c.usuarioId ? DB.usuario(c.usuarioId) : { nome: c.nome, ra: c.ra || '' };
  const a = DB.atividade(c.atividadeId), ev = DB.evento(a.eventoId);
  const ePalestrante = c.tipo === 'palestrante';
  return {
    titulo: 'Certificado', crumb: 'Documento',
    acoes: '<button class="btn btn-primary" data-pdf>Baixar PDF</button> ' +
           '<button class="btn" data-imprimir>Imprimir</button>',
    mount: function (root) {
      const btn = UI.$('[data-pdf]', root);
      if (btn) btn.onclick = function () {
        const nome = UI.baixarPdfCertificado(c.id);
        if (nome) UI.toast('PDF gerado.', 'ok', nome);
        else { UI.toast('Biblioteca de PDF indisponível; abrindo a impressão.', 'warn'); window.print(); }
      };
      const imp = UI.$('[data-imprimir]', root);
      if (imp) imp.onclick = function () { window.print(); };
    },
    html: function () {
      return '<div class="no-print" style="margin-bottom:16px">' +
        UI.alerta('info', 'Use <b>Baixar PDF</b> para gerar o arquivo. O código abaixo pode ser conferido em <a href="#/admin/certificados">Certificados → Verificar</a>.') + '</div>' +
        '<div class="cert-sheet">' +
        '<div class="ch"><div class="u">Universidade Presbiteriana Mackenzie</div>' +
        '<div class="u" style="letter-spacing:.08em">Faculdade de Computação e Informática</div>' +
        '<h2>' + (ePalestrante ? 'Certificado de Palestrante' : 'Certificado de Participação') + '</h2></div>' +
        '<div class="txt">Certificamos que</div>' +
        '<div class="who">' + E(u.nome) + '</div>' +
        '<div class="txt">' + (u.ra ? 'RA ' + E(u.ra) + ', ' : '') +
          (ePalestrante ? 'palestrou na atividade ' : 'participou da atividade ') + '<b>' + E(a.titulo) + '</b>' +
          (ev ? ', integrante do evento <b>' + E(ev.titulo) + '</b>' : '') +
          ', realizada em ' + E(DB.fmtData(a.inicio)) +
          ((DB.presencaDe(a.id, u.id) || {}).metodo === 'ead'
            ? ', acompanhada pela transmissão ao vivo da TV Mackenzie (participação EaD)'
            : ', na modalidade ' + UI.mod(a.modalidade).nome.toLowerCase() +
              (a.modalidade !== 'digital' && DB.local(a.localId) ? ' (' + E(DB.local(a.localId).nome) + ')' : '')) +
          ', com carga horária de <b>' + c.cargaHoraria + ' hora(s)</b>.</div>' +
        '<div class="sig">' +
          '<div class="sigline">Profa. Daniela Ferreira<br><span class="muted">Diretora da FCI</span></div>' +
          '<div class="sigline">Profa. Cássia Moreira<br><span class="muted">Coordenação de Extensão</span></div>' +
        '</div>' +
        '<div class="cert-verify">' + UI.qrSvg(c.codigo, 88) +
          '<div class="info">Código único de verificação<br><b>' + E(c.codigo) + '</b><br>' +
          'Emitido em ' + E(DB.fmtDataHora(c.emitidoEm)) + ' · São Paulo/SP<br>' +
          'Autenticidade conferida pela Coordenação de Extensão da FCI.</div></div>' +
        '</div>';
    }
  };
};
