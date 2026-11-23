/* ============================================================
   F13 — Painel de indicadores
   ============================================================ */
/* ============================================================
   F13 — Dashboard gerencial
   ============================================================ */
Views.admin_dashboard = function () {
  return {
    titulo: 'Painel gerencial',
    crumb: 'Professor · Gestão',
    html: function () {
      const s = DB.state();
      const filtroEv = App.dashEvento || '';
      const ind = DB.indicadores(filtroEv || null);

      let h = '<div class="filters"><label class="txt-sub">Recorte:</label>' +
        '<select id="dEv"><option value="">Todos os eventos</option>' + UI.optEventos(filtroEv) + '</select>' +
        '<button class="btn btn-sm right" id="dCsv">Exportar indicadores</button></div>';

      const semDados = !ind.inscricoes && !ind.presentes;
      h += '<div class="grid g3" style="margin-bottom:20px">' +
        stat('Eventos', ind.eventos, ind.atividades + ' atividades') +
        stat('Inscritos', ind.inscricoes, ind.alunosAlcancados + ' alunos distintos') +
        stat('Presentes', ind.presentes, ind.comparecimento + '% de comparecimento' +
             (ind.presentesEad ? ' · ' + ind.presentesEad + ' pela transmissão (EaD)' : '')) +
        stat('Vagas oferecidas', ind.vagasTotais, ind.ocupacao + '% de ocupação') +
        stat('Em fila de espera', ind.espera, ind.cancelamentos + ' cancelamento(s)') +
        stat('Certificados', ind.certificados,
             ind.presencasPendentes ? ind.presencasPendentes + ' presença(s) a validar' : 'nada pendente') +
        '</div>';
      if (semDados)
        h += UI.alerta('info', 'Sem inscrições ou presenças neste recorte.');

      const atvs = s.atividades.filter(a => !filtroEv || a.eventoId === filtroEv)
        .sort((a, b) => DB.confirmadas(b.id) - DB.confirmadas(a.id)).slice(0, 7);
      const maxI = Math.max(1, ...atvs.map(a => DB.confirmadas(a.id)));

      h += '<div class="grid g-2-1">';
      h += '<div class="card"><div class="card-head"><h2>Participação por atividade</h2></div><div class="card-body">';
      if (!atvs.length) h += UI.vazio('📊', 'Sem atividades neste recorte');
      h += '<div class="bars">';
      atvs.forEach(a => {
        const c = DB.confirmadas(a.id), pr = DB.presencasDaAtividade(a.id).length;
        h += '<div class="bar-row"><div class="lb"><span>' + E(a.titulo.length > 50 ? a.titulo.slice(0, 48) + '…' : a.titulo) + '</span>' +
          '<b>' + c + ' · ' + pr + '</b></div>' +
          '<div class="bar"><i style="width:' + Math.round(c / maxI * 100) + '%"></i></div>' +
          '<div class="bar b2" style="margin-top:3px"><i style="width:' + Math.round(pr / maxI * 100) + '%"></i></div></div>';
      });
      h += '</div><div class="legend"><span><i style="background:#1a5fb4"></i>Inscritos</span>' +
        '<span><i style="background:#0f7a4d"></i>Presentes</span></div></div></div>';

      const porUnidade = {};
      s.presencas.filter(p => !filtroEv || DB.atividade(p.atividadeId)?.eventoId === filtroEv)
        .forEach(p => { const usr = DB.usuario(p.usuarioId); if (usr) porUnidade[usr.unidade] = (porUnidade[usr.unidade] || 0) + 1; });
      const maxU = Math.max(1, ...Object.values(porUnidade));
      h += '<div class="card"><div class="card-head"><h2>Alcance por unidade</h2></div><div class="card-body"><div class="bars">';
      Object.keys(porUnidade).sort((a, b) => porUnidade[b] - porUnidade[a]).forEach(k =>
        h += '<div class="bar-row"><div class="lb"><span>' + E(k) + '</span><b>' + porUnidade[k] + '</b></div>' +
          '<div class="bar b3"><i style="width:' + Math.round(porUnidade[k] / maxU * 100) + '%"></i></div></div>');
      if (!Object.keys(porUnidade).length) h += '<div class="muted">Sem presenças registradas ainda.</div>';
      h += '</div></div></div></div>';

      return h;
    },
    mount: function (root) {
      const sel = UI.$('#dEv', root);
      if (sel) sel.onchange = () => { App.dashEvento = sel.value; App.render(); };
      if (UI.$('#dCsv', root)) UI.$('#dCsv', root).onclick = () => {
        const ind = DB.indicadores(App.dashEvento || null);
        baixarCsv('indicadores.csv', [['Indicador', 'Valor']].concat(Object.keys(ind).map(k => [k, ind[k]])));
      };
    }
  };
};
