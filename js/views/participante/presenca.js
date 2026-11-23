/* ============================================================
   F09 — Reconfirmação, janela de check-in e confirmação de presença do aluno
   ============================================================ */
/* ============================================================
   RN17 — Reconfirmação após remarcação de data/horário/local
   ============================================================ */
function blocoReconfirmacao(a, ins) {
  return '<div class="reconf">' +
    '<div class="t">⚠️ Esta atividade foi remarcada</div>' +
    '<div class="x">Agora é <b>' + DB.fmtDiaSemana(a.inicio) + ', ' + DB.fmtData(a.inicio) + '</b>, das <b>' +
      DB.fmtHora(a.inicio) + '</b> às <b>' + DB.fmtHora(a.fim) + '</b>, em <b>' + E(UI.local(a)) + '</b>.<br>' +
      'Você ainda consegue participar?</div>' +
    '<div class="inline">' +
      '<button class="btn btn-primary btn-sm" data-reconfirmar="' + ins.id + '">Sim, continuo indo</button>' +
      '<button class="btn btn-sm btn-danger" data-desistir="' + ins.id + '">Não poderei ir</button>' +
    '</div></div>';
}

function ligarReconfirmacao(root) {
  UI.$$('[data-reconfirmar]', root).forEach(b => b.onclick = async () => {
    b.disabled = true;
    let ok = false;
    try { ok = await DB.reconfirmarRemoto(b.dataset.reconfirmar); } catch (e) { ok = false; }
    if (ok) UI.toast('Participação reconfirmada. Obrigado!', 'ok');
    else UI.toast('Não foi possível reconfirmar agora. Tente de novo.', 'danger');
    App.render();
  });
  UI.$$('[data-desistir]', root).forEach(b => b.onclick = () => {
    const ins = DB.state().inscricoes.find(x => x.id === b.dataset.desistir);
    const a = DB.atividade(ins.atividadeId);
    UI.confirmar('Liberar a vaga',
      'Sua inscrição em <b>' + E(a.titulo) + '</b> será cancelada e a vaga vai para a fila de espera.',
      async () => {
        const r = await cancelarSeguro(b.dataset.desistir, 'participante');
        if (!r.ok) { App.render(); return UI.toast(r.msg, 'danger'); }
        UI.toast('Vaga liberada.', 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila.' : null);
        App.render();
      }, 'Cancelar minha inscrição', true);
  });
}

/* ============================================================
   F09 — Janela de check-in e confirmação pela carteirinha
   ============================================================ */
function blocoJanelaCheckin(a, ins) {
  const j = DB.janelaCheckin(a);
  if (j.aberta) {
    return '<div class="janela aberta" style="margin-bottom:12px"><span class="rel">🔴</span>' +
      '<div><b>A atividade está acontecendo agora</b>' +
      '<div class="txt-sub" style="color:inherit;opacity:.85">Confirme sua presença até ' + DB.fmtHora(j.fecha) + '.</div></div></div>' +
      '<button class="btn btn-primary btn-block" data-confirmar-presenca="' + ins.id + '" style="margin-bottom:10px">' +
      '📡 Confirmar presença com a carteirinha</button>';
  }
  if (j.antesDaHora) {
    const min = j.minutosParaAbrir;
    const quando = min < 60 ? 'em ' + min + ' min'
      : (min < 60 * 24 ? 'às ' + DB.fmtHora(j.abre) : DB.fmtData(j.abre) + ', às ' + DB.fmtHora(j.abre));
    return '<div class="janela" style="margin-bottom:12px"><span class="rel">🕐</span>' +
      '<div><b>Confirmação de presença abre ' + quando + '</b>' +
      '<div class="txt-sub">' + DB.JANELA_ANTES + ' min antes do início — você recebe um aviso.</div></div></div>';
  }
  return '<div class="janela fechada" style="margin-bottom:12px"><span class="rel">🔒</span>' +
    '<div><b>Janela de presença encerrada</b>' +
    '<div class="txt-sub">Fechou às ' + DB.fmtHora(j.fecha) + '. Procure a organização.</div></div></div>';
}

/**
 * Confirma a presença pelo código de inscrição ou pelo serial da carteirinha.
 */
function abrirConfirmacaoPresenca(insId) {
  const ins = DB.state().inscricoes.find(x => x.id === insId);
  if (!ins || ins.usuarioId !== App.usuario?.id) return;
  const a = DB.atividade(ins.atividadeId);
  const u = DB.usuario(ins.usuarioId);
  const j = DB.janelaCheckin(a);
  const temNfcReal = typeof window !== 'undefined' && 'NDEFReader' in window;

  UI.modal({
    titulo: 'Confirme sua presença',
    sub: a.titulo,
    largura: 'narrow',
    corpo:
      '<div class="janela aberta" style="margin-bottom:16px"><span class="rel">📍</span>' +
        '<div><b>' + E(UI.local(a)) + '</b>' +
        '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) +
        ' · confirme até ' + DB.fmtHora(j.fecha) + '</div></div></div>' +
      '<div class="leitor" id="leitor">' +
        '<div class="anel" id="anel">💳</div>' +
        '<h3 id="leitorT">Aproxime sua carteirinha</h3>' +
        '<p id="leitorP">Encoste o cartão Mackenzie no leitor da sala. A organização confirma a lista depois.</p>' +
        '<div class="cartao"><div class="chip"></div><div>' +
          '<div class="nm">' + E(u.nome) + '</div>' +
          '<div class="ra">RA ' + E(u.ra || '—') + ' · chip ' + E(u.cracha) + '</div>' +
        '</div></div>' +
      '</div>' +
      '<div style="margin-top:14px" id="acoesLeitor">' +
        (temNfcReal ? '<button class="btn btn-block" id="nfcReal" style="margin-top:8px">Usar o NFC deste aparelho</button>' : '') +
        '<button class="btn btn-block btn-ghost" id="porQr" style="margin-top:8px">Usar meu QR Code</button>' +
      '</div>' +
      '<div id="resPresenca"></div>',
    acoes: '<button class="btn" id="agoraNao">Agora não</button>',
    aoAbrir: ov => {
      const leitor = ov.querySelector('#leitor');
      const anel = ov.querySelector('#anel');

      let enviando = false;
      let aceito = false;
      const registrar = async (identificador, metodo) => {
        if (enviando || aceito || !ov.isConnected || App.usuario?.id !== ins.usuarioId) return;
        enviando = true;
        let r;
        try { r = await DB.checkinRemoto(a.id, identificador, metodo); }
        finally { enviando = false; }
        aceito = r.ok === true;
        if (!ov.isConnected || App.usuario?.id !== ins.usuarioId) return;
        const box = ov.querySelector('#resPresenca');
        if (r.ok && r.presenca) {
          leitor.classList.add('lido');
          anel.textContent = '✓';
          ov.querySelector('#leitorT').textContent = 'Leitura registrada!';
          ov.querySelector('#leitorP').textContent =
            'Às ' + DB.fmtHora(r.presenca.horario) + '. Você recebe um aviso quando a organização validar.';
          ov.querySelector('#acoesLeitor').innerHTML =
            '<button class="btn btn-primary btn-block" data-fechar>Pronto</button>';
          UI.toast('Leitura registrada em "' + a.titulo + '"', 'ok', 'Aguardando validação da organização.');
          setTimeout(() => { UI.fecharModal(); App.render(); }, 2200);
        } else if (r.ok) {
          box.innerHTML = UI.alerta('warn', 'O banco aceitou a presença. Recarregue a página para confirmar a exibição.');
        } else {
          box.innerHTML = '<div style="margin-top:12px">' + UI.alerta('danger', E(r.msg)) + '</div>';
          UI.toast('Não foi possível registrar', 'danger', r.msg);
        }
      };

      const qr = ov.querySelector('#porQr');
      if (qr) qr.onclick = () => registrar(ins.codigoCheckin, 'qr');

      const nfc = ov.querySelector('#nfcReal');
      if (nfc) nfc.onclick = async () => {
        try {
          nfc.disabled = true;
          const leitorNfc = new window.NDEFReader();
          const leitura = new AbortController();
          const observar = new MutationObserver(() => { if (!ov.isConnected) leitura.abort(); });
          observar.observe(document.body, { childList: true, subtree: true });
          leitura.signal.addEventListener('abort', () => observar.disconnect(), { once: true });
          leitorNfc.onreading = (ev) => {
            leitura.abort();
            nfc.disabled = false;
            if (!ov.isConnected) return;
            const serial = ev.serialNumber?.trim();
            if (serial) registrar(serial, 'nfc');
            else UI.toast('A leitura NFC não forneceu identificador.', 'warn', 'Use seu QR Code.');
          };
          try { await leitorNfc.scan({ signal: leitura.signal }); }
          catch (erro) { leitura.abort(); throw erro; }
          if (!leitura.signal.aborted) ov.querySelector('#leitorT').textContent = 'Aguardando o cartão…';
        } catch (e) {
          nfc.disabled = false;
          if (ov.isConnected) UI.toast('Não foi possível acessar o NFC deste aparelho.', 'warn', 'Use seu QR Code.');
        }
      };

      ov.querySelector('#agoraNao').onclick = () => {
        App.alertaDispensado[ins.id] = true;
        UI.fecharModal();
        UI.toast('Você pode confirmar depois em "Minhas inscrições".', 'info');
      };
    }
  });
}
