/* ============================================================
   Participação EaD — configuração da transmissão (TV Mackenzie no YouTube),
   conferência e validação dos registros dos alunos EaD.
   ============================================================ */
function atividadePadraoEad() {
  const s = DB.state();
  const porData = (x, y) => x.inicio < y.inicio ? -1 : 1;
  const comTransmissao = DB.atividadesComTransmissao().sort(porData);
  return comTransmissao.find(a => DB.janelaEad(a).aberta) ||
         comTransmissao.find(a => !DB.janelaEad(a).encerrada) ||
         comTransmissao[0] || s.atividades.slice().sort(porData)[0] || null;
}

Views.admin_ead = function (params) {
  const pedido = params && params.id ? DB.atividade(params.id) : null;
  const a = pedido || DB.atividade(App.eadAtv) || atividadePadraoEad();
  if (a) App.eadAtv = a.id;

  return {
    titulo: 'Participação EaD',
    crumb: 'Professor · Durante o evento',
    sub: 'Alunos EaD acompanham pela TV Mackenzie no YouTube e registram a participação com o código exibido na transmissão. ' +
         'A organização confere e valida; só participação validada gera certificado.',
    html: function () {
      if (!a) return UI.vazio('📺', 'Nenhuma atividade cadastrada');
      const tr = DB.transmissaoDe(a.id) || { ativa: false, url: '', codigo: '' };
      const j = DB.janelaEad(a);
      const lista = DB.participacoesEad(a.id).sort((x, y) => x.horario < y.horario ? 1 : -1);
      const recusadas = DB.recusasEad(a.id);
      const res = DB.resumoEad(a.id);

      let h = '<div class="grid g-1-2">';

      /* ---------- coluna de configuração ---------- */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><h2>Atividade</h2></div><div class="card-body">' +
        '<div class="field"><label>Atividade</label><select id="eadAtv">' + UI.optAtividades(a.id) + '</select></div>' +
        '<dl class="kv"><dt>Quando</dt><dd>' + DB.fmtPeriodo(a.inicio, a.fim) + '</dd>' +
        '<dt>Local</dt><dd>' + E(UI.local(a)) + '</dd>' +
        '<dt>Registro EaD</dt><dd>' + (tr.ativa ? '<span class="badge ok">habilitado</span>' : '<span class="badge">desabilitado</span>') + '</dd></dl>' +
        (tr.ativa
          ? '<div class="janela ' + (j.aberta ? 'aberta' : (j.encerrada ? 'fechada' : '')) + '" style="margin-top:12px">' +
            '<span class="rel">' + (j.aberta ? '🔴' : (j.encerrada ? '🔒' : '🕐')) + '</span><div>' +
            '<b>' + (j.aberta ? 'Registro EaD aberto' : (j.encerrada ? 'Registro EaD encerrado' : 'Abre às ' + DB.fmtHora(j.abre))) + '</b>' +
            '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(j.abre) + ' – ' + DB.fmtHora(j.fecha) + '</div></div></div>'
          : '') +
        '</div></div>';

      h += '<div class="card"><div class="card-head"><div><h2>Transmissão</h2><div class="sub">' + E(DB.CANAL_EAD) + '</div></div></div><div class="card-body">' +
        '<label class="check" style="margin-bottom:12px"><input type="checkbox" id="eadAtiva"' + (tr.ativa ? ' checked' : '') + '>' +
          '<span>Habilitar <b>registro EaD</b> nesta atividade</span></label>' +
        '<div class="field"><label>Link da transmissão no YouTube</label>' +
          '<input type="text" id="eadUrl" value="' + E(tr.url || '') + '" placeholder="https://www.youtube.com/watch?v=…"></div>' +
        '<div class="field"><label>Código de participação</label>' +
          '<div class="inline"><input type="text" id="eadCod" class="mono" maxlength="12" value="' + E(tr.codigo || '') + '" ' +
            'placeholder="Ex.: STI2026" autocomplete="off" style="text-transform:uppercase;flex:1">' +
          '<button class="btn btn-sm" id="eadGerar" type="button">Gerar</button></div>' +
          '<div class="help">Exiba e fale este código durante a transmissão: é ele que evidencia que o aluno assistiu.</div></div>' +
        '<button class="btn btn-primary btn-block" id="eadSalvar">Salvar transmissão</button>' +
        '</div></div>';

      if (tr.ativa) {
        h += '<div class="card"><div class="card-head"><div><h2>Lançar participação</h2>' +
          '<div class="sub">Para quem a organização confirmou por outro meio (ex.: lista do chat)</div></div></div><div class="card-body">' +
          '<div class="field"><label>RA do aluno</label><input type="text" id="eadRa" class="mono" placeholder="32210455" autocomplete="off"></div>' +
          '<div class="field"><label>Polo EaD</label><input type="text" id="eadPoloOp" maxlength="80" placeholder="Ex.: Polo Campinas" autocomplete="off"></div>' +
          '<label class="check"><input type="checkbox" id="eadExc"><span>Registrar <b>fora do horário</b> (exceção)</span></label>' +
          '<button class="btn btn-block" id="eadLancar">Lançar como validada</button>' +
          '<div id="eadRes" style="margin-top:14px"></div></div></div>';
      }
      h += '</div>';

      /* ---------- coluna de conferência ---------- */
      h += '<div class="stack">';
      h += '<div class="grid g2">' +
        stat('Registros EaD', res.total, Object.keys(res.polos).length + ' polo(s)') +
        stat('A validar', res.pendentes, res.validadas + ' validada(s) · ' + res.recusadas + ' recusada(s)') + '</div>';

      h += '<div class="card"><div class="card-head"><div><h2>Registros pela transmissão</h2>' +
        '<div class="sub">' + lista.length + ' registro(s)' + (res.pendentes ? ' · ' + res.pendentes + ' a validar' : (lista.length ? ' · tudo validado' : '')) + '</div></div>' +
        '<div class="right">' +
          (res.pendentes ? '<button class="btn btn-sm btn-dark" id="eadValidarTodas">Validar todas</button>' : '') +
          '<button class="btn btn-sm" id="eadCsv">Exportar lista</button></div></div><div class="card-body">';
      if (!lista.length) {
        h += UI.vazio('📺', 'Nenhuma participação EaD registrada',
          tr.ativa ? 'Os registros aparecem aqui assim que os alunos informarem o código.' : 'Habilite o registro EaD para esta atividade.');
      } else {
        const polos = Object.keys(res.polos).sort((x, y) => res.polos[y] - res.polos[x]);
        h += '<div class="inline" style="margin-bottom:10px">' +
          polos.map(k => '<span class="tag">' + E(k) + ' · ' + res.polos[k] + '</span>').join('') + '</div>';
        h += '<ul class="tl">';
        lista.forEach(p => {
          const u = DB.usuario(p.usuarioId); if (!u) return;
          const temCert = !!DB.certificadoDe(a.id, u.id);
          h += '<li><div class="tm">' + DB.fmtHora(p.horario) + '</div><div class="bd">' +
            '<b>' + E(u.nome) + '</b> ' +
            (p.validada ? '<span class="badge ok">validada</span>' : '<span class="badge warn">a validar</span>') +
            (p.foraDaJanela ? ' <span class="badge danger">fora do horário</span>' : '') +
            (temCert ? ' <span class="badge info">certificado emitido</span>' : '') +
            '<div class="sub">' + E(u.ra ? 'RA ' + u.ra : u.email) + ' · ' + E(p.ead ? p.ead.polo : '—') +
            ' · ' + (p.inscricaoId ? 'com inscrição' : 'sem inscrição') +
            ' · ' + (p.origem === 'aluno' ? 'registrada pelo aluno, código conferido' : 'lançada pela organização') + '</div></div>' +
            '<div class="inline">' +
            (p.validada ? '' : '<button class="btn btn-sm btn-primary" data-ead-validar="' + p.id + '">Validar</button>') +
            (temCert ? '' : '<button class="btn btn-sm btn-danger" data-ead-recusar="' + p.id + '">Recusar</button>') +
            '</div></li>';
        });
        h += '</ul>';
      }
      h += '</div></div>';

      if (recusadas.length) {
        h += '<div class="card"><div class="card-head"><div><h2>Registros recusados</h2>' +
          '<div class="sub">Não contam como presença; o aluno foi avisado do motivo</div></div></div><div class="card-body tight">' +
          '<div class="table-wrap"><table><thead><tr><th>Aluno</th><th>Polo</th><th>Motivo</th><th>Recusado em</th></tr></thead><tbody>';
        recusadas.forEach(r => {
          const u = DB.usuario(r.usuarioId);
          h += '<tr><td style="font-weight:550">' + E(u ? u.nome : '—') + '<div class="sub">' + E(u && u.ra ? 'RA ' + u.ra : '') + '</div></td>' +
            '<td>' + E(r.polo || '—') + '</td><td>' + E(r.motivo) + '</td>' +
            '<td class="nowrap sub">' + DB.fmtDataHora(r.recusadaEm) + '</td></tr>';
        });
        h += '</tbody></table></div></div></div>';
      }
      h += '</div></div>';
      return h;
    },

    mount: function (root) {
      if (!a) return;
      const eu = App.usuario.id;
      const sel = UI.$('#eadAtv', root);
      if (sel) sel.onchange = () => { App.eadAtv = sel.value; App.ir('#/admin/ead/' + sel.value); };

      const gerar = UI.$('#eadGerar', root);
      if (gerar) gerar.onclick = () => { UI.$('#eadCod', root).value = DB.gerarCodigoTransmissao(); };
      const salvar = UI.$('#eadSalvar', root);
      if (salvar) salvar.onclick = () => {
        const r = DB.salvarTransmissao(a.id, {
          ativa: UI.$('#eadAtiva', root).checked, url: UI.$('#eadUrl', root).value, codigo: UI.$('#eadCod', root).value
        }, eu);
        if (!r.ok) return UI.toast('Não foi possível salvar', 'danger', r.msg);
        UI.toast(r.msg, 'ok'); App.render();
      };

      const lancar = UI.$('#eadLancar', root);
      if (lancar) lancar.onclick = () => {
        const ra = UI.$('#eadRa', root).value.trim();
        const aluno = ra ? DB.state().usuarios.find(u => (u.ra || '') === ra) : null;
        const r = aluno
          ? DB.registrarParticipacaoEad(a.id, aluno.id, { origem: 'operador', operadorId: eu,
              polo: UI.$('#eadPoloOp', root).value, ignorarJanela: UI.$('#eadExc', root).checked })
          : { ok: false, msg: ra ? 'RA não encontrado.' : 'Informe o RA do aluno.' };
        if (!r.ok) {
          UI.$('#eadRes', root).innerHTML = UI.alerta('danger', '<b>Recusado</b><div>' + E(r.msg) + '</div>');
          return UI.toast('Participação não lançada', 'danger', r.msg);
        }
        UI.toast('Participação EaD lançada: ' + r.usuario.nome, 'ok'); App.render();
      };

      UI.$$('[data-ead-validar]', root).forEach(b => b.onclick = () => {
        DB.validarPresenca(b.dataset.eadValidar, eu);
        UI.toast('Participação EaD validada.', 'ok'); App.render();
      });
      const todas = UI.$('#eadValidarTodas', root);
      if (todas) todas.onclick = () => {
        const n = DB.validarParticipacoesEad(a.id, eu);
        UI.toast(n + ' participação(ões) EaD validada(s).', 'ok'); App.render();
      };
      UI.$$('[data-ead-recusar]', root).forEach(b => b.onclick = () => formRecusaEad(b.dataset.eadRecusar));

      const csv = UI.$('#eadCsv', root);
      if (csv) csv.onclick = () => {
        const linhas = [['Nome', 'RA', 'E-mail', 'Polo', 'Registrada em', 'Registrada por', 'Código conferido', 'Validada', 'Fora do horário', 'Inscrição']];
        DB.participacoesEad(a.id).forEach(p => {
          const u = DB.usuario(p.usuarioId); if (!u) return;
          linhas.push([u.nome, u.ra || '', u.email, p.ead ? p.ead.polo : '', p.horario,
            p.origem === 'aluno' ? 'aluno' : 'organização', p.ead && p.ead.codigoConferido ? 'sim' : 'não',
            p.validada ? 'sim' : 'não', p.foraDaJanela ? 'sim' : 'não', p.inscricaoId ? 'sim' : 'não']);
        });
        baixarCsv('participacao-ead-' + a.id + '.csv', linhas);
      };
    }
  };
};

/** Recusa de um registro EaD: o motivo é obrigatório e vai para o aluno. */
function formRecusaEad(presencaId) {
  const p = DB.state().presencas.find(x => x.id === presencaId);
  if (!p) return;
  const u = DB.usuario(p.usuarioId);
  UI.modal({
    titulo: 'Recusar participação EaD',
    sub: u ? u.nome : '',
    largura: 'narrow',
    corpo:
      '<p style="font-size:13.5px;color:var(--ink-2);line-height:1.6">O registro deixa de contar como presença e o aluno é avisado. ' +
        'Se a transmissão ainda estiver no horário, ele pode registrar de novo.</p>' +
      '<div class="field"><label>Motivo (enviado ao aluno)</label>' +
        '<input type="text" id="eadMotivo" maxlength="200" placeholder="Ex.: nome não consta na lista da transmissão."></div>' +
      '<div id="eadMotivoErro"></div>',
    acoes: '<button class="btn" data-fechar>Voltar</button><button class="btn btn-primary" id="eadRecusarOk">Recusar registro</button>',
    aoAbrir: ov => {
      ov.querySelector('#eadRecusarOk').onclick = () => {
        const r = DB.recusarParticipacaoEad(presencaId, App.usuario.id, ov.querySelector('#eadMotivo').value);
        if (!r.ok) { ov.querySelector('#eadMotivoErro').innerHTML = UI.alerta('danger', E(r.msg)); return; }
        UI.fecharModal(); UI.toast(r.msg, 'warn'); App.render();
      };
    }
  });
}
