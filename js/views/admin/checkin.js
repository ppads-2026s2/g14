/* ============================================================
   F09 — Estação de check-in e validação de presenças
   ============================================================ */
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
      h += '<label class="check"><input type="checkbox" id="ckExcecao"><span>Registrar <b>fora do horário</b> (exceção)</span></label>';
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

      /* Leitura do QR Code pela câmera do organizador */
      const iniciarCam = UI.$('#ckAbrirCamera', root);
      const pararCam = UI.$('#ckPararCamera', root);
      const quadroCam = UI.$('#ckCamera', root);
      const statusCam = UI.$('#ckCameraStatus', root);

      if (iniciarCam) iniciarCam.onclick = async () => {
        iniciarCam.disabled = true;
        statusCam.textContent = 'Solicitando acesso à câmera…';
        quadroCam.style.display = 'block';

        try {
          await LeitorCheckin.iniciarCamera('ckCamera', codigo => {
            if (!quadroCam.isConnected) return;

            campo.value = codigo;
            statusCam.textContent = 'QR reconhecido. Validando inscrição…';
            executar(codigo);
          });

          if (pararCam.isConnected) {
            iniciarCam.style.display = 'none';
            pararCam.style.display = 'block';
            statusCam.textContent = 'Aponte a câmera para o QR do participante.';
          }
        } catch (erro) {
          quadroCam.style.display = 'none';
          statusCam.textContent = erro.message;
          iniciarCam.disabled = false;
          UI.toast('Não foi possível iniciar a câmera', 'warn', erro.message);
        }
      };

      if (pararCam) pararCam.onclick = async () => {
        await LeitorCheckin.parar();

        quadroCam.style.display = 'none';
        pararCam.style.display = 'none';
        iniciarCam.style.display = 'block';
        iniciarCam.disabled = false;
        statusCam.textContent = 'Câmera desativada.';
      };
      
      /* Cadastro de participantes sem inscrição */
      const formAvulso = UI.$('#ckFormAvulso', root);

      if (formAvulso) {
        formAvulso.onsubmit = function (evento) {
          evento.preventDefault();

          const dados = {
            nome: UI.$('#ckAvNome', root).value,
            email: UI.$('#ckAvEmail', root).value,
            ra: UI.$('#ckAvRa', root).value
          };

          const excecao = UI.$('#ckExcecao', root);

          const resultado = App.pode('presencas')
            ? DB.registrarParticipanteAvulso(
                atvId,
                dados,
                App.usuario.id,
                { ignorarJanela: !!excecao?.checked }
              )
            : {
                ok: false,
                msg: 'Sem permissão para registrar presença.'
              };

          const box = UI.$('#ckAvResultado', root);

          box.innerHTML =
            '<div class="alert ' +
            (resultado.ok ? 'ok' : 'danger') +
            '">' + E(resultado.msg) + '</div>';

          UI.toast(
            resultado.msg,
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
      UI.$$('[data-valpres]', root).forEach(b => b.onclick = () => {
        DB.validarPresenca(b.dataset.valpres, App.usuario.id);
        UI.toast('Presença validada.', 'ok'); App.render();
      });
      if (UI.$('#ckValidarTodas', root)) UI.$('#ckValidarTodas', root).onclick = () => {
        const n = DB.validarTodasPresencas(atvId, App.usuario.id);
        UI.toast(n + ' presença(s) validada(s).', 'ok'); App.render();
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
