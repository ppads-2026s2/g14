/* Ambiente para rodar os testes (escritos para o JavaScriptCore, `jsc`) no Node.
   Define `load` e `print`, que o jsc já traz, e executa o arquivo de teste indicado.
   Uso (na raiz do projeto): node testes/_ambiente-node.js testes/regras.js */
const vm = require('vm'), fs = require('fs'), path = require('path');
const raiz = process.cwd();
globalThis.print = (...a) => console.log(...a);
globalThis.load = (f) => vm.runInThisContext(fs.readFileSync(path.join(raiz, f), 'utf8'), { filename: f });
load(process.argv[2]);
