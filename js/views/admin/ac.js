/* ============================================================
   F11 — AC/APO e voluntariado
   ============================================================ */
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
            '<th class="num">Horas</th><th>Situação</th><th>Tipo</th><th>Registrado em</th><th></th></tr></thead><tbody>';
          s.voluntarios.forEach(v => {
            const u = DB.usuario(v.usuarioId), ev = DB.evento(v.eventoId);
            h += '<tr><td style="font-weight:600">' + E(u ? u.nome : '—') +
              (u && u.perfil !== 'aluno' ? ' <span class="tag">professor</span>' : '') +
              '<div class="sub">' + E(u ? (u.ra ? 'RA ' + u.ra : u.cargo || u.email) : '') + '</div></td>' +
              '<td>' + E(ev ? ev.sigla : '—') + '<div class="sub">' + E(ev ? ev.titulo : '') + '</div></td>' +
              '<td>' + E(v.funcao) + (v.observacao ? '<div class="sub">' + E(v.observacao) + '</div>' : '') + '</td>' +
              '<td class="num">' + (v.horas ? v.horas + 'h' : '<span class="badge warn">a informar</span>') + '</td>' +
              '<td>' + badgeVoluntario(v) + badgeValidaPresenca(v) + '</td>' +
              '<td><span class="badge ' + (v.tipo === 'apo' ? 'info' : 'brand') + '">' + v.tipo.toUpperCase() + '</span></td>' +
              '<td class="sub nowrap">' + DB.fmtData(v.registradoEm) + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                (App.pode('presencas') ? botaoValidaPresenca(v) : '') +
                (Number(v.horas || 0) && v.validada === false
                  ? '<button class="btn btn-sm btn-primary" data-valvol="' + v.id + '">Validar horas</button> ' : '') +
                '<button class="btn btn-sm" data-edvol="' + v.id + '">Editar</button> ' +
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
      ligarValidacaoPresenca(root);
      UI.$$('[data-edvol]', root).forEach(b => b.onclick = () => formVoluntario(DB.state().voluntarios.find(v => v.id === b.dataset.edvol)));
      UI.$$('[data-valvol]', root).forEach(b => b.onclick = () => {
        const v = DB.state().voluntarios.find(x => x.id === b.dataset.valvol);
        if (DB.validarHorasVoluntario(b.dataset.valvol, App.usuario.id))
          UI.toast('Horas de voluntariado validadas.', 'ok',
            (v ? DB.usuario(v.usuarioId).nome : 'O aluno') + ' foi avisado.');
        App.render();
      });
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
              '<td>' + E(l.atividade) + '</td><td>' + (l.origem === 'voluntariado' ? 'Voluntariado' : 'Participação') +
                (l.pendente ? ' <span class="badge warn">a validar</span>' : '') + '</td>' +
              '<td><span class="tag">' + l.tipo.toUpperCase() + '</span></td><td class="num">' +
                (Number(l.horas || 0) ? l.horas + 'h' : '<span class="muted">a informar</span>') + '</td>' +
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

/* Seletor múltiplo fechado: só abre ao clicar, tem busca e mostra quem foi marcado. */
function seletorVoluntarios() {
  const pessoas = DB.state().usuarios.filter(u => DB.perfilValido(u))
    .slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return '<div class="multiselect" id="vUBox">' +
    '<button type="button" class="multiselect-toggle" id="vUToggle" aria-expanded="false" aria-controls="vUPanel">' +
      '<span class="resumo muted" id="vUResumo">Selecione as pessoas</span>' +
      '<span class="caret">▾</span></button>' +
    '<div class="multiselect-panel" id="vUPanel" hidden>' +
      '<input type="search" id="vUBusca" placeholder="Buscar por nome ou RA" autocomplete="off">' +
      '<div class="multiselect-list" id="vULista">' +
        pessoas.map(u => '<label class="check"><input type="checkbox" value="' + u.id +
          '" data-nome="' + E(u.nome) + '"><span>' + E(u.nome) +
          (u.ra ? ' <span class="txt-sub">' + E(u.ra) + '</span>' : '') + '</span></label>').join('') +
      '</div></div></div>';
}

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
          seletorVoluntarios() + '</div>'
        : '<div class="field"><label>Voluntário</label><select id="vU">' + UI.optUsuarios(v.usuarioId) + '</select></div>') +
      '<div class="row"><div class="field" style="flex:2"><label>Função exercida</label>' +
        '<input type="text" id="vF" value="' + E(novo ? '' : v.funcao) + '" placeholder="Recepção e credenciamento"></div>' +
      '<div class="field"><label>Horas <span class="muted">(opcional)</span></label>' +
        '<input type="number" id="vH" min="0.5" step="0.5" value="' + (novo ? '' : (v.horas || '')) + '" placeholder="depois"></div>' +
      '<div class="field"><label>Tipo</label><select id="vT">' +
        '<option value="ac"' + (!novo && v.tipo === 'ac' ? ' selected' : '') + '>AC</option>' +
        '<option value="apo"' + (!novo && v.tipo === 'apo' ? ' selected' : '') + '>APO</option></select></div></div>' +
      (!novo ? '<div class="help" style="margin:-6px 0 12px">' + (v.validada === false
        ? 'As horas ficam aguardando a validação do professor.'
        : 'Horas já validadas — alterar o valor exige nova validação.') + '</div>' : '') +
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

      if (novo) {
        const painel = ov.querySelector('#vUPanel');
        const botao = ov.querySelector('#vUToggle');
        const resumo = ov.querySelector('#vUResumo');
        const busca = ov.querySelector('#vUBusca');
        const caixas = () => [...ov.querySelectorAll('#vULista input[type=checkbox]')];
        const marcarResumo = () => {
          const nomes = caixas().filter(c => c.checked).map(c => c.dataset.nome);
          resumo.textContent = !nomes.length ? 'Selecione as pessoas'
            : nomes.length <= 2 ? nomes.join(', ')
            : nomes.length + ' pessoas selecionadas';
          resumo.classList.toggle('muted', !nomes.length);
        };
        botao.onclick = () => {
          painel.hidden = !painel.hidden;
          botao.setAttribute('aria-expanded', String(!painel.hidden));
          if (!painel.hidden) setTimeout(() => busca.focus(), 20);
        };
        busca.oninput = () => {
          const termo = busca.value.trim().toLowerCase();
          caixas().forEach(c => {
            c.parentNode.hidden = !!termo && c.parentNode.textContent.toLowerCase().indexOf(termo) < 0;
          });
        };
        caixas().forEach(c => c.onchange = marcarResumo);
      }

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
          const ids = [...ov.querySelectorAll('#vULista input[type=checkbox]:checked')].map(c => c.value);
          if (!ids.length) return UI.toast('Selecione ao menos uma pessoa.', 'danger');
          const r = DB.salvarVoluntariosEmLote(ids.map(id => Object.assign({ usuarioId: id }, base)));
          if (r.erro) return UI.toast('Não foi possível registrar', 'danger', r.erro);
          UI.fecharModal();
          UI.toast(r.registrados + ' voluntário(s) inscrito(s).', r.registrados ? 'ok' : 'warn',
            (r.repetidos ? r.repetidos + ' já estavam registrados. ' : '') +
            (horas === null ? 'Horas podem ser informadas depois.' : 'As horas aguardam validação do professor.'));
        } else {
          const mudouHoras = Number(horas || 0) !== Number(v.horas || 0);
          const r = DB.salvarVoluntario(Object.assign({ id: v.id, usuarioId: ov.querySelector('#vU').value }, base));
          if (r && r.erro) return UI.toast('Não foi possível salvar', 'danger', r.erro);
          UI.fecharModal();
          UI.toast('Registro atualizado.', 'ok', mudouHoras ? 'As horas aguardam nova validação.' : null);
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
