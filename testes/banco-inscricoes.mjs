/* Testa as funções de inscrição do banco (supabase/migrations/20261025_inscricoes.sql)
   num Postgres em memória (PGlite). Não faz parte de `npm test` porque exige a dependência:
     npm i --no-save @electric-sql/pglite && node testes/banco-inscricoes.mjs
   Limite: o PGlite tem uma única conexão, então a disputa simultânea real pela última vaga
   não é exercitada — ela é garantida pelo FOR UPDATE na atividade + índice único parcial. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated;
create table usuario (id uuid primary key default gen_random_uuid(), legacy_id text, nome text);
create table atividade (id uuid primary key default gen_random_uuid(), legacy_id text, titulo text, data_fim timestamptz not null default now()+interval '1 day',
  vagas int, fila_habilitada boolean default false, permite_cancelamento boolean default true, status text default 'aberta');
insert into usuario(legacy_id,nome) select 'U'||g, 'u'||g from generate_series(1,5) g;
insert into atividade(legacy_id,titulo,vagas,fila_habilitada) values ('A1','dois vagas fila',2,true),('A2','sem fila',1,false),('A3','ilimitada',null,false);
`);
await db.exec(fs.readFileSync('supabase/migrations/20261025_inscricoes.sql','utf8'));
// roda de novo: idempotente?
await db.exec(fs.readFileSync('supabase/migrations/20261025_inscricoes.sql','utf8'));
const q = async (s, p) => (await db.query(s, p)).rows;
const A = k => q("select id from atividade where legacy_id=$1",[k]).then(r=>r[0].id);
const U = k => q("select id from usuario where legacy_id=$1",[k]).then(r=>r[0].id);
const insc = async (a,u)=> (await q("select public.inscrever($1,$2) r",[await A(a),await U(u)]))[0].r;
let ok=0, bad=0; const t=(n,c,d)=>{ if(c){ok++;console.log('✓',n)} else {bad++;console.log('✗',n,d??'')} };
let r;
r = await insc('A1','U1'); t('1ª confirmada', r.ok && r.tipo==='confirmada');
r = await insc('A1','U1'); t('duplicada barrada', !r.ok && r.rn==='RN06', JSON.stringify(r));
r = await insc('A1','U2'); t('2ª confirmada', r.ok && r.tipo==='confirmada');
r = await insc('A1','U3'); t('3ª vai pra fila pos 1', r.ok && r.tipo==='espera' && r.posicao===1, JSON.stringify(r));
r = await insc('A1','U4'); t('4ª fila pos 2', r.ok && r.posicao===2);
r = await insc('A1','U3'); t('duplicada na fila barrada', !r.ok);
r = await insc('A2','U1'); t('A2 confirma', r.ok);
r = await insc('A2','U2'); t('A2 lotada sem fila', !r.ok && r.rn==='RN03');
for (const u of ['U1','U2','U3','U4','U5']) { r = await insc('A3',u); if(!r.ok) t('ilimitada '+u,false); }
t('ilimitada aceita 5', (await q("select count(*)::int n from inscricao where status='confirmada' and atividade_id=$1",[await A('A3')]))[0].n===5);
// cancelar U1 em A1 -> promove U3
const i1 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2",[await U('U1'),await A('A1')]))[0].id;
r = (await q("select public.cancelar_inscricao($1) r",[i1]))[0].r;
t('cancelamento promove 1º da fila', r.ok && r.promovido_usuario_id===await U('U3'), JSON.stringify(r));
let fila = await q("select u.legacy_id, i.posicao from inscricao i join usuario u on u.id=i.usuario_id where atividade_id=$1 and status='espera'",[await A('A1')]);
t('U4 agora é 1º', fila.length===1 && fila[0].legacy_id==='U4' && fila[0].posicao===1, JSON.stringify(fila));
r = (await q("select public.cancelar_inscricao($1) r",[i1]))[0].r; t('cancelar de novo recusado', !r.ok);
// quem cancelou pode voltar (entra na fila pois lotada)
r = await insc('A1','U1'); t('reinscrição após cancelar → fila pos 2', r.ok && r.tipo==='espera' && r.posicao===2, JSON.stringify(r));
// cancelar quem está na fila não promove ninguém e reordena
const i4 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2 and status='espera'",[await U('U4'),await A('A1')]))[0].id;
r = (await q("select public.cancelar_inscricao($1) r",[i4]))[0].r;
fila = await q("select u.legacy_id, i.posicao from inscricao i join usuario u on u.id=i.usuario_id where atividade_id=$1 and status='espera'",[await A('A1')]);
t('cancelar da fila reordena sem promover', r.ok && !r.promovido_id && fila.length===1 && fila[0].legacy_id==='U1' && fila[0].posicao===1, JSON.stringify([r,fila]));
// promoção manual sem vaga
const iU1 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2 and status='espera'",[await U('U1'),await A('A1')]))[0].id;
r = (await q("select public.promover_inscricao($1) r",[iU1]))[0].r; t('promover manual sem vaga recusa', !r.ok, JSON.stringify(r));
// permite_cancelamento
await db.exec("update atividade set permite_cancelamento=false where legacy_id='A2'");
const iA2 = (await q("select id from inscricao where atividade_id=$1",[await A('A2')]))[0].id;
r = (await q("select public.cancelar_inscricao($1,'participante') r",[iA2]))[0].r; t('participante não cancela se proibido', !r.ok);
r = (await q("select public.cancelar_inscricao($1,'admin') r",[iA2]))[0].r; t('admin cancela mesmo assim', r.ok);
// atividade encerrada
await db.exec("update atividade set status='encerrada' where legacy_id='A2'");
r = await insc('A2','U5'); t('encerrada recusa', !r.ok && /encerrada/.test(r.msg), r.msg);
await db.exec("update atividade set status='aberta', data_fim=now()-interval '1 hour' where legacy_id='A2'");
r = await insc('A2','U5'); t('fim no passado recusa', !r.ok);
r = (await q("select public.inscrever($1,$2, now()-interval '2 hours') r",[await A('A2'),await U('U5')]))[0].r; t('p_agora simulado aceita', r.ok);
// índice único é a rede de segurança mesmo com insert direto
let err=null; try { await db.exec(`insert into inscricao(atividade_id,usuario_id,status,codigo_checkin) select a.id,u.id,'confirmada','X-1' from atividade a, usuario u where a.legacy_id='A3' and u.legacy_id='U1'`);} catch(e){err=e.message}
t('índice único barra duplicata direta', !!err, err);
// constraint posição
err=null; try { await db.exec(`insert into inscricao(atividade_id,usuario_id,status,codigo_checkin,posicao) select a.id,u.id,'confirmada','X-2',3 from atividade a, usuario u where a.legacy_id='A3' and u.legacy_id='U1'`);} catch(e){err=e.message}
t('posição só para fila', !!err);
// concorrência: 6 inscrições simultâneas na última vaga (pglite é single-connection, então só confirma sequência)
await db.exec("insert into atividade(legacy_id,titulo,vagas) values ('A4','uma vaga',1)");
const res = []; for (const u of ['U1','U2','U3','U4','U5']) res.push(await insc('A4',u));
t('A4 tem exatamente 1 confirmada', res.filter(x=>x.ok).length===1);
// RLS/grants
const a3=await A("A3"), u5=await U("U5");
await db.exec("set role anon");
err=null; try { await db.query("insert into inscricao(atividade_id,usuario_id,status,codigo_checkin) values (gen_random_uuid(),gen_random_uuid(),'confirmada','Z')"); } catch(e){err=e.message}
t('anon não insere direto', /permission denied/.test(err||''), err);
err=null; try { await db.query("update inscricao set status='cancelada'"); } catch(e){err=e.message}
t('anon não atualiza direto', /permission denied/.test(err||''), err);
err=null; try { await db.query("select public._ocupadas(gen_random_uuid())"); } catch(e){err=e.message}
t('anon não chama função auxiliar', /permission denied/.test(err||''), err);
const sel = await q("select count(*)::int n from inscricao"); t('anon lê inscrições', sel[0].n>0);
r = (await q("select public.inscrever($1,$2) r",[a3,u5]))[0].r; t("anon chama inscrever (já inscrito → RN06)", r && r.rn==="RN06", JSON.stringify(r));
console.log(`\n${ok} ok, ${bad} falhas`);
