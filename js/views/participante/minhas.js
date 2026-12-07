/* ============================================================
   F08/F10 — Minhas inscrições, carteirinha, certificados e AC do aluno
   ============================================================ */
/* ============================================================
   F08 — Área do participante
   ============================================================ */
Views.minhas = function (params) {
  return {
    titulo: 'Minha área',
    crumb: 'Participante',
    html: function () {
      const u = App.usuario;
      if (!u) return UI.vazio('🔒', 'Identifique-se para acessar sua área');
      const ins = DB.inscricoesDoUsuario(u.id);
      /* #/minhas/ac abre direto a aba de atividades complementares. */
      const aba = (params && params.id) || App.aba || 'inscricoes';

      let h = '';

      /* pendências que exigem ação do aluno agora */
      App.pendenciasDePresenca().forEach(i => {
        const at = DB.atividade(i.atividadeId);
        h += '<div class="reconf" style="border-color:#c7e6d7;background:var(--ok-soft)">' +
          '<div class="t" style="color:#0b5c3a">🔴 "' + E(at.titulo) + '" está acontecendo agora</div>' +
          '<div class="x" style="color:#0b5c3a">Aproxime a carteirinha do leitor da sala até ' +
          DB.fmtHora(DB.janelaCheckin(at).fecha) + '.</div>' +
          '<button class="btn btn-primary btn-sm" data-confirmar-presenca="' + i.id + '">📡 Confirmar presença</button></div>';
      });
      ins.filter(i => i.reconfirmacaoPendente).forEach(i => {
        h += blocoReconfirmacao(DB.atividade(i.atividadeId), i);
      });

      h += '<div class="tabs">' +
        [['inscricoes', 'Minhas inscrições'], ['cracha', 'Meu identificador'],
         ['certificados', 'Certificados'], ['ac', 'Atividades complementares']]
          .map(t => '<button data-aba="' + t[0] + '" class="' + (aba === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') +
        '</div>';

      if (aba === 'inscricoes') {
        const linhas = DB.inscricoesPorAtividadeDoUsuario(u.id);
        h += '<div class="card"><div class="card-head"><div><h2>Inscrições e reservas</h2>' +
          '</div></div><div class="card-body tight">';
        if (!linhas.length) h += UI.vazio('📭', 'Você ainda não tem inscrições', 'Explore o catálogo de eventos da FCI.');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Quando</th><th>Local / acesso</th><th>Situação</th><th></th></tr></thead><tbody>';
          linhas.forEach(i => {
            const a = DB.atividade(i.atividadeId); if (!a) return;
            const pres = DB.presencaDe(a.id, u.id);
            const presente = !!pres;
            const cert = DB.certificadoDe(a.id, u.id);
            const periodoAberto = ['aberta', 'lotada'].includes(DB.situacao(a));
            const podeCancelar = (i.status === 'confirmada' || i.status === 'espera') &&
              a.permiteCancelamento && !presente && periodoAberto;
            const janela = DB.janelaCheckin(a);
            const podeConfirmar = i.status === 'confirmada' && !presente && janela.aberta;
            h += '<tr><td><a href="#/atividade/' + a.id + '" style="font-weight:600;color:inherit">' + E(a.titulo) + '</a>' +
              '<div class="sub">' + E(DB.evento(a.eventoId)?.sigla || '') + ' · ' + UI.cat(a.categoria).nome + ' · ' + a.cargaHoraria + 'h' +
              (i.status === 'espera' ? ' · <b>posição ' + i.posicao + ' na fila</b>' : '') + '</div></td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
              '<td>' + UI.mod(a.modalidade).ic + ' ' + E(UI.local(a)) +
                (i.status === 'confirmada' && DB.linkLiberado(a).liberado
                  ? '<div class="sub">' + (DB.linkWeb(a.link)
                      ? '<a href="' + E(a.link) + '" target="_blank" rel="noopener">Entrar na sala</a>' : E(a.link)) + '</div>' : '') + '</td>' +
              '<td>' + UI.badgeInscricao(i.status) +
                (i.reconfirmacaoPendente ? ' <span class="badge warn">remarcada</span>' : '') +
                (presente ? (pres.validada ? ' <span class="badge ok">presente</span>'
                                           : ' <span class="badge warn">presença a validar</span>') : '') + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                (podeConfirmar ? '<button class="btn btn-sm btn-primary" data-confirmar-presenca="' + i.id + '">📡 Confirmar presença</button> ' : '') +
                (cert ? '<a class="btn btn-sm" href="#/certificado/' + cert.id + '">Certificado</a> ' : '') +
                (podeCancelar ? '<button class="btn btn-sm btn-danger" data-cancelar="' + i.id + '">Cancelar</button>' : '') +
              '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
        h += blocoMinhasParticipacoesEad(u);
      }

      if (aba === 'cracha') {
        const ativas = ins.filter(i => i.status === 'confirmada' && new Date(DB.atividade(i.atividadeId).fim) >= DB.agora());
        h += '<div class="grid g-1-2">';
        h += '<div class="card"><div class="card-head"><div><h2>Crachá institucional</h2><div class="sub">Leitura por NFC/MIFARE</div></div></div><div class="card-body">' +
          '<div class="badge-nfc"><span class="wave">📡</span><div><div style="font-weight:600">UID do cartão</div>' +
          '<div class="mono">' + E(u.cracha) + '</div></div></div>' +
          '<div class="txt-sub" style="margin-top:10px">No horário da atividade, aproxime a carteirinha do leitor da sala: o chip identifica seu RA e registra a presença.</div>' +
          '<div class="divider"></div><dl class="kv"><dt>Nome</dt><dd>' + E(u.nome) + '</dd>' +
          (u.ra ? '<dt>RA</dt><dd class="mono">' + E(u.ra) + '</dd>' : '') +
          '<dt>Unidade</dt><dd>' + E(u.unidade) + '</dd></dl></div></div>';

        h += '<div class="card"><div class="card-head"><h2>Identificadores de check-in</h2></div><div class="card-body">';
        if (!ativas.length) h += UI.vazio('🎫', 'Nenhuma atividade futura confirmada');
        else {
          h += '<div class="grid g2">';
          ativas.forEach(i => {
            const a = DB.atividade(i.atividadeId);
            h += '<div class="qr-box">' + UI.qrSvg(i.codigoCheckin, 140) +
              '<div class="qr-code-txt">' + E(i.codigoCheckin) + '</div>' +
              '<div class="txt-sub" style="margin-top:6px;font-weight:600">' + E(a.titulo) + '</div>' +
              '<div class="txt-sub">' + DB.fmtData(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</div></div>';
          });
          h += '</div>';
          h += '<div class="txt-sub" style="margin-top:12px">No protótipo, quem vale é o código escrito abaixo do QR.</div>';
        }
        h += '</div></div></div>';
      }

      if (aba === 'certificados') {
        const certs = DB.certificadosDoUsuario(u.id);
        h += '<div class="card"><div class="card-head"><h2>Meus certificados</h2></div><div class="card-body tight">';
        if (!certs.length) h += UI.vazio('📜', 'Nenhum certificado ainda', 'Eles aparecem quando a presença é validada.');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Evento</th><th>Data</th><th class="num">Carga horária</th><th>Código</th><th></th></tr></thead><tbody>';
          certs.forEach(c => {
            const a = DB.atividade(c.atividadeId);
            h += '<tr><td style="font-weight:600">' + E(a.titulo) + '</td>' +
              '<td class="sub">' + E(DB.evento(a.eventoId)?.titulo || '—') + '</td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '</td>' +
              '<td class="num">' + c.cargaHoraria + 'h</td>' +
              '<td class="mono">' + E(c.codigo) + '</td>' +
              '<td style="text-align:right"><a class="btn btn-sm btn-dark" href="#/certificado/' + c.id + '">Abrir PDF</a></td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }

      if (aba === 'ac') {
        const linhas = DB.registrosAC(u.id);
        const totalAC = DB.totalHorasAC(u.id, 'ac');
        const totalAPO = DB.totalHorasAC(u.id, 'apo');
        h += '<div class="grid g2" style="margin-bottom:16px">' +
          stat('Horas de AC', totalAC + 'h', 'participação e voluntariado') +
          stat('Horas de APO', totalAPO + 'h', 'stricto sensu') + '</div>';
        h += '<div class="card"><div class="card-head"><div><h2>Extrato de participação</h2></div>' +
          '<div class="right"><button class="btn btn-sm" onclick="window.print()">Imprimir extrato</button></div></div><div class="card-body tight">';
        if (!linhas.length) h += UI.vazio('🧾', 'Nenhum registro ainda');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Data</th><th>Evento</th><th>Atividade / função</th><th>Origem</th><th>Tipo</th><th class="num">Horas</th><th>Comprovante</th></tr></thead><tbody>';
          linhas.forEach(l => {
            h += '<tr><td class="nowrap">' + DB.fmtData(l.data) + '</td>' +
              '<td class="sub">' + E(l.evento) + '</td>' +
              '<td style="font-weight:550">' + E(l.atividade) + '</td>' +
              '<td>' + ({ voluntariado: '<span class="badge brand">Voluntariado</span>',
                          manual: '<span class="badge">Lançamento manual</span>' }[l.origem] ||
                        '<span class="badge info">Participação</span>') +
                (l.pendente ? ' <span class="badge warn">' +
                  (l.origem === 'voluntariado' ? 'horas a validar' : 'pendente') + '</span>' : '') + '</td>' +
              '<td><span class="tag">' + (l.tipo === 'apo' ? 'APO' : 'AC') + '</span></td>' +
              '<td class="num">' + (Number(l.horas || 0) ? l.horas + 'h' : '<span class="muted">a informar</span>') + '</td>' +
              '<td class="mono sub">' + (l.comprovante ? E(l.comprovante) : '—') + '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }
      return h;
    },
    mount: function (root) {
      UI.$$('[data-aba]', root).forEach(b => b.onclick = () => {
        App.aba = b.dataset.aba;
        const alvo = '#/minhas/' + b.dataset.aba;
        if (location.hash === alvo) App.render(); else App.ir(alvo);
      });
      ligarReconfirmacao(root);
      UI.$$('[data-confirmar-presenca]', root).forEach(b =>
        b.onclick = () => abrirConfirmacaoPresenca(b.dataset.confirmarPresenca));
      UI.$$('[data-cancelar]', root).forEach(b => b.onclick = () => {
        const i = DB.state().inscricoes.find(x => x.id === b.dataset.cancelar);
        const a = DB.atividade(i.atividadeId);
        UI.confirmar('Cancelar inscrição', 'Cancelar sua inscrição em <b>' + E(a.titulo) + '</b>?', async () => {
          const r = await cancelarSeguro(b.dataset.cancelar, 'participante');
          if (!r.ok) { App.render(); return UI.toast(r.msg, 'danger'); }
          UI.toast(r.msg, 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila.' : null);
          App.render();
        }, 'Cancelar inscrição', true);
      });
    }
  };
};
