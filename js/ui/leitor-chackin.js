/* Integração com a câmera do organizador; nunca grava presença sozinha. */
const LeitorCheckin = (function () {
  let camera = null;
  let token = 0;
  let ocupado = false;

  async function parar() {
    token++;
    ocupado = false;
    const anterior = camera;
    camera = null;
    if (anterior) {
      try { await anterior.stop(); } catch (_) { /* pode ainda estar iniciando */ }
      try { await anterior.clear(); } catch (_) { /* já encerrado */ }
    }
  }

  async function iniciarCamera(idDoElemento, aoLer) {
    await parar();
    if (typeof window === 'undefined' || !window.isSecureContext) {
      throw new Error('A câmera precisa de HTTPS ou localhost.');
    }
    if (typeof Html5Qrcode !== 'function') {
      throw new Error('Leitor de QR indisponível. Verifique a conexão com a internet.');
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Este navegador não disponibilizou uma câmera para o site.');
    }

    const ativo = ++token;
    const leitor = new Html5Qrcode(idDoElemento);
    camera = leitor;
    try {
      await leitor.start(
        { facingMode: 'environment' },
        { fps: 8, qrbox: { width: 200, height: 200 } },
        async (conteudo) => {
          if (token !== ativo || ocupado) return;
          ocupado = true;
          await parar(); // evita ler o mesmo QR continuamente
          aoLer(String(conteudo || '').trim());
        },
        () => {} // frames sem QR são normais; não exibir erro a cada quadro
      );
      if (token !== ativo) await parar();
    } catch (erro) {
      await parar();
      // html5-qrcode rejeita com texto (não com Error), então testamos a string.
      if (/NotAllowed|Permission/i.test(String((erro && erro.name) || '') + ' ' + String(erro))) {
        throw new Error('Permissão de câmera negada. Libere o acesso nas configurações do navegador.');
      }
      throw new Error('Não foi possível iniciar a câmera: ' + ((erro && erro.message) || String(erro)));
    }
  }

  /* Liga os botões da tela de check-in (modo QR) à câmera. */
  function ligar(root, { campo, executar }) {
    const abrir = UI.$('#ckAbrirCamera', root);
    const fechar = UI.$('#ckPararCamera', root);
    const quadro = UI.$('#ckCamera', root);
    const status = UI.$('#ckCameraStatus', root);
    if (!abrir || !fechar || !quadro || !status) return;

    const repouso = (msg) => {
      quadro.style.display = 'none';
      fechar.style.display = 'none';
      abrir.style.display = 'block';
      abrir.disabled = false;
      status.textContent = msg;
    };

    abrir.onclick = async () => {
      abrir.disabled = true;
      status.textContent = 'Solicitando acesso à câmera…';
      quadro.style.display = 'block';
      try {
        await iniciarCamera('ckCamera', codigo => {
          if (!quadro.isConnected) return;
          // A câmera já parou: volta ao estado inicial para permitir nova leitura.
          repouso('QR lido. Veja o resultado abaixo; toque em "Ler QR" para a próxima pessoa.');
          if (campo) campo.value = codigo;
          executar(codigo);
        });
        if (fechar.isConnected) {
          abrir.style.display = 'none';
          fechar.style.display = 'block';
          status.textContent = 'Aponte a câmera para o QR do participante.';
        }
      } catch (erro) {
        repouso(erro.message);
        UI.toast('Não foi possível iniciar a câmera', 'warn', erro.message);
      }
    };

    fechar.onclick = async () => {
      await parar();
      repouso('Câmera desativada.');
    };
  }

  return { iniciarCamera, parar, ligar };
})();
