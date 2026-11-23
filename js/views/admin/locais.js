/* ============================================================
   F02 — Cadastro e gestão de locais
   ============================================================ */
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
        const aplicar = async () => {
          l.ativo = !l.ativo; DB.save();
          if (!(await UI.persistirSupabase())) return;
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
          async () => {
            const r = DB.removerLocal(l.id);
            if (r.erro) return UI.toast('Não foi possível excluir.', 'danger', r.erro);
            if (!(await UI.persistirSupabase())) return;
            UI.toast('Local excluído.', 'ok', r.nome); App.render();
          }, 'Excluir local', true);
      });
      UI.$$('[data-bloquear]', root).forEach(b => b.onclick = () => formBloqueio(DB.local(b.dataset.bloquear)));
    }
  };
};

function formLocal(l) {
  let idSalvo = l?.id;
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
          id: idSalvo,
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

      g('#lSalvar').onclick = async () => {
        const { dd, probs, avisos } = validar(true);
        if (probs.length) return UI.toast('Corrija o cadastro antes de salvar.', 'danger', probs[0].msg);
        const gravar = async () => {
          idSalvo = DB.salvarLocal(dd).id;
          if (!(await UI.persistirSupabase())) return;
          App._agendaSincronizando = false;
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
  let idSalvo = editando;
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
      ov.querySelectorAll('[data-rmb]').forEach(b => b.onclick = async () => {
        DB.removerBloqueio(l.id, b.dataset.rmb);
        if (!(await UI.persistirSupabase())) return;
        UI.fecharModal(); UI.toast('Indisponibilidade removida.', 'ok'); App.render();
      });
      ov.querySelectorAll('[data-edb]').forEach(b => b.onclick = () => formBloqueio(l, b.dataset.edb));
      const bc = ov.querySelector('#bCancelaEd');
      if (bc) bc.onclick = () => formBloqueio(l);
      ov.querySelector('#bAdd').onclick = async () => {
        const i = ov.querySelector('#bIni').value, f = ov.querySelector('#bFim').value;
        const m = ov.querySelector('#bMot').value.trim() || 'Indisponível';
        if (!i || !f) return UI.toast('Informe o período do bloqueio.', 'danger');
        if (new Date(f) <= new Date(i)) return UI.toast('O término deve ser posterior ao início.', 'danger');
        const registrar = async () => {
          if (idSalvo) DB.editarBloqueio(l.id, idSalvo, { inicio: i, fim: f, motivo: m });
          else idSalvo = DB.bloquearLocal(l.id, i, f, m).id;
          if (!(await UI.persistirSupabase())) return;
          UI.fecharModal();
          UI.toast(alvo ? 'Indisponibilidade alterada.' : 'Indisponibilidade registrada.', 'ok');
          App._agendaSincronizando = false;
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
