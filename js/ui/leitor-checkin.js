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
      if (erro && erro.name === 'NotAllowedError') {
        throw new Error('Permissão de câmera negada. Libere o acesso nas configurações do navegador.');
      }
      throw new Error('Não foi possível iniciar a câmera: ' + (erro.message || String(erro)));
    }
  }

  return { iniciarCamera, parar };
})();
