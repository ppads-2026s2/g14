/* ============================================================
   F03 — Agenda e disponibilidade
   ============================================================ */
/* ============================================================
   F03 — Disponibilidade e conflitos de agenda
   ============================================================ */
Views.admin_agenda = function () {
  return {
    titulo: App.pode('locais') ? 'Agenda e ocupação' : 'Agenda e disponibilidade',
    crumb: 'Professor',
    sub: 'O que já está reservado e onde ainda há espaço.',
    html: function () {
      const busca = App.agendaBusca || {};
      const semana = App.semana || inicioSemana(DB.agora());

      let h = '<div class="grid g-1-2" style="margin-bottom:20px">';

      /* consulta de disponibilidade */
      h += '<div class="card"><div class="card-head"><div><h2>Consultar disponibilidade</h2>' +
        '</div></div><div class="card-body">' +
        '<div class="field"><label>Data</label><input type="date" id="qData" value="' + (busca.data || '2026-09-23') + '"></div>' +
        '<div class="row"><div class="field"><label>Início</label><input type="time" id="qIni" value="' + (busca.ini || '19:00') + '"></div>' +
        '<div class="field"><label>Término</label><input type="time" id="qFim" value="' + (busca.fim || '21:00') + '"></div></div>' +
        '<div class="field"><label>Público esperado <span class="muted">(opcional)</span></label>' +
        '<input type="number" id="qCap" min="1" value="' + (busca.cap === undefined ? 150 : busca.cap) + '" placeholder="Qualquer capacidade"></div>' +
        '<button class="btn btn-primary btn-block" id="qBuscar">Consultar locais livres</button>' +
        '</div></div>';

      /* resultado */
      h += '<div class="card"><div class="card-head"><h2>Resultado da consulta</h2></div><div class="card-body tight">';
      if (!busca.data) h += UI.vazio('🔍', 'Informe data e horário ao lado');
      else {
        const ini = busca.data + 'T' + busca.ini, fim = busca.data + 'T' + busca.fim;
        const res = DB.locaisDisponiveis(ini, fim, Number(busca.cap) || null);
        const livres = res.filter(r => r.disponivel);
        if (!livres.length) h += '<div style="padding:14px">' + UI.alerta('warn', 'Nenhum local livre em ' + DB.fmtData(ini) + ', das ' + busca.ini + ' às ' + busca.fim + '. Ajuste o horário ou o público.') + '</div>';
        h += '<div class="table-wrap"><table><thead><tr><th>Local</th><th class="num">Capacidade</th><th>Situação</th><th></th></tr></thead><tbody>';
        res.forEach(r => {
          h += '<tr><td><b>' + E(r.local.nome) + '</b><div class="sub">' + E(r.local.predio) + ' · ' + E(r.local.sala) + '</div></td>' +
            '<td class="num">' + (r.local.capacidade === null ? '<span class="tag">ilimitada</span>' : r.local.capacidade) + '</td>' +
            '<td>' + (r.disponivel ? '<span class="badge ok"><i class="dot"></i>Disponível</span>'
              : '<span class="badge danger"><i class="dot"></i>Indisponível</span><div class="sub">' +
                r.problemas.map(p => (p.rn ? p.rn + ': ' : '') + E(p.msg)).join('<br>') + '</div>') + '</td>' +
            '<td style="text-align:right">' + (r.disponivel && App.pode('criarEvento') ?
              '<button class="btn btn-sm btn-dark" data-agendar="' + r.local.id + '">Agendar aqui</button>' : '') + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div></div>';

      /* grade semanal */
      h += '<div class="card"><div class="card-head"><div><h2>Grade de ocupação</h2>' +
        '<div class="sub">Semana de ' + DB.fmtData(semana) + '</div></div>' +
        '<div class="right">' + (App.pode('locais') ? '<a class="btn btn-sm" href="#/admin/locais">Gerenciar locais</a>' : '') +
        '<button class="btn btn-sm" id="semAnt">← Semana anterior</button>' +
        '<button class="btn btn-sm" id="semHoje">Semana atual</button>' +
        '<button class="btn btn-sm" id="semProx">Próxima semana →</button></div></div>' +
        '<div class="card-body" style="overflow-x:auto">' + gradeSemanal(semana) +
        '<div class="legend"><span><i style="background:#1a5fb4"></i>Atividade agendada</span>' +
        '<span><i style="background:#5a6472"></i>Indisponibilidade do local</span>' +
        '<span><i style="background:#a8141f"></i>Atividade cancelada</span></div>' +
        '</div></div>';
      return h;
    },
    mount: function (root) {
      /* ── sincronização com Supabase ao entrar na agenda ── */
      if (DB.sincronizarSupabase && !App._agendaSincronizando) {
        App._agendaSincronizando = true;
        DB.sincronizarSupabase().then(function () {
          App._agendaSincronizando = false;
          App.render();
        }).catch(function () {
          App._agendaSincronizando = false;
        });
      }

      const b = UI.$('#qBuscar', root);
      if (b) b.onclick = () => {
        App.agendaBusca = {
          data: UI.$('#qData').value, ini: UI.$('#qIni').value,
          fim: UI.$('#qFim').value, cap: UI.$('#qCap').value
        };
        if (!App.agendaBusca.data || !App.agendaBusca.ini || !App.agendaBusca.fim)
          return UI.toast('Preencha data e horários.', 'danger');
        if (App.agendaBusca.fim <= App.agendaBusca.ini)
          return UI.toast('O término deve ser posterior ao início.', 'danger');
        App.render();
      };
      UI.$$('[data-agendar]', root).forEach(x => x.onclick = () => {
        const bq = App.agendaBusca;
        formAtividade(null, { localId: x.dataset.agendar, inicio: bq.data + 'T' + bq.ini, fim: bq.data + 'T' + bq.fim, vagas: bq.cap });
      });
      const mv = (dias) => { const d = new Date(App.semana || inicioSemana(DB.agora())); d.setDate(d.getDate() + dias); App.semana = d.toISOString().slice(0, 10); App.render(); };
      if (UI.$('#semAnt', root)) UI.$('#semAnt', root).onclick = () => mv(-7);
      if (UI.$('#semProx', root)) UI.$('#semProx', root).onclick = () => mv(7);
      if (UI.$('#semHoje', root)) UI.$('#semHoje', root).onclick = () => { App.semana = inicioSemana(DB.agora()); App.render(); };
      UI.$$('[data-slot]', root).forEach(s => s.onclick = () => App.ir('#/atividade/' + s.dataset.slot));
    }
  };
};

function inicioSemana(d) {
  const x = new Date(d); x.setDate(x.getDate() - x.getDay() + 1); return x.toISOString().slice(0, 10);
}
function gradeSemanal(inicioISO) {
  const locais = DB.state().locais.filter(l => l.ativo && l.tipo === 'fisico');
  const dias = [];
  for (let i = 0; i < 6; i++) { const d = new Date(inicioISO + 'T00:00'); d.setDate(d.getDate() + i); dias.push(d); }
  let h = '<div class="agenda" style="grid-template-columns:150px repeat(6,1fr)">';
  h += '<div class="cell hd">Local</div>';
  dias.forEach(d => h += '<div class="cell hd">' + DB.fmtDiaSemana(d) + '<small>' + DB.fmtDataCurta(d) + '</small></div>');
  locais.forEach(l => {
    h += '<div class="cell rowlb"><div><div style="font-weight:620">' + E(l.nome) + '</div>' +
      '<div class="sub" style="font-size:11px">' + l.capacidade + ' lugares</div></div></div>';
    dias.forEach(d => {
      const dia = d.toISOString().slice(0, 10);
      let c = '<div class="cell">';
      DB.state().atividades.filter(a => a.localId === l.id && String(a.inicio).slice(0, 10) === dia)
        .sort((a, b) => a.inicio < b.inicio ? -1 : 1)
        .forEach(a => {
          const cls = a.status === 'cancelada' ? 'slot cx' : 'slot';
          c += '<div class="' + cls + '" data-slot="' + a.id + '"><b>' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</b>' +
            E(a.titulo.length > 42 ? a.titulo.slice(0, 40) + '…' : a.titulo) + '</div>';
        });
      (l.bloqueios || []).forEach(b => {
        if (String(b.inicio).slice(0, 10) <= dia && dia <= String(b.fim).slice(0, 10))
          c += '<div class="slot blk"><b>Bloqueado</b>' + E(b.motivo) + '</div>';
      });
      c += '</div>'; h += c;
    });
  });
  h += '</div>';
  return h;
}
