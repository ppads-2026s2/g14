/* ============================================================
   Participação EaD — o aluno que acompanha o evento pela transmissão
   da TV Mackenzie no YouTube registra a participação informando o polo
   e o código exibido durante a transmissão. Regras em js/dominio/ead.js.
   ============================================================ */

/** Cartão exibido na página da atividade quando há transmissão com registro EaD habilitado. */
function blocoParticipacaoEad(a) {
  const tr = DB.transmissaoDe(a.id);
  if (!tr || !tr.ativa || !App.usuario || a.status === 'cancelada') return '';

  let h = '<div class="card"><div class="card-head"><div><h2>📺 Transmissão ao vivo</h2>' +
    '<div class="sub">' + E(DB.CANAL_EAD) + ' · registro de participação EaD</div></div></div><div class="card-body">';

  if (App.ehProfessor()) {
    const r = DB.resumoEad(a.id);
    h += UI.alerta('info', 'Registro EaD habilitado: <b>' + r.total + '</b> participação(ões), <b>' + r.pendentes +
      '</b> a validar. Veja a <a href="#/admin/ead/' + a.id + '">gestão da participação EaD</a>.');
    return h + '</div></div>';
  }

  const u = App.usuario;
  const j = DB.janelaEad(a);
  const pres = DB.presencaDe(a.id, u.id);
  const recusa = DB.ultimaRecusaEad(a.id, u.id);

  h += '<a class="btn btn-block" href="' + E(tr.url) + '" target="_blank" rel="noopener" style="margin-bottom:12px">▶ Assistir no YouTube</a>';

  if (pres && pres.metodo === 'ead') {
    h += UI.alerta(pres.validada ? 'ok' : 'warn',
      (pres.validada
        ? 'Participação EaD <b>validada</b>.'
        : 'Participação EaD registrada às <b>' + DB.fmtHora(pres.horario) + '</b>, <b>aguardando validação</b> da organização.') +
      ' Polo: ' + E(pres.ead ? pres.ead.polo : '—') + '.');
    const cert = DB.certificadoDe(a.id, u.id);
    if (cert) h += '<a class="btn btn-dark btn-block" href="#/certificado/' + cert.id + '">Ver certificado</a>';
  } else if (pres) {
    h += UI.alerta('info', 'Sua presença já foi registrada na sala — não é preciso registrar pela transmissão.');
  } else {
    if (recusa)
      h += UI.alerta('danger', 'Seu registro anterior <b>não foi validado</b>. Motivo: ' + E(recusa.motivo));
    if (j.aberta) {
      if (DB.tentativasRestantesEad(a.id, u.id) <= 0) {
        h += UI.alerta('warn', 'Limite de tentativas do código atingido. Procure a organização do evento para registrar sua participação.');
      } else {
        h += '<div class="janela aberta" style="margin-bottom:12px"><span class="rel">🔴</span>' +
          '<div><b>Transmissão em andamento</b>' +
          '<div class="txt-sub" style="color:inherit;opacity:.85">Registre sua participação até ' + DB.fmtHora(j.fecha) + '.</div></div></div>' +
          '<button class="btn btn-primary btn-block" data-ead-registrar="' + a.id + '">Registrar participação EaD</button>';
      }
    } else if (j.antesDaHora) {
      h += '<div class="janela"><span class="rel">🕐</span><div><b>O registro abre em ' + DB.fmtData(j.abre) + ', às ' + DB.fmtHora(j.abre) + '</b>' +
        '<div class="txt-sub">O código de participação é exibido durante a transmissão.</div></div></div>';
    } else {
      h += '<div class="janela fechada"><span class="rel">🔒</span><div><b>Registro EaD encerrado</b>' +
        '<div class="txt-sub">Fechou às ' + DB.fmtHora(j.fecha) + '. Procure a organização.</div></div></div>';
    }
    h += '<div class="txt-sub" style="margin-top:10px">Para alunos EaD: assistir pela transmissão não ocupa vaga na sala e não exige inscrição.</div>';
  }
  return h + '</div></div>';
}

/** Diálogo de registro: polo + código exibido na transmissão. */
function abrirRegistroEad(atvId) {
  const a = DB.atividade(atvId);
  const u = App.usuario;
  if (!a || !u) return;
  const j = DB.janelaEad(a);
  const anterior = DB.participacoesEadDoUsuario(u.id).slice(-1)[0];
  const poloSugerido = anterior && anterior.ead ? anterior.ead.polo : '';

  UI.modal({
    titulo: 'Registrar participação EaD',
    sub: a.titulo,
    largura: 'narrow',
    corpo:
      '<div class="janela aberta" style="margin-bottom:16px"><span class="rel">📺</span>' +
        '<div><b>' + E(DB.CANAL_EAD) + '</b>' +
        '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) +
        ' · registre até ' + DB.fmtHora(j.fecha) + '</div></div></div>' +
      '<dl class="kv" style="margin-bottom:14px"><dt>Aluno(a)</dt><dd>' + E(u.nome) + '</dd>' +
        '<dt>RA</dt><dd class="mono">' + E(u.ra || '—') + '</dd></dl>' +
      '<div class="field"><label>Polo EaD</label>' +
        '<input type="text" id="eadPolo" maxlength="80" value="' + E(poloSugerido) + '" placeholder="Ex.: Polo Campinas" autocomplete="off"></div>' +
      '<div class="field"><label>Código exibido na transmissão</label>' +
        '<input type="text" id="eadCodigo" class="mono" maxlength="16" placeholder="Ex.: STI2026" autocomplete="off" style="text-transform:uppercase">' +
        '<div class="help">O código aparece na tela e é dito pelo apresentador durante a transmissão ao vivo.</div></div>' +
      '<div id="eadErro"></div>',
    acoes: '<button class="btn" data-fechar>Agora não</button>' +
           '<button class="btn btn-primary" id="eadEnviar">Registrar participação</button>',
    aoAbrir: ov => {
      const enviar = ov.querySelector('#eadEnviar');
      const registrar = () => {
        const r = DB.registrarParticipacaoEad(a.id, u.id, {
          origem: 'aluno', polo: ov.querySelector('#eadPolo').value, codigo: ov.querySelector('#eadCodigo').value
        });
        if (r.ok) {
          UI.fecharModal();
          UI.toast('Participação EaD registrada em "' + a.titulo + '"', 'ok', 'Aguardando validação da organização.');
          App.render();
          return;
        }
        ov.querySelector('#eadErro').innerHTML = UI.alerta('danger', E(r.msg));
        if (r.bloqueado || r.duplicado || r.foraDaJanela) enviar.disabled = true;
        const campo = r.campo === 'polo' ? ov.querySelector('#eadPolo') : ov.querySelector('#eadCodigo');
        if (campo && !enviar.disabled) campo.focus();
      };
      enviar.onclick = registrar;
      ov.querySelectorAll('input').forEach(c => c.onkeydown = e => { if (e.key === 'Enter') registrar(); });
    }
  });
}

function ligarParticipacaoEad(root) {
  UI.$$('[data-ead-registrar]', root).forEach(b => b.onclick = () => abrirRegistroEad(b.dataset.eadRegistrar));
}

/** Lista das participações EaD do aluno em "Minhas inscrições" (elas podem não ter inscrição). */
function blocoMinhasParticipacoesEad(u) {
  const lista = DB.participacoesEadDoUsuario(u.id).slice().sort((x, y) => x.horario < y.horario ? 1 : -1);
  if (!lista.length) return '';
  let h = '<div class="card" style="margin-top:18px"><div class="card-head"><div><h2>Participações EaD</h2>' +
    '<div class="sub">Atividades acompanhadas pela transmissão da TV Mackenzie no YouTube</div></div></div>' +
    '<div class="card-body tight"><div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Registrada em</th>' +
    '<th>Polo</th><th>Situação</th><th></th></tr></thead><tbody>';
  lista.forEach(p => {
    const a = DB.atividade(p.atividadeId); if (!a) return;
    const cert = DB.certificadoDe(a.id, u.id);
    h += '<tr><td><a href="#/atividade/' + a.id + '" style="font-weight:600;color:inherit">' + E(a.titulo) + '</a>' +
      '<div class="sub">' + E(DB.evento(a.eventoId)?.sigla || '') + ' · ' + a.cargaHoraria + 'h</div></td>' +
      '<td class="nowrap">' + DB.fmtData(p.horario) + '<div class="sub">' + DB.fmtHora(p.horario) + '</div></td>' +
      '<td>' + E(p.ead ? p.ead.polo : '—') + '</td>' +
      '<td>' + (p.validada ? '<span class="badge ok">validada</span>' : '<span class="badge warn">a validar</span>') + '</td>' +
      '<td style="text-align:right">' + (cert ? '<a class="btn btn-sm" href="#/certificado/' + cert.id + '">Certificado</a>' : '') + '</td></tr>';
  });
  return h + '</tbody></table></div></div></div>';
}
