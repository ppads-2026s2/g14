/* Emissão de certificado PDF — módulo separado da UI. */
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
      ', realizada em ' + DB.fmtData(a.inicio) + ', na modalidade ' + UI.mod(a.modalidade).nome.toLowerCase() +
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


UI.baixarPdfCertificado = baixarPdfCertificado;
