/* ============================================================
   F09 — Estação de check-in e validação de presenças
   ============================================================ */
Views.admin_checkin = function () {
  // Voluntário liberado pela equipe só enxerga as atividades dos eventos em que foi liberado.
  const voluntario = !!App.usuario && App.usuario.perfil === 'aluno';
  const doOperador = a => !voluntario || DB.podeValidarPresenca(App.usuario.id, a.id);
  return {
    titulo: 'Presenças e validação',
    crumb: (voluntario ? 'Voluntário' : 'Professor') + ' · Durante o evento',
    sub: voluntario ? 'Você valida presenças como voluntário, apenas nos eventos em que a organização liberou.' : null,
    html: function () {
      const s = DB.state();
      const lista = s.atividades.filter(doOperador);
      if (!lista.length) return UI.vazio('📡', 'Nenhuma atividade para validar presença');
      const atvId = (lista.some(a => a.id === App.checkinAtv) && App.checkinAtv) ||
        lista.find(a => DB.situacao(a) === 'aberta')?.id || lista[0].id;
      const a = DB.atividade(atvId);
      const metodo = App.checkinMetodo || 'qr';
      const pres = DB.presencasDaAtividade(atvId).sort((x, y) => x.horario < y.horario ? 1 : -1);
      const conf = DB.inscricoesDaAtividade(atvId).filter(i => i.status === 'confirmada' || i.status === 'concluida');

      let h = '<div class="grid g-checkin">';

      /* painel de leitura */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><h2>Atividade</h2></div><div class="card-body">' +
        '<div class="field"><label>Atividade</label><select id="ckAtv">' + UI.optAtividades(atvId, doOperador) + '</select></div>' +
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
        '<div class="tabs wrap" style="margin-bottom:14px">' +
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
          conf.slice(0, 4).map(i => {
            const u = DB.usuario(i.usuarioId);
            return '<button class="btn btn-sm" data-sim="' + i.codigoCheckin + '">' +
              E(u.nome.split(' ')[0]) + '</button>';
          }).join('') +
          '</div>' +
          '<button type="button" class="btn btn-block" id="ckAbrirCamera">📷 Ler QR com a câmera</button>' +
          '<button type="button" class="btn btn-block" id="ckPararCamera" style="display:none;margin-top:8px">Parar câmera</button>' +
          '<div id="ckCamera" style="display:none;margin-top:12px;width:100%"></div>' +
          '<div id="ckCameraStatus" class="txt-sub" role="status" aria-live="polite" style="margin-top:8px"></div>';
      } else {
        h += '<div class="field"><label>RA do participante</label><input type="text" id="ckId" placeholder="32210455" class="mono" autocomplete="off"></div>' +
          '<div class="txt-sub" style="margin-bottom:12px">Só quando não houver crachá.</div>';
      }
      if (!voluntario) h += '<label class="check"><input type="checkbox" id="ckExcecao"><span>Registrar <b>fora do horário</b> (exceção)</span></label>';
      h += '<button class="btn btn-primary btn-block" id="ckValidar">Validar e registrar presença</button>';
      h += '<div id="ckResultado" style="margin-top:14px"></div>';
      h += '</div></div>';

      /* Cadastro de participantes sem inscrição */
      h += '<div class="card">' +
        '<div class="card-head"><h2>Participante sem inscrição</h2></div>' +
        '<div class="card-body">' +
          '<p class="txt-sub">Cadastre participantes que chegaram sem inscrição prévia.</p>' +
          '<form id="ckFormAvulso">' +
            '<div class="field">' +
              '<label>Nome completo *</label>' +
              '<input id="ckAvNome" type="text" required>' +
            '</div>' +
            '<div class="field">' +
              '<label>E-mail</label>' +
              '<input id="ckAvEmail" type="email">' +
            '</div>' +
            '<div class="field">' +
              '<label>RA (opcional)</label>' +
              '<input id="ckAvRa" type="text">' +
            '</div>' +
            '<p class="txt-sub">Informe pelo menos e-mail ou RA.</p>' +
            '<button class="btn btn-primary btn-block" type="submit">' +
              'Cadastrar e confirmar presença' +
            '</button>' +
          '</form>' +
          '<div id="ckAvResultado"></div>' +
        '</div></div></div>';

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
        const u = p.avulso || DB.usuario(p.usuarioId);

        if (!u) return;

        h += '<li><div class="tm">' + DB.fmtHora(p.horario) +
          '</div><div class="bd">' +

          '<b>' + E(u.nome) + '</b> ' +

          (p.avulso
            ? '<span class="badge info">SEM INSCRIÇÃO</span> '
            : '') +

          '<span class="badge ' +
            (p.metodo === 'nfc' ? 'info' :
            p.metodo === 'qr' ? 'ok' : '') + '">' +
            (p.metodo === 'nfc'
              ? 'CARTEIRINHA'
              : p.metodo.toUpperCase()) +
          '</span> ' +

          (p.validada
            ? '<span class="badge ok">validada</span>'
            : '<span class="badge warn">a validar</span>') +

          (p.foraDaJanela
            ? ' <span class="badge danger">fora do horário</span>'
            : '') +

          '<div class="sub">' +
            E(u.ra ? 'RA ' + u.ra : (u.email || 'Sem identificação')) +

            (p.avulso
              ? ' · cadastro presencial'
              : ' · ' + E(u.unidade || '') +
                ' · registrada ' +
                (p.origem === 'aluno' ? 'pelo aluno' : 'pelo professor')) +

          '</div></div>' +

          (p.validada
            ? ''
            : '<button class="btn btn-sm btn-primary" data-valpres="' +
              p.id + '">Validar</button>') +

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
      if (!sel) return;
      if (sel) sel.onchange = () => { App.checkinAtv = sel.value; App.render(); };
      UI.$$('[data-met]', root).forEach(b => b.onclick = () => { App.checkinMetodo = b.dataset.met; App.render(); });
      const campo = UI.$('#ckId', root);
      const atvId = sel ? sel.value : null;
      const metodo = App.checkinMetodo || 'qr';
      let enviando = false;
      const executar = async (valor) => {
        if (enviando || !App.usuario || !App.pode('presencas')) return;
        enviando = true;
        const exc = UI.$('#ckExcecao', root);
        try {
          const r = await DB.checkinRemoto(atvId, valor, metodo, App.usuario.id,
            { ignorarJanela: App.usuario.perfil === 'professor' && !!exc?.checked });
          const box = UI.$('#ckResultado', root);
          if (!box) return;
          if (r.ok && r.presenca) {
            const nome = r.usuario?.nome || 'Participante';
            box.innerHTML = UI.alerta('ok', 'Aceito — ' + E(nome) + ' às ' + DB.fmtHora(r.presenca.horario));
            UI.toast('Check-in aceito: ' + nome, 'ok');
            setTimeout(() => App.render(), 900);
          } else {
            const msg = r.ok ? 'O banco aceitou o check-in, mas o registro ainda não está visível. Recarregue a lista.' : r.msg;
            box.innerHTML = UI.alerta(r.ok ? 'warn' : 'danger', E(msg));
            UI.toast(r.ok ? 'Confira a lista de presença' : 'Check-in recusado', r.ok ? 'warn' : 'danger', msg);
          }
        } finally {
          enviando = false;
        }
      };

      /* Leitura do QR Code pela câmera do organizador */
      LeitorCheckin.ligar(root, { campo, executar });
      /* Cadastro de participantes sem inscrição */
      const formAvulso = UI.$('#ckFormAvulso', root);

      if (formAvulso) {
        formAvulso.onsubmit = async function (evento) {
          evento.preventDefault();

          const dados = {
            nome: UI.$('#ckAvNome', root).value,
            email: UI.$('#ckAvEmail', root).value,
            ra: UI.$('#ckAvRa', root).value
          };

          const excecao = UI.$('#ckExcecao', root);

          const botao = formAvulso.querySelector('button[type="submit"]');
          botao.disabled = true;
          let resultado;
          try {
            resultado = App.pode('presencas') && App.usuario
              ? await DB.registrarParticipanteAvulsoRemoto(atvId, dados, App.usuario.id,
                  { ignorarJanela: !!excecao?.checked })
              : { ok: false, msg: 'Sem permissão para registrar presença.' };
          } catch (erro) {
            resultado = { ok: false, msg: erro.message };
          } finally {
            botao.disabled = false;
          }

          const box = UI.$('#ckAvResultado', root);
          const mensagem = resultado.msg || (resultado.ok
            ? 'Presença confirmada pelo Supabase.' : 'Não foi possível confirmar a presença.');

          box.innerHTML =
            '<div class="alert ' +
            (resultado.ok ? 'ok' : 'danger') +
            '">' + E(mensagem) + '</div>';

          UI.toast(
            mensagem,
            resultado.ok ? 'ok' : 'danger'
          );
          if (resultado.ok) {
            setTimeout(() => {
              App.render();
            }, 500);
          }
        };
      }
      if (UI.$('#ckValidar', root)) UI.$('#ckValidar', root).onclick = () => executar(campo.value);
      if (campo) campo.onkeydown = e => { if (e.key === 'Enter') executar(campo.value); };
      UI.$$('[data-sim]', root).forEach(b => b.onclick = () => { campo.value = b.dataset.sim; executar(b.dataset.sim); });
      UI.$$('[data-valpres]', root).forEach(b => b.onclick = async () => {
        const presenca = DB.presencasDaAtividade(atvId).find(p => p.id === b.dataset.valpres);
        if (!presenca) return;
        if (presenca.bancoId) {
          const r = await DB.validarPresencaRemota(presenca.bancoId);
          UI.toast(r.msg || (r.ok ? 'Presença validada.' : 'Validação recusada.'), r.ok ? 'ok' : 'danger');
          if (r.ok) App.render();
          return;
        }
        if (DB.validarPresenca(presenca.id, App.usuario.id)) {
          UI.toast('Presença validada.', 'ok'); App.render();
        }
      });
      if (UI.$('#ckValidarTodas', root)) UI.$('#ckValidarTodas', root).onclick = async () => {
        const pendentes = DB.presencasDaAtividade(atvId).filter(p => !p.validada);
        if (pendentes.some(p => p.bancoId)) {
          const r = await DB.validarTodasPresencasRemotas(atvId);
          if (!r.ok) return UI.toast(r.msg || 'Validação recusada.', 'danger');
          UI.toast(r.msg || 'Validação confirmada no Supabase.', 'ok');
        }
        const locais = pendentes.filter(p => !p.bancoId);
        locais.forEach(p => DB.validarPresenca(p.id, App.usuario.id));
        if (locais.length) UI.toast(locais.length + ' presença(s) local(is) validada(s).', 'ok');
        App.render();
      };
      if (UI.$('#ckCsv', root)) UI.$('#ckCsv', root).onclick = () => {
        const linhas = [['Nome', 'RA', 'E-mail', 'Horário do check-in', 'Método', 'Registrada por', 'Validada']];

        DB.presencasDaAtividade(atvId).forEach(p => {
          const u = p.avulso || DB.usuario(p.usuarioId);

          if (!u) return;

          linhas.push([
            u.nome,
            u.ra || '',
            u.email || '',
            p.horario,
            p.metodo,
            p.avulso
              ? 'cadastro presencial'
              : (p.origem === 'aluno' ? 'aluno' : 'professor'),
            p.validada ? 'sim' : 'não'
          ]);
        });
        baixarCsv('presencas-' + atvId + '.csv', linhas);
      };
    }
  };
};
