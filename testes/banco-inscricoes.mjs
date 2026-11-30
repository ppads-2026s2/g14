/* Testa as funções de inscrição do banco (supabase/migrations/20261025_inscricoes.sql
   + 20261026_inscricoes_permissoes_conflito.sql)
   num Postgres em memória (PGlite). Não faz parte de `npm test` porque exige a dependência:
     npm i --no-save @electric-sql/pglite && node testes/banco-inscricoes.mjs
   Limite: o PGlite tem uma única conexão, então a disputa simultânea real pela última vaga
   não é exercitada — ela é garantida pelo FOR UPDATE na atividade + índice único parcial. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated;
create table usuario (id uuid primary key default gen_random_uuid(), legacy_id text, nome text, perfil text default 'aluno');
create table atividade (id uuid primary key default gen_random_uuid(), legacy_id text, titulo text, data_inicio timestamptz, data_fim timestamptz not null default now()+interval '1 day',
  vagas int, fila_habilitada boolean default false, permite_cancelamento boolean default true, status text default 'aberta');
insert into usuario(legacy_id,nome) select 'U'||g, 'u'||g from generate_series(1,5) g;
insert into usuario(legacy_id,nome,perfil) values ('P1','prof','professor'), ('X1','sem perfil',null);
insert into atividade(legacy_id,titulo,vagas,fila_habilitada) values ('A1','dois vagas fila',2,true),('A2','sem fila',1,false),('A3','ilimitada',null,false);
`);
const MIGRACOES = ['supabase/migrations/20261025_inscricoes.sql', 'supabase/migrations/20261026_inscricoes_permissoes_conflito.sql'];
for (const m of MIGRACOES) await db.exec(fs.readFileSync(m,'utf8').replace(/^notify .*$/m, ''));
// roda de novo: idempotente?
for (const m of MIGRACOES) await db.exec(fs.readFileSync(m,'utf8').replace(/^notify .*$/m, ''));
const q = async (s, p) => (await db.query(s, p)).rows;
const A = k => q("select id from atividade where legacy_id=$1",[k]).then(r=>r[0].id);
const U = k => q("select id from usuario where legacy_id=$1",[k]).then(r=>r[0].id);
const insc = async (a,u,ator=u)=> (await q("select public.inscrever($1,$2,now(),$3) r",[await A(a),await U(u),await U(ator)]))[0].r;
const cancelar = async (i,origem,ator)=> (await q("select public.cancelar_inscricao($1,$2,$3) r",[i,origem,await U(ator)]))[0].r;
const promover = async (i,ator)=> (await q("select public.promover_inscricao($1,$2) r",[i,await U(ator)]))[0].r;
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
r = await cancelar(i1,'participante','U1');
t('cancelamento promove 1º da fila', r.ok && r.promovido_usuario_id===await U('U3'), JSON.stringify(r));
let fila = await q("select u.legacy_id, i.posicao from inscricao i join usuario u on u.id=i.usuario_id where atividade_id=$1 and status='espera'",[await A('A1')]);
t('U4 agora é 1º', fila.length===1 && fila[0].legacy_id==='U4' && fila[0].posicao===1, JSON.stringify(fila));
r = await cancelar(i1,'participante','U1'); t('cancelar de novo recusado', !r.ok);
// quem cancelou pode voltar (entra na fila pois lotada)
r = await insc('A1','U1'); t('reinscrição após cancelar → fila pos 2', r.ok && r.tipo==='espera' && r.posicao===2, JSON.stringify(r));
// cancelar quem está na fila não promove ninguém e reordena
const i4 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2 and status='espera'",[await U('U4'),await A('A1')]))[0].id;
r = await cancelar(i4,'participante','U4');
fila = await q("select u.legacy_id, i.posicao from inscricao i join usuario u on u.id=i.usuario_id where atividade_id=$1 and status='espera'",[await A('A1')]);
t('cancelar da fila reordena sem promover', r.ok && !r.promovido_id && fila.length===1 && fila[0].legacy_id==='U1' && fila[0].posicao===1, JSON.stringify([r,fila]));
// promoção manual sem vaga
const iU1 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2 and status='espera'",[await U('U1'),await A('A1')]))[0].id;
r = await promover(iU1,'P1'); t('promover manual sem vaga recusa', !r.ok && r.rn!=='PERM', JSON.stringify(r));
r = await promover(iU1,'U1'); t('aluno não promove (nem a si mesmo)', !r.ok && r.rn==='PERM', JSON.stringify(r));
// permite_cancelamento
await db.exec("update atividade set permite_cancelamento=false where legacy_id='A2'");
const iA2 = (await q("select id from inscricao where atividade_id=$1",[await A('A2')]))[0].id;
r = await cancelar(iA2,'participante','U1'); t('participante não cancela se proibido', !r.ok);
r = await cancelar(iA2,'admin','U1'); t('aluno passando origem admin continua proibido', !r.ok && /não permite/.test(r.msg), JSON.stringify(r));
r = await cancelar(iA2,'admin','U2'); t('aluno não cancela inscrição alheia', !r.ok && r.rn==='PERM', JSON.stringify(r));
r = await cancelar(iA2,'admin','P1'); t('admin cancela mesmo assim', r.ok);
// atividade encerrada
await db.exec("update atividade set status='encerrada' where legacy_id='A2'");
r = await insc('A2','U5'); t('encerrada recusa', !r.ok && /encerrada/.test(r.msg), r.msg);
await db.exec("update atividade set status='aberta', data_fim=now()-interval '1 hour' where legacy_id='A2'");
r = await insc('A2','U5'); t('fim no passado recusa', !r.ok);
r = (await q("select public.inscrever($1,$2, now()-interval '2 hours', $2) r",[await A('A2'),await U('U5')]))[0].r; t('p_agora simulado aceita', r.ok);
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
r = (await q("select public.inscrever($1,$2,now(),$2) r",[a3,u5]))[0].r; t("anon chama inscrever (já inscrito → RN06)", r && r.rn==="RN06", JSON.stringify(r));
err=null; try { await db.query("select public._autorizar_inscricao('x',null,null)"); } catch(e){err=e.message}
t('anon não chama _autorizar_inscricao', /permission denied/.test(err||''), err);
await db.exec("reset role");

// ---------- permissão por perfil ----------
r = await insc('A3','U1','U2'); t('aluno não inscreve outra pessoa', !r.ok && r.rn==='PERM', JSON.stringify(r));
r = await insc('A3','X1'); t('usuário sem perfil não inscreve', !r.ok && r.rn==='PERM');
r = (await q("select public.inscrever($1,$2) r",[a3,u5]))[0].r; t('sem p_ator a operação é recusada', !r.ok && r.rn==='PERM');
r = await insc('A4','U5','P1'); t('professor inscreve outra pessoa (lotada → recusa por RN03, não PERM)', !r.ok && r.rn!=='PERM', JSON.stringify(r));
const iRec = (await q("select id from inscricao where status='confirmada' limit 1"))[0].id;
r = (await q("select public.reconfirmar_inscricao($1,$2) r",[iRec, await U('X1')]))[0].r; t('sem perfil não reconfirma', !r.ok);
err=null; try { await q("select public.marcar_reconfirmacao($1,$2)",[[iRec], await U('U1')]); } catch(e){err=e.message}
t('aluno não marca reconfirmação', /organização/.test(err||''), err);
r = (await q("select public.marcar_reconfirmacao($1,$2) n",[[iRec], await U('P1')]))[0].n; t('equipe marca reconfirmação', r===1);

// ---------- conflito de horário ----------
await db.exec(`insert into atividade(legacy_id,titulo,data_inicio,data_fim,vagas,fila_habilitada) values
  ('H1','Manhã',      now()+interval '2 days', now()+interval '2 days 2 hours', null,false),
  ('H2','Sobreposta', now()+interval '2 days 1 hour', now()+interval '2 days 3 hours', 1,true),
  ('H3','Encostada',  now()+interval '2 days 2 hours', now()+interval '2 days 4 hours', null,false)`);
r = await insc('H1','U1'); t('H1 confirma', r.ok);
r = await insc('H2','U1'); t('sobreposta é recusada por conflito', !r.ok && r.rn==='HORARIO' && /Manhã/.test(r.msg), JSON.stringify(r));
r = await insc('H3','U1'); t('atividade que só encosta no horário passa', r.ok, JSON.stringify(r));
r = await insc('H2','U2'); t('outro aluno ocupa a vaga da H2', r.ok && r.tipo==='confirmada');
r = await insc('H1','U3'); r = await insc('H2','U3'); t('fila também respeita o conflito', !r.ok && r.rn==='HORARIO');
const iH1 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2",[await U('U1'),await A('H1')]))[0].id;
await cancelar(iH1,'participante','U1');
r = await insc('H2','U1'); t('H3 também sobrepõe a H2', !r.ok && /Encostada/.test(r.msg), JSON.stringify(r));
const iH3 = (await q("select id from inscricao where usuario_id=$1 and atividade_id=$2",[await U('U1'),await A('H3')]))[0].id;
await cancelar(iH3,'participante','U1');
r = await insc('H2','U1'); t('após cancelar a H1 e a H3, entra na fila da sobreposta', r.ok && r.tipo==='espera', JSON.stringify(r));
await db.exec("update atividade set status='cancelada' where legacy_id='H2'");
r = await insc('H1','U1'); t('inscrição em atividade cancelada não gera conflito', r.ok, JSON.stringify(r));
console.log(`\n${ok} ok, ${bad} falhas`);
