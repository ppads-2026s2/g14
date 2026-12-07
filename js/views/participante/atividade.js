/* ============================================================
   F06/F07 — Página da atividade, inscrição e mapa do campus
   ============================================================ */
/* ============================================================
   F06/F07/F15 — Detalhe da atividade e inscrição
   ============================================================ */
Views.atividade = function (params) {
  const a = DB.atividade(params.id);
  if (!a) return { titulo: 'Atividade não encontrada', html: () => UI.vazio('❓', 'Atividade não encontrada') };
  const ev = DB.evento(a.eventoId);
  return {
    titulo: a.titulo,
    crumb: 'Catálogo · ' + (ev ? ev.sigla : ''),
    html: function () {
      const sit = DB.situacao(a);
      const minha = App.usuario ? DB.inscricaoAtiva(a.id, App.usuario.id) : null;
      const loc = DB.local(a.localId);
      const rest = DB.vagasRestantes(a);
      const c = UI.cat(a.categoria), m = UI.mod(a.modalidade);
      const acesso = DB.linkLiberado(a);   // US25 — regra definida pelo organizador
      const vol = App.usuario ? DB.voluntarioDe(a.eventoId, App.usuario.id) : null;

      let h = '<div class="grid g-2-1">';

      /* coluna principal */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-body">' +
        '<div class="inline" style="margin-bottom:10px">' + UI.badgeSituacao(sit) +
          '<span class="tag">' + c.ic + ' ' + c.nome + '</span>' +
          '<span class="tag">' + a.cargaHoraria + 'h</span>' +
        '</div>' +
        '<h1 style="margin-bottom:8px">' + E(a.titulo) + '</h1>' +
        '<p class="muted" style="font-size:14px;line-height:1.65">' + E(a.descricao) + '</p>' +
        (a.convidados ? '<p style="font-size:13.5px;margin-top:10px"><b>Com:</b> ' + E(a.convidados) + '</p>' : '') +
        (ev ? '<p style="margin-top:12px"><a href="#/evento/' + ev.id + '">Ver a programação completa do ' + E(ev.sigla) + ' →</a></p>' : '') +
        '</div></div>';

      /* informações de local / acesso */
      h += '<div class="card"><div class="card-head"><h2>Quando e onde</h2></div><div class="card-body">' +
        '<dl class="kv">' +
        '<dt>Data</dt><dd>' + DB.fmtDiaSemana(a.inicio) + ', ' + DB.fmtData(a.inicio) + '</dd>' +
        '<dt>Horário</dt><dd>' + DB.fmtHora(a.inicio) + ' às ' + DB.fmtHora(a.fim) + '</dd>' +
        (a.modalidade !== 'digital' && loc
          ? '<dt>Local</dt><dd>' + E(loc.nome) + '<div class="txt-sub">' + E(loc.predio) + ' · ' + E(loc.sala) + '</div></dd>'
          : '<dt>Onde</dt><dd>' + m.ic + ' ' + m.nome + '</dd>') +
        '</dl>';

      /* US25 — link liberado no momento apropriado, conforme regra do organizador */
      if (a.modalidade !== 'presencial' && a.link) {
        h += '<div class="divider"></div>';
        if (!minha || minha.status !== 'confirmada') {
          h += UI.alerta('info', 'O link aparece aqui para quem tem inscrição confirmada.');
        } else if (!acesso.liberado) {
          h += UI.alerta('info', 'Link liberado a partir de <b>' + DB.fmtDataHora(acesso.abre) + '</b>.');
        } else {
          h += UI.alerta('ok', 'Acesso liberado: ' + (DB.linkWeb(a.link)
            ? '<a href="' + E(a.link) + '" target="_blank" rel="noopener">' + E(a.link) + '</a>' : E(a.link)));
        }
      }
      if (a.modalidade !== 'digital' && loc) h += '<div class="divider"></div>' + mapaCampus(loc);
      h += '</div></div>';
      /* materiais publicados desta atividade */
      h += cartaoMateriais('Materiais da atividade', DB.materiaisDaAtividade(a.id, true), DB.materiaisCarregados(App.usuario));
      h += '</div>';

      /* coluna lateral — inscrição */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><h2>Inscrição</h2></div><div class="card-body">';
      h += '<div style="margin-bottom:12px">' + UI.barraVagas(a) + '</div>';

      if (!App.usuario) {
        h += UI.alerta('info', 'Identifique-se para se inscrever.');
      } else if (App.ehProfessor()) {
        h += UI.alerta('info', 'Perfil administrativo — veja a <a href="#/admin/inscricoes/' + a.id + '">gestão de inscrições</a>.');
      } else if (minha) {
        if (minha.reconfirmacaoPendente) h += blocoReconfirmacao(a, minha);

        h += UI.alerta(minha.status === 'confirmada' ? 'ok' : (minha.status === 'espera' ? 'warn' : 'info'),
          minha.status === 'confirmada' ? 'Sua inscrição está <b>confirmada</b>.' :
          minha.status === 'espera' ? 'Na <b>fila de espera</b> — posição <b>' + minha.posicao + '</b> de ' +
            DB.naFila(a.id).length + '.' :
          'Participação <b>concluída</b>.');

        const pres = DB.presencaDe(a.id, App.usuario.id);
        if (minha.status === 'confirmada' && !pres) {
          h += blocoJanelaCheckin(a, minha);
          h += '<div class="qr-box" style="margin:12px 0">' + UI.qrSvg(minha.codigoCheckin, 150) +
            '<div class="qr-code-txt">' + E(minha.codigoCheckin) + '</div>' +
            '<div class="txt-sub" style="margin-top:5px">Alternativa ao crachá</div></div>';
        }
        if ((minha.status === 'confirmada' || minha.status === 'espera') && !pres &&
            (sit === 'aberta' || sit === 'lotada')) {
          if (a.permiteCancelamento)
            h += '<button class="btn btn-danger btn-block" data-cancelar="' + minha.id + '">Cancelar inscrição</button>';
          else h += '<div class="txt-sub">Esta atividade não permite cancelamento.</div>';
        }
        if (pres) {
          const cert = DB.certificadoDe(a.id, App.usuario.id);
          h += '<div class="divider"></div>' +
            UI.alerta(pres.validada ? 'ok' : 'warn',
              pres.validada
                ? 'Presença confirmada às <b>' + DB.fmtHora(pres.horario) + '</b> pela ' + (pres.metodo === 'nfc' ? 'carteirinha' : (pres.metodo === 'ead' ? 'transmissão (EaD)' : pres.metodo.toUpperCase())) + '.'
                : 'Presença registrada às <b>' + DB.fmtHora(pres.horario) + '</b>, <b>aguardando validação</b> do professor.');
          if (cert) h += '<a class="btn btn-dark btn-block" href="#/certificado/' + cert.id + '">Ver certificado</a>';
        }
      } else if (sit === 'aberta') {
        h += '<button class="btn btn-primary btn-block" data-inscrever="' + a.id + '">Inscrever-se</button>';
      } else if (sit === 'lotada' && a.filaHabilitada) {
        const fila = DB.naFila(a.id).length;
        h += UI.alerta('warn', 'Lotada. Na fila de espera você entraria na posição <b>' + (fila + 1) + '</b> — ' +
          'quem sai libera a vaga para o primeiro da fila.');
        h += '<button class="btn btn-dark btn-block" data-inscrever="' + a.id + '">Entrar na fila de espera</button>';
      } else if (sit === 'lotada') {
        h += UI.alerta('warn', 'Lotada, sem fila de espera. Acompanhe o catálogo: se as vagas forem ampliadas, ela reabre.');
      } else if (sit === 'cancelada') {
        h += UI.alerta('danger', 'Esta atividade foi <b>cancelada</b> pela organização.' +
          (a.motivoCancelamento ? ' Motivo: ' + E(a.motivoCancelamento) + '.' : ''));
      } else {
        h += UI.alerta('info', 'Esta atividade está <b>' + sit + '</b> e não aceita novas inscrições.');
      }
      h += '</div></div>';

      /* US22 — o aluno voluntário vê o vínculo logo abaixo da área de inscrição. */
      if (vol) h += cardVoluntario(vol);
      /* participação EaD — transmissão pela TV Mackenzie no YouTube */
      h += blocoParticipacaoEad(a);

      h += '</div></div>';
      return h;
    },
    mount: function (root) {
      garantirMateriais();
      ligarMateriais(root);
      const bi = UI.$('[data-inscrever]', root);
      if (bi) bi.onclick = async () => {
        bi.disabled = true;                       // evita duplo clique enquanto o banco responde
        let r;
        try { r = await DB.inscreverRemoto(a.id, App.usuario.id); }
        catch (e) { r = { ok: false, msg: 'Não foi possível concluir a inscrição: ' + (e && e.message || e) }; }
        if (!r.ok) UI.toast(r.msg, 'danger');
        else UI.toast(r.msg, r.tipo === 'espera' ? 'warn' : 'ok');
        App.render();
      };
      ligarReconfirmacao(root);
      ligarParticipacaoEad(root);
      const bp =UI.$('[data-confirmar-presenca]', root);
      if (bp) bp.onclick = () => abrirConfirmacaoPresenca(bp.dataset.confirmarPresenca);
      const bc = UI.$('[data-cancelar]', root);
      if (bc) bc.onclick = () => UI.confirmar('Cancelar inscrição',
        'Cancelar sua inscrição em <b>' + E(a.titulo) + '</b>? A vaga vai para o primeiro da fila.',
        async () => {
          const r = await cancelarSeguro(bc.dataset.cancelar, 'participante');
          if (!r.ok) { App.render(); return UI.toast(r.msg, 'danger'); }
          UI.toast(r.msg, 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila de espera.' : null);
          App.render();
        }, 'Cancelar inscrição', true);
    }
  };
};

/* ============================================================
   Campus Higienópolis — mapa oficial da universidade
   Imagem: img/mapa-campus.jpg (recorte do mapa publicado pelo Mackenzie).
   As posições abaixo são as dos marcadores numerados no próprio mapa.
   ============================================================ */
const PREDIOS = {
  'Prédio 19': { x: 42.2, y: 15.8, portaria: 'Portaria 01 ou 02 — Rua Itambé' },
  'Prédio 20': { x: 50.0, y: 26.4, portaria: 'Portaria 02 — Rua Itambé' },
  'Prédio 30': { x: 58.7, y: 46.1, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 31': { x: 71.1, y: 47.6, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 33': { x: 74.7, y: 54.3, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 41': { x: 90.2, y: 90.3, portaria: 'Portaria 07 — Rua da Consolação' },
  'Prédio 45': { x: 33.0, y: 21.8, portaria: 'Portaria 05 — Rua Piauí' },
  'Prédio 50': { x: 30.6, y: 59.4, portaria: 'Portaria 06 — Rua Piauí' }
};
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Universidade Presbiteriana Mackenzie, Rua da Consolação, 930, São Paulo');

function mapaCampus(loc) {
  const pos = PREDIOS[loc.predio];
  const pin = pos
    ? '<span class="mapa-pin" style="left:' + pos.x + '%;top:' + pos.y + '%">' +
        '<i></i><b>' + E(loc.predio) + '</b></span>'
    : '';

  return '<div class="mapa">' +
      '<img src="img/mapa-campus.jpg" alt="Mapa do campus Higienópolis da Universidade Presbiteriana Mackenzie" loading="lazy">' +
      pin +
      '<a class="mapa-zoom" href="img/mapa-campus-completo.jpg" target="_blank" rel="noopener" title="Abrir o mapa completo">⤢</a>' +
    '</div>' +
    '<div class="txt-sub" style="margin-top:9px;line-height:1.65">' +
      '<b>' + E(loc.predio) + '</b>' + (loc.edificio ? ' — ' + E(loc.edificio) : '') + ', ' + E(loc.sala) + '.' +
      (pos ? '<br>Entre pela <b>' + E(pos.portaria) + '</b>.' : '') +
      '<br><a href="img/mapa-campus-completo.jpg" target="_blank" rel="noopener">Mapa completo do campus</a>' +
      ' · <a href="' + MAPS_URL + '" target="_blank" rel="noopener">Abrir no Google Maps</a>' +
    '</div>';
}
