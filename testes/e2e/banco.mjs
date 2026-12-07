/* Banco descartável para os testes ponta a ponta: um Postgres em memória (PGlite)
   montado SÓ com o que está no repositório — tabelas de tabelas-supabase.md,
   migrations de supabase/migrations (em ordem de nome) e os seeds.
   Nada aqui toca o Supabase do grupo.

   O que o repositório não traz e precisou ser completado para o banco subir fica
   declarado em COMPLEMENTOS e sai no relatório: é a diferença entre "o que está
   versionado" e "o que existe no Supabase de verdade". */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

/* As dependências (PGlite, puppeteer-core) não entram no repo: ficam numa pasta
   apontada por E2E_DEPS (padrão: ./node_modules). */
export async function dependencia(nome) {
  const base = path.resolve(process.env.E2E_DEPS || '.', 'node_modules') + path.sep;
  const req = createRequire(base);
  return import(pathToFileURL(req.resolve(nome)).href);
}

export const COMPLEMENTOS = [
  { item: 'Colunas usadas pelo app que nenhuma migration cria',
    detalhe: 'usuario.legacy_id e auth_user_id; local.legacy_id; bloqueio_local.legacy_id; evento.legacy_id, sigla, ' +
             'modalidade, status, publico, cor, voluntariado_habilitado; atividade.legacy_id, categoria, modalidade, link, ' +
             'vagas, carga_horaria, fila_habilitada, permite_cancelamento, status, liberar_link_min, convidados, ' +
             'exige_presenca_para_certificado. tabelas-supabase.md não as lista e a migration 20260928 já cria índice em legacy_id.' },
  { item: 'Tabela public.presenca',
    detalhe: 'Nenhum arquivo do repo cria a tabela de presenças nem as funções de check-in (registrar_presenca_inscrito, ' +
             'registrar_presenca_avulso, validar_presenca_remota...). Foi criada uma tabela vazia, só com as colunas que o front lê, ' +
             'para a tela abrir. O check-in contra o banco NÃO é exercitado nesta camada.' },
  { item: 'Esquemas do Supabase (auth e storage)',
    detalhe: 'auth.users, auth.uid(), storage.buckets e storage.objects foram simulados; no Supabase eles já existem.' }
];

const ESQUEMA_PLATAFORMA = `
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('e2e.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid,
  metadata jsonb, created_at timestamptz default now());
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant usage on schema public to anon, authenticated;
`;

const COLUNAS_FALTANTES = `
alter table public.usuario add column legacy_id text, add column auth_user_id uuid unique;
alter table public.local add column legacy_id text;
alter table public.bloqueio_local add column legacy_id text;
alter table public.evento add column legacy_id text, add column sigla text, add column modalidade text,
  add column status text, add column publico text, add column cor text, add column voluntariado_habilitado boolean;
alter table public.atividade add column legacy_id text, add column categoria text, add column modalidade text,
  add column link text, add column vagas integer, add column carga_horaria numeric, add column fila_habilitada boolean,
  add column permite_cancelamento boolean, add column status text, add column liberar_link_min integer,
  add column convidados text, add column exige_presenca_para_certificado boolean;
create table public.presenca (id uuid primary key default gen_random_uuid(), atividade_id uuid, usuario_id uuid, inscricao_id uuid,
  nome_avulso text, email_avulso text, ra_avulso text, horario timestamptz default now(), metodo text, origem text,
  operador_id uuid, validada boolean default false, validada_por uuid, fora_da_janela boolean default false);
grant select on public.presenca to authenticated;
grant select, insert, update, delete on public.usuario, public.local, public.bloqueio_local, public.evento,
  public.atividade, public.evento_organizador to anon, authenticated;
`;

/* Extrai os CREATE TABLE do markdown (um bloco por título "#### nome"). */
function tabelasDoMarkdown(raiz) {
  const md = fs.readFileSync(path.join(raiz, 'tabelas-supabase.md'), 'utf8').replace(/\r\n/g, '\n');
  const blocos = {};
  md.split(/^#### /m).slice(1).forEach(b => {
    const nome = b.slice(0, b.indexOf('\n')).trim();
    blocos[nome] = b.slice(b.indexOf('\n') + 1).split(/^#{1,4} /m)[0].trim();
  });
  return blocos;
}

export async function criarBanco(raiz) {
  const { PGlite } = await dependencia('@electric-sql/pglite');
  const db = new PGlite();
  const etapas = [];
  const rodar = async (nome, sql, opcional) => {
    try { await db.exec(sql); etapas.push({ nome, ok: true }); return true; }
    catch (e) {
      try { await db.exec('rollback'); } catch (_) {}
      etapas.push({ nome, ok: false, erro: String(e.message || e).split('\n')[0], opcional: !!opcional });
      return false;
    }
  };

  await rodar('plataforma simulada (auth, storage, papéis)', ESQUEMA_PLATAFORMA);
  const t = tabelasDoMarkdown(raiz);
  for (const nome of ['usuario', 'local', 'evento', 'bloqueio_local', 'atividade', 'evento_organizador'])
    await rodar('tabelas-supabase.md: ' + nome, t[nome] || 'select erro_tabela_ausente_no_markdown');
  await rodar('complemento: colunas que o repo não cria', COLUNAS_FALTANTES);

  const dir = path.join(raiz, 'supabase', 'migrations');
  for (const arq of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync(path.join(dir, arq), 'utf8').replace(/^notify .*$/gmi, '');
    await rodar('migration ' + arq, sql, true);
  }
  for (const seed of ['seed_base.sql', 'seed_inscricoes.sql'])
    await rodar('seed ' + seed, fs.readFileSync(path.join(raiz, 'supabase', seed), 'utf8'));

  const q = async (sql, p) => (await db.query(sql, p)).rows;
  return { db, q, etapas };
}

/* Execução direta: mostra se o banco sobe do zero só com o repo. */
if (process.argv.includes('--mostrar')) {
  const { q, etapas } = await criarBanco(process.cwd());
  etapas.forEach(e => console.log((e.ok ? '✓ ' : '✗ ') + e.nome + (e.ok ? '' : '\n    → ' + e.erro)));
  for (const tb of ['usuario', 'local', 'evento', 'atividade', 'inscricao'])
    console.log(tb.padEnd(12), (await q('select count(*)::int n from public.' + tb).catch(e => [{ n: 'ERRO ' + e.message }]))[0].n);
}
