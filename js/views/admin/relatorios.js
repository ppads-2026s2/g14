/* ============================================================
   F14 — Relatórios e auditoria
   ============================================================ */
/* ============================================================
   F14 — Relatórios e histórico
   ============================================================ */
Views.admin_relatorios = function () {
  return {
    titulo: 'Relatórios e histórico',
    crumb: 'Professor · Gestão',
    html: function () {
      const s = DB.state();
      const aba = App.aba || 'eventos';
      let h = '<div class="tabs">' +
        [['eventos', 'Histórico de eventos']].concat(RelatoriosEventos.ABAS)
          .concat([['participantes', 'Participantes'], ['auditoria', 'Registro de operações']])
          .map(t => '<button data-aba="' + t[0] + '" class="' + (aba === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') + '</div>';

      if (aba === 'eventos') {
        const f = App.relFiltro || {};
        h += '<div class="filters">' +
          '<select id="hEvento"><option value="">Todos os eventos</option>' + UI.optEventos(f.evento) + '</select>' +
          '<select id="hTipo"><option value="">Todos os tipos</option>' +
            Object.keys(UI.CATEGORIAS).map(k => '<option value="' + k + '"' + (f.tipo === k ? ' selected' : '') + '>' + UI.CATEGORIAS[k].nome + '</option>').join('') + '</select>' +
          '<label class="txt-sub" for="hDe">de</label><input type="date" id="hDe" aria-label="Período: de" value="' + (f.de || '') + '" style="max-width:160px">' +
          '<label class="txt-sub" for="hAte">até</label><input type="date" id="hAte" aria-label="Período: até" value="' + (f.ate || '') + '" style="max-width:160px">' +
          '<button class="btn btn-sm" id="hLimpar">Limpar</button>' +
          '</div>';
        h += '<div class="card"><div class="card-head"><div><h2>Eventos e atividades realizadas</h2>' +
          '</div>' +
          '<div class="right"><button class="btn btn-sm" id="relCsv">Exportar CSV</button>' +
          '<button class="btn btn-sm" onclick="window.print()">Imprimir</button></div></div><div class="card-body tight">' +
          '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Data</th><th>Local</th>' +
          '<th class="num">Inscritos</th><th class="num">Presentes</th><th class="num">Certificados</th>' +
          '<th class="num">Voluntários</th><th class="num">Fotos</th><th>Situação</th></tr></thead><tbody>';
        const filtradas = s.atividades.filter(a =>
          (!f.evento || a.eventoId === f.evento) &&
          (!f.tipo || a.categoria === f.tipo) &&
          (!f.de || String(a.inicio).slice(0, 10) >= f.de) &&
          (!f.ate || String(a.inicio).slice(0, 10) <= f.ate)
        ).sort((a, b) => a.inicio < b.inicio ? 1 : -1);
        filtradas.forEach(a => {
          const ev = DB.evento(a.eventoId);
          h += '<tr><td style="font-weight:600">' + E(a.titulo) +
              '<div class="sub">' + E(ev ? ev.sigla : '—') + ' · ' + UI.cat(a.categoria).nome + ' · ' + a.cargaHoraria + 'h</div></td>' +
            '<td class="nowrap">' + DB.fmtData(a.inicio) + '</td><td>' + E(UI.local(a)) + '</td>' +
            '<td class="num">' + DB.confirmadas(a.id) + '</td>' +
            '<td class="num">' + DB.presencasDaAtividade(a.id).length + '</td>' +
            '<td class="num">' + s.certificados.filter(c => c.atividadeId === a.id && !c.revogado).length + '</td>' +
            '<td class="num">' + (s.voluntarios.filter(v => v.atividadeId === a.id || v.eventoId === a.eventoId).length || '—') + '</td>' +
            '<td class="num">' + (s.evidencias.filter(e => e.atividadeId === a.id).length || '—') + '</td>' +
            '<td>' + UI.badgeSituacao(DB.situacao(a)) + '</td></tr>';
        });
        h += '</tbody></table>';
        if (!filtradas.length)
          h += UI.vazio('🗂️', 'Nenhuma atividade no período', 'Ajuste os filtros.');
        h += '</div></div></div>';
      }

      if (aba === 'participantes') {
        h += '<div class="filters"><input type="search" id="rBusca" placeholder="Buscar por nome ou RA…" value="' + E(App.relBusca || '') + '"></div>';
        const q = (App.relBusca || '').toLowerCase();
        const us = s.usuarios.filter(u => u.perfil === 'aluno')
          .filter(u => !q || (u.nome + ' ' + (u.ra || '')).toLowerCase().includes(q));
        h += '<div class="card"><div class="card-body tight"><div class="table-wrap"><table>' +
          '<thead><tr><th>Participante</th><th>RA</th><th>Unidade</th><th class="num">Inscrições</th>' +
          '<th class="num">Presenças</th><th class="num">Certificados</th><th class="num">Horas AC</th></tr></thead><tbody>';
        us.slice(0, 60).forEach(u => {
          h += '<tr><td style="font-weight:600">' + E(u.nome) +
            '<div class="sub">' + E(u.email) + '</div></td>' +
            '<td class="mono">' + E(u.ra || '—') + '</td><td>' + E(u.unidade) + '</td>' +
            '<td class="num">' + s.inscricoes.filter(i => i.usuarioId === u.id && i.status !== 'cancelada').length + '</td>' +
            '<td class="num">' + s.presencas.filter(p => p.usuarioId === u.id).length + '</td>' +
            '<td class="num">' + DB.certificadosDoUsuario(u.id).length + '</td>' +
            '<td class="num">' + DB.totalHorasAC(u.id) + 'h</td></tr>';
        });
        h += '</tbody></table></div>' + (us.length > 60 ? '<div class="txt-sub" style="padding:10px 14px">Exibindo 60 de ' + us.length + ' participantes.</div>' : '') + '</div></div>';

        const avulsas = (s.presencas || []).filter(p => p.avulso &&
          (!q || [p.avulso.nome, p.avulso.ra].some(valor => String(valor || '').toLowerCase().includes(q))));
        if (avulsas.length) {
          h += '<div class="card"><div class="card-head"><h2>Presenças sem inscrição</h2></div>' +
            '<div class="card-body table-wrap"><table><thead><tr><th>Participante</th><th>Atividade</th>' +
            '<th>Presença</th></tr></thead><tbody>' + avulsas.map(p =>
              '<tr><td>' + E(p.avulso.nome) + '</td><td>' +
              E(DB.atividade(p.atividadeId)?.titulo || 'Atividade indisponível') + '</td><td>' +
              (p.validada ? 'Validada' : 'A validar') + '</td></tr>').join('') + '</tbody></table></div></div>';
        }
      }

      if (aba === 'auditoria') {
        h += '<div class="card"><div class="card-head"><div><h2>Operações registradas</h2>' +
          '</div></div><div class="card-body">' +
          '<ul class="tl">' + s.log.slice(0, 40).map(l =>
            '<li><div class="tm">' + DB.fmtHora(l.quando) + '</div><div class="bd">' + E(l.acao) +
            '<div class="sub">' + DB.fmtData(l.quando) + (l.usuarioId ? ' · ' + E(DB.usuario(l.usuarioId)?.nome || l.usuarioId) : '') + '</div></div></li>').join('') +
          '</ul></div></div>';
      }
      /* US27 — inscrições, presenças, participação e conferência, por evento */
      if (RelatoriosEventos.ABAS.some(t => t[0] === aba)) h += RelatoriosEventos.html(aba);
      return h;
    },
    mount: function (root) {
      RelatoriosEventos.montar(root);
      UI.$$('[data-aba]', root).forEach(b => b.onclick = () => { App.aba = b.dataset.aba; App.render(); });
      const bs = UI.$('#rBusca', root);
      if (bs) bs.oninput = debounce(() => { App.relBusca = bs.value; App.render(true); }, 260);
      [['#hEvento', 'evento'], ['#hTipo', 'tipo'], ['#hDe', 'de'], ['#hAte', 'ate']].forEach(par => {
        const el = UI.$(par[0], root); if (!el) return;
        el.onchange = () => { App.relFiltro = Object.assign({}, App.relFiltro, { [par[1]]: el.value }); App.render(); };
      });
      if (UI.$('#hLimpar', root)) UI.$('#hLimpar', root).onclick = () => { App.relFiltro = {}; App.render(); };
      if (UI.$('#relCsv', root)) UI.$('#relCsv', root).onclick = () => {
        const linhas = [['Evento', 'Atividade', 'Data', 'Local', 'Inscritos', 'Presentes', 'Certificados', 'Situação']];
        const f2 = App.relFiltro || {};
        DB.state().atividades.filter(a =>
          (!f2.evento || a.eventoId === f2.evento) && (!f2.tipo || a.categoria === f2.tipo) &&
          (!f2.de || String(a.inicio).slice(0, 10) >= f2.de) && (!f2.ate || String(a.inicio).slice(0, 10) <= f2.ate)
        ).forEach(a => linhas.push([
          DB.evento(a.eventoId)?.titulo || '', a.titulo, a.inicio, UI.local(a),
          DB.confirmadas(a.id), DB.presencasDaAtividade(a.id).length,
          DB.state().certificados.filter(c => c.atividadeId === a.id).length, DB.situacao(a)
        ]));
        baixarCsv('relatorio-eventos.csv', linhas);
      };
    }
  };
};
