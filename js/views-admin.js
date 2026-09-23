/* ============================================================
   views-admin.js — F02, F03, F04, F09, F10, F11, F12, F13, F14
   ============================================================ */

/* ============================================================
   F02 — Cadastro e gestão de locais
   ============================================================ */
Views.admin_locais = function () {
  return {
    titulo: 'Locais e auditórios',
    crumb: 'Professor · Cadastros',
    sub: 'Espaços que podem receber eventos.',
    acoes: '<button class="btn btn-primary" id="novoLocal">+ Novo local</button>',
    html: function () {
      const f = App.locaisFiltro || (App.locaisFiltro = { q: '', tipo: '', sit: '' });
      const todos = DB.state().locais;

      /* panorama do cadastro */
      const ativos = todos.filter(l => l.ativo);
      const lugares = ativos.reduce((s, l) => s + (l.capacidade || 0), 0);
      const bloqueios = todos.reduce((s, l) => s + (l.bloqueios || []).length, 0);
      const agendados = todos.reduce((s, l) => s + DB.agendamentosFuturos(l.id).length, 0);
      let h = '<div class="grid g4" style="margin-bottom:18px">' +
        stat('Locais cadastrados', todos.length,
             ativos.length + (ativos.length === 1 ? ' ativo · ' : ' ativos · ') +
             (todos.length - ativos.length) + (todos.length - ativos.length === 1 ? ' desativado' : ' desativados')) +
        stat('Lugares', lugares, 'em locais físicos ativos') +
        stat('Agendamentos futuros', agendados) +
        stat('Indisponibilidades', bloqueios) +
        '</div>';

      /* filtros */
      h += '<div class="filters">' +
        '<input type="search" id="lqBusca" placeholder="Buscar por nome, prédio ou recurso…" value="' + E(f.q) + '">' +
        '<select id="lqTipo"><option value="">Todos os tipos</option>' +
          '<option value="fisico"' + (f.tipo === 'fisico' ? ' selected' : '') + '>Físico</option>' +
          '<option value="digital"' + (f.tipo === 'digital' ? ' selected' : '') + '>Digital</option></select>' +
        '<select id="lqSit"><option value="">Ativos e desativados</option>' +
          '<option value="ativo"' + (f.sit === 'ativo' ? ' selected' : '') + '>Somente ativos</option>' +
          '<option value="inativo"' + (f.sit === 'inativo' ? ' selected' : '') + '>Somente desativados</option>' +
          '<option value="bloqueado"' + (f.sit === 'bloqueado' ? ' selected' : '') + '>Com indisponibilidade</option></select>' +
        '<a class="btn btn-sm right" href="#/admin/agenda">Ver grade de ocupação</a>' +
        '</div>';

      const q = DB.textoChave(f.q);
      const locais = todos.filter(l => {
        if (f.tipo && l.tipo !== f.tipo) return false;
        if (f.sit === 'ativo' && !l.ativo) return false;
        if (f.sit === 'inativo' && l.ativo) return false;
        if (f.sit === 'bloqueado' && !(l.bloqueios || []).length) return false;
        if (!q) return true;
        return DB.textoChave([l.nome, l.predio, l.edificio, l.sala, l.recursos].join(' ')).indexOf(q) >= 0;
      });

      h += '<div class="card"><div class="card-body tight">';
      if (!locais.length) {
        h += '<div style="padding:16px">' + UI.vazio('🏛️', 'Nenhum local com esse filtro',
          'Ajuste a busca ou cadastre um novo local.') + '</div>';
      } else {
        h += '<div class="table-wrap"><table>' +
          '<thead><tr><th>Local</th><th>Localização</th><th class="num">Capacidade</th>' +
          '<th>Próximo agendamento</th><th>Situação</th><th></th></tr></thead><tbody>';
        locais.forEach(l => {
          const futuros = DB.agendamentosFuturos(l.id);
          const prox = futuros[0];
          const historico = DB.state().atividades.filter(a => a.localId === l.id).length;
          const blk = (l.bloqueios || []);
          h += '<tr><td><div style="font-weight:600">' + E(l.nome) + '</div>' +
              '<div class="sub">' + (l.tipo === 'digital' ? 'Digital' : 'Físico') + ' · ' + E(l.recursos) + '</div></td>' +
            '<td>' + (l.tipo === 'digital' ? '<span class="muted">—</span>'
              : E(l.predio) + '<div class="sub">' + E(l.sala) + '</div>') + '</td>' +
            '<td class="num">' + (l.capacidade === null ? '<span class="tag">ilimitada</span>' : l.capacidade) + '</td>' +
            '<td>' + (prox
              ? DB.fmtDataCurta(prox.inicio) + ' · ' + DB.fmtHora(prox.inicio) +
                (futuros.length > 1 ? '<div class="sub">+' + (futuros.length - 1) + ' agendada(s)</div>' : '')
              : '<span class="muted">livre</span>') + '</td>' +
            '<td>' + (l.ativo ? '<span class="badge ok"><i class="dot"></i>Ativo</span>' : '<span class="badge">Desativado</span>') +
              (blk.length ? ' <span class="badge warn">' + blk.length + ' indisponibilidade(s)</span>' : '') + '</td>' +
            '<td class="nowrap" style="text-align:right">' +
              '<button class="btn btn-sm" data-editar="' + l.id + '">Editar</button> ' +
              '<button class="btn btn-sm" data-bloquear="' + l.id + '">Indisponibilidade</button> ' +
              '<button class="btn btn-sm" data-toggle="' + l.id + '">' + (l.ativo ? 'Desativar' : 'Reativar') + '</button>' +
              (historico ? '' : ' <button class="btn btn-sm btn-danger" data-excluir="' + l.id + '">Excluir</button>') +
            '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';
      return h;
    },
    mount: function (root) {
      const nv = UI.$('#novoLocal'); if (nv) nv.onclick = () => formLocal(null);
      const f = App.locaisFiltro;
      const bq = UI.$('#lqBusca', root);
      if (bq) bq.oninput = debounce(() => { f.q = bq.value; App.render(true); }, 260);
      const bt = UI.$('#lqTipo', root); if (bt) bt.onchange = () => { f.tipo = bt.value; App.render(); };
      const bs = UI.$('#lqSit', root);  if (bs) bs.onchange = () => { f.sit = bs.value; App.render(); };

      UI.$$('[data-editar]', root).forEach(b => b.onclick = () => formLocal(DB.local(b.dataset.editar)));
      UI.$$('[data-toggle]', root).forEach(b => b.onclick = () => {
        const l = DB.local(b.dataset.toggle);
        const aplicar = () => {
          l.ativo = !l.ativo; DB.save();
          UI.toast('Local ' + (l.ativo ? 'reativado' : 'desativado') + '.', 'ok'); App.render();
        };
        const futuros = l.ativo ? DB.agendamentosFuturos(l.id) : [];
        if (futuros.length) {
          return UI.confirmar('Desativar ' + E(l.nome),
            '<b>' + futuros.length + ' atividade(s)</b> já estão agendadas neste local e continuarão marcadas:' +
            '<ul style="margin:9px 0 0;padding-left:18px">' +
              futuros.slice(0, 5).map(a => '<li>' + E(a.titulo) + ' — ' + DB.fmtData(a.inicio) + '</li>').join('') +
            '</ul>' + (futuros.length > 5 ? '<div class="txt-sub">e mais ' + (futuros.length - 5) + '…</div>' : '') +
            '<p style="margin-top:10px">Desativar impede apenas <b>novos</b> agendamentos. Deseja continuar?</p>',
            aplicar, 'Desativar mesmo assim', true);
        }
        aplicar();
      });
      UI.$$('[data-excluir]', root).forEach(b => b.onclick = () => {
        const l = DB.local(b.dataset.excluir);
        UI.confirmar('Excluir ' + E(l.nome),
          'O local nunca recebeu atividades. A exclusão não pode ser desfeita.',
          () => {
            const r = DB.removerLocal(l.id);
            if (r.erro) return UI.toast('Não foi possível excluir.', 'danger', r.erro);
            UI.toast('Local excluído.', 'ok', r.nome); App.render();
          }, 'Excluir local', true);
      });
      UI.$$('[data-bloquear]', root).forEach(b => b.onclick = () => formBloqueio(DB.local(b.dataset.bloquear)));
    }
  };
};

function formLocal(l) {
  const novo = !l;
  UI.modal({
    titulo: novo ? 'Novo local' : 'Editar local',
    sub: novo ? 'Cadastre uma sala, auditório ou ambiente digital.' : E(l.nome),
    corpo:
      '<div id="lAvisos"></div>' +
      '<div class="field"><label>Nome / identificação</label><input type="text" id="lNome" value="' + E(novo ? '' : l.nome) + '" placeholder="Ex.: Auditório João Calvino"></div>' +
      '<div class="row"><div class="field"><label>Tipo</label><select id="lTipo">' +
        '<option value="fisico"' + (!novo && l.tipo === 'fisico' ? ' selected' : '') + '>Físico</option>' +
        '<option value="digital"' + (!novo && l.tipo === 'digital' ? ' selected' : '') + '>Digital (sala virtual)</option></select></div>' +
      '<div class="field"><label>Capacidade</label><input type="number" id="lCap" min="1" value="' + (novo || l.capacidade === null ? '' : l.capacidade) + '" placeholder="Vazio = ilimitada">' +
        '<div class="help">Obrigatória em locais físicos.</div></div></div>' +
      '<div class="row"><div class="field"><label>Prédio</label><input type="text" id="lPredio" value="' + E(novo ? '' : l.predio) + '" placeholder="Prédio 31"></div>' +
      '<div class="field" style="flex:2"><label>Edifício</label><input type="text" id="lEd" value="' + E(novo ? '' : (l.edificio || '')) + '" placeholder="Ed. Paulo Breda Filho"></div>' +
      '<div class="field"><label>Sala / andar</label><input type="text" id="lSala" value="' + E(novo ? '' : l.sala) + '" placeholder="Térreo"></div></div>' +
      '<div class="field"><label>Recursos disponíveis</label><input type="text" id="lRec" value="' + E(novo ? '' : l.recursos) + '" placeholder="Projetor, som, transmissão"></div>' +
      (novo ? '' : '<label class="check"><input type="checkbox" id="lAtivo"' + (l.ativo ? ' checked' : '') +
        '><span><b>Local ativo</b> — pode receber novos agendamentos.</span></label>'),
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="lSalvar">Salvar</button>',
    aoAbrir: ov => {
      const g = id => ov.querySelector(id);
      const coletar = () => {
        const capRaw = g('#lCap').value;
        return {
          id: novo ? undefined : l.id,
          nome: g('#lNome').value.trim(),
          tipo: g('#lTipo').value,
          capacidade: capRaw === '' ? null : Number(capRaw),
          predio: g('#lPredio').value.trim() || '—',
          edificio: g('#lEd').value.trim(),
          sala: g('#lSala').value.trim() || '—',
          recursos: g('#lRec').value.trim() || '—',
          ativo: novo ? true : g('#lAtivo').checked
        };
      };
      const validar = (aoSalvar) => {
        const dd = coletar();
        const probs = DB.validarLocal(dd);
        const avisos = probs.length ? [] : DB.avisosLocal(dd);
        /* enquanto o nome está em branco não vale gritar: o campo ainda nem foi preenchido */
        if (!dd.nome && !aoSalvar) { g('#lAvisos').innerHTML = ''; return { dd, probs, avisos: [] }; }
        g('#lAvisos').innerHTML =
          probs.map(p => UI.alerta('danger', E(p.msg))).join('') +
          avisos.map(a => UI.alerta('warn', '<b>' + E(a.titulo) + '.</b> ' + E(a.msg))).join('');
        return { dd, probs, avisos };
      };
      ['#lNome', '#lCap', '#lTipo'].forEach(s => { g(s).onchange = () => validar(); });
      g('#lNome').oninput = debounce(validar, 300);

      g('#lSalvar').onclick = () => {
        const { dd, probs, avisos } = validar(true);
        if (probs.length) return UI.toast('Corrija o cadastro antes de salvar.', 'danger', probs[0].msg);
        const gravar = () => {
          DB.salvarLocal(dd);
          UI.fecharModal(); UI.toast('Local salvo.', 'ok', dd.nome); App.render();
        };
        if (avisos.length) {
          UI.fecharModal();
          return UI.confirmar(avisos[0].titulo,
            avisos.map(a => '<p style="margin:0 0 9px">' + E(a.msg) + '</p>').join('') +
            '<p style="margin-top:10px">Deseja salvar mesmo assim?</p>',
            gravar, 'Salvar mesmo assim', true);
        }
        gravar();
      };
      if (!novo) validar();
    }
  });
}

function formBloqueio(l, editando) {
  const lista = (l.bloqueios || []).map(b =>
    '<li><div class="inline"><div><b>' + E(b.motivo) + '</b><div class="sub">' +
    DB.fmtDataHora(b.inicio) + ' → ' + DB.fmtDataHora(b.fim) + '</div></div>' +
    '<span class="right mini-acao">' +
      '<button class="btn btn-sm" data-edb="' + b.id + '">Editar</button>' +
      '<button class="btn btn-sm btn-danger" data-rmb="' + b.id + '">Remover</button>' +
    '</span></div></li>').join('');
  const alvo = editando ? (l.bloqueios || []).find(b => b.id === editando) : null;
  UI.modal({
    titulo: 'Indisponibilidades — ' + l.nome,
    sub: 'Períodos em que o local não pode receber atividades.',
    corpo: '<ul class="list-clean">' + (lista || '<li class="muted">Nenhuma indisponibilidade registrada.</li>') + '</ul>' +
      '<div class="divider"></div>' +
      (alvo ? UI.alerta('info', 'Editando a indisponibilidade de <b>' + E(alvo.motivo) + '</b>.') : '') +
      '<div class="row"><div class="field"><label>Início</label><input type="datetime-local" id="bIni" value="' + (alvo ? UI.paraInput(alvo.inicio) : '') + '"></div>' +
      '<div class="field"><label>Término</label><input type="datetime-local" id="bFim" value="' + (alvo ? UI.paraInput(alvo.fim) : '') + '"></div></div>' +
      '<div class="field"><label>Motivo <span class="muted">(opcional)</span></label><input type="text" id="bMot" value="' + E(alvo ? alvo.motivo : '') + '" placeholder="Ex.: manutenção do sistema de som"></div>',
    acoes: '<button class="btn" data-fechar>Fechar</button>' +
           (alvo ? '<button class="btn" id="bCancelaEd">Cancelar edição</button>' : '') +
           '<button class="btn btn-primary" id="bAdd">' + (alvo ? 'Salvar alteração' : 'Registrar indisponibilidade') + '</button>',
    aoAbrir: ov => {
      ov.querySelectorAll('[data-rmb]').forEach(b => b.onclick = () => {
        DB.removerBloqueio(l.id, b.dataset.rmb); UI.fecharModal(); UI.toast('Indisponibilidade removida.', 'ok'); App.render();
      });
      ov.querySelectorAll('[data-edb]').forEach(b => b.onclick = () => formBloqueio(l, b.dataset.edb));
      const bc = ov.querySelector('#bCancelaEd');
      if (bc) bc.onclick = () => formBloqueio(l);
      ov.querySelector('#bAdd').onclick = () => {
        const i = ov.querySelector('#bIni').value, f = ov.querySelector('#bFim').value;
        const m = ov.querySelector('#bMot').value.trim() || 'Indisponível';
        if (!i || !f) return UI.toast('Informe o período do bloqueio.', 'danger');
        if (new Date(f) <= new Date(i)) return UI.toast('O término deve ser posterior ao início.', 'danger');
        const registrar = () => {
          if (alvo) DB.editarBloqueio(l.id, alvo.id, { inicio: i, fim: f, motivo: m });
          else DB.bloquearLocal(l.id, i, f, m);
          UI.fecharModal();
          UI.toast(alvo ? 'Indisponibilidade alterada.' : 'Indisponibilidade registrada.', 'ok');
          App.render();
        };
        const conflitos = DB.agendamentosNoPeriodo(l.id, i, f);
        if (conflitos.length) {
          UI.fecharModal();
          return UI.confirmar('Já há atividade neste período',
            '<b>' + conflitos.length + ' atividade(s)</b> estão agendadas em ' + E(l.nome) + ' dentro do período que você quer bloquear:' +
            '<ul style="margin:9px 0 0;padding-left:18px">' +
              conflitos.map(a => '<li>' + E(a.titulo) + ' — ' + DB.fmtData(a.inicio) + ', ' +
                DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</li>').join('') +
            '</ul>' +
            '<p style="margin-top:10px">O bloqueio <b>não cancela</b> essas atividades: você precisará remarcá-las ou cancelá-las. Registrar assim mesmo?</p>',
            registrar, 'Registrar o bloqueio', true);
        }
        registrar();
      };
    }
  });
}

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

/* ============================================================
   F04 — Eventos e atividades
   ============================================================ */
Views.admin_eventos = function () {
  return {
    titulo: 'Eventos e atividades',
    crumb: 'Professor',
    sub: null,
    acoes: App.pode('criarEvento')
      ? '<button class="btn" id="novoEvento">+ Novo evento</button>' +
        '<button class="btn btn-primary" id="novaAtividade">+ Nova atividade</button>'
      : '',
    html: function () {
      const s = DB.state();
      let h = '';
      s.eventos.forEach(ev => {
        const atvs = DB.atividadesDoEvento(ev.id);
        const ind = DB.indicadores(ev.id);
        h += '<div class="card" style="margin-bottom:18px"><div class="card-head">' +
          '<div style="width:5px;height:34px;border-radius:3px;background:' + ev.cor + '"></div>' +
          '<div><h2>' + E(ev.titulo) + '</h2><div class="sub">' + E(ev.sigla) + ' · ' +
            DB.fmtData(ev.dataInicio) + ' a ' + DB.fmtData(ev.dataFim) + ' · ' +
            E({ presencial: 'presencial', hibrido: 'híbrido', remoto: 'remoto' }[ev.modalidade] || 'presencial') +
            (ev.voluntariadoHabilitado ? ' · aceita voluntários' : '') + ' · ' +
            'coordenação: ' + E(DB.usuario(ev.organizadorId)?.nome || '—') +
            (function () {
              const eq = DB.organizadoresDoEvento(ev.id).filter(u => u.id !== ev.organizadorId);
              const vol = DB.voluntariosDoEvento(ev.id).length;
              return (eq.length ? ' · equipe: ' + eq.map(u => E(u.nome.split(' ')[0])).join(', ') : '') +
                     (vol ? ' · ' + vol + ' voluntário(s)' : '');
            })() + '</div></div>' +
          '<div class="right">' +
            '<span class="tag">' + ind.inscricoes + ' inscritos</span>' +
            (App.pode('gerenciarEvento') ? '<button class="btn btn-sm" data-edev="' + ev.id + '">Editar evento</button>' : '') +
            (App.pode('criarEvento') ? '<button class="btn btn-sm btn-dark" data-addatv="' + ev.id + '">+ Atividade</button>' : '') +
            (App.pode('cancelarEvento') && ev.status !== 'cancelado' && ev.status !== 'realizado'
              ? '<button class="btn btn-sm btn-danger" data-cxev="' + ev.id + '">Cancelar evento</button>' : '') +
          '</div></div><div class="card-body tight">';
        if (!atvs.length) h += UI.vazio('📭', 'Nenhuma atividade vinculada');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Quando</th><th>Local</th>' +
            '<th class="num">Vagas</th><th>Situação</th><th></th></tr></thead><tbody>';
          atvs.forEach(a => {
            const c = UI.cat(a.categoria);
            const fila = DB.naFila(a.id).length;
            const pres = DB.presencasDaAtividade(a.id).length;
            h += '<tr><td><div style="font-weight:600">' + c.ic + ' ' + E(a.titulo) + '</div>' +
              '<div class="sub">' + c.nome + ' · ' + a.cargaHoraria + 'h' +
              (a.motivoCancelamento ? '<br><span style="color:var(--brand)">Cancelada: ' + E(a.motivoCancelamento) + '</span>' : '') + '</div></td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
              '<td>' + E(UI.local(a)) + '</td>' +
              '<td class="num">' + (a.vagas === null ? '<span class="tag">sem limite</span>' : DB.confirmadas(a.id) + '/' + a.vagas) +
                (fila ? '<div class="sub">' + fila + ' na fila</div>' : '') +
                (pres ? '<div class="sub">' + pres + ' presentes</div>' : '') + '</td>' +
              '<td>' + UI.badgeSituacao(DB.situacao(a)) + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                (App.pode('inscricoes') ? '<a class="btn btn-sm" href="#/admin/inscricoes/' + a.id + '">Gerenciar</a> ' : '') +
                (App.pode('gerenciarEvento') ? '<button class="btn btn-sm" data-edatv="' + a.id + '">Editar</button> ' : '') +
                '<button class="btn btn-sm btn-ghost" data-menu="' + a.id + '">⋯</button>' +
              '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      });
      return h;
    },
    mount: function (root) {
      if (UI.$('#novoEvento')) UI.$('#novoEvento').onclick = () => formEvento(null);
      if (UI.$('#novaAtividade')) UI.$('#novaAtividade').onclick = () => formAtividade(null);
      UI.$$('[data-edev]', root).forEach(b => b.onclick = () => formEvento(DB.evento(b.dataset.edev)));
      UI.$$('[data-addatv]', root).forEach(b => b.onclick = () => formAtividade(null, { eventoId: b.dataset.addatv }));
      UI.$$('[data-edatv]', root).forEach(b => b.onclick = () => formAtividade(DB.atividade(b.dataset.edatv)));
      UI.$$('[data-menu]', root).forEach(b => b.onclick = () => menuAtividade(DB.atividade(b.dataset.menu)));
      UI.$$('[data-cxev]', root).forEach(b => b.onclick = () => formCancelamentoEvento(DB.evento(b.dataset.cxev)));
    }
  };
};

function menuAtividade(a) {
  const inscritos = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: a.titulo, sub: DB.situacao(a) + ' · ' + inscritos + ' inscritos' + (fila ? ' · ' + fila + ' na fila' : ''),
    largura: 'narrow',
    corpo: '<div class="stack">' +
      '<button class="btn btn-block" data-comunicar="1">📣 Comunicar os inscritos</button>' +
      '<a class="btn btn-block" href="#/admin/inscricoes/' + a.id + '">Inscrições e presenças</a>' +
      (App.pode('voluntarios') ? '<button class="btn btn-block" data-addvol="1">🤝 Adicionar voluntário</button>' : '') +
      (a.modalidade !== 'presencial' && a.link && !a.linkLiberadoManualmente
        ? '<button class="btn btn-block" data-liberarlink="1">🔗 Liberar o link agora</button>' : '') +
      (App.pode('gerenciarEvento')
        ? '<div class="divider"></div>' +
          ['aberta:Reabrir inscrições', 'encerrada:Encerrar inscrições', 'realizada:Marcar como realizada']
            .map(o => { const [v, t] = o.split(':');
              return '<button class="btn btn-block" data-st="' + v + '">' + t + '</button>'; }).join('')
        : '') +
      (App.pode('cancelarEvento') && a.status !== 'realizada'
        ? '<button class="btn btn-danger btn-block" data-cancelaratv="1">Cancelar atividade</button>'
        : (a.status === 'realizada' ? UI.alerta('info', 'Atividade já realizada — não pode ser cancelada.') : '')) +
      '</div>',
    acoes: '<button class="btn" data-fechar>Fechar</button>',
    aoAbrir: ov => {
      ov.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
        DB.mudarStatusAtividade(a.id, b.dataset.st);
        UI.fecharModal(); UI.toast('Atividade marcada como ' + b.dataset.st + '.', 'ok'); App.render();
      });
      ov.querySelector('[data-comunicar]').onclick = () => formComunicado(a);
      const bx = ov.querySelector('[data-cancelaratv]');
      if (bx) bx.onclick = () => formCancelamento(a);
      const bv = ov.querySelector('[data-addvol]');
      if (bv) bv.onclick = () => { UI.fecharModal(); formVoluntario(null, { eventoId: a.eventoId, atividadeId: a.id }); };
      const bl = ov.querySelector('[data-liberarlink]');
      if (bl) bl.onclick = () => {
        const n = DB.liberarLinkAgora(a.id);
        UI.fecharModal(); UI.toast('Link liberado.', 'ok', n + ' inscrito(s) avisado(s).'); App.render();
      };
    }
  });
}

/* ---------- Cancelamento com motivo e aviso automático ---------- */
function formCancelamento(a) {
  const conf = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: 'Cancelar atividade', sub: a.titulo,
    corpo:
      UI.alerta('danger', '<b>' + (conf + fila) + ' pessoa(s)</b> serão avisadas imediatamente: ' + conf +
        ' inscrito(s) confirmado(s)' + (fila ? ' e ' + fila + ' na fila de espera' : '') +
        '. Todas as inscrições serão canceladas e a atividade sai do catálogo.') +
      '<div class="field"><label>Motivo <span class="muted">(aparece no aviso aos alunos)</span></label>' +
      '<textarea id="cxMotivo" placeholder="Ex.: o palestrante precisou desmarcar."></textarea></div>',
    acoes: '<button class="btn" data-fechar>Voltar</button>' +
           '<button class="btn" id="cxRemarcar">Remarcar em vez de cancelar</button>' +
           '<button class="btn btn-primary" id="cxOk">Cancelar atividade e avisar</button>',
    aoAbrir: ov => {
      ov.querySelector('#cxRemarcar').onclick = () => { UI.fecharModal(); formAtividade(a); };
      ov.querySelector('#cxOk').onclick = () => {
        const motivo = ov.querySelector('#cxMotivo').value.trim();
        const r = DB.cancelarAtividade(a.id, motivo);
        if (r && r.erro) return UI.toast('Não foi possível cancelar', 'danger', r.erro);
        UI.fecharModal();
        UI.toast('Atividade cancelada.', 'warn', r + ' pessoa(s) avisada(s).');
        App.render();
      };
    }
  });
}

/* ---------- Cancelamento do evento inteiro ---------- */
function formCancelamentoEvento(ev) {
  const atvs = DB.atividadesDoEvento(ev.id).filter(a => a.status !== 'cancelada' && a.status !== 'realizada');
  const pessoas = atvs.reduce((n, a) => n + DB.inscricoesDaAtividade(a.id)
    .filter(i => i.status === 'confirmada' || i.status === 'espera').length, 0);
  UI.modal({
    titulo: 'Cancelar o evento inteiro', sub: ev.titulo,
    corpo:
      UI.alerta('danger', '<b>' + atvs.length + ' atividade(s)</b> ainda não realizadas serão canceladas e <b>' +
        pessoas + ' inscrição(ões)</b> serão desfeitas. Todos os envolvidos recebem aviso.') +
      '<ul class="list-clean">' + atvs.map(a => '<li>' + E(a.titulo) + '<div class="sub">' +
        DB.fmtData(a.inicio) + ' · ' + DB.confirmadas(a.id) + ' inscritos</div></li>').join('') + '</ul>' +
      '<div class="divider"></div>' +
      '<div class="field"><label>Motivo <span class="muted">(opcional)</span></label><textarea id="cvMotivo" placeholder="Ex.: greve de transporte na semana do evento."></textarea></div>',
    acoes: '<button class="btn" data-fechar>Voltar</button><button class="btn btn-primary" id="cvOk">Cancelar evento e avisar</button>',
    aoAbrir: ov => ov.querySelector('#cvOk').onclick = () => {
      const motivo = ov.querySelector('#cvMotivo').value.trim();
      const r = DB.cancelarEvento(ev.id, motivo);
      UI.fecharModal();
      UI.toast('Evento cancelado.', 'warn', r.atividades + ' atividade(s) e ' + r.notificados + ' aviso(s) enviados.');
      App.render();
    }
  });
}

/* ---------- Comunicado livre aos inscritos ---------- */
function formComunicado(a) {
  const conf = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: 'Comunicar os inscritos', sub: a.titulo,
    corpo:
      '<div class="field"><label>Assunto</label><input type="text" id="cmT" placeholder="Ex.: troca de sala"></div>' +
      '<div class="field"><label>Mensagem</label><textarea id="cmX" placeholder="Ex.: a atividade foi transferida para o Auditório Ruy Barbosa, no Prédio 44."></textarea></div>' +
      (fila ? '<label class="check"><input type="checkbox" id="cmFila" checked><span>Enviar também para as <b>' + fila + '</b> pessoas na fila de espera</span></label>' : '') +
      UI.alerta('info', 'O aviso aparece na caixa de avisos de <b>' + conf + '</b> inscrito(s) assim que você enviar.'),
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="cmOk">Enviar aviso</button>',
    aoAbrir: ov => ov.querySelector('#cmOk').onclick = () => {
      const t = ov.querySelector('#cmT').value.trim(), x = ov.querySelector('#cmX').value.trim();
      if (!t || !x) return UI.toast('Preencha assunto e mensagem.', 'danger');
      const incluiFila = ov.querySelector('#cmFila') ? ov.querySelector('#cmFila').checked : false;
      const n = DB.comunicar(a.id, t, x, incluiFila);
      UI.fecharModal(); UI.toast('Aviso enviado a ' + n + ' pessoa(s).', 'ok'); App.render();
    }
  });
}

function formEvento(ev) {
  const novo = !ev;
  UI.modal({
    titulo: novo ? 'Novo evento' : 'Editar evento',
    sub: 'O evento principal agrupa atividades e sessões.',
    corpo:
      '<div class="row"><div class="field" style="flex:3"><label>Título</label><input type="text" id="eTit" value="' + E(novo ? '' : ev.titulo) + '"></div>' +
      '<div class="field"><label>Sigla</label><input type="text" id="eSig" value="' + E(novo ? '' : ev.sigla) + '" placeholder="STI"></div></div>' +
      '<div class="field"><label>Descrição</label><textarea id="eDesc">' + E(novo ? '' : ev.descricao) + '</textarea></div>' +
      '<div class="row"><div class="field"><label>Data de início</label><input type="date" id="eIni" value="' + (novo ? '' : ev.dataInicio) + '"></div>' +
      '<div class="field"><label>Data de término</label><input type="date" id="eFim" value="' + (novo ? '' : ev.dataFim) + '"></div></div>' +
      '<div class="row"><div class="field"><label>Modalidade do evento</label><select id="eMod">' +
        [['presencial', 'Presencial'], ['hibrido', 'Híbrido'], ['remoto', 'Remoto']]
          .map(o => '<option value="' + o[0] + '"' + ((novo ? 'presencial' : ev.modalidade) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select><div class="help">As atividades vinculadas podem ter modalidade própria.</div></div>' +
      '<div class="field"><label>Coordenação</label><select id="eOrg">' + UI.optUsuarios(novo ? 'U2' : ev.organizadorId) + '</select></div>' +
      '<div class="field"><label>Situação</label><select id="eSt">' +
        ['rascunho', 'publicado', 'realizado', 'cancelado'].map(s => '<option' + (!novo && ev.status === s ? ' selected' : '') + '>' + s + '</option>').join('') +
        '</select></div></div>' +
      '<label class="check"><input type="checkbox" id="eVol"' + (novo || ev.voluntariadoHabilitado ? ' checked' : '') +
        '><span><b>Habilitar registro de voluntariado</b> neste evento — permite lançar horas de organização para alunos e professores.</span></label>' +
      '<div class="row"><div class="field"><label>Público</label><input type="text" id="ePub" value="' + E(novo ? 'Alunos da FCI' : ev.publico) + '"></div>' +
      '<div class="field"><label>Cor de identificação</label><input type="text" id="eCor" value="' + E(novo ? '#a8141f' : ev.cor) + '"></div></div>' +

      '<div class="divider"></div>' +
      '<div class="field"><label>Adicionar organizadores</label>' +
        '<div class="chips" id="eOrgChips"></div>' +
        '<div class="add-row">' +
          '<select id="eOrgSel">' + UI.optUsuarios(null, ['professor', 'organizador']) + '</select>' +
          '<button type="button" class="btn" id="eOrgAdd">Adicionar</button>' +
        '</div>' +
        '<div class="help">Equipe que opera este evento junto com a coordenação.</div></div>' +

      '<div class="field"><label>Inscrever voluntários</label>' +
        '<div id="eVolBox" class="box">' +
          '<div class="chips" id="eVolChips"></div>' +
          '<div class="add-row" style="margin-bottom:7px">' +
            '<select id="eVolSel" style="flex:2">' + UI.optUsuarios() + '</select>' +
            '<input type="text" id="eVolF" placeholder="Função" style="flex:2">' +
            '<input type="number" id="eVolH" placeholder="Horas" min="0.5" step="0.5" style="max-width:92px">' +
            '<button type="button" class="btn" id="eVolAdd">Inscrever</button>' +
          '</div>' +
          '<div class="help" id="eVolHelp">As horas podem ser informadas depois.</div>' +
        '</div></div>',
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="eSalvar">Salvar evento</button>',
    aoAbrir: ov => {
      /* --- organizadores --- */
      let orgs = (novo ? ['U2'] : (ev.organizadores || [ev.organizadorId])).filter(Boolean);
      const pintarOrgs = () => {
        ov.querySelector('#eOrgChips').innerHTML = orgs.length
          ? orgs.map(id => { const u = DB.usuario(id); if (!u) return '';
              return '<span class="chip"><span class="av">' + UI.iniciais(u.nome) + '</span><b>' + E(u.nome) + '</b>' +
                '<span class="fn">' + E(u.cargo || '') + '</span>' +
                '<button type="button" class="x" data-rmorg="' + id + '" title="Remover">&times;</button></span>'; }).join('')
          : '<span class="txt-sub">Nenhum organizador além da coordenação.</span>';
        ov.querySelectorAll('[data-rmorg]').forEach(b => b.onclick = () => {
          orgs = orgs.filter(x => x !== b.dataset.rmorg); pintarOrgs();
        });
      };
      ov.querySelector('#eOrgAdd').onclick = () => {
        const id = ov.querySelector('#eOrgSel').value;
        if (orgs.indexOf(id) >= 0) return UI.toast(DB.usuario(id).nome + ' já está na equipe.', 'warn');
        orgs.push(id); pintarOrgs();
      };
      pintarOrgs();

      /* --- voluntários (registro em lote na própria edição do evento) --- */
      let novosVol = [];
      const habilitado = () => ov.querySelector('#eVol').checked;
      const pintarVols = () => {
        const jaRegistrados = novo ? [] : DB.voluntariosDoEvento(ev.id);
        const chips = jaRegistrados.map(v => { const u = DB.usuario(v.usuarioId); if (!u) return '';
            return '<span class="chip"><span class="av">' + UI.iniciais(u.nome) + '</span><b>' + E(u.nome) + '</b>' +
              '<span class="fn">' + E(v.funcao) + (v.horas ? ' · ' + v.horas + 'h' : ' · horas a informar') + '</span>' +
              '<button type="button" class="x" data-rmvolev="' + v.id + '" title="Remover">&times;</button></span>'; })
          .concat(novosVol.map((v, k) => { const u = DB.usuario(v.usuarioId);
            return '<span class="chip novo"><span class="av">' + UI.iniciais(u.nome) + '</span><b>' + E(u.nome) + '</b>' +
              '<span class="fn">' + E(v.funcao) + (v.horas ? ' · ' + v.horas + 'h' : '') + ' · novo</span>' +
              '<button type="button" class="x" data-rmnovo="' + k + '" title="Remover">&times;</button></span>'; }));
        ov.querySelector('#eVolChips').innerHTML = chips.length ? chips.join('')
          : '<span class="txt-sub">Nenhum voluntário inscrito.</span>';
        ov.querySelectorAll('[data-rmvolev]').forEach(b => b.onclick = () => {
          DB.removerVoluntario(b.dataset.rmvolev); pintarVols();
        });
        ov.querySelectorAll('[data-rmnovo]').forEach(b => b.onclick = () => {
          novosVol.splice(Number(b.dataset.rmnovo), 1); pintarVols();
        });
      };
      const sincVol = () => {
        const on = habilitado();
        ov.querySelector('#eVolBox').classList.toggle('off', !on);
        ['#eVolSel', '#eVolF', '#eVolH', '#eVolAdd'].forEach(q => ov.querySelector(q).disabled = !on);
        ov.querySelector('#eVolHelp').textContent = on
          ? 'As horas podem ser informadas depois.'
          : 'Habilite o voluntariado acima para inscrever pessoas.';
      };
      ov.querySelector('#eVol').onchange = sincVol;
      ov.querySelector('#eVolAdd').onclick = () => {
        const id = ov.querySelector('#eVolSel').value;
        const fn = ov.querySelector('#eVolF').value.trim();
        const hr = ov.querySelector('#eVolH').value;
        if (!fn) return UI.toast('Informe a função do voluntário.', 'danger');
        if (!novo && DB.jaEhVoluntario(ev.id, id)) return UI.toast(DB.usuario(id).nome + ' já é voluntário deste evento.', 'warn');
        if (novosVol.some(v => v.usuarioId === id)) return UI.toast('Essa pessoa já está na lista.', 'warn');
        novosVol.push({ usuarioId: id, funcao: fn, horas: hr === '' ? null : Number(hr), tipo: 'ac' });
        ov.querySelector('#eVolF').value = ''; ov.querySelector('#eVolH').value = '';
        pintarVols();
      };
      sincVol(); pintarVols();

      ov.querySelector('#eSalvar').onclick = () => {
      const g = id => ov.querySelector(id).value.trim();
      if (!g('#eTit')) return UI.toast('Informe o título do evento.', 'danger');
      if (!g('#eIni') || !g('#eFim')) return UI.toast('Informe o período do evento.', 'danger');
      if (g('#eFim') < g('#eIni')) return UI.toast('O término deve ser posterior ao início.', 'danger');
      DB.salvarEvento({
        id: novo ? undefined : ev.id, titulo: g('#eTit'), sigla: g('#eSig') || 'EV',
        descricao: g('#eDesc'), dataInicio: g('#eIni'), dataFim: g('#eFim'),
        modalidade: g('#eMod'),
        voluntariadoHabilitado: ov.querySelector('#eVol').checked,
        organizadorId: g('#eOrg'), status: g('#eSt'), publico: g('#ePub'), cor: g('#eCor') || '#a8141f'
      });
      const alvo = novo ? DB.state().eventos[DB.state().eventos.length - 1] : ev;
      DB.definirOrganizadores(alvo.id, orgs);

      let msgVol = null;
      if (novosVol.length) {
        const r = DB.salvarVoluntariosEmLote(novosVol.map(v => Object.assign({ eventoId: alvo.id }, v)));
        msgVol = r.erro ? r.erro : r.registrados + ' voluntário(s) inscrito(s).';
      }
      UI.fecharModal(); UI.toast('Evento salvo.', 'ok', msgVol); App.render();
      };
    }
  });
}

function formAtividade(a, pre) {
  const novo = !a;
  const d = Object.assign({
    eventoId: DB.state().eventos[1].id, titulo: '', descricao: '', categoria: 'palestra',
    modalidade: 'presencial', localId: 'L2', link: '', inicio: '', fim: '', vagas: '',
    cargaHoraria: 2, filaHabilitada: true, permiteCancelamento: true, convidados: '',
    exigePresencaParaCertificado: true, apo: false
  }, a || {}, pre || {});

  const inscritosAtuais = novo ? 0 : DB.inscricoesDaAtividade(a.id)
    .filter(i => i.status === 'confirmada' || i.status === 'espera').length;

  UI.modal({
    titulo: novo ? 'Nova atividade' : 'Editar atividade',
    sub: 'Conflitos de horário, capacidade e duplicidade são verificados ao salvar.',
    largura: 'wide',
    corpo:
      (inscritosAtuais ? UI.alerta('warn', '<b>' + inscritosAtuais + ' pessoa(s)</b> já inscritas: mudar data, horário ou local ' +
        'obriga todas a <b>reconfirmar</b>.') : '') +
      '<div id="avisos"></div>' +
      '<div class="row"><div class="field" style="flex:2"><label>Evento principal</label><select id="aEv">' + UI.optEventos(d.eventoId) + '</select></div>' +
      '<div class="field"><label>Tipo de atividade</label><select id="aCat">' +
        Object.keys(UI.CATEGORIAS).map(k => '<option value="' + k + '"' + (d.categoria === k ? ' selected' : '') + '>' + UI.CATEGORIAS[k].nome + '</option>').join('') + '</select></div></div>' +
      '<div class="field"><label>Título</label><input type="text" id="aTit" value="' + E(d.titulo) + '"></div>' +
      '<div class="field"><label>Descrição</label><textarea id="aDesc">' + E(d.descricao) + '</textarea></div>' +
      '<div class="field"><label>Convidados / palestrantes</label><input type="text" id="aConv" value="' + E(d.convidados) + '"></div>' +
      '<div class="row"><div class="field"><label>Início</label><input type="datetime-local" id="aIni" value="' + UI.paraInput(d.inicio) + '"></div>' +
      '<div class="field"><label>Término</label><input type="datetime-local" id="aFim" value="' + UI.paraInput(d.fim) + '"></div>' +
      '<div class="field"><label>Carga horária (h)</label><input type="number" id="aCh" step="0.5" min="0.5" value="' + d.cargaHoraria + '"></div></div>' +
      '<div class="row"><div class="field"><label>Modalidade</label><select id="aMod">' +
        Object.keys(UI.MODALIDADES).map(k => '<option value="' + k + '"' + (d.modalidade === k ? ' selected' : '') + '>' + UI.MODALIDADES[k].nome + '</option>').join('') + '</select></div>' +
      '<div class="field" style="flex:2"><label>Local</label><select id="aLoc">' + UI.optLocais(d.localId, true) + '</select></div>' +
      '<div class="field"><label>Vagas</label><input type="number" id="aVagas" min="1" value="' + (d.vagas === null ? '' : d.vagas) + '" placeholder="Vazio = ilimitado">' +
        '<div class="help">Digital pode ficar sem limite.</div></div></div>' +
      '<div class="row"><div class="field" style="flex:3"><label>Link de acesso <span id="aLinkObrig" class="muted"></span></label>' +
        '<input type="text" id="aLink" value="' + E(d.link) + '" placeholder="https://teams.microsoft.com/..."></div>' +
      '<div class="field"><label>Liberar o link</label><select id="aLibMin">' +
        [[0, 'No horário de início'], [15, '15 min antes'], [30, '30 min antes'], [60, '1 hora antes'], [1440, '1 dia antes']]
          .map(o => '<option value="' + o[0] + '"' + (Number(d.liberarLinkMin === undefined ? 60 : d.liberarLinkMin) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select></div></div>' +
      '<div class="divider"></div>' +
      '<label class="check"><input type="checkbox" id="aFila"' + (d.filaHabilitada ? ' checked' : '') + '><span><b>Habilitar fila de espera</b> quando a atividade lotar.</span></label>' +
      '<label class="check"><input type="checkbox" id="aCanc"' + (d.permiteCancelamento ? ' checked' : '') + '><span><b>Permitir cancelamento</b> pelo aluno.</span></label>' +
      '<label class="check"><input type="checkbox" id="aPres"' + (d.exigePresencaParaCertificado ? ' checked' : '') + '><span><b>Exigir presença</b> para emitir o certificado.</span></label>' +
      '<label class="check"><input type="checkbox" id="aApo"' + (d.apo ? ' checked' : '') + '><span>Registrar como <b>APO</b> (stricto sensu) em vez de atividade complementar.</span></label>',
    acoes: '<button class="btn" data-fechar>Cancelar</button>' +
           '<button class="btn" id="aVerificar">Verificar conflitos</button>' +
           '<button class="btn btn-primary" id="aSalvar">Salvar atividade</button>',
    aoAbrir: ov => {
      const g = id => ov.querySelector(id);
      const coletar = () => ({
        id: novo ? undefined : a.id,
        eventoId: g('#aEv').value, titulo: g('#aTit').value.trim(), descricao: g('#aDesc').value.trim(),
        categoria: g('#aCat').value, modalidade: g('#aMod').value,
        localId: g('#aLoc').value, link: g('#aLink').value.trim(),
        liberarLinkMin: Number(g('#aLibMin').value),
        inicio: g('#aIni').value, fim: g('#aFim').value,
        vagas: g('#aVagas').value === '' ? null : Number(g('#aVagas').value),
        cargaHoraria: Number(g('#aCh').value) || 1,
        filaHabilitada: g('#aFila').checked, permiteCancelamento: g('#aCanc').checked,
        exigePresencaParaCertificado: g('#aPres').checked, apo: g('#aApo').checked,
        convidados: g('#aConv').value.trim()
      });
      const validar = () => {
        const dd = coletar();
        const probs = DB.validarAgendamento({
          localId: dd.localId, inicio: dd.inicio, fim: dd.fim, vagas: dd.vagas,
          modalidade: dd.modalidade, link: dd.link, ignorarAtividadeId: novo ? null : a.id
        });
        /* avisos só aparecem quando não há impedimento: primeiro o que bloqueia, depois o que pede confirmação */
        const avisos = probs.length ? [] : DB.avisosAgendamento({
          eventoId: dd.eventoId, titulo: dd.titulo, convidados: dd.convidados,
          inicio: dd.inicio, fim: dd.fim, localId: dd.localId, modalidade: dd.modalidade,
          ignorarAtividadeId: novo ? null : a.id
        });

        /* sala ocupada no mesmo dia e horário: oferecer saída em vez de só recusar */
        let saida = '';
        if (probs.some(p => p.rn === 'RN01')) {
          const alt = DB.alternativasDeLocal(dd.inicio, dd.fim, dd.vagas, dd.localId);
          saida = alt.length
            ? '<div class="alert info"><span class="ic">i</span><div>Livres nesse mesmo horário:' +
              '<div class="mini-acao" style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap">' +
              alt.slice(0, 5).map(l => '<button type="button" class="btn btn-sm" data-alt="' + l.id + '">' +
                E(l.nome) + (l.capacidade ? ' · ' + l.capacidade + ' lugares' : '') + '</button>').join('') +
              '</div></div></div>'
            : UI.alerta('info', 'Nenhum outro local está livre nesse horário. Mude o dia ou o horário, ' +
                'ou ofereça a atividade em formato digital.');
        }

        g('#avisos').innerHTML =
          probs.map(p => UI.alerta('danger', E(p.msg), p.rn)).join('') + saida +
          avisos.map(v => UI.alerta('warn', '<b>' + E(v.titulo) + '.</b> ' + E(v.msg))).join('') +
          (!probs.length && !avisos.length && dd.inicio
            ? UI.alerta('ok', 'Sem conflitos: o local está livre e comporta o público informado.') : '');

        ov.querySelectorAll('[data-alt]').forEach(b => b.onclick = () => {
          g('#aLoc').value = b.dataset.alt; validar();
        });
        return { dd, probs, avisos };
      };
      const sincLocal = () => {
        const m = g('#aMod').value;
        g('#aLinkObrig').textContent = m === 'presencial' ? '(não se aplica)' : '· obrigatório';
        g('#aLoc').innerHTML = UI.optLocais(g('#aLoc').value, m !== 'presencial');
        if (m === 'digital') { const dig = DB.state().locais.find(l => l.tipo === 'digital'); if (dig) g('#aLoc').value = dig.id; }
      };
      g('#aMod').onchange = () => { sincLocal(); validar(); };
      sincLocal();
      ['#aLoc', '#aIni', '#aFim', '#aVagas', '#aEv'].forEach(s => g(s).onchange = validar);
      g('#aLink').oninput = validar;
      g('#aTit').oninput = debounce(validar, 350);
      g('#aConv').oninput = debounce(validar, 350);
      g('#aVerificar').onclick = validar;
      g('#aSalvar').onclick = () => {
        const { dd, probs, avisos } = validar();
        if (!dd.titulo) return UI.toast('Informe o título da atividade.', 'danger');
        if (probs.length) return UI.toast('Corrija os conflitos antes de salvar.', 'danger', probs[0].msg);

        const gravar = () => {
          const r = DB.salvarAtividade(dd);
          UI.fecharModal();
          if (r.mudancas.length && r.notificados)
            UI.toast('Atividade remarcada — ' + r.notificados + ' pessoa(s) avisada(s).', 'warn',
              'Mudou: ' + r.mudancas.join('; ') + '. Aguardando reconfirmação.');
          else UI.toast('Atividade salva.', 'ok');
          if (r.promovidos.length)
            setTimeout(() => UI.toast(r.promovidos.length + ' pessoa(s) promovida(s) da fila de espera.', 'ok',
              r.promovidos.map(x => DB.usuario(x.usuarioId).nome).join(', ')), 700);
          App.render();
        };

        /* nada impede de salvar, mas há algo que o organizador precisa confirmar */
        if (avisos.length) {
          UI.fecharModal();
          return UI.confirmar(avisos[0].titulo,
            avisos.map(v => '<p style="margin:0 0 9px"><b>' + E(v.titulo) + '.</b> ' + E(v.msg) + '</p>').join('') +
            '<p style="margin-top:10px">Deseja agendar assim mesmo?</p>',
            gravar, 'Agendar mesmo assim', true);
        }
        gravar();
      };
      validar();
    }
  });
}

/* ============================================================
   Gestão de inscrições de uma atividade (F06/F07 lado organizador)
   ============================================================ */
Views.admin_inscricoes = function (params) {
  const a = DB.atividade(params.id);
  if (!a) return { titulo: 'Atividade', html: () => UI.vazio('❓', 'Atividade não encontrada') };
  return {
    titulo: a.titulo,
    crumb: 'Professor · Inscrições e presenças',
    sub: DB.fmtPeriodo(a.inicio, a.fim) + ' · ' + UI.local(a),
    acoes: '<button class="btn" id="comunicar">📣 Comunicar inscritos</button>' +
           (App.pode('voluntarios') ? '<button class="btn" id="addVol">+ Inscrever voluntário</button>' : '') +
           (App.pode('certificados') ? '<button class="btn btn-dark" id="emitir">Emitir certificados</button>' : ''),
    html: function () {
      const ins = DB.inscricoesDaAtividade(a.id);
      const fila = DB.naFila(a.id);
      const conf = ins.filter(i => i.status === 'confirmada' || i.status === 'concluida');
      const pres = DB.presencasDaAtividade(a.id);
      const pendentes = DB.presencasPendentes(a.id);
      const reconf = ins.filter(i => i.reconfirmacaoPendente);

      let h = '<div class="grid g4" style="margin-bottom:18px">' +
        stat('Confirmados', conf.length, a.vagas === null ? 'sem limite de vagas' : 'de ' + a.vagas + ' vagas') +
        stat('Fila de espera', fila.length, a.filaHabilitada ? 'fila habilitada' : 'fila desabilitada') +
        stat('Presenças', pres.length, pendentes.length ? pendentes.length + ' aguardando sua validação' :
             (conf.length ? Math.round(pres.length / conf.length * 100) + '% de comparecimento' : '')) +
        stat('Certificados', DB.state().certificados.filter(c => c.atividadeId === a.id && !c.revogado).length) +
        '</div>';

      if (pendentes.length)
        h += '<div class="alert warn"><span class="ic">!</span><div style="flex:1">' +
          '<b>' + pendentes.length + ' presença(s) aguardam validação</b> — sem isso o certificado não sai.</div>' +
          '<button class="btn btn-sm btn-dark" id="validarTodas">Validar todas</button></div>';

      if (reconf.length)
        h += UI.alerta('warn', '<b>' + reconf.length + ' inscrito(s)</b> ainda não reconfirmaram: ' +
          reconf.map(i => E(DB.usuario(i.usuarioId).nome)).join(', ') + '.');

      const j = DB.janelaCheckin(a);
      h += '<div class="janela ' + (j.aberta ? 'aberta' : (j.encerrada ? 'fechada' : '')) + '" style="margin-bottom:18px">' +
        '<span class="rel">' + (j.aberta ? '🔴' : (j.encerrada ? '🔒' : '🕐')) + '</span><div>' +
        '<b>' + (j.aberta ? 'Confirmação de presença aberta agora' : (j.encerrada ? 'Confirmação de presença encerrada' : 'A confirmação de presença abre ' + DB.fmtData(j.abre) + ', às ' + DB.fmtHora(j.abre))) + '</b>' +
        '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(j.abre) + ' às ' + DB.fmtHora(j.fecha) + '</div></div></div>';

      h += '<div class="card" style="margin-bottom:18px"><div class="card-head"><div><h2>Inscritos</h2>' +
        '<div class="sub">' + UI.badgeSituacao(DB.situacao(a)) + '</div></div>' +
        '<div class="right"><button class="btn btn-sm" id="expCsv">Exportar CSV</button></div></div><div class="card-body tight">';
      const ativos = ins.filter(i => i.status !== 'espera');
      if (!ativos.length) h += UI.vazio('👥', 'Nenhuma inscrição ainda');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Participante</th><th>RA</th>' +
          '<th>Inscrição</th><th>Situação</th><th>Presença</th><th></th></tr></thead><tbody>';
        ativos.forEach(i => {
          const u = DB.usuario(i.usuarioId);
          const p = pres.find(x => x.usuarioId === i.usuarioId);
          h += '<tr class="' + (p && !p.validada ? 'pendente' : '') + '"><td style="font-weight:600">' + E(u.nome) +
            (i.reconfirmacaoPendente ? ' <span class="badge warn">não reconfirmou</span>' : '') +
            '<div class="sub">' + E(u.email) + '</div></td>' +
            '<td class="mono">' + E(u.ra || '—') + '</td>' +
            '<td class="nowrap sub">' + DB.fmtDataHora(i.criadaEm) + (i.promovidaEm ? '<div class="sub">promovido da fila</div>' : '') + '</td>' +
            '<td>' + UI.badgeInscricao(i.status) + '</td>' +
            '<td>' + (p
              ? '<span class="badge ' + (p.validada ? 'ok' : 'warn') + '"><i class="dot"></i>' + DB.fmtHora(p.horario) + '</span>' +
                '<div class="sub">' + (p.metodo === 'nfc' ? 'carteirinha' : p.metodo.toUpperCase()) +
                ' · ' + (p.origem === 'aluno' ? 'pelo aluno' : 'pelo professor') +
                (p.validada ? '' : ' · <b>a validar</b>') + '</div>'
              : '<span class="muted">—</span>') + '</td>' +
            '<td class="nowrap" style="text-align:right">' +
              (p && !p.validada ? '<button class="btn btn-sm btn-primary" data-valpres="' + p.id + '">Validar</button> ' : '') +
              (p ? '<button class="btn btn-sm" data-rmpres="' + p.id + '">Remover</button> '
                 : '<button class="btn btn-sm" data-pres="' + i.usuarioId + '">Marcar presença</button> ') +
              (i.status !== 'cancelada' && !p ? '<button class="btn btn-sm btn-danger" data-cnc="' + i.id + '">Cancelar</button>' : '') +
            '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';

      h += '<div class="card"><div class="card-head"><h2>Fila de espera</h2></div><div class="card-body tight">';
      if (!fila.length) h += UI.vazio('⏳', 'Fila vazia');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th class="num">Posição</th><th>Participante</th><th>Entrou em</th><th></th></tr></thead><tbody>';
        fila.forEach(i => {
          const u = DB.usuario(i.usuarioId);
          h += '<tr><td class="num"><span class="badge warn">' + i.posicao + 'º</span></td>' +
            '<td style="font-weight:600">' + E(u.nome) + '<div class="sub">' + E(u.ra || u.email) + '</div></td>' +
            '<td class="sub">' + DB.fmtDataHora(i.criadaEm) + '</td>' +
            '<td style="text-align:right"><button class="btn btn-sm btn-dark" data-prom="' + i.id + '">Promover</button> ' +
            '<button class="btn btn-sm btn-danger" data-cnc="' + i.id + '">Remover</button></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';
      return h;
    },
    mount: function (root) {
      UI.$$('[data-cnc]', root).forEach(b => b.onclick = () => {
        const r = DB.cancelar(b.dataset.cnc, 'admin');
        if (!r.ok) return UI.toast(r.msg, 'danger');
        UI.toast('Inscrição cancelada.', 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' promovido da fila.' : null);
        App.render();
      });
      UI.$$('[data-prom]', root).forEach(b => b.onclick = () => {
        const i = DB.state().inscricoes.find(x => x.id === b.dataset.prom);
        const rest = DB.vagasRestantes(a);
        if (rest !== null && rest <= 0) return UI.toast('Não há vagas livres para promover.', 'danger');
        i.status = 'confirmada'; i.posicao = null; i.promovidaEm = DB.iso(new Date());
        DB.reordenarFila(a.id); DB.save();
        UI.toast(DB.usuario(i.usuarioId).nome + ' promovido para confirmado.', 'ok'); App.render();
      });
      UI.$$('[data-pres]', root).forEach(b => b.onclick = () => {
        const u = DB.usuario(b.dataset.pres);
        // o professor pode registrar manualmente mesmo fora da janela (operação de exceção)
        const r = DB.checkin(a.id, u.ra || u.cracha, u.ra ? 'manual' : 'nfc', App.usuario.id,
          { ignorarJanela: true, origem: 'operador' });
        UI.toast(r.msg, r.ok ? 'ok' : 'danger'); App.render();
      });
      UI.$$('[data-valpres]', root).forEach(b => b.onclick = () => {
        DB.validarPresenca(b.dataset.valpres, App.usuario.id);
        UI.toast('Presença validada.', 'ok'); App.render();
      });
      if (UI.$('#validarTodas', root)) UI.$('#validarTodas', root).onclick = () => {
        const n = DB.validarTodasPresencas(a.id, App.usuario.id);
        UI.toast(n + ' presença(s) validada(s).', 'ok'); App.render();
      };
      if (UI.$('#comunicar')) UI.$('#comunicar').onclick = () => formComunicado(a);
      UI.$$('[data-rmpres]', root).forEach(b => b.onclick = () => {
        DB.removerPresenca(b.dataset.rmpres); UI.toast('Presença removida.', 'warn'); App.render();
      });
      if (UI.$('#emitir')) UI.$('#emitir').onclick = () => {
        const r = DB.emitirCertificados(a.id);
        if (r.erro) return UI.toast('Não foi possível emitir', 'danger', r.erro);
        UI.toast(r.emitidos + ' certificado(s) emitido(s).', r.emitidos ? 'ok' : 'warn',
          (r.jaExistiam ? r.jaExistiam + ' já existiam. ' : '') +
          (r.pendentesValidacao ? r.pendentesValidacao + ' aguardam validação de presença. ' : '') +
          (r.semPresenca ? r.semPresenca + ' sem presença .' : ''));
        App.render();
      };
      if (UI.$('#addVol')) UI.$('#addVol').onclick = () =>
        formVoluntario(null, { eventoId: a.eventoId, atividadeId: a.id });
      if (UI.$('#expCsv')) UI.$('#expCsv').onclick = () => {
        const linhas = [['Nome', 'RA', 'E-mail', 'Unidade', 'Situação', 'Inscrito em', 'Presença']];
        DB.inscricoesDaAtividade(a.id).forEach(i => {
          const u = DB.usuario(i.usuarioId);
          const p = DB.state().presencas.find(x => x.atividadeId === a.id && x.usuarioId === i.usuarioId);
          linhas.push([u.nome, u.ra || '', u.email, u.unidade, i.status, i.criadaEm, p ? p.horario : '']);
        });
        baixarCsv('inscritos-' + a.id + '.csv', linhas);
      };
    }
  };
};

function baixarCsv(nome, linhas) {
  const csv = linhas.map(l => l.map(c => '"' + String(c === null || c === undefined ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  UI.toast('Arquivo ' + nome + ' gerado.', 'ok');
}

/* ============================================================
   F09 — Estação de check-in
   ============================================================ */
Views.admin_checkin = function () {
  return {
    titulo: 'Presenças e validação',
    crumb: 'Professor · Durante o evento',
    sub: null,
    html: function () {
      const s = DB.state();
      const atvId = App.checkinAtv || s.atividades.find(a => DB.situacao(a) === 'aberta')?.id || s.atividades[0].id;
      const a = DB.atividade(atvId);
      const metodo = App.checkinMetodo || 'qr';
      const pres = DB.presencasDaAtividade(atvId).sort((x, y) => x.horario < y.horario ? 1 : -1);
      const conf = DB.inscricoesDaAtividade(atvId).filter(i => i.status === 'confirmada' || i.status === 'concluida');

      let h = '<div class="grid g-1-2">';

      /* painel de leitura */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><h2>Atividade</h2></div><div class="card-body">' +
        '<div class="field"><label>Atividade</label><select id="ckAtv">' + UI.optAtividades(atvId) + '</select></div>' +
        '<dl class="kv"><dt>Quando</dt><dd>' + DB.fmtPeriodo(a.inicio, a.fim) + '</dd>' +
        '<dt>Local</dt><dd>' + E(UI.local(a)) + '</dd>' +
        '<dt>Confirmados</dt><dd>' + conf.length + '</dd>' +
        '<dt>Presentes</dt><dd>' + pres.length + ' (' + (conf.length ? Math.round(pres.length / conf.length * 100) : 0) + '%)</dd></dl>' +
        (function () {
          const j = DB.janelaCheckin(a);
          return '<div class="janela ' + (j.aberta ? 'aberta' : (j.encerrada ? 'fechada' : '')) + '" style="margin-top:12px">' +
            '<span class="rel">' + (j.aberta ? '🔴' : (j.encerrada ? '🔒' : '🕐')) + '</span><div>' +
            '<b>' + (j.aberta ? 'Check-in aberto' : (j.encerrada ? 'Check-in encerrado' : 'Abre às ' + DB.fmtHora(j.abre))) + '</b>' +
            '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(j.abre) + ' – ' + DB.fmtHora(j.fecha) + '</div></div></div>';
        })() +
        '</div></div>';

      h += '<div class="card"><div class="card-head"><h2>Leitura do identificador</h2></div><div class="card-body">' +
        '<div class="tabs" style="margin-bottom:14px">' +
          [['nfc', '📡 Crachá NFC/MIFARE'], ['qr', '🎫 QR Code'], ['manual', '⌨️ RA manual']]
            .map(t => '<button data-met="' + t[0] + '" class="' + (metodo === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') +
        '</div>';

      if (metodo === 'nfc') {
        h += '<div class="badge-nfc" style="margin-bottom:12px"><span class="wave">📡</span><div>' +
          '<div style="font-weight:600">Aproxime o crachá do leitor</div></div></div>' +
          '<div class="field"><label>UID do cartão</label><input type="text" id="ckId" placeholder="04A1B2C3" class="mono" autocomplete="off"></div>' +
          '<div class="inline" style="margin-bottom:12px"><span class="txt-sub">Simular leitura:</span>' +
          conf.slice(0, 4).map(i => { const u = DB.usuario(i.usuarioId);
            return '<button class="btn btn-sm" data-sim="' + u.cracha + '">' + E(u.nome.split(' ')[0]) + '</button>'; }).join('') +
          '</div>';
      } else if (metodo === 'qr') {
        h += '<div class="field"><label>Código do QR apresentado</label><input type="text" id="ckId" placeholder="FCI-XXXX-XXXX" class="mono" autocomplete="off"></div>' +
          '<div class="inline" style="margin-bottom:12px"><span class="txt-sub">Simular leitura:</span>' +
          conf.slice(0, 4).map(i => { const u = DB.usuario(i.usuarioId);
            return '<button class="btn btn-sm" data-sim="' + i.codigoCheckin + '">' + E(u.nome.split(' ')[0]) + '</button>'; }).join('') +
          '</div>';
      } else {
        h += '<div class="field"><label>RA do participante</label><input type="text" id="ckId" placeholder="32210455" class="mono" autocomplete="off"></div>' +
          '<div class="txt-sub" style="margin-bottom:12px">Só quando não houver crachá.</div>';
      }
      h += '<label class="check"><input type="checkbox" id="ckExcecao"><span>Registrar <b>fora do horário</b> (exceção)</span></label>';
      h += '<button class="btn btn-primary btn-block" id="ckValidar">Validar e registrar presença</button>';
      h += '<div id="ckResultado" style="margin-top:14px"></div>';
      h += '</div></div></div>';

      /* fluxo de entrada */
      h += '<div class="stack">';
      const pendentes = pres.filter(p => !p.validada);
      h += '<div class="card"><div class="card-head"><div><h2>Lista de presença</h2>' +
        '<div class="sub">' + pres.length + ' entrada(s)' + (pendentes.length ? ' · ' + pendentes.length + ' a validar' : ' · tudo validado') + '</div></div>' +
        '<div class="right">' +
          (pendentes.length ? '<button class="btn btn-sm btn-dark" id="ckValidarTodas">Validar todas</button>' : '') +
          '<button class="btn btn-sm" id="ckCsv">Exportar lista</button></div></div><div class="card-body">';
      if (!pres.length) h += UI.vazio('🚪', 'Nenhuma entrada registrada');
      else {
        h += '<ul class="tl">';
        pres.forEach(p => {
          const u = DB.usuario(p.usuarioId);
          h += '<li><div class="tm">' + DB.fmtHora(p.horario) + '</div><div class="bd">' +
            '<b>' + E(u.nome) + '</b> ' +
            '<span class="badge ' + (p.metodo === 'nfc' ? 'info' : (p.metodo === 'qr' ? 'ok' : '')) + '">' +
              (p.metodo === 'nfc' ? 'CARTEIRINHA' : p.metodo.toUpperCase()) + '</span> ' +
            (p.validada ? '<span class="badge ok">validada</span>' : '<span class="badge warn">a validar</span>') +
            (p.foraDaJanela ? ' <span class="badge danger">fora do horário</span>' : '') +
            '<div class="sub">' + E(u.ra ? 'RA ' + u.ra : u.email) + ' · ' + E(u.unidade) +
            ' · registrada ' + (p.origem === 'aluno' ? 'pelo aluno' : 'pelo professor') + '</div></div>' +
            (p.validada ? '' : '<button class="btn btn-sm btn-primary" data-valpres="' + p.id + '">Validar</button>') +
            '</li>';
        });
        h += '</ul>';
      }
      h += '</div></div>';

      const ausentes = conf.filter(i => !DB.temPresenca(atvId, i.usuarioId));
      h += '<div class="card"><div class="card-head"><div><h2>Ainda não compareceram</h2>' +
        '<div class="sub">' + ausentes.length + ' de ' + conf.length + ' confirmados</div></div></div><div class="card-body tight">';
      if (!ausentes.length) h += UI.vazio('✅', 'Todos os confirmados registraram presença');
      else {
        h += '<div class="table-wrap"><table><tbody>';
        ausentes.slice(0, 12).forEach(i => {
          const u = DB.usuario(i.usuarioId);
          h += '<tr><td style="font-weight:550">' + E(u.nome) + '<div class="sub">' + E(u.ra || u.email) + '</div></td>' +
            '<td class="mono sub">' + E(i.codigoCheckin) + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (ausentes.length > 12) h += '<div class="txt-sub" style="padding:10px 14px">e mais ' + (ausentes.length - 12) + '…</div>';
      }
      h += '</div></div></div></div>';
      return h;
    },
    mount: function (root) {
      const sel = UI.$('#ckAtv', root);
      if (sel) sel.onchange = () => { App.checkinAtv = sel.value; App.render(); };
      UI.$$('[data-met]', root).forEach(b => b.onclick = () => { App.checkinMetodo = b.dataset.met; App.render(); });
      const campo = UI.$('#ckId', root);
      const atvId = sel ? sel.value : null;
      const metodo = App.checkinMetodo || 'qr';
      const executar = (valor) => {
        const exc = UI.$('#ckExcecao', root);
        const r = DB.checkin(atvId, valor, metodo, App.usuario ? App.usuario.id : null,
          { ignorarJanela: exc && exc.checked, origem: 'operador' });
        const box = UI.$('#ckResultado');
        if (r.ok) {
          box.innerHTML = '<div class="alert ok"><span class="ic">✓</span><div><b>Aceito — ' + E(r.usuario.nome) + '</b>' +
            '<div>Presença registrada às ' + DB.fmtHora(r.presenca.horario) + ' via ' + metodo.toUpperCase() + '.</div></div></div>';
          UI.toast('Check-in aceito: ' + r.usuario.nome, 'ok');
        } else {
          box.innerHTML = '<div class="alert danger"><span class="ic">✕</span><div>' +
            '<b>Recusado</b>' +
            '<div>' + E(r.msg) + '</div>' + (r.usuario ? '<div class="sub">' + E(r.usuario.nome) + '</div>' : '') + '</div></div>';
          UI.toast('Check-in recusado', 'danger', r.msg);
        }
        setTimeout(() => App.render(), 900);
      };
      if (UI.$('#ckValidar', root)) UI.$('#ckValidar', root).onclick = () => executar(campo.value);
      if (campo) campo.onkeydown = e => { if (e.key === 'Enter') executar(campo.value); };
      UI.$$('[data-sim]', root).forEach(b => b.onclick = () => { campo.value = b.dataset.sim; executar(b.dataset.sim); });
      UI.$$('[data-valpres]', root).forEach(b => b.onclick = () => {
        DB.validarPresenca(b.dataset.valpres, App.usuario.id);
        UI.toast('Presença validada.', 'ok'); App.render();
      });
      if (UI.$('#ckValidarTodas', root)) UI.$('#ckValidarTodas', root).onclick = () => {
        const n = DB.validarTodasPresencas(atvId, App.usuario.id);
        UI.toast(n + ' presença(s) validada(s).', 'ok'); App.render();
      };
      if (UI.$('#ckCsv', root)) UI.$('#ckCsv', root).onclick = () => {
        const linhas = [['Nome', 'RA', 'Horário do check-in', 'Método', 'Registrada por', 'Validada']];
        DB.presencasDaAtividade(atvId).forEach(p => {
          const u = DB.usuario(p.usuarioId);
          linhas.push([u.nome, u.ra || '', p.horario, p.metodo, p.origem === 'aluno' ? 'aluno' : 'professor', p.validada ? 'sim' : 'não']);
        });
        baixarCsv('presencas-' + atvId + '.csv', linhas);
      };
    }
  };
};

/* ============================================================
   F10 — Certificados (emissão em lote + verificação)
   ============================================================ */
Views.admin_certificados = function () {
  return {
    titulo: 'Certificados',
    crumb: 'Professor',
    html: function () {
      const s = DB.state();
      const encerradas = s.atividades.filter(a => ['encerrada', 'realizada'].includes(DB.situacao(a)));
      let h = '<div class="grid g-2-1">';

      h += '<div class="card"><div class="card-head"><div><h2>Emissão por atividade</h2>' +
        '<div class="sub">Exige presença validada.</div></div></div><div class="card-body tight">';
      if (!encerradas.length) h += UI.vazio('📜', 'Nenhuma atividade encerrada ainda');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Data</th><th class="num">Presenças</th>' +
          '<th class="num">Emitidos</th><th class="num">Pendentes</th><th></th></tr></thead><tbody>';
        encerradas.forEach(a => {
          const pres = DB.presencasDaAtividade(a.id).length;
          const emit = s.certificados.filter(c => c.atividadeId === a.id && !c.revogado).length;
          const pend = Math.max(0, pres - emit);
          h += '<tr><td style="font-weight:600">' + E(a.titulo) + '<div class="sub">' + E(DB.evento(a.eventoId)?.sigla || '') + ' · ' + a.cargaHoraria + 'h</div></td>' +
            '<td class="nowrap">' + DB.fmtData(a.inicio) + '</td>' +
            '<td class="num">' + pres + '</td><td class="num">' + emit + '</td>' +
            '<td class="num">' + (pend ? '<span class="badge warn">' + pend + '</span>' : '—') + '</td>' +
            '<td style="text-align:right"><button class="btn btn-sm ' + (pend ? 'btn-primary' : '') + '" data-emitir="' + a.id + '">' +
              (pend ? 'Emitir ' + pend : 'Reprocessar') + '</button></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';

      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><div><h2>Verificar autenticidade</h2>' +
        '</div></div><div class="card-body">' +
        '<div class="field"><input type="text" id="vCod" class="mono" placeholder="CERT-2026-XXXX-XXXX-XXXX"></div>' +
        '<button class="btn btn-dark btn-block" id="vOk">Conferir código</button>' +
        '<div id="vRes" style="margin-top:14px"></div></div></div>';

      const ultimos = s.certificados.slice(-6).reverse();
      h += '<div class="card"><div class="card-head"><h2>Emitidos recentemente</h2></div><div class="card-body tight">';
      if (!ultimos.length) h += UI.vazio('📄', 'Nenhum certificado emitido');
      else {
        h += '<div class="table-wrap"><table><tbody>';
        ultimos.forEach(c => {
          h += '<tr><td><b>' + E(DB.usuario(c.usuarioId)?.nome || '—') + '</b>' +
            '<div class="sub">' + E((DB.atividade(c.atividadeId) || {}).titulo || '') + '</div>' +
            '<div class="mono sub">' + E(c.codigo) + '</div></td>' +
            '<td style="text-align:right"><a class="btn btn-sm" href="#/certificado/' + c.id + '">Abrir</a></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div></div></div>';
      return h;
    },
    mount: function (root) {
      UI.$$('[data-emitir]', root).forEach(b => b.onclick = () => {
        const r = DB.emitirCertificados(b.dataset.emitir);
        if (r.erro) return UI.toast('Não foi possível emitir', 'danger', r.erro);
        UI.toast(r.emitidos + ' certificado(s) emitido(s).', r.emitidos ? 'ok' : 'warn',
          (r.jaExistiam ? r.jaExistiam + ' já existiam. ' : '') +
          (r.pendentesValidacao ? r.pendentesValidacao + ' aguardam validação de presença. ' : '') +
          (r.semPresenca ? r.semPresenca + ' sem presença .' : ''));
        App.render();
      });
      const ok = UI.$('#vOk', root), campo = UI.$('#vCod', root);
      const conferir = () => {
        const r = DB.verificarCertificado(campo.value);
        const box = UI.$('#vRes');
        if (!r.valido) { box.innerHTML = UI.alerta('danger', E(r.msg)); return; }
        box.innerHTML = '<div class="alert ok"><span class="ic">✓</span><div><b>Certificado válido</b>' +
          '<div>' + E(r.usuario.nome) + (r.usuario.ra ? ' (RA ' + E(r.usuario.ra) + ')' : '') + '</div>' +
          '<div>' + E(r.atividade.titulo) + ' — ' + r.certificado.cargaHoraria + 'h</div>' +
          '<div class="sub">Emitido em ' + DB.fmtDataHora(r.certificado.emitidoEm) + '</div></div></div>' +
          '<a class="btn btn-sm btn-block" href="#/certificado/' + r.certificado.id + '">Abrir documento</a>';
      };
      if (ok) ok.onclick = conferir;
      if (campo) campo.onkeydown = e => { if (e.key === 'Enter') conferir(); };
    }
  };
};

/* ============================================================
   F11 — Atividades complementares, APO e voluntariado
   ============================================================ */
Views.admin_ac = function () {
  return {
    titulo: 'Atividades complementares e voluntariado',
    crumb: 'Professor',
    sub: null,
    acoes: '<button class="btn" id="novoAc">+ Lançar horas de AC</button>' +
           '<button class="btn btn-primary" id="novoVol">+ Adicionar voluntário</button>',
    html: function () {
      const s = DB.state();
      const aba = App.aba || 'consolidado';
      let h = '<div class="tabs">' +
        [['consolidado', 'Consolidado por aluno'], ['voluntarios', 'Voluntários'], ['lancamentos', 'Lançamentos manuais']]
          .map(t => '<button data-aba="' + t[0] + '" class="' + (aba === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') + '</div>';

      if (aba === 'consolidado') {
        const comRegistro = s.usuarios.filter(u => DB.registrosAC(u.id).length);
        h += '<div class="card"><div class="card-head"><div><h2>Horas por participante</h2>' +
          '</div>' +
          '<div class="right"><button class="btn btn-sm" id="acCsv">Exportar CSV</button></div></div><div class="card-body tight">';
        if (!comRegistro.length) h += UI.vazio('🧾', 'Nenhum registro ainda');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Participante</th><th>RA</th><th>Unidade</th>' +
            '<th class="num">Participações</th><th class="num">Voluntariado</th><th class="num">Horas AC</th><th class="num">Horas APO</th><th></th></tr></thead><tbody>';
          comRegistro.sort((a, b) => DB.totalHorasAC(b.id) - DB.totalHorasAC(a.id)).forEach(u => {
            const linhas = DB.registrosAC(u.id);
            h += '<tr><td style="font-weight:600">' + E(u.nome) + '<div class="sub">' + E(u.cargo) + '</div></td>' +
              '<td class="mono">' + E(u.ra || '—') + '</td><td>' + E(u.unidade) + '</td>' +
              '<td class="num">' + linhas.filter(l => l.origem === 'participacao').length + '</td>' +
              '<td class="num">' + linhas.filter(l => l.origem === 'voluntariado').length + '</td>' +
              '<td class="num"><b>' + DB.totalHorasAC(u.id, 'ac') + 'h</b></td>' +
              '<td class="num">' + (DB.totalHorasAC(u.id, 'apo') || '—') + (DB.totalHorasAC(u.id, 'apo') ? 'h' : '') + '</td>' +
              '<td style="text-align:right"><button class="btn btn-sm" data-extrato="' + u.id + '">Extrato</button></td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      } else if (aba === 'lancamentos') {
        const regs = s.registrosAcManuais || [];
        h += '<div class="card"><div class="card-head"><h2>Lançamentos manuais de AC/APO</h2></div><div class="card-body tight">';
        if (!regs.length) h += UI.vazio('🧾', 'Nenhum lançamento manual');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Aluno</th><th>Atividade</th><th class="num">Horas</th>' +
            '<th>Tipo</th><th>Justificativa</th><th>Situação</th><th></th></tr></thead><tbody>';
          regs.forEach(r => {
            const u = DB.usuario(r.usuarioId), atv = DB.atividade(r.atividadeId);
            h += '<tr><td style="font-weight:600">' + E(u ? u.nome : '—') + '<div class="sub">' + E(u ? (u.ra || '') : '') + '</div></td>' +
              '<td>' + E(atv ? atv.titulo : '—') + '<div class="sub">' + (atv ? DB.fmtData(atv.inicio) : '') + '</div></td>' +
              '<td class="num">' + r.horas + 'h</td>' +
              '<td><span class="badge ' + (r.tipo === 'apo' ? 'info' : 'brand') + '">' + r.tipo.toUpperCase() + '</span></td>' +
              '<td class="sub">' + E(r.observacao || '—') + '</td>' +
              '<td>' + (r.pendente ? '<span class="badge warn">pendente</span>' : '<span class="badge ok">confirmado</span>') + '</td>' +
              '<td class="nowrap" style="text-align:right"><button class="btn btn-sm" data-edac="' + r.id + '">Editar</button> ' +
              '<button class="btn btn-sm btn-danger" data-rmac="' + r.id + '">Excluir</button></td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      } else {
        h += '<div class="card"><div class="card-head"><h2>Voluntários</h2></div><div class="card-body tight">';
        if (!s.voluntarios.length) h += UI.vazio('🤝', 'Nenhum voluntário registrado');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Voluntário</th><th>Evento</th><th>Função</th>' +
            '<th class="num">Horas</th><th>Tipo</th><th>Registrado em</th><th></th></tr></thead><tbody>';
          s.voluntarios.forEach(v => {
            const u = DB.usuario(v.usuarioId), ev = DB.evento(v.eventoId);
            h += '<tr><td style="font-weight:600">' + E(u ? u.nome : '—') +
              (u && u.perfil !== 'aluno' ? ' <span class="tag">professor</span>' : '') +
              '<div class="sub">' + E(u ? (u.ra ? 'RA ' + u.ra : u.cargo || u.email) : '') + '</div></td>' +
              '<td>' + E(ev ? ev.sigla : '—') + '<div class="sub">' + E(ev ? ev.titulo : '') + '</div></td>' +
              '<td>' + E(v.funcao) + (v.observacao ? '<div class="sub">' + E(v.observacao) + '</div>' : '') + '</td>' +
              '<td class="num">' + (v.horas ? v.horas + 'h' : '<span class="badge warn">a informar</span>') + '</td>' +
              '<td><span class="badge ' + (v.tipo === 'apo' ? 'info' : 'brand') + '">' + v.tipo.toUpperCase() + '</span></td>' +
              '<td class="sub nowrap">' + DB.fmtData(v.registradoEm) + '</td>' +
              '<td class="nowrap" style="text-align:right"><button class="btn btn-sm" data-edvol="' + v.id + '">Editar</button> ' +
              '<button class="btn btn-sm btn-danger" data-rmvol="' + v.id + '">Excluir</button></td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }
      return h;
    },
    mount: function (root) {
      UI.$$('[data-aba]', root).forEach(b => b.onclick = () => { App.aba = b.dataset.aba; App.render(); });
      if (UI.$('#novoVol')) UI.$('#novoVol').onclick = () => formVoluntario(null);
      if (UI.$('#novoAc')) UI.$('#novoAc').onclick = () => formRegistroAc(null);
      UI.$$('[data-edvol]', root).forEach(b => b.onclick = () => formVoluntario(DB.state().voluntarios.find(v => v.id === b.dataset.edvol)));
      UI.$$('[data-edac]', root).forEach(b => b.onclick = () =>
        formRegistroAc((DB.state().registrosAcManuais || []).find(r => r.id === b.dataset.edac)));
      UI.$$('[data-rmac]', root).forEach(b => b.onclick = () => UI.confirmar('Excluir lançamento',
        'Remover este lançamento manual de horas?',
        () => { DB.removerRegistroAc(b.dataset.rmac); UI.toast('Lançamento removido.', 'ok'); App.render(); }, 'Excluir', true));
      UI.$$('[data-rmvol]', root).forEach(b => b.onclick = () => UI.confirmar('Excluir registro',
        'Remover este registro de voluntariado?', () => { DB.removerVoluntario(b.dataset.rmvol); UI.toast('Registro removido.', 'ok'); App.render(); }, 'Excluir', true));
      UI.$$('[data-extrato]', root).forEach(b => b.onclick = () => {
        const u = DB.usuario(b.dataset.extrato);
        const linhas = DB.registrosAC(u.id);
        UI.modal({
          titulo: 'Extrato — ' + u.nome, largura: 'wide',
          sub: 'AC: ' + DB.totalHorasAC(u.id, 'ac') + 'h · APO: ' + DB.totalHorasAC(u.id, 'apo') + 'h',
          corpo: '<div class="table-wrap"><table><thead><tr><th>Data</th><th>Evento</th><th>Atividade / função</th>' +
            '<th>Origem</th><th>Tipo</th><th class="num">Horas</th><th>Comprovante</th></tr></thead><tbody>' +
            linhas.map(l => '<tr><td class="nowrap">' + DB.fmtData(l.data) + '</td><td class="sub">' + E(l.evento) + '</td>' +
              '<td>' + E(l.atividade) + '</td><td>' + (l.origem === 'voluntariado' ? 'Voluntariado' : 'Participação') + '</td>' +
              '<td><span class="tag">' + l.tipo.toUpperCase() + '</span></td><td class="num">' + l.horas + 'h</td>' +
              '<td class="mono sub">' + (l.comprovante ? E(l.comprovante) : '—') + '</td></tr>').join('') +
            '</tbody></table></div>',
          acoes: '<button class="btn" data-fechar>Fechar</button>'
        });
      });
      if (UI.$('#acCsv', root)) UI.$('#acCsv', root).onclick = () => {
        const linhas = [['Nome', 'RA', 'Unidade', 'Horas AC', 'Horas APO']];
        DB.state().usuarios.filter(u => DB.registrosAC(u.id).length).forEach(u =>
          linhas.push([u.nome, u.ra || '', u.unidade, DB.totalHorasAC(u.id, 'ac'), DB.totalHorasAC(u.id, 'apo')]));
        baixarCsv('atividades-complementares.csv', linhas);
      };
    }
  };
};

function formVoluntario(v, pre) {
  const novo = !v;
  const d = Object.assign({ eventoId: null, atividadeId: null }, v || {}, pre || {});
  const atv = d.atividadeId ? DB.atividade(d.atividadeId) : null;

  UI.modal({
    titulo: novo ? 'Inscrever voluntário' : 'Editar registro de voluntário',
    sub: 'As horas contam como AC ou APO.',
    corpo:
      '<div class="field"><label>Evento</label><select id="vEv">' + UI.optEventos(d.eventoId) + '</select>' +
        (atv ? '<div class="help">Vinculado à atividade: ' + E(atv.titulo) + '</div>' : '') + '</div>' +
      '<div id="vAviso"></div>' +
      (novo
        ? '<div class="field"><label>Voluntários <span class="muted">(selecione um ou mais)</span></label>' +
          '<select id="vU" class="multi" multiple size="7">' + UI.optUsuarios() + '</select>' +
          '<div class="help">Segure ⌘ ou Ctrl para marcar várias.</div></div>'
        : '<div class="field"><label>Voluntário</label><select id="vU">' + UI.optUsuarios(v.usuarioId) + '</select></div>') +
      '<div class="row"><div class="field" style="flex:2"><label>Função exercida</label>' +
        '<input type="text" id="vF" value="' + E(novo ? '' : v.funcao) + '" placeholder="Recepção e credenciamento"></div>' +
      '<div class="field"><label>Horas <span class="muted">(opcional)</span></label>' +
        '<input type="number" id="vH" min="0.5" step="0.5" value="' + (novo ? '' : (v.horas || '')) + '" placeholder="depois"></div>' +
      '<div class="field"><label>Tipo</label><select id="vT">' +
        '<option value="ac"' + (!novo && v.tipo === 'ac' ? ' selected' : '') + '>AC</option>' +
        '<option value="apo"' + (!novo && v.tipo === 'apo' ? ' selected' : '') + '>APO</option></select></div></div>' +
      '<div class="field"><label>Observação</label><input type="text" id="vO" value="' + E(novo ? '' : v.observacao) + '"></div>',
    acoes: '<button class="btn" data-fechar>Cancelar</button>' +
           '<button class="btn btn-primary" id="vSalvar">' + (novo ? 'Inscrever' : 'Salvar') + '</button>',
    aoAbrir: ov => {
      const selEv = ov.querySelector('#vEv');
      const checarEvento = () => {
        const ok = DB.voluntariadoHabilitado(selEv.value);
        ov.querySelector('#vAviso').innerHTML = ok ? '' :
          UI.alerta('warn', 'Voluntariado <b>desabilitado</b> neste evento — habilite em <b>Editar evento</b>.');
        ov.querySelector('#vSalvar').disabled = !ok;
      };
      selEv.onchange = checarEvento; checarEvento();

      ov.querySelector('#vSalvar').onclick = () => {
        const funcao = ov.querySelector('#vF').value.trim();
        if (!funcao) return UI.toast('Informe a função exercida.', 'danger');
        const horasRaw = ov.querySelector('#vH').value;
        const horas = horasRaw === '' ? null : Number(horasRaw);
        const base = {
          eventoId: selEv.value, atividadeId: d.atividadeId || null, funcao, horas,
          tipo: ov.querySelector('#vT').value, observacao: ov.querySelector('#vO').value.trim()
        };

        if (novo) {
          const ids = Array.from(ov.querySelector('#vU').selectedOptions).map(o => o.value);
          if (!ids.length) return UI.toast('Selecione ao menos uma pessoa.', 'danger');
          const r = DB.salvarVoluntariosEmLote(ids.map(id => Object.assign({ usuarioId: id }, base)));
          if (r.erro) return UI.toast('Não foi possível registrar', 'danger', r.erro);
          UI.fecharModal();
          UI.toast(r.registrados + ' voluntário(s) inscrito(s).', r.registrados ? 'ok' : 'warn',
            (r.repetidos ? r.repetidos + ' já estavam registrados. ' : '') +
            (horas === null ? 'Horas podem ser informadas depois.' : ''));
        } else {
          const r = DB.salvarVoluntario(Object.assign({ id: v.id, usuarioId: ov.querySelector('#vU').value }, base));
          if (r && r.erro) return UI.toast('Não foi possível salvar', 'danger', r.erro);
          UI.fecharModal(); UI.toast('Registro atualizado.', 'ok');
        }
        App.render();
      };
    }
  });
}

/* ---------- US20 — lançar participação para fins de AC/APO ---------- */
function formRegistroAc(r) {
  const novo = !r;
  UI.modal({
    titulo: novo ? 'Lançar horas de AC' : 'Editar lançamento',
    sub: 'Para participação sem check-in.',
    corpo:
      '<div class="field"><label>Aluno</label><select id="rU">' + UI.optUsuarios(novo ? null : r.usuarioId, 'aluno') + '</select></div>' +
      '<div class="field"><label>Atividade</label><select id="rA">' + UI.optAtividades(novo ? null : r.atividadeId) + '</select></div>' +
      '<div id="rAviso"></div>' +
      '<div class="row"><div class="field"><label>Horas</label><input type="number" id="rH" min="0.5" step="0.5" value="' + (novo ? '' : r.horas) + '"></div>' +
      '<div class="field"><label>Tipo</label><select id="rT">' +
        '<option value="ac"' + (!novo && r.tipo === 'ac' ? ' selected' : '') + '>AC — atividade complementar</option>' +
        '<option value="apo"' + (!novo && r.tipo === 'apo' ? ' selected' : '') + '>APO — stricto sensu</option></select></div></div>' +
      '<div class="field"><label>Justificativa</label><input type="text" id="rO" value="' + E(novo ? '' : r.observacao) + '" placeholder="Ex.: participou pela transmissão."></div>' +
      '<label class="check"><input type="checkbox" id="rP"' + (!novo && r.pendente ? ' checked' : '') +
        '><span>Manter <b>pendente</b> — não soma no total do aluno.</span></label>',
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="rOk">Lançar</button>',
    aoAbrir: ov => {
      const selU = ov.querySelector('#rU'), selA = ov.querySelector('#rA');
      const checar = () => {
        const atv = DB.atividade(selA.value);
        const temPres = DB.temPresenca(selA.value, selU.value);
        const jaTem = (DB.state().registrosAcManuais || [])
          .some(x => x.usuarioId === selU.value && x.atividadeId === selA.value && (!r || x.id !== r.id));
        let html = '';
        if (!temPres) html += UI.alerta('warn', 'Sem presença registrada nesta atividade — justifique o lançamento.');
        if (jaTem) html += UI.alerta('danger', 'Já existe um lançamento manual deste aluno para esta atividade.');
        if (atv && !ov.querySelector('#rH').value) ov.querySelector('#rH').value = atv.cargaHoraria;
        if (atv && atv.apo) ov.querySelector('#rT').value = 'apo';
        ov.querySelector('#rAviso').innerHTML = html;
        ov.querySelector('#rOk').disabled = jaTem;
      };
      selU.onchange = checar; selA.onchange = checar; checar();

      ov.querySelector('#rOk').onclick = () => {
        const horas = Number(ov.querySelector('#rH').value);
        if (!horas || horas <= 0) return UI.toast('Informe as horas a lançar.', 'danger');
        const obs = ov.querySelector('#rO').value.trim();
        if (!DB.temPresenca(selA.value, selU.value) && !obs)
          return UI.toast('Justifique o lançamento.', 'danger', 'O aluno não tem presença registrada nesta atividade.');
        DB.salvarRegistroAc({
          id: novo ? undefined : r.id, usuarioId: selU.value, atividadeId: selA.value,
          horas, tipo: ov.querySelector('#rT').value, observacao: obs,
          registradoPor: App.usuario.id, pendente: ov.querySelector('#rP').checked
        });
        UI.fecharModal(); UI.toast('Horas lançadas.', 'ok'); App.render();
      };
    }
  });
}

/* ============================================================
   F12 — Evidências
   ============================================================ */
Views.admin_evidencias = function () {
  return {
    titulo: 'Evidências dos eventos',
    crumb: 'Professor',
    sub: null,
    acoes: '<button class="btn btn-primary" id="addEv">+ Anexar evidência</button>',
    html: function () {
      const s = DB.state();
      let h = '';
      s.eventos.forEach(ev => {
        const fotos = s.evidencias.filter(x => x.eventoId === ev.id);
        if (!fotos.length) return;
        h += '<div class="card" style="margin-bottom:18px"><div class="card-head">' +
          '<div style="width:5px;height:30px;border-radius:3px;background:' + ev.cor + '"></div>' +
          '<div><h2>' + E(ev.titulo) + '</h2><div class="sub">' + fotos.length + ' evidência(s)</div></div></div>' +
          '<div class="card-body"><div class="photo-grid">';
        fotos.forEach(f => {
          const atv = f.atividadeId ? DB.atividade(f.atividadeId) : null;
          h += '<div class="photo"><img src="' + (f.dataUrl || placeholderFoto(f)) + '" alt="' + E(f.descricao) + '">' +
            '<div class="cap">' + E(f.descricao || f.nome) +
            '<div class="sub">' + (atv ? E(atv.titulo) : 'Evento geral') + '</div>' +
            '<div class="sub">' + DB.fmtData(f.criadaEm) + ' · ' + E(DB.usuario(f.autorId)?.nome || '') + '</div>' +
            '<button class="btn btn-sm btn-danger" style="margin-top:7px;width:100%" data-rmev="' + f.id + '">Remover</button>' +
            '</div></div>';
        });
        h += '</div></div></div>';
      });
      if (!s.evidencias.length) h = '<div class="card"><div class="card-body">' + UI.vazio('📷', 'Nenhuma evidência anexada') + '</div></div>';

      h += '<div class="card"><div class="card-head"><div><h2>Anexar rapidamente</h2>' +
        '</div></div>' +
        '<div class="card-body"><div class="dropzone" id="dz">📎 Clique aqui ou arraste fotografias (JPG, PNG, WEBP ou GIF)</div>' +
        '<input type="file" id="fl" accept="image/*" multiple class="hidden"></div></div>';
      return h;
    },
    mount: function (root) {
      const abrirForm = (arquivos) => formEvidencia(arquivos);
      if (UI.$('#addEv')) UI.$('#addEv').onclick = () => abrirForm(null);
      const dz = UI.$('#dz', root), fl = UI.$('#fl', root);
      if (dz) {
        dz.onclick = () => fl.click();
        dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
        dz.ondragleave = () => dz.classList.remove('over');
        dz.ondrop = e => {
          e.preventDefault(); dz.classList.remove('over');
          const fs = Array.from(e.dataTransfer.files || []);
          const imgs = fs.filter(f => /^image\//.test(f.type || ''));
          if (fs.length && !imgs.length)
            return UI.toast('Arquivo não suportado.', 'danger', 'Arraste apenas imagens (JPG, PNG, WEBP ou GIF).');
          if (imgs.length < fs.length) UI.toast((fs.length - imgs.length) + ' arquivo(s) ignorado(s)', 'warn', 'Só imagens são aceitas.');
          abrirForm(imgs);
        };
        fl.onchange = () => abrirForm(fl.files);
      }
      UI.$$('[data-rmev]', root).forEach(b => b.onclick = () => UI.confirmar('Remover evidência',
        'Remover permanentemente este registro?', () => { DB.removerEvidencia(b.dataset.rmev); UI.toast('Evidência removida.', 'ok'); App.render(); }, 'Remover', true));
    }
  };
};

function formEvidencia(arquivos) {
  const arq = arquivos && arquivos.length ? arquivos[0] : null;
  UI.modal({
    titulo: 'Anexar evidência',
    sub: arq ? arq.name : 'Associe a foto ao evento e, se quiser, à atividade.',
    corpo:
      (arq ? '' : '<div class="field"><label>Arquivo de imagem</label><input type="file" id="evFile" accept="image/*"><div class="help">Opcional no protótipo.</div></div>') +
      '<div class="field"><label>Evento</label><select id="evEv">' + UI.optEventos() + '</select></div>' +
      '<div class="field"><label>Atividade (opcional)</label><select id="evAtv"><option value="">— evento em geral —</option></select></div>' +
      '<div class="field"><label>Descrição</label><input type="text" id="evD" placeholder="Ex.: plateia durante a palestra de abertura"></div>' +
      UI.alerta('info', 'Respeite as regras institucionais de <b>uso de imagem</b> da universidade.'),
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="evOk">Anexar</button>',
    aoAbrir: ov => {
      const selEv = ov.querySelector('#evEv'), selAtv = ov.querySelector('#evAtv');
      const sincAtv = () => {
        selAtv.innerHTML = '<option value="">— evento em geral —</option>' +
          UI.optAtividades(null, a => a.eventoId === selEv.value);
      };
      selEv.onchange = sincAtv; sincAtv();
      ov.querySelector('#evOk').onclick = () => {
        const file = arq || (ov.querySelector('#evFile') && ov.querySelector('#evFile').files[0]);
        if (file && !/^image\//.test(file.type || ''))
          return UI.toast('Arquivo não suportado.', 'danger',
            '"' + file.name + '" não é uma imagem. Use JPG, PNG, WEBP ou GIF.');
        const dados = {
          eventoId: selEv.value, atividadeId: selAtv.value || null,
          nome: file ? file.name : 'registro-' + Date.now() + '.png',
          descricao: ov.querySelector('#evD').value.trim() || 'Registro do evento',
          autorId: App.usuario ? App.usuario.id : 'U2', cor: DB.evento(selEv.value)?.cor || '#5a6472', dataUrl: null
        };
        const concluir = () => { DB.salvarEvidencia(dados); UI.fecharModal(); UI.toast('Evidência anexada.', 'ok'); App.render(); };
        if (file) {
          const fr = new FileReader();
          fr.onload = () => {
            dados.dataUrl = fr.result;
            try { concluir(); }
            catch (e) { dados.dataUrl = null; concluir(); UI.toast('Imagem grande demais para o armazenamento local — anexada sem miniatura.', 'warn'); }
          };
          fr.readAsDataURL(file);
        } else concluir();
      };
    }
  });
}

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
        stat('Presentes', ind.presentes, ind.comparecimento + '% de comparecimento') +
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
        [['eventos', 'Histórico de eventos'], ['participantes', 'Participantes'], ['auditoria', 'Registro de operações']]
          .map(t => '<button data-aba="' + t[0] + '" class="' + (aba === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') + '</div>';

      if (aba === 'eventos') {
        const f = App.relFiltro || {};
        h += '<div class="filters">' +
          '<select id="hEvento"><option value="">Todos os eventos</option>' + UI.optEventos(f.evento) + '</select>' +
          '<select id="hTipo"><option value="">Todos os tipos</option>' +
            Object.keys(UI.CATEGORIAS).map(k => '<option value="' + k + '"' + (f.tipo === k ? ' selected' : '') + '>' + UI.CATEGORIAS[k].nome + '</option>').join('') + '</select>' +
          '<label class="txt-sub">de</label><input type="date" id="hDe" value="' + (f.de || '') + '" style="max-width:160px">' +
          '<label class="txt-sub">até</label><input type="date" id="hAte" value="' + (f.ate || '') + '" style="max-width:160px">' +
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
      }

      if (aba === 'auditoria') {
        h += '<div class="card"><div class="card-head"><div><h2>Operações registradas</h2>' +
          '</div></div><div class="card-body">' +
          '<ul class="tl">' + s.log.slice(0, 40).map(l =>
            '<li><div class="tm">' + DB.fmtHora(l.quando) + '</div><div class="bd">' + E(l.acao) +
            '<div class="sub">' + DB.fmtData(l.quando) + (l.usuarioId ? ' · ' + E(DB.usuario(l.usuarioId)?.nome || l.usuarioId) : '') + '</div></div></li>').join('') +
          '</ul></div></div>';
      }
      return h;
    },
    mount: function (root) {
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
