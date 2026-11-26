/* ============================================================
   F04 — Formulários de evento e de atividade
   ============================================================ */
function formEvento(ev) {
  let idSalvo = ev?.id;
  const novo = !ev;
  const podeGerirEquipe = App.ehAdmin();
  UI.modal({
    titulo: novo ? 'Novo evento' : 'Editar evento',
    sub: 'O evento principal agrupa atividades e sessões.',
    corpo:
      '<div class="row"><div class="field" style="flex:3"><label>Título</label><input type="text" id="eTit" value="' + E(novo ? '' : ev.titulo) + '"></div>' +
      '<div class="field"><label>Sigla</label><input type="text" id="eSig" value="' + E(novo ? '' : ev.sigla) + '" placeholder="STI"></div></div>' +
      '<div class="field"><label>Descrição</label><textarea id="eDesc">' + E(novo ? '' : ev.descricao) + '</textarea></div>' +
      '<div class="row"><div class="field"><label>Data de início</label><input type="date" id="eIni" value="' + (novo ? '' : UI.paraInputData(ev.dataInicio)) + '"></div>' +
      '<div class="field"><label>Data de término</label><input type="date" id="eFim" value="' + (novo ? '' : UI.paraInputData(ev.dataFim)) + '"></div></div>' +
      '<div class="row"><div class="field"><label>Modalidade do evento</label><select id="eMod">' +
        [['presencial', 'Presencial'], ['hibrido', 'Híbrido'], ['remoto', 'Remoto']]
          .map(o => '<option value="' + o[0] + '"' + ((novo ? 'presencial' : ev.modalidade) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
        '</select><div class="help">As atividades vinculadas podem ter modalidade própria.</div></div>' +
      '<div class="field"><label>Coordenação</label><select id="eOrg"' + (podeGerirEquipe ? '' : ' disabled') + '>' + UI.optUsuarios(novo ? 'U2' : ev.organizadorId) + '</select></div>' +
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
        '<div class="add-row"' + (podeGerirEquipe ? '' : ' hidden') + '>' +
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
                (podeGerirEquipe ? '<button type="button" class="x" data-rmorg="' + id + '" title="Remover">&times;</button>' : '') + '</span>'; }).join('')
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

      ov.querySelector('#eSalvar').onclick = async () => {
      const g = id => ov.querySelector(id).value.trim();
      if (!g('#eTit')) return UI.toast('Informe o título do evento.', 'danger');
      if (!g('#eIni') || !g('#eFim')) return UI.toast('Informe o período do evento.', 'danger');
      if (g('#eFim') < g('#eIni')) return UI.toast('O término deve ser posterior ao início.', 'danger');
      const alvo = DB.salvarEvento({
        id: idSalvo, titulo: g('#eTit'), sigla: g('#eSig') || 'EV',
        descricao: g('#eDesc'),
        dataInicio: !novo && g('#eIni') === UI.paraInputData(ev.dataInicio) ? ev.dataInicio : g('#eIni'),
        dataFim: !novo && g('#eFim') === UI.paraInputData(ev.dataFim) ? ev.dataFim : g('#eFim'),
        modalidade: g('#eMod'),
        voluntariadoHabilitado: ov.querySelector('#eVol').checked,
        organizadorId: g('#eOrg'), status: g('#eSt'), publico: g('#ePub'), cor: g('#eCor') || '#a8141f'
      });
      idSalvo = alvo.id;
      DB.definirOrganizadores(alvo.id, orgs);

      let msgVol = null;
      if (novosVol.length) {
        const r = DB.salvarVoluntariosEmLote(novosVol.map(v => Object.assign({ eventoId: alvo.id }, v)));
        msgVol = r.erro ? r.erro : r.registrados + ' voluntário(s) inscrito(s).';
        if (!r.erro) novosVol.length = 0;
      }
      if (!(await UI.persistirSupabase())) return;
      UI.fecharModal(); UI.toast('Evento salvo.', 'ok', msgVol);
      App._agendaSincronizando = false;
      App.render();
      };
    }
  });
}

function formAtividade(a, pre) {
  let idSalvo = a?.id;
  const novo = !a;
  const d = Object.assign({
    eventoId: (DB.state().eventos[1] || DB.state().eventos[0])?.id, titulo: '', descricao: '', categoria: 'palestra',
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
          modalidade: dd.modalidade, link: dd.link, ignorarAtividadeId: novo ? null : a.id,
          cargaHoraria: g('#aCh').value   // o valor digitado: vazio continua valendo o padrão de 1h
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
      g('#aSalvar').onclick = async () => {
        const { dd, probs, avisos } = validar();
        if (!dd.titulo) return UI.toast('Informe o título da atividade.', 'danger');
        if (probs.length) return UI.toast('Corrija os conflitos antes de salvar.', 'danger', probs[0].msg);

        const gravar = async () => {
          const r = DB.salvarAtividade(Object.assign(dd, { id: idSalvo }));
          idSalvo = r.atividade.id;
          if (!(await UI.persistirSupabase())) return;
          /* a fila promovida pelo aumento de vagas também precisa ser gravada no banco */
          const nomesPromovidos = r.promovidos.map(x => DB.usuario(x.usuarioId).nome).join(', ');
          let promocao = { ok: true, falhas: [] };
          if (r.promovidos.length && DB.confirmarPromocoesRemotas) {
            try { promocao = await DB.confirmarPromocoesRemotas(r.promovidos); }
            catch (e) { promocao = { ok: false, falhas: [e && e.message || String(e)] }; }
          }
          UI.fecharModal();
          /* marca agenda para re-sincronizar na próxima abertura */
          App._agendaSincronizando = false;
          if (r.mudancas.length && r.notificados)
            UI.toast('Atividade remarcada — ' + r.notificados + ' pessoa(s) avisada(s).', 'warn',
              'Mudou: ' + r.mudancas.join('; ') + '. Aguardando reconfirmação.');
          else UI.toast('Atividade salva.', 'ok');
          if (r.promovidos.length && !promocao.ok)
            setTimeout(() => UI.toast('A fila de espera não pôde ser promovida no banco.', 'danger', promocao.falhas[0]), 700);
          else if (r.promovidos.length)
            setTimeout(() => UI.toast(r.promovidos.length + ' pessoa(s) promovida(s) da fila de espera.', 'ok',
              nomesPromovidos), 700);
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
