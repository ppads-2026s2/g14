/* Ponte entre o front real e o banco de teste.
   No navegador, js/infra/supabase-client.js é trocado por CLIENTE_NAVEGADOR: um objeto com a
   mesma forma do SDK do Supabase (from / rpc / auth / storage) que repassa cada chamada para
   cá. Aqui a chamada vira SQL de verdade no Postgres em memória, executada com o papel
   (anon/authenticated) e o auth.uid() de quem está logado — então RLS, constraints e as
   funções das migrations respondem como responderiam no Supabase. */

export const SENHA_PADRAO = 'Senha@123';

export async function criarPonte(banco) {
  const { db, q } = banco;
  const contas = new Map();          // e-mail -> { uid, senha }
  let atual = null;                  // uid logado nesta "sessão de navegador"
  let pendentes = 0;
  const chamadas = [];               // histórico: o que o front pediu e o que o banco respondeu

  /* contas de acesso para os usuários do seed (o gatilho de cadastro fica desligado só aqui) */
  await db.exec('alter table auth.users disable trigger user');
  for (const u of await q('select id, email, nome from public.usuario where email is not null')) {
    const [a] = await q('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
      [u.email.toLowerCase(), JSON.stringify({ nome: u.nome })]);
    await q('update public.usuario set auth_user_id = $1 where id = $2', [a.id, u.id]);
    contas.set(u.email.toLowerCase(), { uid: a.id, senha: SENHA_PADRAO });
  }
  await db.exec('alter table auth.users enable trigger user');

  const tiposCache = {};
  async function tipos(tabela) {
    if (!tiposCache[tabela]) {
      const linhas = await q(`select a.attname c, format_type(a.atttypid, a.atttypmod) t from pg_attribute a
        where a.attrelid = ('public.' || quote_ident($1))::regclass and a.attnum > 0 and not a.attisdropped`, [tabela]);
      tiposCache[tabela] = Object.fromEntries(linhas.map(l => [l.c, l.t]));
    }
    return tiposCache[tabela];
  }
  const id = s => '"' + String(s).replace(/"/g, '""') + '"';

  /* roda como o usuário atual: papel + auth.uid(), dentro de uma transação */
  async function comoUsuario(sql, params, uid) {
    let linhas;
    await db.transaction(async tx => {
      await tx.query("select set_config('e2e.uid', $1, true)", [uid || '']);
      await tx.exec('set local role ' + (uid ? 'authenticated' : 'anon'));
      linhas = (await tx.query(sql, params)).rows;
    });
    return linhas;
  }
  const erroDe = e => ({ message: String(e.message || e).split('\n')[0], code: e.code || null });

  async function tabela(r, uid) {
    const tp = await tipos(r.tabela);
    const p = []; const onde = [];
    for (const f of r.filtros || []) {
      if (!tp[f.c]) throw Object.assign(new Error('column ' + r.tabela + '.' + f.c + ' does not exist'), { code: '42703' });
      if (f.o === 'is') onde.push(id(f.c) + ' is null');
      else { p.push(String(f.v)); onde.push(id(f.c) + ' = $' + p.length + '::' + tp[f.c]); }
    }
    const where = onde.length ? ' where ' + onde.join(' and ') : '';
    const T = 'public.' + id(r.tabela);
    const saida = n => `select coalesce(jsonb_agg(to_jsonb(${n})), '[]'::jsonb) r from ${n}`;
    if (r.op === 'select')
      return (await comoUsuario(`select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) r from (select * from ${T}${where}) t`, p, uid))[0].r;
    if (r.op === 'delete')
      return (await comoUsuario(`with n as (delete from ${T}${where} returning *) ${saida('n')}`, p, uid))[0].r;
    const cols = Object.keys(r.dados || {});
    cols.forEach(c => { if (!tp[c]) throw Object.assign(new Error("Could not find the '" + c + "' column of '" + r.tabela + "'"), { code: 'PGRST204' }); });
    const lista = cols.map(id).join(', ');
    p.push(JSON.stringify(r.dados));
    const origem = `select ${lista} from jsonb_populate_record(null::${T}, $${p.length}::jsonb)`;
    if (r.op === 'insert')
      return (await comoUsuario(`with n as (insert into ${T} (${lista}) ${origem} returning *) ${saida('n')}`, p, uid))[0].r;
    return (await comoUsuario(`with n as (update ${T} set (${lista}) = (${origem})${where} returning *) ${saida('n')}`, p, uid))[0].r;
  }

  async function rpc(r, uid) {
    const args = r.args || {};
    const chaves = Object.keys(args);
    const cands = await q(`select p.proargnames nomes, p.pronargs n, p.pronargdefaults nd, p.proretset conj,
        p.prorettype::regtype::text ret,
        (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality x(t, o)) tipos
      from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
      where ns.nspname = 'public' and p.proname = $1`, [r.fn]);
    const f = cands.find(c => {
      const nomes = (c.nomes || []).slice(0, c.n);
      return chaves.every(k => nomes.includes(k)) && chaves.length >= c.n - c.nd;
    });
    if (!f) throw Object.assign(new Error('Could not find the function public.' + r.fn + '(' + chaves.join(', ') + ') in the schema cache'), { code: 'PGRST202' });
    const nomes = f.nomes.slice(0, f.n);
    const partes = chaves.map(k => {
      const t = f.tipos[nomes.indexOf(k)];
      const v = t.endsWith('[]') ? `array(select jsonb_array_elements_text($1::jsonb -> '${k}'))::${t}`
        : (t === 'jsonb' || t === 'json') ? `($1::jsonb -> '${k}')::${t}` : `($1::jsonb ->> '${k}')::${t}`;
      return id(k) + ' => ' + v;
    });
    const chamada = 'public.' + id(r.fn) + '(' + partes.join(', ') + ')';
    const sql = f.conj ? `select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) r from ${chamada} x` : `select to_jsonb(${chamada}) r`;
    return (await comoUsuario(sql, [JSON.stringify(args)], uid))[0].r;
  }

  async function auth(r) {
    const usuario = uid => { const e = [...contas].find(([, c]) => c.uid === uid); return e ? { id: uid, email: e[0] } : null; };
    if (r.op === 'getUser') return atual ? { data: { user: usuario(atual) }, error: null }
                                         : { data: { user: null }, error: { message: 'Auth session missing!' } };
    if (r.op === 'signOut') { atual = null; return { error: null }; }
    const email = String(r.email || '').trim().toLowerCase();
    if (r.op === 'signIn') {
      const c = contas.get(email);
      if (!c || c.senha !== r.senha) return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      atual = c.uid; return { data: { user: usuario(atual), session: { user: usuario(atual) } }, error: null };
    }
    if (r.op === 'signUp') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { data: {}, error: { message: 'Unable to validate email address: invalid format' } };
      if (String(r.senha || '').length < 6) return { data: {}, error: { message: 'Password should be at least 6 characters.' } };
      if (contas.has(email)) return { data: {}, error: { message: 'User already registered' } };
      try {
        const [a] = await q('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, JSON.stringify(r.dados || {})]);
        contas.set(email, { uid: a.id, senha: r.senha });
        return { data: { user: { id: a.id, email }, session: null }, error: null };
      } catch (e) {
        return { data: {}, error: { message: 'Database error saving new user', detalhe: erroDe(e).message } };
      }
    }
    return { error: { message: 'operação de auth desconhecida' } };
  }

  /* porta de entrada: tudo o que o navegador pede passa por aqui */
  async function atender(json) {
    const r = JSON.parse(json);
    pendentes++;
    let resp;
    try {
      if (r.tipo === 'auth') resp = await auth(r);
      else resp = { data: r.tipo === 'rpc' ? await rpc(r, atual) : await tabela(r, atual), error: null };
    } catch (e) { resp = { data: null, error: erroDe(e) }; }
    pendentes--;
    chamadas.push({ pedido: r.tipo === 'auth' ? Object.assign({}, r, { senha: r.senha ? '***' : undefined }) : r,
      erro: resp.error ? resp.error.message : null,
      linhas: Array.isArray(resp.data) ? resp.data.length : undefined });
    return JSON.stringify(resp);
  }

  return { atender, chamadas, contas, ocioso: () => pendentes === 0,
    sair: () => { atual = null; }, uidAtual: () => atual,
    /* chamada direta, como se alguém usasse a API sem passar pela interface */
    direto: async (pedido, uid) => JSON.parse(await (async () => {
      const antes = atual; atual = uid === undefined ? atual : uid;
      try { return await atender(JSON.stringify(pedido)); } finally { atual = antes; }
    })()) };
}

/* Servido no lugar de js/infra/supabase-client.js. */
export const CLIENTE_NAVEGADOR = `
/* DUBLÊ DE TESTE — substitui o SDK do Supabase e encaminha tudo para o Postgres local. */
const supabaseClient = (function () {
  const ir = pedido => window.__ponte(JSON.stringify(pedido)).then(JSON.parse);
  function Consulta(tabela) { this.r = { tipo: 'tabela', tabela: tabela, op: 'select', filtros: [] }; }
  Consulta.prototype = {
    select: function () { return this; },
    insert: function (d) { this.r.op = 'insert'; this.r.dados = d; return this; },
    update: function (d) { this.r.op = 'update'; this.r.dados = d; return this; },
    delete: function () { this.r.op = 'delete'; return this; },
    eq: function (c, v) { this.r.filtros.push({ c: c, o: 'eq', v: v }); return this; },
    is: function (c) { this.r.filtros.push({ c: c, o: 'is' }); return this; },
    order: function () { return this; }, limit: function () { return this; },
    then: function (ok, falha) { return ir(this.r).then(ok, falha); }
  };
  const arquivos = {};
  const balde = {
    upload: function (caminho, arquivo) { arquivos[caminho] = arquivo; return Promise.resolve({ data: { path: caminho }, error: null }); },
    remove: function (caminhos) { caminhos.forEach(function (c) { delete arquivos[c]; }); return Promise.resolve({ data: [], error: null }); },
    createSignedUrl: function (c) { return Promise.resolve({ data: { signedUrl: 'data:text/plain,arquivo-de-teste' }, error: null }); },
    createSignedUrls: function (cs) { return Promise.resolve({ data: cs.map(function (c) { return { path: c, signedUrl: 'data:text/plain,arquivo-de-teste' }; }), error: null }); }
  };
  return {
    from: function (t) { return new Consulta(t); },
    rpc: function (fn, args) { return ir({ tipo: 'rpc', fn: fn, args: args || {} }); },
    storage: { from: function () { return balde; } },
    auth: {
      getUser: function () { return ir({ tipo: 'auth', op: 'getUser' }); },
      signInWithPassword: function (c) { return ir({ tipo: 'auth', op: 'signIn', email: c.email, senha: c.password }); },
      signUp: function (c) { return ir({ tipo: 'auth', op: 'signUp', email: c.email, senha: c.password, dados: (c.options || {}).data }); },
      signOut: function () { return ir({ tipo: 'auth', op: 'signOut' }); }
    }
  };
})();
`;
