/* ============================================================
   tela-acesso.js — F01 — Telas de acesso: login por perfil/credenciais e cadastro sem perfil
   ============================================================ */

/* ============================================================
   F01 — Tela de acesso: dois perfis
   ============================================================ */
function telaLogin() {
  const aluno = DB.usuario('U5');
  const organizador = DB.usuario('U3');
  const professor = DB.usuario('U2');

  // usuário de exemplo ausente do banco: o cartão some em vez de derrubar a tela
  const cartao = (u, rotulo, poderes) => !u ? '' :
    '<button class="user-pick" data-entrar="' + u.id + '" style="align-items:flex-start;padding:15px">' +
      '<span class="av">' + UI.iniciais(u.nome) + '</span>' +
      '<span style="flex:1">' +
        '<span class="nm" style="display:block">' + UI.esc(rotulo) + ' · ' + UI.esc(u.nome) + '</span>' +
        '<span class="rl" style="display:block;margin-bottom:6px">' + UI.esc(u.cargo) + (u.ra ? ' · RA ' + UI.esc(u.ra) : '') + '</span>' +
        poderes.map(p => '<span class="tag" style="margin:2px 4px 0 0">' + UI.esc(p) + '</span>').join('') +
      '</span>' +
      '<span class="go">→</span></button>';

  return '<div class="login-wrap">' +
    '<div class="login-hero">' +
      '<div style="display:flex;align-items:center;gap:11px;margin-bottom:26px">' +
        '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,.12);display:grid;place-items:center;font-weight:800;font-size:14px">FCI</div>' +
        '<div><div style="font-weight:650">Universidade Presbiteriana Mackenzie</div>' +
        '<div style="color:#b0b6bf;font-size:12.5px">Faculdade de Computação e Informática</div></div></div>' +
      '<h1>Sistema de Gestão de Eventos e Auditórios</h1>' +
      '<p>Inscreva-se nos eventos da FCI, confirme presença e receba o certificado.</p>' +
      '<ul>' +
        '<li><span class="c">■</span> Inscrição e fila de espera</li>' +
        '<li><span class="c">■</span> Presença pela carteirinha</li>' +
        '<li><span class="c">■</span> Certificados e horas de AC</li>' +
      '</ul>' +
    '</div>' +
    '<div class="login-panel"><div class="inner">' +
      '<h1 style="margin-bottom:5px">Acessar o sistema</h1>' +
      '<p class="muted" style="margin-bottom:22px">Cada perfil vê apenas o que lhe compete.</p>' +
      (aluno || organizador || professor ? '' : UI.alerta('warn', 'Não há usuários de exemplo no banco. Rode <b>supabase/seed_base.sql</b> no Supabase e recarregue.')) +
      cartao(aluno, 'Aluna', ['Ver eventos', 'Inscrever-se', 'Apresentar carteirinha', 'Certificados']) +
      cartao(organizador, 'Organizadora', ['Apoiar eventos', 'Validar presenças', 'Horas de AC', 'Voluntários', 'Fotos']) +
      cartao(professor, 'Professora', ['Tudo do organizador', '+ criar eventos', '+ locais', '+ certificados', '+ relatórios']) +
      '<details style="margin-top:20px"><summary class="txt-sub" style="cursor:pointer">Entrar com e-mail e senha</summary>' +
        '<div style="margin-top:12px">' +
          '<div id="logErro"></div>' +
          '<div class="field"><label>E-mail institucional</label>' +
            '<input type="email" id="logEmail" placeholder="nome.sobrenome@mackenzie.br" autocomplete="username"></div>' +
          '<div class="field"><label>Senha</label>' +
            '<input type="password" id="logSenha" placeholder="••••••••" autocomplete="current-password"></div>' +
          '<button class="btn btn-dark btn-block" id="logEntrar">Entrar</button>' +
          '<p class="txt-sub" style="margin-top:9px">Senha de demonstração: <b>' + DB.SENHA_DEMO + '</b>.</p>' +
        '</div>' +
      '</details>' +

      /* Cadastro de novos alunos */
      '<details style="margin-top:16px">' +
        '<summary class="txt-sub" style="cursor:pointer">Criar minha conta</summary>' +
        '<form id="cadForm" style="margin-top:14px">' +

          '<div id="cadErro"></div>' +

          '<div class="field">' +
            '<label for="cadNome">Nome completo</label>' +
            '<input id="cadNome" type="text" maxlength="150" required>' +
          '</div>' +

          '<div class="field">' +
            '<label for="cadEmail">E-mail</label>' +
            '<input id="cadEmail" type="email" required>' +
          '</div>' +

          '<div class="field">' +
            '<label for="cadRA">RA</label>' +
            '<input id="cadRA" type="text" maxlength="30" required>' +
          '</div>' +

          '<div class="field">' +
            '<label for="cadSenha">Criar senha</label>' +
            '<input id="cadSenha" type="password" minlength="8" required>' +
          '</div>' +

          '<div class="field">' +
            '<label for="cadConfirmar">Confirmar senha</label>' +
            '<input id="cadConfirmar" type="password" minlength="8" required>' +
          '</div>' +

          '<button class="btn btn-dark btn-block" id="cadCriar" type="submit">' +
            'Criar minha conta' +
          '</button>' +

        '</form>' +
      '</details>' +
      '<details style="margin-top:8px"><summary class="txt-sub" style="cursor:pointer">Trocar rapidamente de aluno</summary>' +
      '<div class="field" style="margin-top:10px"><select id="outroUsuario">' + UI.optUsuarios(null, 'aluno') + '</select></div>' +
      '<button class="btn btn-block" id="entrarOutro">Entrar</button></details>' +
    '</div></div></div>';
}

/* US01 — usuário autenticado sem perfil associado */
function telaSemPerfil(u) {
  return '<div class="login-wrap"><div class="login-hero">' +
      '<div style="display:flex;align-items:center;gap:11px;margin-bottom:26px">' +
        '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,.12);display:grid;place-items:center;font-weight:800;font-size:14px">FCI</div>' +
        '<div><div style="font-weight:650">Universidade Presbiteriana Mackenzie</div>' +
        '<div style="color:#b0b6bf;font-size:12.5px">Faculdade de Computação e Informática</div></div></div>' +
      '<h1>Cadastro em regularização</h1>' +
      '<p>Sua identificação foi reconhecida, mas ainda não há um perfil associado a ela neste sistema.</p>' +
    '</div>' +
    '<div class="login-panel"><div class="inner">' +
      '<div class="alert warn"><span class="ic">!</span><div>' +
        '<b>Acesso restrito</b><div>Você está autenticado como <b>' + UI.esc(u.nome) + '</b>' +
        (u.ra ? ' (RA ' + UI.esc(u.ra) + ')' : '') + ', mas sem perfil definido. ' +
        'Um Administrador precisa regularizar o cadastro.</div></div></div>' +
      '<dl class="kv" style="margin:16px 0"><dt>E-mail</dt><dd>' + UI.esc(u.email) + '</dd>' +
      '<dt>Unidade</dt><dd>' + UI.esc(u.unidade || '—') + '</dd>' +
      '<dt>Perfil</dt><dd><span class="badge warn">não atribuído</span></dd></dl>' +
      '<p class="txt-sub" style="margin-bottom:16px">Procure a Coordenação de Extensão da FCI.</p>' +
      '<button class="btn btn-block" id="spSair">Sair</button>' +
    '</div></div></div>';
}
function montarSemPerfil(raiz) {
  const b = document.getElementById('spSair');
  if (b) b.onclick = () => App.sair();
}

function montarLogin(raiz) {
  
  /* Seleção de perfis demonstrativos */
  const selecionarDemo = (usuarioId) => {
    const usuario = DB.usuario(usuarioId);
    const campoEmail = raiz.querySelector('#logEmail');
    const campoSenha = raiz.querySelector('#logSenha');

    if (!usuario || !campoEmail || !campoSenha) return;

    // Abre o formulário de login.
    const painelLogin = campoEmail.closest('details');

    if (painelLogin) {
      painelLogin.open = true;
    }

    campoSenha.value = '';

    // Somente contas vinculadas ao Supabase Auth
    // podem ser utilizadas para autenticação.
    if (usuario.authUserId) {
      campoEmail.value = usuario.email;
      campoSenha.focus();
    } else {
      campoEmail.value = '';

      UI.toast(
        'Este perfil demonstrativo ainda precisa de uma conta de acesso.',
        'warn'
      );

      campoEmail.focus();
    }
  };

  raiz.querySelectorAll('[data-entrar]').forEach(botao => {
    botao.onclick = () => selecionarDemo(botao.dataset.entrar);
  });

  const bt = raiz.querySelector('#entrarOutro');

  if (bt) {
    bt.onclick = () => {
      const seletor = raiz.querySelector('#outroUsuario');

      if (seletor) {
        selecionarDemo(seletor.value);
      }
    };
  }
  
const entrar = async () => {
  const email = raiz.querySelector('#logEmail');
  const senha = raiz.querySelector('#logSenha');
  const botao = raiz.querySelector('#logEntrar');
  const caixaErro = raiz.querySelector('#logErro');

  if (!email || !senha || !botao || botao.disabled) return;

  if (!email.value.trim() || !senha.value) {
    caixaErro.innerHTML = UI.alerta(
      'warn',
      'Informe o e-mail e a senha.'
    );
    return;
  }

  botao.disabled = true;
  botao.textContent = 'Entrando...';
  caixaErro.innerHTML = '';

  try {
    const resultado = await App.entrarComSupabase(
      email.value,
      senha.value
    );

    if (!resultado.ok) {
      caixaErro.innerHTML = UI.alerta(
        'danger',
        UI.esc(resultado.msg)
      );

      senha.value = '';
      senha.focus();
    }

  } catch (erro) {
    caixaErro.innerHTML = UI.alerta(
      'danger',
      'Não foi possível realizar o login.'
    );

    console.error('Erro de autenticação:', erro);

  } finally {
    if (botao.isConnected) {
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  }
};
  const be = document.getElementById('logEntrar');
  if (be) be.onclick = entrar;
  ['logEmail', 'logSenha'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.onkeydown = e => { if (e.key === 'Enter') entrar(); };
  });

  /* Cadastro de novos alunos pelo Supabase Auth */
  const cadForm = raiz.querySelector('#cadForm');

  if (cadForm) {
    cadForm.onsubmit = async (evento) => {
      evento.preventDefault();

      const nome = raiz.querySelector('#cadNome').value.trim();
      const email = raiz.querySelector('#cadEmail').value.trim().toLowerCase();
      const ra = raiz.querySelector('#cadRA').value.trim().toUpperCase();
      const senha = raiz.querySelector('#cadSenha').value;
      const confirmar = raiz.querySelector('#cadConfirmar').value;

      const resultado = raiz.querySelector('#cadErro');
      const botao = raiz.querySelector('#cadCriar');

      if (nome.length < 3) {
        resultado.innerHTML = UI.alerta('danger', 'Informe seu nome completo.');
        return;
      }

      if (!/^[A-Z0-9-]{4,30}$/.test(ra)) {
        resultado.innerHTML = UI.alerta('danger', 'Informe um RA válido, com 4 a 30 caracteres.');
        return;
      }

      if (senha.length < 8) {
        resultado.innerHTML = UI.alerta('danger', 'A senha deve ter pelo menos 8 caracteres.');
        return;
      }

      if (senha !== confirmar) {
        resultado.innerHTML = UI.alerta('danger', 'As senhas não coincidem.');
        return;
      }

      botao.disabled = true;
      botao.textContent = 'Cadastrando...';

      try {
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password: senha,
          options: {
            data: {
              nome: nome,
              ra: ra
            }
          }
        });

        if (error) throw error;

        // O login definitivo ainda será implementado.
        if (data?.session) {
          await supabaseClient.auth.signOut();
        }

        resultado.innerHTML = UI.alerta(
          'ok',
          'Solicitação de cadastro recebida. Se a confirmação por e-mail estiver ativada, confira sua caixa de entrada.'
        );

        cadForm.reset();

      } catch (erro) {
        resultado.innerHTML = UI.alerta(
          'danger',
          UI.esc('Não foi possível concluir o cadastro: ' + erro.message)
        );

      } finally {
        botao.disabled = false;
        botao.textContent = 'Criar minha conta';
      }
    };
  }
}
