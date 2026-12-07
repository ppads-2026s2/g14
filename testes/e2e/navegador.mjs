/* Testes ponta a ponta no navegador: o front REAL (sem nenhuma alteração de código), dirigido
   por cliques e digitação, falando com um Postgres local que roda as migrations do repo.
   Não toca o Supabase do grupo.

   Uso (na raiz do projeto):
     E2E_DEPS=<pasta com node_modules de @electric-sql/pglite e puppeteer-core> \
       node testes/e2e/navegador.mjs <pasta de saída>
   Saída: resultados.json, casos.md, console.log, chamadas-banco.json e capturas/*.png */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { criarBanco, dependencia, COMPLEMENTOS } from './banco.mjs';
import { criarPonte, CLIENTE_NAVEGADOR, SENHA_PADRAO } from './ponte.mjs';

const raiz = process.cwd();
const saida = path.resolve(process.argv[2] || 'evidencias-e2e');
fs.mkdirSync(path.join(saida, 'capturas'), { recursive: true });

const banco = await criarBanco(raiz);
const ponte = await criarPonte(banco);
const q = banco.q;

/* ---------- servidor estático do próprio repo ---------- */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const servidor = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const arq = path.join(raiz, rel);
  if (!arq.startsWith(raiz) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(arq).pipe(res);
});
await new Promise(r => servidor.listen(0, '127.0.0.1', r));
const URL_BASE = 'http://127.0.0.1:' + servidor.address().port + '/index.html';

/* ---------- navegador ---------- */
const pp = await dependencia('puppeteer-core');
const puppeteer = pp.default || pp;
const EDGE = [process.env.E2E_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe']
  .find(p => p && fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--disable-extensions'] });
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });
const consoleLog = [];
const dialogos = [];
const recursos404 = [];
/* fontes externas são bloqueadas de propósito (teste sem internet): esse ruído não entra no registro */
const ruido = t => /ERR_FAILED|ERR_BLOCKED_BY_CLIENT|Tracking Prevention/.test(t);
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !ruido(m.text())) consoleLog.push('[' + m.type() + '] ' + m.text() + ' @ ' + (m.location().url || '').split('/').slice(-2).join('/')); });
page.on('pageerror', e => consoleLog.push('[exceção] ' + e.message));
page.on('dialog', async d => { dialogos.push(d.type() + ': ' + d.message()); await d.dismiss(); });
page.on('response', r => { if (r.status() >= 400 && r.url().startsWith('http://127.0.0.1')) recursos404.push(r.status() + ' ' + r.url()); });
await page.exposeFunction('__ponte', ponte.atender);
await page.setRequestInterception(true);
page.on('request', r => {
  const u = r.url();
  if (u.includes('/js/infra/supabase-client.js')) return r.respond({ contentType: 'application/javascript', body: CLIENTE_NAVEGADOR });
  if (u.includes('@supabase/supabase-js')) return r.respond({ contentType: 'application/javascript', body: 'window.supabase={createClient:function(){return null}};' });
  if (u.includes('fonts.googleapis') || u.includes('fonts.gstatic')) return r.abort();
  r.continue();
});
await page.evaluateOnNewDocument(() => {
  window.__toasts = [];
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (!n.classList) return;
    const lista = n.classList.contains('toast') ? [n] : [...n.querySelectorAll('.toast')];
    lista.forEach(x => window.__toasts.push(x.innerText.replace(/\s+/g, ' ').trim()));
  }))).observe(document, { childList: true, subtree: true });
});

/* ---------- utilitários de roteiro ---------- */
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function assentar(extra = 200) {
  let calmo = 0;
  for (let i = 0; i < 80 && calmo < 3; i++) { await pausa(60); calmo = ponte.ocioso() ? calmo + 1 : 0; }
  await pausa(extra);
}
const existe = sel => page.evaluate(s => !!document.querySelector(s), sel);
const texto = (sel = '#root') => page.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
const toasts = () => page.evaluate(() => { const t = window.__toasts.slice(); window.__toasts.length = 0; return t; });
async function preencher(sel, valor) {
  return page.evaluate((s, v) => {
    const e = document.querySelector(s); if (!e) return false;
    if (e.type === 'checkbox') e.checked = !!v; else e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, sel, valor);
}
async function clicar(sel, extra) {
  const ok = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);
  await assentar(extra);
  return ok;
}
let nFoto = 0;
async function foto(nome) {
  const arq = String(++nFoto).padStart(2, '0') + '-' + nome + '.png';
  await page.screenshot({ path: path.join(saida, 'capturas', arq) });
  return 'capturas/' + arq;
}
async function irPara(hash) { await page.evaluate(h => { location.hash = h; }, hash); await assentar(350); }
async function fecharModal() { await page.evaluate(() => { if (typeof UI !== 'undefined' && UI.fecharModal) UI.fecharModal(); }); await pausa(80); }
async function deslogar() {
  await fecharModal();
  if (await existe('#btnSair')) await clicar('#btnSair', 300);
  else if (await existe('#spSair')) await clicar('#spSair', 300);
  ponte.sair();
}
async function entrar(email, senha = SENHA_PADRAO) {
  if (!(await existe('#logEmail'))) { await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300); }
  await preencher('#logEmail', email); await preencher('#logSenha', senha);
  await clicar('#logEntrar', 700);
  await toasts();
}
const noApp = (fn, ...a) => page.evaluate(fn, ...a);

const casos = [];
async function caso(id, area, descricao, esperado, fn) {
  let r;
  try { r = await fn(); }
  catch (e) { r = { ok: false, obtido: 'ERRO DO ROTEIRO: ' + String(e.message || e).split('\n')[0] }; }
  const status = r.ok === true ? 'passou' : r.ok === false ? 'FALHOU' : 'observação';
  casos.push({ id, area, descricao, esperado, obtido: r.obtido, status, evidencia: r.foto || null });
  console.log((status === 'passou' ? '✓' : status === 'FALHOU' ? '✗' : '•') + ' ' + id + ' ' + descricao + (status === 'passou' ? '' : '\n     → ' + r.obtido));
}
const tem = (t, trecho) => t.toLowerCase().includes(trecho.toLowerCase());

/* ======================================================================
   1. LOGIN
   ====================================================================== */
await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(400);
const ALUNA = 'isadora.castelo@mackenzista.br', ALUNO2 = 'lucas.prado@mackenzista.br', ALUNA3 = 'marina.okamoto@mackenzista.br';
const PROF = 'cassia.moreira@mackenzie.br', ORG = 'elisangela.souza@mackenzie.br', SEMPERFIL = 'renato.vieira@mackenzista.br';

await caso('L01', 'Login', 'Abrir o sistema sem sessão', 'Tela de acesso, sem erro de script', async () => {
  const f = await foto('login-inicial');
  return { ok: await existe('#logEmail') && consoleLog.length === 0, obtido: (await existe('#logEmail') ? 'tela de acesso exibida' : 'tela de acesso NÃO exibida') + '; ' + consoleLog.length + ' erro(s) de console', foto: f };
});
await caso('L02', 'Login', 'Entrar com os dois campos vazios', 'Mensagem pedindo e-mail e senha; nada enviado ao banco', async () => {
  const antes = ponte.chamadas.length; await clicar('#logEntrar');
  const t = await texto('#logErro');
  return { ok: tem(t, 'Informe o e-mail e a senha') && ponte.chamadas.length === antes, obtido: 'mensagem: "' + t + '"', foto: await foto('login-vazio') };
});
await caso('L03', 'Login', 'E-mail preenchido, senha vazia', 'Mensagem pedindo e-mail e senha', async () => {
  await preencher('#logEmail', ALUNA); await preencher('#logSenha', ''); await clicar('#logEntrar');
  const t = await texto('#logErro'); return { ok: tem(t, 'Informe o e-mail e a senha'), obtido: 'mensagem: "' + t + '"' };
});
let msgInexistente = '';
await caso('L04', 'Login', 'E-mail que não existe', 'Recusa com mensagem genérica', async () => {
  await preencher('#logEmail', 'ninguem@mackenzie.br'); await preencher('#logSenha', 'qualquercoisa'); await clicar('#logEntrar', 500);
  msgInexistente = await texto('#logErro');
  return { ok: !!msgInexistente && await existe('#logEmail'), obtido: 'mensagem: "' + msgInexistente + '"', foto: await foto('login-email-inexistente') };
});
await caso('L05', 'Login', 'E-mail certo, senha errada', 'Mesma mensagem do e-mail inexistente (não revela qual campo errou); campo de senha é limpo', async () => {
  await preencher('#logEmail', ALUNA); await preencher('#logSenha', 'senhaerrada'); await clicar('#logEntrar', 500);
  const t = await texto('#logErro'); const senha = await noApp(() => document.querySelector('#logSenha').value);
  return { ok: t === msgInexistente && senha === '', obtido: 'mensagem: "' + t + '"; senha após erro: "' + senha + '"', foto: await foto('login-senha-errada') };
});
await caso('L06', 'Login', 'Texto malicioso no e-mail (\' OR 1=1 -- e <script>)', 'Recusa normal, sem quebrar a tela nem executar nada', async () => {
  await preencher('#logEmail', "' OR 1=1 --<script>window.__xss=1</script>"); await preencher('#logSenha', "' OR '1'='1"); await clicar('#logEntrar', 500);
  const t = await texto('#logErro'); const xss = await noApp(() => window.__xss);
  return { ok: !!t && !xss && await existe('#logEmail'), obtido: 'mensagem: "' + t + '"; script executado: ' + (xss ? 'SIM' : 'não') };
});
await caso('L07', 'Login', 'E-mail com maiúsculas e espaços + senha certa', 'Entra normalmente (o e-mail é normalizado)', async () => {
  await preencher('#logEmail', '  ' + ALUNA.toUpperCase() + '  '); await preencher('#logSenha', SENHA_PADRAO); await clicar('#logEntrar', 800);
  const dentro = await existe('#btnSair'); const t = await toasts();
  return { ok: dentro, obtido: dentro ? 'entrou; aviso: ' + JSON.stringify(t) : 'não entrou: "' + (await texto('#logErro')) + '"', foto: await foto('login-aluna-dentro') };
});
await caso('L08', 'Login', 'Aluna logada: rota e menu', 'Cai no catálogo; menu sem área administrativa', async () => {
  const h = await noApp(() => location.hash); const nav = await texto('.nav');
  return { ok: h === '#/catalogo' && !tem(nav, 'Locais e auditórios') && !tem(nav, 'Presenças'), obtido: 'rota ' + h + '; menu: ' + nav };
});
await caso('L09', 'Login', 'Recarregar a página (F5) com a sessão aberta', 'Continua logada', async () => {
  await page.reload({ waitUntil: 'load' }); await assentar(700);
  return { ok: await existe('#btnSair'), obtido: (await existe('#btnSair')) ? 'continuou logada' : 'voltou para a tela de acesso' };
});
await caso('L10', 'Login', 'Aluna digita #/admin/eventos na barra de endereço', 'Acesso negado; não mostra a tela administrativa', async () => {
  await irPara('#/admin/eventos'); const t = await toasts(); const corpo = await texto('#conteudo');
  const bloqueou = !(await existe('#novoEvento')) && !tem(corpo, 'Novo evento');
  return { ok: bloqueou, obtido: 'aviso: ' + JSON.stringify(t) + '; botão "Novo evento" presente: ' + (await existe('#novoEvento')), foto: await foto('aluna-tenta-admin') };
});
await caso('L11', 'Login', 'Sair e tentar voltar para #/minhas', 'Volta para a tela de acesso; área pessoal não abre', async () => {
  await deslogar(); await irPara('#/minhas');
  return { ok: await existe('#logEmail'), obtido: (await existe('#logEmail')) ? 'tela de acesso' : 'conteúdo exibido sem sessão: ' + (await texto('#conteudo')).slice(0, 80) };
});
await caso('L12', 'Login', 'Enter no campo de senha', 'Envia o formulário', async () => {
  await preencher('#logEmail', PROF); await preencher('#logSenha', SENHA_PADRAO);
  await page.focus('#logSenha'); await page.keyboard.press('Enter'); await assentar(800);
  const h = await noApp(() => location.hash);
  return { ok: await existe('#btnSair') && h === '#/admin/eventos', obtido: 'logada: ' + (await existe('#btnSair')) + '; rota ' + h, foto: await foto('login-professora-dentro') };
});
await caso('L13', 'Login', 'Conta autenticada sem perfil atribuído', 'Tela de acesso restrito, sem menu', async () => {
  await entrar(SEMPERFIL); const t = await texto();
  return { ok: tem(t, 'Acesso restrito') && !(await existe('.nav')), obtido: t.slice(0, 160), foto: await foto('login-sem-perfil') };
});

/* ======================================================================
   2. CADASTRO DE CONTA
   ====================================================================== */
async function abrirCadastro() {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300);
  await noApp(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
}
async function cadastrar(d) {
  await preencher('#cadNome', d.nome); await preencher('#cadEmail', d.email); await preencher('#cadRA', d.ra);
  await preencher('#cadSenha', d.senha); await preencher('#cadConfirmar', d.confirmar === undefined ? d.senha : d.confirmar);
  await clicar('#cadCriar', 500);
  return { msg: await texto('#cadErro'), invalidos: await noApp(() => [...document.querySelectorAll('#cadForm :invalid')].map(e => e.id)) };
}
const OK_CAD = { nome: 'Aluno Teste E2E', email: 'aluno.e2e@mackenzista.br', ra: '32299001', senha: 'Senha@123' };
await abrirCadastro();
const usuariosAntes = (await q('select count(*)::int n from public.usuario'))[0].n;
for (const [id, desc, dados, espera] of [
  ['C01', 'Nome com 2 letras', { ...OK_CAD, nome: 'Ab' }, 'nome completo'],
  ['C02', 'RA com 2 caracteres', { ...OK_CAD, ra: '12' }, 'RA válido'],
  ['C03', 'RA com espaço e símbolo ("32 2@")', { ...OK_CAD, ra: '32 2@' }, 'RA válido'],
  ['C04', 'Senha com 5 caracteres', { ...OK_CAD, senha: '12345' }, '8 caracteres'],
  ['C05', 'Senhas diferentes', { ...OK_CAD, confirmar: 'Outra@123' }, 'não coincidem']
]) {
  await caso(id, 'Cadastro', desc, 'Recusa com mensagem; nada gravado', async () => {
    const r = await cadastrar(dados);
    const n = (await q('select count(*)::int n from public.usuario'))[0].n;
    const barrou = tem(r.msg, espera) || r.invalidos.length > 0;
    return { ok: barrou && n === usuariosAntes,
      obtido: r.msg ? 'mensagem: "' + r.msg + '"' : 'barrado pelo navegador (campo inválido: ' + r.invalidos.join(', ') + ') — sem mensagem do sistema',
      foto: id === 'C05' ? await foto('cadastro-senhas-diferentes') : null };
  });
}
await caso('C06', 'Cadastro', 'E-mail sem @ ("alunosemarroba")', 'Recusa com mensagem', async () => {
  const r = await cadastrar({ ...OK_CAD, email: 'alunosemarroba' });
  return { ok: r.invalidos.includes('cadEmail') || !!r.msg, obtido: r.msg ? 'mensagem: "' + r.msg + '"' : 'barrado pelo navegador (balão nativo), sem mensagem do sistema', foto: await foto('cadastro-email-invalido') };
});
await caso('C07', 'Cadastro', 'E-mail de fora da universidade (gmail.com)', 'Regra a definir: o sistema aceita qualquer domínio?', async () => {
  const r = await cadastrar({ ...OK_CAD, email: 'fulano.e2e@gmail.com', ra: '32299002' });
  const criado = (await q("select count(*)::int n from public.usuario where email = 'fulano.e2e@gmail.com'"))[0].n;
  return { ok: null, obtido: (criado ? 'ACEITOU e criou o usuário' : 'não criou') + '; mensagem: "' + r.msg + '"' };
});
await caso('C08', 'Cadastro', 'Dados válidos', 'Mensagem de sucesso e usuário criado no banco como aluno', async () => {
  const r = await cadastrar(OK_CAD);
  const u = await q("select perfil, identificacao_institucional ra, nome from public.usuario where email = $1", [OK_CAD.email]);
  return { ok: tem(r.msg, 'cadastro recebida') && u.length === 1 && u[0].perfil === 'aluno',
    obtido: 'mensagem: "' + r.msg + '"; no banco: ' + JSON.stringify(u), foto: await foto('cadastro-sucesso') };
});
await caso('C09', 'Cadastro', 'Mesmo e-mail de novo', 'Recusa clara de e-mail já cadastrado', async () => {
  const r = await cadastrar({ ...OK_CAD, ra: '32299003' });
  return { ok: !tem(r.msg, 'cadastro recebida'), obtido: 'mensagem: "' + r.msg + '"', foto: await foto('cadastro-email-repetido') };
});
await caso('C10', 'Cadastro', 'RA que já pertence a outro aluno (32210455)', 'Recusa clara de RA já cadastrado', async () => {
  const r = await cadastrar({ ...OK_CAD, email: 'outro.e2e@mackenzista.br', ra: '32210455' });
  const criado = (await q("select count(*)::int n from public.usuario where email = 'outro.e2e@mackenzista.br'"))[0].n;
  const ult = ponte.chamadas[ponte.chamadas.length - 1];
  return { ok: !criado && !tem(r.msg, 'cadastro recebida') && tem(r.msg, 'RA'),
    obtido: 'mensagem: "' + r.msg + '"; usuário criado: ' + (criado ? 'SIM' : 'não') + (ult && ult.erro ? '; banco: ' + ult.erro : ''), foto: await foto('cadastro-ra-repetido') };
});
await caso('C11', 'Cadastro', 'Nome com HTML (<img onerror>)', 'Cadastro aceito e nome exibido como texto, sem executar', async () => {
  await cadastrar({ nome: '<img src=x onerror="window.__xss=2">Malicioso', email: 'xss.e2e@mackenzista.br', ra: '32299004', senha: 'Senha@123' });
  await entrar('xss.e2e@mackenzista.br', 'Senha@123');
  const xss = await noApp(() => window.__xss); const dentro = await existe('#btnSair');
  return { ok: !xss, obtido: 'script executado: ' + (xss ? 'SIM' : 'não') + '; login da conta nova: ' + (dentro ? 'entrou' : 'não entrou — "' + (await texto('#logErro')) + '"'), foto: await foto('cadastro-nome-html') };
});
await caso('C12', 'Cadastro', 'Entrar com a conta recém-criada', 'Entra como aluno', async () => {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300);
  await entrar(OK_CAD.email, OK_CAD.senha);
  const dentro = await existe('#btnSair');
  return { ok: dentro, obtido: dentro ? 'entrou; rota ' + (await noApp(() => location.hash)) : 'não entrou: "' + (await texto('#logErro')) + '"', foto: await foto('cadastro-login-conta-nova') };
});

/* ======================================================================
   3. EVENTOS (professora)
   ====================================================================== */
await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300);
await entrar(PROF); await irPara('#/admin/eventos');
const eventosAntes = (await q('select count(*)::int n from public.evento'))[0].n;
async function formEventoNovo(d) {
  await fecharModal(); await clicar('#novoEvento');
  if (d.titulo !== undefined) await preencher('#eTit', d.titulo);
  if (d.sigla !== undefined) await preencher('#eSig', d.sigla);
  if (d.ini !== undefined) await preencher('#eIni', d.ini);
  if (d.fim !== undefined) await preencher('#eFim', d.fim);
  await clicar('#eSalvar', 500);
  return { t: await toasts(), aberto: await existe('#eSalvar') };
}
for (const [id, desc, dados] of [
  ['E01', 'Novo evento sem título', { titulo: '', ini: '2026-12-14', fim: '2026-12-18' }],
  ['E02', 'Novo evento só com espaços no título', { titulo: '     ', ini: '2026-12-14', fim: '2026-12-18' }],
  ['E03', 'Novo evento sem datas', { titulo: 'Evento sem datas E2E' }],
  ['E04', 'Novo evento com término antes do início', { titulo: 'Evento invertido E2E', ini: '2026-12-18', fim: '2026-12-14' }]
]) {
  await caso(id, 'Evento', desc, 'Recusa com mensagem; formulário continua aberto; nada gravado', async () => {
    const r = await formEventoNovo(dados);
    const n = (await q('select count(*)::int n from public.evento'))[0].n;
    return { ok: r.aberto && r.t.length > 0 && n === eventosAntes, obtido: 'aviso: ' + JSON.stringify(r.t) + '; formulário aberto: ' + r.aberto + '; eventos no banco: ' + n + ' (antes ' + eventosAntes + ')',
      foto: id === 'E04' ? await foto('evento-datas-invertidas') : null };
  });
}
const TIT_EV = 'Semana E2E de Testes';
await caso('E05', 'Evento', 'Novo evento válido', 'Salva, fecha o formulário e grava no banco', async () => {
  const r = await formEventoNovo({ titulo: TIT_EV, sigla: 'E2E', ini: '2026-12-14', fim: '2026-12-18' });
  const b = await q('select titulo, sigla, status from public.evento where titulo = $1', [TIT_EV]);
  return { ok: !r.aberto && b.length === 1, obtido: 'aviso: ' + JSON.stringify(r.t) + '; no banco: ' + JSON.stringify(b), foto: await foto('evento-criado') };
});
await caso('E06', 'Evento', 'Recarregar a página depois de salvar', 'O evento continua lá (veio do banco, não só da memória)', async () => {
  await page.reload({ waitUntil: 'load' }); await assentar(800); await irPara('#/admin/eventos');
  return { ok: tem(await texto('#conteudo'), TIT_EV), obtido: tem(await texto('#conteudo'), TIT_EV) ? 'evento listado após F5' : 'evento SUMIU após F5' };
});
const evId = await noApp(t => (DB.state().eventos.find(e => e.titulo === t) || {}).id, TIT_EV);
await caso('E07', 'Evento', 'Editar o evento: trocar título e período', 'Banco atualizado com os novos valores', async () => {
  await clicar('[data-edev="' + evId + '"]');
  await preencher('#eTit', TIT_EV + ' (editado)'); await preencher('#eFim', '2026-12-19'); await clicar('#eSalvar', 500);
  const b = await q('select titulo, data_fim from public.evento where legacy_id = $1 or id::text = $1', [evId]);
  return { ok: b.length === 1 && b[0].titulo === TIT_EV + ' (editado)', obtido: 'aviso: ' + JSON.stringify(await toasts()) + '; no banco: ' + JSON.stringify(b), foto: await foto('evento-editado') };
});
await caso('E08', 'Evento', 'Editar o evento: apagar o título', 'Recusa; banco mantém o título anterior', async () => {
  await fecharModal(); await clicar('[data-edev="' + evId + '"]'); await preencher('#eTit', ''); await clicar('#eSalvar', 500);
  const b = await q('select titulo from public.evento where legacy_id = $1 or id::text = $1', [evId]); const t = await toasts();
  return { ok: b[0].titulo === TIT_EV + ' (editado)' && t.length > 0, obtido: 'aviso: ' + JSON.stringify(t) + '; título no banco: "' + b[0].titulo + '"' };
});
await caso('E09', 'Evento', 'Editar o evento: término antes do início', 'Recusa; banco inalterado', async () => {
  await fecharModal(); await clicar('[data-edev="' + evId + '"]'); await preencher('#eFim', '2026-12-01'); await clicar('#eSalvar', 500);
  const b = await q("select to_char(data_fim at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') fim from public.evento where legacy_id = $1 or id::text = $1", [evId]); const t = await toasts();
  return { ok: b[0].fim.startsWith('2026-12-19') && t.length > 0, obtido: 'aviso: ' + JSON.stringify(t) + '; término no banco: ' + b[0].fim };
});
await caso('E10', 'Evento', 'Título com HTML (<img onerror>) e 300 caracteres', 'Grava e exibe como texto; não executa; tela não quebra', async () => {
  const longo = '<img src=x onerror="window.__xss=3">' + 'Evento com nome muito comprido '.repeat(9);
  const r = await formEventoNovo({ titulo: longo, sigla: 'XSS', ini: '2026-12-21', fim: '2026-12-22' });
  await irPara('#/catalogo'); await irPara('#/admin/eventos');
  const xss = await noApp(() => window.__xss);
  const largura = await noApp(() => document.documentElement.scrollWidth - window.innerWidth);
  return { ok: !xss && !r.aberto && largura <= 2, obtido: 'script executado: ' + (xss ? 'SIM' : 'não') + '; salvou: ' + !r.aberto + '; estouro horizontal da página: ' + largura + 'px', foto: await foto('evento-titulo-html-longo') };
});

/* ======================================================================
   4. ATIVIDADES (professora)
   ====================================================================== */
const atvAntes = (await q('select count(*)::int n from public.atividade'))[0].n;
const BASE_ATV = { titulo: 'Oficina E2E A', cat: 'oficina', mod: 'presencial', loc: 'L3', ini: '2026-12-15T19:00', fim: '2026-12-15T21:00', ch: '2', vagas: '2', fila: true };
async function formAtividadeNova(d, confirmarAvisos = true) {
  await fecharModal(); await irPara('#/admin/eventos'); await clicar('[data-addatv="' + evId + '"]');
  const aberto = await existe('#aSalvar'); if (!aberto) return { t: [], aberto: false, semForm: true, probs: '' };
  await preencher('#aTit', d.titulo); if (d.cat) await preencher('#aCat', d.cat);
  if (d.mod) await preencher('#aMod', d.mod); if (d.loc) await preencher('#aLoc', d.loc);
  if (d.link !== undefined) await preencher('#aLink', d.link);
  await preencher('#aIni', d.ini); await preencher('#aFim', d.fim); await preencher('#aCh', d.ch); await preencher('#aVagas', d.vagas);
  if (d.fila !== undefined) await preencher('#aFila', d.fila);
  await clicar('#aVerificar');
  const probs = await texto('#avisos');
  await clicar('#aSalvar', 500);
  let confirmou = false;
  if (confirmarAvisos && await existe('#mSim')) { confirmou = true; await clicar('#mSim', 500); }
  return { t: await toasts(), aberto: await existe('#aSalvar'), probs, confirmou };
}
for (const [id, desc, mud] of [
  ['A01', 'Atividade sem título', { titulo: '' }],
  ['A02', 'Término antes do início', { ini: '2026-12-15T21:00', fim: '2026-12-15T19:00' }],
  ['A03', 'Início e término iguais', { ini: '2026-12-15T19:00', fim: '2026-12-15T19:00' }],
  ['A04', 'Vagas acima da capacidade do local (500 na Sala 305, 60 lugares)', { vagas: '500' }],
  ['A05', 'Vagas = 0', { vagas: '0' }],
  ['A06', 'Vagas negativas (-5)', { vagas: '-5' }],
  ['A07', 'Vagas com decimal (2.5)', { vagas: '2.5' }],
  ['A08', 'Carga horária = 0', { ch: '0' }],
  ['A09', 'Carga horária negativa (-3)', { ch: '-3' }],
  ['A11', 'Atividade digital sem link', { mod: 'digital', loc: 'L8', link: '', vagas: '' }],
  ['A12', 'Link que não é endereço web ("javascript:alert(1)")', { mod: 'digital', loc: 'L8', link: 'javascript:alert(1)', vagas: '' }],
  ['A13', 'Sem data de início', { ini: '' }]
]) {
  await caso(id, 'Atividade', desc, 'Recusa com mensagem; nada gravado', async () => {
    const r = await formAtividadeNova({ ...BASE_ATV, titulo: 'Inválida ' + id, ...mud });
    const n = (await q('select count(*)::int n from public.atividade'))[0].n;
    const gravou = n !== atvAntes;
    const fantasma = !gravou && await noApp(() => DB.state().atividades.some(a => a.titulo.indexOf('Inválida') === 0));
    if (gravou) await q("delete from public.atividade where titulo like 'Inválida %'");
    const f = ['A04', 'A06', 'A07', 'A09', 'A12'].includes(id) ? await foto('atividade-' + id) : null;
    await fecharModal();
    if (gravou || fantasma) { await noApp(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload({ waitUntil: 'load' }); await assentar(700); }
    if (fantasma) return { ok: false, obtido: 'a tela aceitou e disse "sem conflitos"; só o banco recusou. O formulário fica aberto com um aviso técnico e a atividade já entra na lista local. Avisos: ' + JSON.stringify(r.t), foto: f };
    return { ok: !gravou && (r.aberto || r.t.length > 0),
      obtido: (gravou ? 'GRAVOU no banco' : 'não gravou') + '; aviso: ' + JSON.stringify(r.t) + (r.probs ? '; painel: "' + r.probs.slice(0, 140) + '"' : ''),
      foto: f };
  });
}
await caso('A10', 'Atividade', 'Carga horária vazia', 'Comportamento previsto: assume 1 hora (o campo tem valor padrão)', async () => {
  const r = await formAtividadeNova({ ...BASE_ATV, titulo: 'Inválida A10', ch: '' });
  const b = await q("select carga_horaria from public.atividade where titulo = 'Inválida A10'");
  await q("delete from public.atividade where titulo = 'Inválida A10'");
  await noApp(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload({ waitUntil: 'load' }); await assentar(700);
  return { ok: null, obtido: b.length ? 'gravou com carga horária = ' + Number(b[0].carga_horaria) + ' h, sem avisar que usou o padrão' : 'não gravou; aviso: ' + JSON.stringify(r.t) };
});
await caso('A14', 'Atividade', 'Atividade válida (2 vagas, com fila)', 'Salva e grava no banco', async () => {
  const r = await formAtividadeNova(BASE_ATV);
  const b = await q('select titulo, vagas, fila_habilitada, status from public.atividade where titulo = $1', [BASE_ATV.titulo]);
  return { ok: b.length === 1 && b[0].vagas === 2, obtido: 'aviso: ' + JSON.stringify(r.t) + '; no banco: ' + JSON.stringify(b), foto: await foto('atividade-criada') };
});
await caso('A15', 'Atividade', 'Segunda atividade na mesma sala e horário', 'Recusa por conflito de sala, dizendo qual atividade ocupa', async () => {
  const r = await formAtividadeNova({ ...BASE_ATV, titulo: 'Conflito de sala E2E', ini: '2026-12-15T20:00', fim: '2026-12-15T22:00' });
  const n = (await q("select count(*)::int n from public.atividade where titulo = 'Conflito de sala E2E'"))[0].n;
  return { ok: n === 0 && tem(r.probs + JSON.stringify(r.t), BASE_ATV.titulo), obtido: (n ? 'GRAVOU' : 'não gravou') + '; painel: "' + r.probs.slice(0, 200) + '"; aviso: ' + JSON.stringify(r.t), foto: await foto('atividade-conflito-sala') };
});
await caso('A16', 'Atividade', 'Atividade B em outra sala, horário sobreposto (para o teste de conflito do aluno)', 'Salva (o sistema avisa da sobreposição e pede confirmação)', async () => {
  const r = await formAtividadeNova({ ...BASE_ATV, titulo: 'Oficina E2E B', loc: 'L5', ini: '2026-12-15T20:00', fim: '2026-12-15T22:00', vagas: '10' });
  const n = (await q("select count(*)::int n from public.atividade where titulo = 'Oficina E2E B'"))[0].n;
  return { ok: n === 1, obtido: 'pediu confirmação: ' + r.confirmou + '; aviso: ' + JSON.stringify(r.t) + '; no banco: ' + n };
});
await page.reload({ waitUntil: 'load' }); await assentar(800);
const idA = await noApp(t => (DB.state().atividades.find(a => a.titulo === t) || {}).id, 'Oficina E2E A');
const idB = await noApp(t => (DB.state().atividades.find(a => a.titulo === t) || {}).id, 'Oficina E2E B');
const uuidA = (await q("select id from public.atividade where titulo = 'Oficina E2E A'"))[0].id;
const uuidB = (await q("select id from public.atividade where titulo = 'Oficina E2E B'"))[0].id;

/* ======================================================================
   5. INSCRIÇÕES (alunos)
   ====================================================================== */
const statusDe = async (email, uuidAtv) => (await q(`select i.status, i.posicao from public.inscricao i join public.usuario u on u.id = i.usuario_id
  where u.email = $1 and i.atividade_id = $2 order by i.criada_em desc limit 1`, [email, uuidAtv]))[0] || null;
async function inscreverPelaTela(email, idAtv) {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300);
  await entrar(email); await irPara('#/atividade/' + idAtv);
  const tinha = await existe('[data-inscrever]');
  if (tinha) await clicar('[data-inscrever]', 700);
  return { tinha, t: await toasts(), tela: await texto('#conteudo') };
}
await caso('I01', 'Inscrição', 'Aluna se inscreve em atividade com vaga', 'Confirmada na tela e no banco', async () => {
  const r = await inscreverPelaTela(ALUNA, idA); const b = await statusDe(ALUNA, uuidA);
  return { ok: !!b && b.status === 'confirmada', obtido: 'botão presente: ' + r.tinha + '; aviso: ' + JSON.stringify(r.t) + '; banco: ' + JSON.stringify(b), foto: await foto('inscricao-confirmada') };
});
await caso('I02', 'Inscrição', 'Mesma aluna tenta se inscrever de novo (pela tela e direto na função)', 'Tela não oferece o botão; a função recusa duplicidade; banco fica com 1 inscrição ativa', async () => {
  const botao = await existe('[data-inscrever]');
  const r = await noApp(async (a) => DB.inscreverRemoto(a, App.usuario.id), idA);
  const n = (await q(`select count(*)::int n from public.inscricao i join public.usuario u on u.id = i.usuario_id where u.email = $1 and i.atividade_id = $2 and i.status <> 'cancelada'`, [ALUNA, uuidA]))[0].n;
  return { ok: !botao && !r.ok && n === 1, obtido: 'botão ainda visível: ' + botao + '; função: ' + JSON.stringify({ ok: r.ok, msg: r.msg }) + '; ativas no banco: ' + n };
});
await caso('I03', 'Inscrição', 'Mesma aluna tenta a atividade B, no mesmo horário', 'Recusa por conflito de horário, citando a atividade A', async () => {
  await irPara('#/atividade/' + idB); const tinha = await existe('[data-inscrever]'); if (tinha) await clicar('[data-inscrever]', 700);
  const t = await toasts(); const b = await statusDe(ALUNA, uuidB);
  return { ok: !b && tem(JSON.stringify(t), 'Oficina E2E A'), obtido: 'aviso: ' + JSON.stringify(t) + '; banco: ' + JSON.stringify(b), foto: await foto('inscricao-conflito-horario') };
});
await caso('I04', 'Inscrição', 'Segundo aluno ocupa a última vaga', 'Confirmada', async () => {
  const r = await inscreverPelaTela(ALUNO2, idA); const b = await statusDe(ALUNO2, uuidA);
  return { ok: !!b && b.status === 'confirmada', obtido: 'aviso: ' + JSON.stringify(r.t) + '; banco: ' + JSON.stringify(b) };
});
await caso('I05', 'Inscrição', 'Terceira aluna em atividade lotada com fila', 'Entra na fila na posição 1', async () => {
  const r = await inscreverPelaTela(ALUNA3, idA); const b = await statusDe(ALUNA3, uuidA);
  return { ok: !!b && b.status === 'espera' && b.posicao === 1, obtido: 'aviso: ' + JSON.stringify(r.t) + '; banco: ' + JSON.stringify(b), foto: await foto('inscricao-fila') };
});
await caso('I06', 'Inscrição', 'Aluna na fila tenta inscrever OUTRA pessoa chamando a função do sistema', 'Recusa por permissão; nada gravado', async () => {
  const outro = (await q("select coalesce(legacy_id, id::text) k from public.usuario where email = 'rafael.nogueira@mackenzista.br'"))[0].k;
  const r = await noApp(async (a, o) => DB.inscreverRemoto(a, o), idB, outro);
  const b = await statusDe('rafael.nogueira@mackenzista.br', uuidB);
  return { ok: !r.ok && !b, obtido: 'função: ' + JSON.stringify({ ok: r.ok, rn: r.rn, msg: r.msg }) + '; banco: ' + JSON.stringify(b) };
});
await caso('I07', 'Inscrição', 'A primeira aluna cancela a inscrição', 'Cancelada; a primeira da fila é promovida no banco', async () => {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300); await entrar(ALUNA); await irPara('#/atividade/' + idA);
  const tinha = await clicar('[data-cancelar]'); if (await existe('#mSim')) await clicar('#mSim', 700);
  const a = await statusDe(ALUNA, uuidA), c = await statusDe(ALUNA3, uuidA);
  return { ok: a && a.status === 'cancelada' && c && c.status === 'confirmada', obtido: 'botão cancelar: ' + tinha + '; aviso: ' + JSON.stringify(await toasts()) + '; aluna: ' + JSON.stringify(a) + '; fila: ' + JSON.stringify(c), foto: await foto('inscricao-cancelada-promove-fila') };
});
await caso('I08', 'Inscrição', 'Quem cancelou se inscreve de novo', 'Aceita; como lotou, vai para a fila', async () => {
  await irPara('#/atividade/' + idA); const tinha = await existe('[data-inscrever]'); if (tinha) await clicar('[data-inscrever]', 700);
  const b = await statusDe(ALUNA, uuidA);
  return { ok: !!b && b.status === 'espera', obtido: 'botão presente: ' + tinha + '; aviso: ' + JSON.stringify(await toasts()) + '; banco: ' + JSON.stringify(b) };
});
await caso('I09', 'Inscrição', '"Minhas inscrições" depois de cancelar e reinscrever', 'Mostra a atividade uma vez, com a situação atual', async () => {
  await irPara('#/minhas'); const t = await texto('#conteudo');
  const vezes = t.split('Oficina E2E A').length - 1;
  return { ok: vezes === 1, obtido: 'a atividade aparece ' + vezes + ' vez(es)', foto: await foto('minhas-inscricoes') };
});
await caso('I10', 'Inscrição', 'Atividade já encerrada (WTT, abril)', 'Sem botão de inscrição; explica que está encerrada', async () => {
  await irPara('#/atividade/A1'); const t = await texto('#conteudo');
  return { ok: !(await existe('[data-inscrever]')), obtido: 'botão presente: ' + (await existe('[data-inscrever]')) + '; texto: ' + (t.match(/(não aceita novas inscrições|Participação[^.]*\.|encerrad[ao][^.]*\.)/i) || [''])[0], foto: await foto('atividade-encerrada') };
});
await caso('I11', 'Inscrição', 'Endereço de atividade que não existe (#/atividade/NAOEXISTE)', 'Mensagem de não encontrada, sem erro de script', async () => {
  const antes = consoleLog.length; await irPara('#/atividade/NAOEXISTE'); const t = await texto('#conteudo');
  return { ok: tem(t, 'não encontrada') && consoleLog.length === antes, obtido: 'texto: "' + t.slice(0, 80) + '"; erros de console novos: ' + (consoleLog.length - antes) };
});
await caso('I12', 'Inscrição', 'Professora abre a página da atividade', 'Não oferece inscrição para perfil administrativo', async () => {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300); await entrar(PROF); await irPara('#/atividade/' + idB);
  return { ok: !(await existe('[data-inscrever]')), obtido: 'botão de inscrição presente: ' + (await existe('[data-inscrever]')) };
});

/* ======================================================================
   6. EDIÇÃO COM INSCRITOS (professora)
   ====================================================================== */
async function editarAtividade(idAtv, campos) {
  await fecharModal(); await irPara('#/admin/eventos');
  if (!(await clicar('[data-edatv="' + idAtv + '"]'))) return { semBotao: true, t: [] };
  for (const [sel, v] of Object.entries(campos)) await preencher(sel, v);
  await clicar('#aSalvar', 600);
  let confirmou = false; if (await existe('#mSim')) { confirmou = true; await clicar('#mSim', 600); }
  return { t: await toasts(), aberto: await existe('#aSalvar'), confirmou };
}
await caso('R01', 'Edição', 'Reduzir as vagas para 1 com 2 confirmados', 'Recusa informando quantos já estão confirmados; banco mantém 2', async () => {
  const r = await editarAtividade(idA, { '#aVagas': '1' });
  const b = (await q('select vagas from public.atividade where id = $1', [uuidA]))[0];
  return { ok: b.vagas === 2 && r.t.length > 0, obtido: 'aviso: ' + JSON.stringify(r.t) + '; vagas no banco: ' + b.vagas, foto: await foto('edicao-reduzir-vagas') };
});
await caso('R02', 'Edição', 'Remarcar a atividade para o dia seguinte', 'Salva; inscritos ficam com reconfirmação pendente no banco', async () => {
  const r = await editarAtividade(idA, { '#aIni': '2026-12-16T19:00', '#aFim': '2026-12-16T21:00' });
  const b = await q("select count(*) filter (where reconfirmacao_pendente)::int pend, count(*)::int total from public.inscricao where atividade_id = $1 and status in ('confirmada','espera')", [uuidA]);
  const d = (await q("select to_char(data_inicio at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') ini from public.atividade where id = $1", [uuidA]))[0];
  return { ok: d.ini === '2026-12-16 19:00' && b[0].pend === b[0].total && b[0].total > 0, obtido: 'aviso: ' + JSON.stringify(r.t) + '; início no banco: ' + d.ini + '; reconfirmação pendente: ' + b[0].pend + '/' + b[0].total, foto: await foto('edicao-remarcada') };
});
await caso('R03', 'Edição', 'Aumentar as vagas para 3', 'Quem está na fila é promovido no banco', async () => {
  const r = await editarAtividade(idA, { '#aVagas': '3' });
  const b = await q("select status, count(*)::int n from public.inscricao where atividade_id = $1 group by status order by status", [uuidA]);
  const fila = b.find(x => x.status === 'espera');
  return { ok: !fila, obtido: 'aviso: ' + JSON.stringify(r.t) + '; inscrições no banco: ' + JSON.stringify(b) };
});
await caso('R04', 'Edição', 'Cancelar a atividade B', 'Pede confirmação/motivo; atividade fica cancelada no banco', async () => {
  await fecharModal(); await irPara('#/admin/eventos');
  await clicar('[data-menu="' + idB + '"]'); const abriu = await clicar('[data-cancelaratv]');
  const campo = (await existe('#cxMotivo')) ? '#cxMotivo' : (await existe('#cvMotivo')) ? '#cvMotivo' : null;
  const temMotivo = !!campo;
  if (campo) await preencher(campo, 'Teste E2E');
  if (await existe('#cxOk')) await clicar('#cxOk', 700); else if (await existe('#mSim')) await clicar('#mSim', 700);
  const b = (await q('select status from public.atividade where id = $1', [uuidB]))[0];
  return { ok: b.status === 'cancelada', obtido: 'abriu o cancelamento: ' + abriu + '; pediu motivo: ' + temMotivo + '; aviso: ' + JSON.stringify(await toasts()) + '; status no banco: ' + b.status, foto: await foto('atividade-cancelada') };
});

/* ======================================================================
   7. LOCAIS (professora)
   ====================================================================== */
await irPara('#/admin/locais');
const locaisAntes = (await q('select count(*)::int n from public.local'))[0].n;
async function formLocalNovo(d) {
  await fecharModal(); await clicar('#novoLocal');
  await preencher('#lNome', d.nome); if (d.tipo) await preencher('#lTipo', d.tipo); await preencher('#lCap', d.cap);
  await preencher('#lPredio', 'Prédio 31'); await preencher('#lSala', 'Térreo');
  await clicar('#lSalvar', 500);
  return { t: await toasts(), aberto: await existe('#lSalvar'), painel: await texto('#lAvisos') };
}
for (const [id, desc, dados] of [
  ['O01', 'Local sem nome', { nome: '', cap: '30' }],
  ['O02', 'Nome repetido, mudando só caixa e acento ("sala 305")', { nome: 'sala 305', cap: '30' }],
  ['O03', 'Local físico sem capacidade', { nome: 'Sala E2E sem capacidade', cap: '' }],
  ['O04', 'Capacidade = 0', { nome: 'Sala E2E zero', cap: '0' }],
  ['O05', 'Capacidade negativa (-10)', { nome: 'Sala E2E negativa', cap: '-10' }]
]) {
  await caso(id, 'Local', desc, 'Recusa com mensagem; nada gravado', async () => {
    const r = await formLocalNovo(dados);
    const n = (await q('select count(*)::int n from public.local'))[0].n; const gravou = n !== locaisAntes;
    if (gravou) { await q("delete from public.local where nome like 'Sala E2E %'"); await fecharModal(); await page.reload({ waitUntil: 'load' }); await assentar(700); await irPara('#/admin/locais'); }
    return { ok: !gravou && (r.aberto || r.t.length > 0), obtido: (gravou ? 'GRAVOU no banco' : 'não gravou') + '; aviso: ' + JSON.stringify(r.t) + (r.painel ? '; painel: "' + r.painel.slice(0, 120) + '"' : ''),
      foto: id === 'O02' ? await foto('local-nome-repetido') : null };
  });
}
await caso('O06', 'Local', 'Local válido (Sala E2E 410, 45 lugares)', 'Salva e grava no banco', async () => {
  const r = await formLocalNovo({ nome: 'Sala E2E 410', cap: '45' });
  const b = await q("select nome, capacidade, tipo from public.local where nome = 'Sala E2E 410'");
  return { ok: b.length === 1 && b[0].capacidade === 45, obtido: 'aviso: ' + JSON.stringify(r.t) + '; no banco: ' + JSON.stringify(b), foto: await foto('local-criado') };
});

/* ======================================================================
   8. BANCO: acesso direto à API, sem passar pela interface
   ====================================================================== */
const uid = async email => ponte.contas.get(email).uid;
const idUsuario = async email => (await q('select id from public.usuario where email = $1', [email]))[0].id;
await caso('B01', 'Banco', 'Visitante sem login lê a tabela de usuários', 'Nenhuma linha (dados pessoais protegidos)', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'usuario', op: 'select', filtros: [] }, null);
  return { ok: !!r.error || r.data.length === 0, obtido: r.error ? 'negado: ' + r.error.message : r.data.length + ' linha(s) devolvida(s)' };
});
await caso('B02', 'Banco', 'Visitante sem login lê as inscrições', 'Nenhuma linha', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'inscricao', op: 'select', filtros: [] }, null);
  return { ok: !!r.error || r.data.length === 0, obtido: r.error ? 'negado: ' + r.error.message : r.data.length + ' linha(s) devolvida(s)' };
});
await caso('B03', 'Banco', 'Aluna lê a tabela de usuários', 'Só o que o perfil dela pode ver (não a lista inteira com e-mails)', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'usuario', op: 'select', filtros: [] }, await uid(ALUNA));
  const total = (await q('select count(*)::int n from public.usuario'))[0].n;
  return { ok: !r.error && r.data.length < total, obtido: r.error ? 'erro: ' + r.error.message : r.data.length + ' de ' + total + ' usuários visíveis para a aluna' };
});
await caso('B04', 'Banco', 'Aluna lê as inscrições', 'Só as próprias', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'inscricao', op: 'select', filtros: [] }, await uid(ALUNA));
  const meu = await idUsuario(ALUNA); const alheias = (r.data || []).filter(i => i.usuario_id !== meu).length;
  return { ok: !r.error && alheias === 0, obtido: r.error ? 'erro: ' + r.error.message : (r.data.length + ' linha(s), ' + alheias + ' de outras pessoas') };
});
await caso('B05', 'Banco', 'Aluna altera o título de um evento direto na API', 'Negado; evento inalterado', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'evento', op: 'update', dados: { titulo: 'INVADIDO' }, filtros: [{ c: 'legacy_id', o: 'eq', v: 'E2' }] }, await uid(ALUNA));
  const b = (await q("select titulo from public.evento where legacy_id = 'E2'"))[0];
  if (b.titulo === 'INVADIDO') await q("update public.evento set titulo = 'Semana de Tecnologia e Inovação 2026' where legacy_id = 'E2'");
  return { ok: b.titulo !== 'INVADIDO', obtido: (r.error ? 'negado: ' + r.error.message : (r.data.length + ' linha(s) alterada(s)')) + '; título no banco: "' + b.titulo + '"' };
});
await caso('B06', 'Banco', 'Aluna apaga uma atividade direto na API', 'Negado; atividade continua existindo', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'delete', filtros: [{ c: 'legacy_id', o: 'eq', v: 'A13' }] }, await uid(ALUNA));
  const n = (await q("select count(*)::int n from public.atividade where legacy_id = 'A13'"))[0].n;
  return { ok: n === 1, obtido: (r.error ? 'negado: ' + r.error.message : (r.data.length + ' linha(s) apagada(s)')) + '; atividade no banco: ' + n };
});
await caso('B07', 'Banco', 'Aluna insere inscrição direto na tabela (sem a função)', 'Negado', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'inscricao', op: 'insert', dados: { atividade_id: uuidB, usuario_id: await idUsuario(ALUNA), status: 'confirmada', codigo_checkin: 'FCI-HACK-0001' } }, await uid(ALUNA));
  const n = (await q("select count(*)::int n from public.inscricao where codigo_checkin = 'FCI-HACK-0001'"))[0].n;
  if (n) await q("delete from public.inscricao where codigo_checkin = 'FCI-HACK-0001'");
  return { ok: n === 0, obtido: (r.error ? 'negado: ' + r.error.message : 'ACEITO') + '; linhas criadas: ' + n };
});
await caso('B08', 'Banco', 'Função inscrever com p_ator de aluna e p_usuario de outra pessoa', 'Banco recusa (PERM)', async () => {
  const r = await ponte.direto({ tipo: 'rpc', fn: 'inscrever', args: { p_atividade: (await q("select id from public.atividade where legacy_id = 'A13'"))[0].id, p_usuario: await idUsuario(ALUNO2), p_agora: '2026-08-24T12:00:00Z', p_ator: await idUsuario(ALUNA) } }, await uid(ALUNA));
  return { ok: !r.error && r.data && r.data.ok === false, obtido: JSON.stringify(r.error || r.data) };
});
await caso('B09', 'Banco', 'Função inscrever dizendo que o ator é a PROFESSORA, estando logada como aluna', 'Banco recusa: o ator deveria vir da sessão, não de um parâmetro', async () => {
  const atv = (await q("select id from public.atividade where legacy_id = 'A13'"))[0].id;
  const r = await ponte.direto({ tipo: 'rpc', fn: 'inscrever', args: { p_atividade: atv, p_usuario: await idUsuario(ALUNO2), p_agora: '2026-08-24T12:00:00Z', p_ator: await idUsuario(PROF) } }, await uid(ALUNA));
  const criou = !r.error && r.data && r.data.ok === true;
  if (criou) await q('delete from public.inscricao where id = $1', [r.data.inscricao_id]);
  return { ok: !criou, obtido: criou ? 'ACEITOU: a aluna inscreveu outra pessoa se passando pela professora → ' + JSON.stringify(r.data) : JSON.stringify(r.error || r.data) };
});
await caso('B10', 'Banco', 'Função inscrever SEM p_ator (como o front da main atual chama)', 'Mostra o efeito da quebra do merge: o banco recusa toda inscrição', async () => {
  const atv = (await q("select id from public.atividade where legacy_id = 'A13'"))[0].id;
  const r = await ponte.direto({ tipo: 'rpc', fn: 'inscrever', args: { p_atividade: atv, p_usuario: await idUsuario(ALUNA), p_agora: '2026-08-24T12:00:00Z' } }, await uid(ALUNA));
  return { ok: null, obtido: JSON.stringify(r.error || r.data) };
});
await caso('B11', 'Banco', 'Inserir atividade com término antes do início direto no banco (como professora)', 'Constraint do banco recusa', async () => {
  const ev = (await q("select id from public.evento where legacy_id = 'E2'"))[0].id, lo = (await q("select id from public.local where legacy_id = 'L3'"))[0].id;
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'insert', dados: { evento_id: ev, local_id: lo, titulo: 'Invertida direto', data_inicio: '2026-12-20T21:00:00Z', data_fim: '2026-12-20T19:00:00Z' } }, await uid(PROF));
  const n = (await q("select count(*)::int n from public.atividade where titulo = 'Invertida direto'"))[0].n; if (n) await q("delete from public.atividade where titulo = 'Invertida direto'");
  return { ok: n === 0, obtido: (r.error ? 'recusado: ' + r.error.message : 'ACEITO') + '; linhas criadas: ' + n };
});
await caso('B12', 'Banco', 'Inserir atividade com vagas negativas e acima da capacidade direto no banco (como professora)', 'Banco recusa (a regra não deveria depender só da tela)', async () => {
  const ev = (await q("select id from public.evento where legacy_id = 'E2'"))[0].id, lo = (await q("select id from public.local where legacy_id = 'L3'"))[0].id;
  const base = { evento_id: ev, local_id: lo, data_inicio: '2026-12-20T19:00:00Z', data_fim: '2026-12-20T21:00:00Z', status: 'aberta' };
  const neg = await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'insert', dados: { ...base, titulo: 'Vagas negativas direto', vagas: -5 } }, await uid(PROF));
  const cap = await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'insert', dados: { ...base, titulo: 'Vagas demais direto', vagas: 5000 } }, await uid(PROF));
  const n = (await q("select count(*)::int n from public.atividade where titulo like '% direto'"))[0].n; await q("delete from public.atividade where titulo like '% direto'");
  return { ok: n === 0, obtido: 'vagas -5: ' + (neg.error ? 'recusado' : 'ACEITO') + '; 5000 vagas em sala de 60: ' + (cap.error ? 'recusado' : 'ACEITO') };
});
await caso('B13', 'Banco', 'Duas atividades na mesma sala e horário direto no banco (como professora)', 'Banco recusa a sobreposição', async () => {
  const ev = (await q("select id from public.evento where legacy_id = 'E2'"))[0].id, lo = (await q("select id from public.local where legacy_id = 'L3'"))[0].id;
  const d = { evento_id: ev, local_id: lo, data_inicio: '2026-12-22T19:00:00Z', data_fim: '2026-12-22T21:00:00Z', status: 'aberta' };
  await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'insert', dados: { ...d, titulo: 'Sobreposta 1 direto' } }, await uid(PROF));
  const r2 = await ponte.direto({ tipo: 'tabela', tabela: 'atividade', op: 'insert', dados: { ...d, titulo: 'Sobreposta 2 direto' } }, await uid(PROF));
  const n = (await q("select count(*)::int n from public.atividade where titulo like 'Sobreposta%'"))[0].n; await q("delete from public.atividade where titulo like 'Sobreposta%'");
  return { ok: n < 2, obtido: 'segunda inserção: ' + (r2.error ? 'recusada (' + r2.error.message + ')' : 'ACEITA') + '; atividades na mesma sala/horário: ' + n };
});
await caso('B14', 'Banco', 'Organizadora (apoio) cria evento direto na API', 'Negado: criar evento é só do Administrador', async () => {
  const r = await ponte.direto({ tipo: 'tabela', tabela: 'evento', op: 'insert', dados: { titulo: 'Evento da organizadora direto', data_inicio: '2026-12-20T03:00:00Z', data_fim: '2026-12-21T03:00:00Z', responsavel_id: await idUsuario(ORG), status: 'publicado' } }, await uid(ORG));
  const n = (await q("select count(*)::int n from public.evento where titulo = 'Evento da organizadora direto'"))[0].n; if (n) await q("delete from public.evento where titulo = 'Evento da organizadora direto'");
  return { ok: n === 0, obtido: (r.error ? 'negado: ' + r.error.message : 'ACEITO') + '; linhas criadas: ' + n };
});

/* ======================================================================
   9. USABILIDADE
   ====================================================================== */
async function auditar() {
  return noApp(() => {
    const visivel = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    const campos = [...document.querySelectorAll('input, select, textarea')].filter(e => visivel(e) && e.type !== 'hidden');
    const semVinculo = campos.filter(e => !(e.id && document.querySelector('label[for="' + e.id + '"]')) && !e.closest('label') && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby'));
    const semNadaVisual = semVinculo.filter(e => { const f = e.closest('.field'); return !(f && f.querySelector('label')) && !e.placeholder; });
    const botoes = [...document.querySelectorAll('button, a.btn')].filter(visivel);
    const botoesSemNome = botoes.filter(b => !b.textContent.trim() && !b.getAttribute('aria-label') && !b.title);
    const soIcone = botoes.filter(b => b.innerText.trim() && !/[A-Za-zÀ-ú0-9]/.test(b.innerText) && !b.getAttribute('aria-label') && !b.title);
    const cliqueSemTeclado = [...document.querySelectorAll('[data-ir]')].filter(e => visivel(e) && !['A', 'BUTTON'].includes(e.tagName) && !e.hasAttribute('tabindex'));
    return { campos: campos.length, semVinculo: semVinculo.length, semRotuloNenhum: semNadaVisual.length, botoes: botoes.length,
      botoesSemNome: botoesSemNome.length, botoesSoIcone: soIcone.length, cliqueSemTeclado: cliqueSemTeclado.length,
      estouro: document.documentElement.scrollWidth - window.innerWidth, imgSemAlt: [...document.querySelectorAll('img:not([alt])')].length };
  });
}
const telasAud = [];
async function auditarTela(nome, hash, preparar) {
  if (hash) await irPara(hash); if (preparar) await preparar();
  const d = await auditar(); await page.setViewport({ width: 375, height: 812 }); await pausa(250);
  const m = await auditar(); const f = await foto('celular-' + nome);
  await page.setViewport({ width: 1366, height: 900 }); await pausa(150);
  telasAud.push({ tela: nome, desktop: d, celular: m, foto: f }); await fecharModal();
}
await auditarTela('admin-eventos', '#/admin/eventos');
await auditarTela('admin-form-atividade', '#/admin/eventos', async () => { await clicar('[data-addatv="' + evId + '"]'); });
await auditarTela('admin-locais', '#/admin/locais');
await auditarTela('admin-presencas', '#/admin/checkin');
await auditarTela('admin-painel', '#/admin/dashboard');
await auditarTela('admin-relatorios', '#/admin/relatorios');
await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300);
await auditarTela('login', null);
await entrar(ALUNA);
await auditarTela('catalogo', '#/catalogo');
await auditarTela('atividade', '#/atividade/' + idA);
await auditarTela('minhas', '#/minhas');

await caso('U01', 'Usabilidade', 'Erros de script no console durante todo o roteiro', 'Nenhum', async () =>
  ({ ok: consoleLog.filter(l => !/Failed to load resource|ERR_FAILED|net::ERR/.test(l)).length === 0, obtido: consoleLog.length + ' linha(s) de erro/aviso — ver console.log' }));
await caso('U02', 'Usabilidade', 'Arquivos do próprio sistema que não carregaram (404)', 'Nenhum', async () =>
  ({ ok: recursos404.length === 0, obtido: recursos404.length ? [...new Set(recursos404)].join('; ') : 'nenhum' }));
await caso('U03', 'Usabilidade', 'Caixas nativas do navegador (alert/confirm) em vez de mensagens do sistema', 'Nenhuma', async () =>
  ({ ok: dialogos.length === 0, obtido: dialogos.length ? dialogos.join(' | ') : 'nenhuma' }));
await caso('U04', 'Usabilidade', 'Telas com rolagem horizontal no celular (375 px)', 'Nenhuma', async () => {
  const ruins = telasAud.filter(t => t.celular.estouro > 4).map(t => t.tela + ' (+' + t.celular.estouro + 'px)');
  return { ok: ruins.length === 0, obtido: ruins.length ? ruins.join(', ') : 'nenhuma' };
});
await caso('U05', 'Usabilidade', 'Campos sem rótulo ligado ao campo (leitor de tela não anuncia o nome)', 'Nenhum', async () => {
  const tot = telasAud.reduce((s, t) => s + t.desktop.semVinculo, 0), campos = telasAud.reduce((s, t) => s + t.desktop.campos, 0);
  return { ok: tot === 0, obtido: tot + ' de ' + campos + ' campos nas ' + telasAud.length + ' telas: ' + telasAud.filter(t => t.desktop.semVinculo).map(t => t.tela + ' ' + t.desktop.semVinculo + '/' + t.desktop.campos).join(', ') };
});
await caso('U06', 'Usabilidade', 'Campos sem nenhum rótulo, nem visual (só o contexto diz o que é)', 'Nenhum', async () => {
  const l = telasAud.filter(t => t.desktop.semRotuloNenhum).map(t => t.tela + ' ' + t.desktop.semRotuloNenhum);
  return { ok: l.length === 0, obtido: l.length ? l.join(', ') : 'nenhum' };
});
await caso('U07', 'Usabilidade', 'Botões só com ícone/símbolo, sem nome acessível', 'Nenhum', async () => {
  const l = telasAud.filter(t => t.desktop.botoesSoIcone + t.desktop.botoesSemNome).map(t => t.tela + ' ' + (t.desktop.botoesSoIcone + t.desktop.botoesSemNome));
  return { ok: l.length === 0, obtido: l.length ? l.join(', ') : 'nenhum' };
});
await caso('U08', 'Usabilidade', 'Áreas clicáveis que não são alcançáveis pelo teclado (Tab)', 'Nenhuma', async () => {
  const l = telasAud.filter(t => t.desktop.cliqueSemTeclado).map(t => t.tela + ' ' + t.desktop.cliqueSemTeclado);
  return { ok: l.length === 0, obtido: l.length ? l.join(', ') : 'nenhuma' };
});
await caso('U09', 'Usabilidade', 'Esc fecha o formulário aberto', 'Fecha', async () => {
  await deslogar(); await page.goto(URL_BASE, { waitUntil: 'load' }); await assentar(300); await entrar(PROF); await irPara('#/admin/locais');
  await clicar('#novoLocal'); const abriu = await existe('#lSalvar'); await page.keyboard.press('Escape'); await pausa(150);
  return { ok: abriu && !(await existe('#lSalvar')), obtido: 'abriu: ' + abriu + '; depois do Esc ainda aberto: ' + (await existe('#lSalvar')) };
});
await caso('U10', 'Usabilidade', 'Formulário com dados digitados: clicar fora fecha e perde tudo?', 'Deveria pedir confirmação antes de descartar', async () => {
  await clicar('#novoLocal'); await preencher('#lNome', 'Rascunho que não quero perder');
  await page.mouse.click(8, 450); await pausa(200);
  const fechou = !(await existe('#lSalvar'));
  return { ok: !fechou, obtido: fechou ? 'fechou sem perguntar; o que foi digitado se perdeu' : 'continuou aberto' };
});
await caso('U11', 'Usabilidade', 'Tempo que a mensagem de erro fica na tela', 'Tempo suficiente para ler (referência: ≥ 5 s para ~15 palavras)', async () => {
  await fecharModal(); await clicar('#novoLocal'); await preencher('#lNome', 'sala 305'); await preencher('#lCap', '30'); await clicar('#lSalvar', 100);
  const t0 = Date.now(); let visivel = await existe('.toast');
  const fechar = await existe('.toast .toast-x');
  while (visivel && Date.now() - t0 < 20000) { await pausa(200); visivel = await existe('.toast'); }
  const seg = ((Date.now() - t0) / 1000).toFixed(1);
  return { ok: null, obtido: 'a mensagem some sozinha depois de ~' + seg + ' s; botão para fechar antes: ' + (fechar ? 'sim' : 'não') + '; sem histórico de avisos' };
});

/* ---------- encerramento ---------- */
await browser.close(); servidor.close();
const resumo = { passou: casos.filter(c => c.status === 'passou').length, falhou: casos.filter(c => c.status === 'FALHOU').length, observacao: casos.filter(c => c.status === 'observação').length };
fs.writeFileSync(path.join(saida, 'resultados.json'), JSON.stringify({ quando: new Date().toISOString(), resumo, banco: banco.etapas, complementos: COMPLEMENTOS, casos, usabilidadePorTela: telasAud }, null, 2));
fs.writeFileSync(path.join(saida, 'console.log'), consoleLog.join('\n') + '\n');
fs.writeFileSync(path.join(saida, 'chamadas-banco.json'), JSON.stringify(ponte.chamadas, null, 1));
const md = ['| Caso | Área | O que foi feito | Esperado | Obtido | Resultado | Captura |', '|---|---|---|---|---|---|---|']
  .concat(casos.map(c => '| ' + [c.id, c.area, c.descricao, c.esperado, String(c.obtido).replace(/\|/g, '\\|').replace(/\n/g, ' '),
    c.status === 'passou' ? '✅ passou' : c.status === 'FALHOU' ? '❌ falhou' : 'ℹ️ observação', c.evidencia ? '[ver](' + c.evidencia + ')' : ''].join(' | ') + ' |'));
fs.writeFileSync(path.join(saida, 'casos.md'), md.join('\n') + '\n');
console.log('\n' + resumo.passou + ' passaram, ' + resumo.falhou + ' falharam, ' + resumo.observacao + ' observações → ' + saida);
process.exit(0);
