/* ============================================================
   F06/F07 — Inscrições de uma atividade e fila de espera
   ============================================================ */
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
      const ins = DB.inscricoesVigentesDaAtividade(a.id);   // 1 linha por participante (sem cancelada antiga + nova)
      const fila = DB.naFila(a.id);
      const conf = ins.filter(i => i.status === 'confirmada' || i.status === 'concluida');
      const pres = DB.presencasDaAtividade(a.id);
      const pendentes = DB.presencasPendentes(a.id);
      const reconf = ins.filter(i => i.reconfirmacaoPendente);
      const vols = DB.voluntariosDoEvento(a.eventoId);
      const volPend = vols.filter(v => v.validada === false);
      const volComHoras = volPend.filter(v => Number(v.horas || 0) > 0);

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

      /* US22 — horas do voluntariado aguardam validação, como a presença. */
      h += '<div class="card" style="margin-bottom:18px"><div class="card-head"><div><h2>Voluntários do evento</h2>' +
        '<div class="sub">' + vols.length + ' voluntário(s)' +
          (volComHoras.length ? ' · ' + volComHoras.length + ' com horas a validar'
            : (volPend.length ? ' · ' + volPend.length + ' sem horas informadas'
              : (vols.length ? ' · horas em dia' : ''))) + '</div></div>' +
        '<div class="right">' +
          (volComHoras.length ? '<button class="btn btn-sm btn-dark" id="valVolTodas">Validar todas as horas</button>' : '') +
        '</div></div><div class="card-body tight">';
      if (!vols.length) h += UI.vazio('🤝', 'Nenhum voluntário registrado', 'Use “Inscrever voluntário” para adicionar.');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Voluntário</th><th>Função / atividade</th>' +
          '<th class="num">Horas</th><th>Situação</th><th></th></tr></thead><tbody>';
        vols.forEach(v => {
          const u = DB.usuario(v.usuarioId);
          const atv = v.atividadeId ? DB.atividade(v.atividadeId) : null;
          h += '<tr><td style="font-weight:600">' + E(u ? u.nome : '—') +
            '<div class="sub">' + E(u ? (u.ra ? 'RA ' + u.ra : u.email) : '') + '</div></td>' +
            '<td>' + E(v.funcao) + (atv ? '<div class="sub">' + E(atv.titulo) + '</div>' : '') + '</td>' +
            '<td class="num">' + (Number(v.horas || 0) ? v.horas + 'h' : '<span class="badge warn">a informar</span>') + '</td>' +
            '<td>' + badgeVoluntario(v) + badgeValidaPresenca(v) + '</td>' +
            '<td class="nowrap" style="text-align:right">' +
              (App.pode('presencas') ? botaoValidaPresenca(v) : '') +
              (Number(v.horas || 0) && v.validada === false
                ? '<button class="btn btn-sm btn-primary" data-valvol="' + v.id + '">Validar horas</button> ' : '') +
              '<button class="btn btn-sm" data-edvol="' + v.id + '">Editar</button>' +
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
      UI.$$('[data-cnc]', root).forEach(b => b.onclick = async () => {
        b.disabled = true;
        const r = await cancelarSeguro(b.dataset.cnc, 'admin');
        if (!r.ok) { App.render(); return UI.toast(r.msg, 'danger'); }
        UI.toast('Inscrição cancelada.', 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' promovido da fila.' : null);
        App.render();
      });
      UI.$$('[data-prom]', root).forEach(b => b.onclick = async () => {
        b.disabled = true;
        const alvo = DB.state().inscricoes.find(x => x.id === b.dataset.prom);
        let r;
        try { r = await DB.promoverRemoto(b.dataset.prom); }
        catch (e) { r = { ok: false, msg: 'Não foi possível promover agora: ' + (e && e.message || e) }; }
        if (!r.ok) { App.render(); return UI.toast(r.msg, 'danger'); }
        UI.toast(DB.usuario(alvo.usuarioId).nome + ' promovido para confirmado.', 'ok'); App.render();
      });
      UI.$$('[data-pres]', root).forEach(b => b.onclick = async () => {
        const u = DB.usuario(b.dataset.pres);
        if (b.disabled || !u || !App.usuario || !App.pode('presencas')) return;
        b.disabled = true;
        try {
          const r = await DB.checkinRemoto(a.id, u.ra || u.cracha, u.ra ? 'manual' : 'nfc', App.usuario.id,
            { ignorarJanela: App.usuario.perfil === 'professor' });
          UI.toast(r.ok && !r.presenca ? 'O banco aceitou o registro, mas a presença ainda não está visível.' : r.msg,
            r.ok ? (r.presenca ? 'ok' : 'warn') : 'danger');
          if (r.ok) App.render();
        } finally { b.disabled = false; }
      });
      UI.$$('[data-valpres]', root).forEach(b => b.onclick = async () => {
        const p = DB.presencasDaAtividade(a.id).find(item => item.id === b.dataset.valpres);
        if (!p || b.disabled) return;
        b.disabled = true;
        try {
          const r = p.bancoId ? await DB.validarPresencaRemota(p.bancoId) : { ok: DB.validarPresenca(p.id, App.usuario.id) };
          UI.toast(r.msg || (r.ok ? 'Presença validada.' : 'Validação recusada.'), r.ok ? 'ok' : 'danger');
          if (r.ok) App.render();
        } finally { b.disabled = false; }
      });
      UI.$$('[data-valvol]', root).forEach(b => b.onclick = () => {
        const v = DB.state().voluntarios.find(x => x.id === b.dataset.valvol);
        if (DB.validarHorasVoluntario(b.dataset.valvol, App.usuario.id))
          UI.toast('Horas de voluntariado validadas.', 'ok',
            (v ? DB.usuario(v.usuarioId).nome : 'O aluno') + ' foi avisado.');
        App.render();
      });
      if (UI.$('#valVolTodas', root)) UI.$('#valVolTodas', root).onclick = () => {
        const n = DB.validarTodasHorasVoluntario(a.eventoId, App.usuario.id);
        UI.toast(n + ' voluntário(s) com horas validadas.', 'ok'); App.render();
      };
      ligarValidacaoPresenca(root);
      UI.$$('[data-edvol]', root).forEach(b => b.onclick = () =>
        formVoluntario(DB.state().voluntarios.find(v => v.id === b.dataset.edvol)));
      if (UI.$('#validarTodas', root)) UI.$('#validarTodas', root).onclick = async () => {
        const pendentes = DB.presencasDaAtividade(a.id).filter(p => !p.validada);
        if (pendentes.some(p => p.bancoId)) {
          const r = await DB.validarTodasPresencasRemotas(a.id);
          if (!r.ok) return UI.toast(r.msg || 'Validação recusada.', 'danger');
          UI.toast(r.msg || 'Validação confirmada no Supabase.', 'ok');
        }
        const locais = pendentes.filter(p => !p.bancoId);
        locais.forEach(p => DB.validarPresenca(p.id, App.usuario.id));
        if (locais.length) UI.toast(locais.length + ' presença(s) local(is) validada(s).', 'ok');
        App.render();
      };
      if (UI.$('#comunicar')) UI.$('#comunicar').onclick = () => formComunicado(a);
      UI.$$('[data-rmpres]', root).forEach(b => b.onclick = async () => {
        const p = DB.presencasDaAtividade(a.id).find(item => item.id === b.dataset.rmpres);
        if (!p || b.disabled) return;
        b.disabled = true;
        try {
          const r = p.bancoId ? await DB.removerPresencaRemota(p.bancoId) : { ok: DB.removerPresenca(p.id) };
          UI.toast(r.msg || (r.ok ? 'Presença removida.' : 'Remoção recusada.'), r.ok ? 'warn' : 'danger');
          if (r.ok) App.render();
        } finally { b.disabled = false; }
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
