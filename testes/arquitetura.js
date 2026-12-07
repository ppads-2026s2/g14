/* Guardas de arquitetura (só Node) — falham se a estrutura em camadas for quebrada.
   Regras conferidas:
   1. index.html e testes/_carregar.js carregam os mesmos scripts, na mesma ordem.
   2. Todo arquivo de js/ é carregado (nada esquecido) e nenhum arquivo carregado está ausente.
   3. Camada de regras (core/, data/, dominio/) não conhece a interface: sem App, UI, Views,
      document nem window.
   4. Só core/estado.js toca em localStorage.
   5. Nenhum arquivo passa de 350 linhas (tamanho é sintoma de responsabilidade demais).
   node testes/arquitetura.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = process.cwd();
let ok = 0, falhas = 0;
const t = (n, c, x) => { if (c) { ok++; console.log('  ✓ ' + n); } else { falhas++; console.log('  ✗ ' + n + (x ? ' → ' + x : '')); } };
const sec = n => console.log('\n== ' + n + ' ==');
const ler = f => fs.readFileSync(path.join(raiz, f), 'utf8');
function listar(dir) {
  return fs.readdirSync(path.join(raiz, dir), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? listar(dir + '/' + e.name) : (e.name.endsWith('.js') ? [dir + '/' + e.name] : []));
}
const semComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
/* Para as regras de camada, texto entre aspas não é uso: um tipo MIME como
   '…wordprocessingml.document' não é acesso ao DOM. */
const semTextos = s => semComentarios(s).replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");

const ctx = {}; vm.runInNewContext(ler('testes/_carregar.js'), ctx);
const noHtml = [...ler('index.html').matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1].split('?')[0]);
const infra = noHtml.filter(f => f.startsWith('js/infra/'));
const esperado = ctx.ARQUIVOS_DOMINIO.concat(ctx.ARQUIVOS_INTERFACE);

sec('Carga de scripts');
t('index.html e testes/_carregar.js carregam os mesmos arquivos, na mesma ordem',
  JSON.stringify(noHtml.filter(f => !f.startsWith('js/infra/'))) === JSON.stringify(esperado.filter(f => !f.startsWith('js/infra/'))));
const emDisco = listar('js');
t('nenhum arquivo de js/ ficou sem ser carregado', emDisco.every(f => noHtml.includes(f)),
  emDisco.filter(f => !noHtml.includes(f)).join(', '));
t('nenhum script do index.html aponta para arquivo inexistente', noHtml.every(f => fs.existsSync(path.join(raiz, f))));
/* Um merge que mantém os dois lados do index.html carrega tudo em dobro: o segundo
   sincronizacao.js desfaz o que inscricoes-remoto e presencas-remoto ligaram no primeiro. */
const repetidos = noHtml.filter((f, i) => noHtml.indexOf(f) !== i);
t('nenhum script é carregado duas vezes', repetidos.length === 0, repetidos.join(', '));

sec('Ligação de eventos');
t('mount recebe a raiz inteira (ações do cabeçalho ficam fora de #conteudo)',
  /v\.mount\(raiz\)/.test(ler('js/app/render.js')));

sec('Camadas');
const codigoCamadas = f => semComentarios(ler(f)).replace(/'application\/[^'\n]*'/g, '');
const regras = emDisco.filter(f => /^js\/(core|data|dominio)\//.test(f));
[['App', /\bApp\b/], ['UI', /\bUI\b/], ['Views', /\bViews\b/], ['document', /\bdocument\b/], ['window', /\bwindow\b/]]
  .forEach(([nome, re]) => t('core/data/dominio não usam ' + nome,
    regras.every(f => !re.test(codigoCamadas(f))), regras.filter(f => re.test(codigoCamadas(f))).join(', ')));
t('só core/estado.js usa localStorage',
  emDisco.filter(f => /localStorage/.test(semComentarios(ler(f)))).join() === 'js/core/estado.js',
  emDisco.filter(f => /localStorage/.test(semComentarios(ler(f)))).join(', '));

sec('Tamanho');
const grandes = emDisco.filter(f => ler(f).split('\n').length > 350);
t('nenhum arquivo passa de 350 linhas', grandes.length === 0, grandes.join(', '));

console.log('\n---------------------------------------\n' + ok + ' aprovados, ' + falhas + ' falhas');
process.exitCode = falhas ? 1 : 0;
