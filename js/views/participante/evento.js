/* ============================================================
   F06 — Página do evento
   ============================================================ */
/* ============================================================
   Detalhe do evento
   ============================================================ */
Views.evento = function (params) {
  const ev = DB.evento(params.id);
  if (!ev) return { titulo: 'Evento não encontrado', html: () => UI.vazio('❓', 'Evento não encontrado') };
  return {
    titulo: ev.titulo, crumb: 'Catálogo · ' + ev.sigla,
    sub: ev.descricao,
    html: function () {
      const atvs = DB.atividadesDoEvento(ev.id);
      const ind = DB.indicadores(ev.id);
      const vol = App.usuario ? DB.voluntarioDe(ev.id, App.usuario.id) : null;
      let h = '<div class="grid g-2-1">';
      h += '<div><div class="card"><div class="card-head"><div><h2>Programação</h2>' +
        '<div class="sub">' + atvs.length + ' atividades</div></div></div>' +
        '<div class="card-body tight">';
      if (!atvs.length) h += UI.vazio('📭', 'Nenhuma atividade cadastrada ainda');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Data e horário</th><th>Local</th><th class="num">Vagas</th><th>Situação</th></tr></thead><tbody>';
        atvs.forEach(a => {
          const c = UI.cat(a.categoria);
          h += '<tr style="cursor:pointer" data-ir="#/atividade/' + a.id + '">' +
            '<td><div style="font-weight:600">' + c.ic + ' ' + E(a.titulo) + '</div>' +
              '<div class="sub">' + c.nome + ' · ' + a.cargaHoraria + 'h' + (a.convidados ? ' · ' + E(a.convidados) : '') + '</div></td>' +
            '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
            '<td>' + UI.mod(a.modalidade).ic + ' ' + E(UI.local(a)) + '</td>' +
            '<td class="num nowrap">' + (a.vagas === null ? '<span class="tag">ilimitado</span>' : DB.confirmadas(a.id) + '/' + a.vagas) + '</td>' +
            '<td>' + UI.badgeSituacao(DB.situacao(a)) + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';
      // materiais publicados (slides, PDFs, vídeos, fotos) — coluna principal, abaixo da programação
      h += '<div style="margin-top:18px">' + cartaoMateriais('Materiais do evento',
        DB.materiaisDoEvento(ev.id, true), DB.materiaisCarregados(App.usuario)) + '</div>';
      h += '</div>';

      h += '<div class="stack">' +
        (vol ? cardVoluntario(vol) : '') +
        '<div class="card"><div class="card-head"><h2>Sobre o evento</h2></div><div class="card-body">' +
          '<dl class="kv">' +
            '<dt>Período</dt><dd>' + UI.dataCalendario(ev.dataInicio) + ' a ' + UI.dataCalendario(ev.dataFim) + '</dd>' +
            '<dt>Situação</dt><dd>' + E(ev.status) + '</dd>' +
            '<dt>Público</dt><dd>' + E(ev.publico) + '</dd>' +
            '<dt>Coordenação</dt><dd>' + E(DB.usuario(ev.organizadorId)?.nome || '—') + '</dd>' +
          '</dl></div></div>' +
        '<div class="grid g2">' +
          stat('Atividades', ind.atividades) + stat('Inscritos', ind.inscricoes) +
          stat('Presenças', ind.presentes) + stat('Certificados', ind.certificados) +
        '</div>' +
        (DB.state().evidencias.filter(x => x.eventoId === ev.id).length ?
          '<div class="card"><div class="card-head"><h2>Registro do evento</h2></div><div class="card-body">' +
          '<div class="photo-grid">' + DB.state().evidencias.filter(x => x.eventoId === ev.id).slice(0, 4).map(fotoMini).join('') + '</div></div></div>' : '') +
        '</div>';
      h += '</div>';
      return h;
    },
    mount: function (root) {
      garantirMateriais();
      ligarMateriais(root);
    }
  };
};
