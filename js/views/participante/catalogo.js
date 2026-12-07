/* ============================================================
   F05 — Catálogo e descoberta
   ============================================================ */
/* ============================================================
   F05 — Catálogo e descoberta
   ============================================================ */
Views.catalogo = function (params) {
  const f = App.filtros;
  return {
    titulo: 'Catálogo de eventos',
    crumb: 'Participante',
    html: function () {
      const s = DB.state();
      // US07 — atividades canceladas saem do catálogo (ficam no histórico administrativo)
      let atvs = s.atividades.filter(a => a.status !== 'cancelada');

      if (f.busca) {
        const q = f.busca.toLowerCase();
        atvs = atvs.filter(a => (a.titulo + ' ' + a.descricao + ' ' + (a.convidados || '') + ' ' +
          (DB.evento(a.eventoId)?.titulo || '')).toLowerCase().includes(q));
      }
      if (f.categoria) atvs = atvs.filter(a => a.categoria === f.categoria);
      if (f.modalidade) atvs = atvs.filter(a => a.modalidade === f.modalidade);
      if (f.evento) atvs = atvs.filter(a => a.eventoId === f.evento);
      if (f.periodo === 'futuros') atvs = atvs.filter(a => new Date(a.fim) >= DB.agora());
      if (f.periodo === 'passados') atvs = atvs.filter(a => new Date(a.fim) < DB.agora());
      if (f.periodo === 'disponiveis') atvs = atvs.filter(a => DB.situacao(a) === 'aberta');
      atvs.sort((a, b) => a.inicio < b.inicio ? -1 : 1);

      // Em cartaz: o que acontece primeiro aparece primeiro.
      const proximos = DB.eventosPorData(s.eventos.filter(e => new Date(e.dataFim) >= DB.agora() && e.status !== 'cancelado'), true);

      let h = '';

      /* destaque dos eventos principais */
      h += '<h2 style="margin-bottom:12px">Eventos em cartaz</h2><div class="ev-grid" style="margin-bottom:26px">';
      proximos.forEach(ev => {
        const lista = DB.atividadesDoEvento(ev.id);
        const abertas = lista.filter(a => DB.situacao(a) === 'aberta').length;
        h += '<div class="ev-card" data-ir="#/evento/' + ev.id + '">' +
          '<div class="ev-cover" style="background:linear-gradient(135deg,' + ev.cor + ',' + sombra(ev.cor) + ')">' +
            '<span class="when">' + UI.dataCalendario(ev.dataInicio, true) + ' – ' + UI.dataCalendario(ev.dataFim, true) + '</span>' +
            '<span class="kind">' + E(ev.sigla) + '</span></div>' +
          '<div class="ev-body"><div class="ttl">' + E(ev.titulo) + '</div></div>' +
          '<div class="ev-foot"><span class="tag">' + lista.length + ' atividades</span>' +
            (abertas ? '<span class="badge ok"><i class="dot"></i>' + abertas + ' com inscrição</span>' : '') +
            '<span class="right muted">→</span></div></div>';
      });
      h += '</div>';

      /* filtros */
      h += '<h2 style="margin-bottom:12px">Todas as atividades</h2>';
      h += '<div class="filters">' +
        '<input type="search" id="fBusca" placeholder="Buscar atividade ou palestrante…" value="' + E(f.busca || '') + '">' +
        '<select id="fCategoria"><option value="">Todos os tipos</option>' +
          Object.keys(UI.CATEGORIAS).map(k => '<option value="' + k + '"' + (f.categoria === k ? ' selected' : '') + '>' + UI.CATEGORIAS[k].nome + '</option>').join('') + '</select>' +
        '<select id="fPeriodo">' +
          [['futuros','Próximas'],['disponiveis','Com vaga'],['passados','Já realizadas'],['','Todas']]
            .map(o => '<option value="' + o[0] + '"' + (f.periodo === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
        (f.evento ? '<button class="btn btn-sm" id="fLimpar">Limpar filtros</button>' : '') +
        '<span class="right muted">' + atvs.length + ' atividade(s)</span>' +
        '</div>';

      h += atvs.length ? '<div class="ev-grid">' + atvs.map(cardAtividade).join('') + '</div>'
                       : UI.vazio('🔎', 'Nenhuma atividade encontrada', 'Ajuste os filtros para ver outras opções.');
      return h;
    },
    mount: function (root) {
      const set = (id, campo) => {
        const el = UI.$('#' + id, root); if (!el) return;
        el.onchange = () => { App.filtros[campo] = el.value; App.render(); };
        if (el.type === 'search') el.oninput = debounce(() => { App.filtros[campo] = el.value; App.render(true); }, 260);
      };
      set('fBusca', 'busca'); set('fCategoria', 'categoria'); set('fPeriodo', 'periodo');
      const lp = UI.$('#fLimpar', root);
      if (lp) lp.onclick = () => { App.filtros = { periodo: 'futuros' }; App.render(); };
    }
  };
};

function cardAtividade(a) {
  const ev = DB.evento(a.eventoId);
  const sit = DB.situacao(a);
  const c = UI.cat(a.categoria), m = UI.mod(a.modalidade);
  const minha = App.usuario ? DB.inscricaoAtiva(a.id, App.usuario.id) : null;
  return '<div class="ev-card" data-ir="#/atividade/' + a.id + '">' +
    '<div class="ev-cover" style="background:linear-gradient(135deg,' + (ev ? ev.cor : '#444') + ',' + sombra(ev ? ev.cor : '#444444') + ')">' +
      '<span class="when">' + DB.fmtDataCurta(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</span>' +
      '<span class="kind">' + c.ic + ' ' + c.nome + '</span></div>' +
    '<div class="ev-body">' +
      '<div class="ttl">' + E(a.titulo) + '</div>' +
      '<div class="ev-meta">' +
        '<div><span>🗓️</span>' + E(DB.fmtPeriodo(a.inicio, a.fim)) + '</div>' +
        '<div><span>' + m.ic + '</span>' + E(UI.local(a)) + '</div>' +
      '</div>' +
      UI.barraVagas(a) +
    '</div>' +
    '<div class="ev-foot">' + UI.badgeSituacao(sit) +
      (minha ? UI.badgeInscricao(minha.status) : '') +
      '<span class="right muted">' + a.cargaHoraria + 'h</span></div></div>';
}
