/* Voluntário que valida presença: a equipe liga e desliga, por evento.
   node testes/_ambiente-node.js testes/voluntario-presenca.js */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/catalogo'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){},toggle:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:function(){return _el()},body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load();
var ok=0,err=0;
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {err++;print('  ✗ '+n+(x?' → '+x:''));} }
function sec(n){ print('\n== '+n+' =='); }
var avisosDe=function(u){ return DB.state().avisos.filter(function(a){return a.usuarioId===u;}); };

/* Base de demonstração: U5 é voluntária do E1 (atividades A1..A3); U2 professor; U3 organizador; U6 aluno sem vínculo. */
var atvE1=DB.state().atividades.filter(function(a){return a.eventoId==='E1';}).map(function(a){return a.id;});
var atvFora=DB.state().atividades.find(function(a){return a.eventoId!=='E1';}).id;

sec('Estado inicial');
t('ninguém começa liberado', DB.state().validadoresPresenca.length===0);
t('voluntária ainda não valida presença', !DB.validaPresenca('E1','U5') && !DB.podeValidarPresenca('U5',atvE1[0]));
App.usuario=DB.usuario('U5');
t('aluna voluntária sem liberação não tem a permissão', !App.pode('presencas'));
t('aluna voluntária sem liberação não tem a rota', App.rotasPermitidas().indexOf('admin_checkin')<0);
t('menu continua com 1 grupo', App.menu().length===1);

sec('Quem pode ligar');
var r=DB.definirValidacaoPresenca('E1','U5',true,'U6');
t('aluno não libera', !r.ok && /professor ou organizador/.test(r.msg), r.msg);
r=DB.definirValidacaoPresenca('E1','U5',true,'U5');
t('a própria voluntária não se libera', !r.ok);
r=DB.definirValidacaoPresenca('E1','U5',true,null);
t('sem operador não libera', !r.ok);
r=DB.definirValidacaoPresenca('E1','U6',true,'U2');
t('quem não é voluntário do evento não é liberado', !r.ok && /voluntário registrado/.test(r.msg), r.msg);
r=DB.definirValidacaoPresenca('E4','U5',true,'U2');
t('voluntária de um evento não é liberada em outro', !r.ok, r.msg);
r=DB.definirValidacaoPresenca('E-INEXISTENTE','U5',true,'U2');
t('evento inexistente é recusado', !r.ok && /Evento não encontrado/.test(r.msg), r.msg);
DB.salvarVoluntario({eventoId:'E1',usuarioId:'U3',funcao:'Apoio',horas:2,tipo:'ac'});
r=DB.definirValidacaoPresenca('E1','U3',true,'U2');
t('organizador voluntário não precisa de liberação', !r.ok && /próprio perfil/.test(r.msg), r.msg);
t('nenhuma recusa deixou rastro', DB.state().validadoresPresenca.length===0);

sec('Ligar');
var antes=avisosDe('U5').length;
r=DB.definirValidacaoPresenca('E1','U5',true,'U2');
t('professor libera a voluntária', r.ok && r.mudou && r.ativo, r.msg);
t('liberação fica registrada com quem e quando', (function(){ var v=DB.state().validadoresPresenca[0];
  return v && v.eventoId==='E1' && v.usuarioId==='U5' && v.ativadoPor==='U2' && !!v.ativadoEm; })());
t('voluntária é avisada', avisosDe('U5').length===antes+1 &&
  avisosDe('U5').some(function(a){return a.titulo==='Você pode validar presenças' && a.rota==='#/admin/checkin';}));
t('vale para todas as atividades do evento', atvE1.every(function(a){return DB.podeValidarPresenca('U5',a);}));
t('não vale para atividade de outro evento', !DB.podeValidarPresenca('U5',atvFora));
t('não vale para outro aluno', !DB.podeValidarPresenca('U6',atvE1[0]));
t('lista os eventos em que valida', JSON.stringify(DB.eventosQueValida('U5'))==='["E1"]');
r=DB.definirValidacaoPresenca('E1','U5',true,'U3');
t('ligar de novo não duplica', r.ok && r.mudou===false && DB.state().validadoresPresenca.length===1);

sec('Permissões e telas da voluntária liberada');
App.usuario=DB.usuario('U5');
t('ganha a permissão de presenças', App.pode('presencas'));
t('não ganha nenhuma outra permissão da equipe',
  ['locais','agenda','criarEvento','gerenciarEvento','cancelarEvento','inscricoes','ead','certificados',
   'verificarCertificados','ac','voluntarios','evidencias','painel','relatorios'].every(function(a){return !App.pode(a);}));
var rotas=App.rotasPermitidas();
t('ganha só a rota de presenças', rotas.indexOf('admin_checkin')>=0 &&
  rotas.filter(function(x){return x.indexOf('admin_')===0;}).length===1, rotas.join(','));
t('mantém a área do aluno', rotas.indexOf('minhas')>=0 && rotas.indexOf('catalogo')>=0);
t('menu ganha o grupo "Voluntariado"', App.menu().length===2 && App.menu()[1].g==='Voluntariado' &&
  App.menu()[1].itens[0].r==='#/admin/checkin');
t('menu base do aluno não foi alterado', App.MENU.aluno.length===1);
var tela=Views.admin_checkin();
var corpo=tela.html();
t('tela de presenças abre para a voluntária', corpo.indexOf('Lista de presença')>0);
t('cabeçalho identifica a voluntária', /^Voluntário/.test(tela.crumb));
var opcoes=(corpo.match(/<select id="ckAtv">(.*?)<\/select>/)||['',''])[1].match(/value="[^"]+"/g)||[];
t('só oferece atividades do evento liberado', opcoes.length===atvE1.length &&
  opcoes.every(function(o){return atvE1.indexOf(o.slice(7,-1))>=0;}), opcoes.join(' '));
t('não oferece registrar fora do horário', corpo.indexOf('ckExcecao')<0);
App.checkinAtv=atvFora;
t('atividade de outro evento guardada na sessão é ignorada',
  Views.admin_checkin().html().indexOf('value="'+atvFora+'" selected')<0);
App.checkinAtv=null;
t('card do evento leva à validação', Views.evento({id:'E1'}).html().indexOf('Validar presenças deste evento')>0);
App.usuario=DB.usuario('U6');
t('outro aluno continua sem permissão e sem rota', !App.pode('presencas') && App.rotasPermitidas().indexOf('admin_checkin')<0);

sec('Equipe: botão de ligar e desligar');
App.usuario=DB.usuario('U2');
var insc=Views.admin_inscricoes({id:atvE1[0]}).html();
t('gestão do evento mostra "Retirar" para quem está liberado', insc.indexOf('Retirar validação de presença')>0);
t('gestão do evento mostra "Liberar" para os demais alunos', insc.indexOf('Liberar validação de presença')>0);
t('voluntária liberada aparece marcada', insc.indexOf('valida presença</span>')>0);
t('equipe continua vendo "fora do horário"', Views.admin_checkin().html().indexOf('ckExcecao')>0);
var botoes=(insc.match(/data-valpresvol="[^"]+"/g)||[]).map(function(b){return b.slice(17,-1);});
t('voluntário que não é aluno não recebe botão', botoes.every(function(id){
  var v=DB.state().voluntarios.find(function(x){return x.id===id;}); return DB.usuario(v.usuarioId).perfil==='aluno'; }));
App.aba='voluntarios';
t('aba Voluntários (AC) também traz o botão', Views.admin_ac().html().indexOf('data-valpresvol=')>0);
App.aba=null;

sec('Presença sem inscrição registrada pela voluntária');
DB.setRelogio&&DB.setRelogio(null);
var atvAberta=DB.atividade(atvE1[0]);
var av=DB.registrarParticipanteAvulso(atvAberta.id,{nome:'Visitante Teste',email:'visitante@exemplo.com'},'U5',{ignorarJanela:true});
t('voluntária liberada registra participante avulso', av.ok, av.msg);
av=DB.registrarParticipanteAvulso(atvAberta.id,{nome:'Outro Visitante',email:'outro@exemplo.com'},'U6',{ignorarJanela:true});
t('aluno comum continua sem permissão', !av.ok && /Sem permissão/.test(av.msg), av.msg);
av=DB.registrarParticipanteAvulso(atvFora,{nome:'Fora Do Evento',email:'fora@exemplo.com'},'U5',{ignorarJanela:true});
t('voluntária não registra em atividade de outro evento', !av.ok && /Sem permissão/.test(av.msg), av.msg);

sec('Desligar');
antes=avisosDe('U5').length;
r=DB.definirValidacaoPresenca('E1','U5',false,'U3');
t('organizador retira a liberação', r.ok && r.mudou && r.ativo===false, r.msg);
t('voluntária é avisada da retirada', avisosDe('U5').length===antes+1);
t('deixa de validar na hora', !DB.podeValidarPresenca('U5',atvE1[0]) && DB.eventosQueValida('U5').length===0);
App.usuario=DB.usuario('U5');
t('perde a permissão, a rota e o menu', !App.pode('presencas') &&
  App.rotasPermitidas().indexOf('admin_checkin')<0 && App.menu().length===1);
t('continua voluntária do evento', DB.jaEhVoluntario('E1','U5'));
r=DB.definirValidacaoPresenca('E1','U5',false,'U2');
t('desligar de novo não faz nada', r.ok && r.mudou===false);

sec('Remover o voluntário');
DB.definirValidacaoPresenca('E1','U5',true,'U2');
var vol=DB.voluntarioDe('E1','U5');
DB.removerVoluntario(vol.id);
t('remover o voluntário retira a liberação', !DB.validaPresenca('E1','U5') && DB.state().validadoresPresenca.length===0);

print('\n'+ok+' aprovados, '+err+' falhas');
