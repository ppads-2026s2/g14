/* Roda todos os testes de uma vez, sem precisar instalar o jsc.
   node testes/executar.js      (ou: npm test) */
const { spawnSync } = require('child_process');
const suites = ['arquitetura', 'supabase', 'regras', 'telas', 'permissoes', 'auditoria', 'inscricoes-remoto', 'presencas-remoto', 'sessao', 'ead', 'relatorios', 'voluntario-presenca', 'voluntarios-remoto', 'qr-leitura'];
let falhou = false;
for (const s of suites) {
  const args = s === 'arquitetura' ? ['testes/arquitetura.js'] : s === 'qr-leitura' ? ['--test', 'testes/qr-leitura.js'] : ['testes/_ambiente-node.js', 'testes/' + s + '.js'];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8' });
  const saida = (r.stdout || '') + (r.stderr || '');
  const resumo = s === 'qr-leitura' ? (saida.match(/^# pass .*/m) || [''])[0] + ' ' + (saida.match(/^# fail .*/m) || [''])[0] : saida.trim().split('\n').pop();
  const ruim = r.status !== 0 || /✗/.test(saida);
  console.log((ruim ? '✗ ' : '✓ ') + s.padEnd(20) + resumo);
  if (ruim) { falhou = true; console.log(saida.split('\n').filter(l => /✗|Error/.test(l)).join('\n')); }
}
process.exitCode = falhou ? 1 : 0;
