/* Testes focados na geração e leitura de QR, sem exigir câmera real.
 * Executar: node --test testes/qr-leitura.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function carregar(arquivo, contexto) {
  const caixa = vm.createContext(contexto);
  const conteudo = fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8');
  vm.runInContext(conteudo, caixa, { filename: arquivo });
  return caixa;
}

test('gera QR contendo exatamente o código de check-in informado', () => {
  const valores = [];
  const cx = carregar('js/ui/ui.js', {
    qrcode: (tipo, nivel) => {
      assert.equal(tipo, 0);
      assert.equal(nivel, 'M');
      return {
        addData(codigo) { valores.push(codigo); },
        make() { valores.push('make'); },
        createSvgTag(tamanho, margem) {
          assert.equal(tamanho, 4);
          assert.equal(margem, 16);
          return '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
        }
      };
    }
  });
  const UI = vm.runInContext('UI', cx);
  const resultado = UI.qrSvg(' FCI-ABC-123 ', 150);
  assert.deepEqual(valores, ['FCI-ABC-123', 'make']);
  assert.match(resultado, /class="qr"/);
  assert.match(resultado, /width:150px/);
});

test('não inventa QR quando a biblioteca está indisponível', () => {
  const cx = carregar('js/ui/ui.js', {});
  const UI = vm.runInContext('UI', cx);
  assert.match(UI.qrSvg('FCI-ABC-123', 150), /temporariamente indisponível/);
  assert.match(UI.qrSvg('', 150), /indisponível/);
});

test('escapa o código quando precisa mostrar um fallback', () => {
  const cx = carregar('js/ui/ui.js', {});
  const UI = vm.runInContext('UI', cx);
  const html = UI.qrSvg('<img src=x>', 150);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
});

test('câmera reconhece código e encerra a leitura para evitar duplicidade', async () => {
  const instancias = [];
  class LeitorFalso {
    constructor(id) {
      this.id = id;
      this.paradas = 0;
      this.limpas = 0;
      instancias.push(this);
    }
    async start(opcoes, conf, aoLer) {
      assert.equal(opcoes.facingMode, 'environment');
      assert.equal(conf.fps, 8);
      this.aoLer = aoLer;
    }
    async stop() { this.paradas++; }
    async clear() { this.limpas++; }
  }
  const cx = carregar('js/ui/leitor-checkin.js', {
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getUserMedia() {} } },
    Html5Qrcode: LeitorFalso
  });
  const leitor = vm.runInContext('LeitorCheckin', cx);
  const recebidos = [];
  await leitor.iniciarCamera('camera', codigo => recebidos.push(codigo));
  instancias[0].aoLer(' FCI-ABC-123 ');
  instancias[0].aoLer('FCI-ABC-123');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(recebidos, ['FCI-ABC-123']);
  assert.equal(instancias[0].paradas, 1);
  assert.equal(instancias[0].limpas, 1);
});

test('bloqueia abertura da câmera em contexto inseguro', async () => {
  const cx = carregar('js/ui/leitor-checkin.js', {
    window: { isSecureContext: false },
    navigator: { mediaDevices: { getUserMedia() {} } },
    Html5Qrcode: class {}
  });
  const leitor = vm.runInContext('LeitorCheckin', cx);
  await assert.rejects(leitor.iniciarCamera('camera', () => {}), /HTTPS ou localhost/);
});

test('informa quando a biblioteca de leitura não carregou', async () => {
  const cx = carregar('js/ui/leitor-checkin.js', {
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getUserMedia() {} } }
  });
  const leitor = vm.runInContext('LeitorCheckin', cx);
  await assert.rejects(leitor.iniciarCamera('camera', () => {}), /Leitor de QR indisponível/);
});

test('informa quando o navegador não oferece a câmera', async () => {
  const cx = carregar('js/ui/leitor-checkin.js', {
    window: { isSecureContext: true },
    navigator: {},
    Html5Qrcode: class {}
  });
  const leitor = vm.runInContext('LeitorCheckin', cx);
  await assert.rejects(leitor.iniciarCamera('camera', () => {}), /não disponibilizou uma câmera/);
});

test('permissão negada (erro em texto, como o html5-qrcode devolve) vira mensagem amigável', async () => {
  class Negado {
    async start() { throw 'Error getting userMedia, error = NotAllowedError: Permission denied'; }
    async stop() {}
    async clear() {}
  }
  const cx = carregar('js/ui/leitor-checkin.js', {
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getUserMedia() {} } },
    Html5Qrcode: Negado
  });
  const leitor = vm.runInContext('LeitorCheckin', cx);
  await assert.rejects(leitor.iniciarCamera('camera', () => {}), /Permissão de câmera negada/);
});
