/* Participação EaD — alunos que acompanham pela TV Mackenzie no YouTube.
   Cobre: configuração da transmissão, registro, validação, integração com
   presenças/certificados/AC/indicadores, telas e permissões.
   node testes/_ambiente-node.js testes/ead.js   (ou: jsc testes/ead.js) */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/catalogo'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){},toggle:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:_el,body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load(); DB.definirRelogio('2026-08-24T09:00');
var ok=0,fail=0;
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {fail++;print('  ✗ '+n+(x?' → '+x:''));} }
function sec(n){ print('\n== '+n+' =='); }
function como(uid){ App.usuario=DB.usuario(uid); }
var cap=null, modalReal=UI.modal;
function abrir(fn){ cap=null; UI.modal=function(c){cap=c; return _el();}; fn(); UI.modal=modalReal; return cap||{corpo:'',acoes:''}; }
function tela(nome,params,uid){ como(uid); var v=Views[nome](params||{}); return typeof v.html==='function'?v.html():v.html; }
function ead(atv,uid,dados){ return DB.registrarParticipacaoEad(atv,uid,dados||{}); }
var YT='https://www.youtube.com/watch?v=abc123';

/* A10 — painel híbrido da STI, 06/10/2026 19:00–21:00, código IAGEN26.
   Inscritos na sala: U5, U6, U9. Não inscritos usados aqui: U7, U8, U10. */

sec('Transmissão — configuração pela organização');
t('a base traz atividades com registro EaD habilitado', DB.atividadesComTransmissao().length>=3);
t('A10 tem transmissão habilitada', DB.transmissaoAtiva('A10'));
t('atividade sem transmissão não tem registro EaD', !DB.transmissaoAtiva('A5'));
t('aluno não configura transmissão', !DB.salvarTransmissao('A5',{ativa:true,url:YT,codigo:'GIT2026'},'U5').ok);
t('link fora do YouTube é recusado',
  DB.salvarTransmissao('A5',{ativa:true,url:'https://teams.microsoft.com/l/x',codigo:'GIT2026'},'U3').campo==='url');
t('código curto demais é recusado', DB.salvarTransmissao('A5',{ativa:true,url:YT,codigo:'ab'},'U3').campo==='codigo');
t('nada é gravado quando a configuração é recusada', !DB.transmissaoDe('A5'));
var st=DB.salvarTransmissao('A5',{ativa:true,url:'https://youtu.be/abc123',codigo:' git-2026 '},'U3');
t('organizador habilita a transmissão', st.ok && DB.transmissaoAtiva('A5'), st.msg);
t('código é guardado normalizado', DB.transmissaoDe('A5').codigo==='GIT2026', DB.transmissaoDe('A5').codigo);
t('transmissão pode ser desabilitada',
  DB.salvarTransmissao('A5',{ativa:false,url:'https://youtu.be/abc123',codigo:'GIT2026'},'U2').ok && !DB.transmissaoAtiva('A5'));
t('código gerado não usa caracteres ambíguos', /^[A-HJ-NP-Z2-9]{6}$/.test(DB.gerarCodigoTransmissao()));

sec('Registro pelo aluno');
var cedo=ead('A10','U7',{polo:'Polo Campinas',codigo:'IAGEN26'});
t('antes de a transmissão começar é recusado', !cedo.ok && cedo.rn==='RN16', cedo.msg);
DB.definirRelogio('2026-10-06T19:10');
t('atividade sem transmissão habilitada é recusada', ead('A11','U7',{polo:'Polo Campinas',codigo:'X1Y2'}).rn==='EAD01');
t('registro é exclusivo de aluno', ead('A10','U2',{polo:'Polo Campinas',codigo:'IAGEN26'}).rn==='EAD02');
t('sem polo é recusado', ead('A10','U7',{polo:' ',codigo:'IAGEN26'}).campo==='polo');
t('sem código é recusado', ead('A10','U7',{polo:'Polo Campinas',codigo:''}).campo==='codigo');
var errado=ead('A10','U7',{polo:'Polo Campinas',codigo:'ERRADO'});
t('código incorreto é recusado', !errado.ok && errado.codigoInvalido && errado.restantes===2, JSON.stringify(errado));
t('tentativa recusada não gera presença', !DB.presencaDe('A10','U7'));
var r7=ead('A10','U7',{polo:'  Polo   Campinas ',codigo:'iagen-26'});
t('código correto é aceito (ignora caixa e hífen)', r7.ok, r7.msg);
t('registro do aluno entra pendente de validação', r7.pendente && r7.presenca.validada===false);
t('vira presença com método EaD, polo e código conferido',
  r7.presenca.metodo==='ead' && r7.presenca.ead.polo==='Polo Campinas' && r7.presenca.ead.codigoConferido===true);
t('não exige inscrição na atividade', r7.presenca.inscricaoId===null && !DB.inscricaoAtiva('A10','U7'));
t('acerto zera as tentativas', DB.tentativasRestantesEad('A10','U7')===DB.MAX_TENTATIVAS_EAD);
var dup=ead('A10','U7',{polo:'Polo Campinas',codigo:'IAGEN26'});
t('segundo registro do mesmo aluno é recusado', !dup.ok && dup.rn==='RN08' && dup.duplicado);
var r5=ead('A10','U5',{polo:'Polo Alphaville',codigo:'IAGEN26'});
t('aluno com inscrição tem a participação vinculada a ela', r5.ok && r5.presenca.inscricaoId===DB.inscricaoAtiva('A10','U5').id);
t('presença na sala é aceita normalmente', DB.checkin('A10',DB.usuario('U6').cracha,'nfc','U3',{origem:'operador'}).ok);
var misto=ead('A10','U6',{polo:'Polo Campinas',codigo:'IAGEN26'});
t('quem tem presença na sala não registra também pela transmissão', misto.rn==='RN08' && misto.msg.indexOf('sala')>0, misto.msg);
t('quem registrou EaD não faz check-in na sala', DB.checkin('A10',DB.usuario('U5').cracha,'nfc','U3',{origem:'operador'}).rn==='RN08');

sec('Limite de tentativas e lançamento pela organização');
ead('A10','U8',{polo:'Polo Campinas',codigo:'AAAA'}); ead('A10','U8',{polo:'Polo Campinas',codigo:'BBBB'});
var terc=ead('A10','U8',{polo:'Polo Campinas',codigo:'CCCC'});
t('três códigos errados bloqueiam o registro', terc.bloqueado && DB.tentativasRestantesEad('A10','U8')===0);
t('bloqueado não registra nem com o código certo', ead('A10','U8',{polo:'Polo Campinas',codigo:'IAGEN26'}).bloqueado===true);
t('aluno não lança participação em nome da organização',
  ead('A10','U8',{origem:'operador',operadorId:'U5',polo:'Polo Campinas'}).rn==='EAD02');
var op=ead('A10','U8',{origem:'operador',operadorId:'U3',polo:'Polo Campinas'});
t('organização lança sem código e já validada', op.ok && op.presenca.validada && op.presenca.validadaPor==='U3' && !op.presenca.ead.codigoConferido, op.msg);
t('aluno é avisado do lançamento', DB.avisosDoUsuario('U8').some(a=>a.titulo==='Participação EaD registrada'));
DB.definirRelogio('2026-10-06T21:45');
t('depois do horário da transmissão é recusado', ead('A10','U10',{polo:'Polo Campinas',codigo:'IAGEN26'}).rn==='RN16');
t('organização sem a exceção marcada também é recusada', ead('A10','U10',{origem:'operador',operadorId:'U3',polo:'Polo Campinas'}).rn==='RN16');
var exc=ead('A10','U10',{origem:'operador',operadorId:'U3',polo:'Polo Campinas',ignorarJanela:true});
t('organização lança fora do horário como exceção', exc.ok && exc.presenca.foraDaJanela===true);

sec('Validação pela organização');
var res=DB.resumoEad('A10');
t('resumo conta registros, pendentes e validados', res.total===4 && res.pendentes===2 && res.validadas===2, JSON.stringify(res));
t('resumo agrupa por polo', res.polos['Polo Campinas']===3 && res.polos['Polo Alphaville']===1, JSON.stringify(res.polos));
t('registros do aluno entram na fila de validação de presenças', DB.presencasPendentes('A10').filter(p=>p.metodo==='ead').length===2);
t('recusa exige motivo', DB.recusarParticipacaoEad(r5.presenca.id,'U3','  ').campo==='motivo');
t('aluno não recusa registro', !DB.recusarParticipacaoEad(r5.presenca.id,'U7','Motivo qualquer').ok);
t('só registro EaD pode ser recusado por aqui', !DB.recusarParticipacaoEad(DB.presencaDe('A10','U6').id,'U3','Motivo qualquer').ok);
var rec=DB.recusarParticipacaoEad(r5.presenca.id,'U3','Nome não consta na lista do chat da transmissão.');
t('recusa retira a presença', rec.ok && !DB.presencaDe('A10','U5'), rec.msg);
t('recusa fica registrada com o motivo', (DB.ultimaRecusaEad('A10','U5')||{}).motivo.indexOf('chat')>0 && DB.resumoEad('A10').recusadas===1);
t('aluno é avisado do motivo da recusa',
  DB.avisosDoUsuario('U5').some(a=>a.titulo==='Participação EaD não validada' && a.texto.indexOf('chat')>0));
t('validação em lote alcança só os registros EaD pendentes', DB.validarParticipacoesEad('A10','U3')===1 && DB.presencaDe('A10','U7').validada);
t('aluno é avisado da validação', DB.avisosDoUsuario('U7').some(a=>a.titulo==='Presença validada'));

sec('Integração com o sistema de eventos');
t('participação EaD entra no extrato de AC',
  DB.registrosAC('U7').some(l=>l.origem==='participacao' && l.atividade===DB.atividade('A10').titulo && Number(l.horas)===2));
var ind=DB.indicadores('E2');
t('indicadores contam os presentes pela transmissão', ind.presentesEad===3 && ind.presentes===4, ind.presentesEad+'/'+ind.presentes);
t('comparecimento dos inscritos não passa de 100%', ind.comparecimento<=100, ind.comparecimento);
var em=DB.emitirCertificados('A10');
t('certificado sai para participação EaD sem inscrição', em.emitidosEad===3 && !!DB.certificadoDe('A10','U7'), JSON.stringify(em));
t('quem esteve na sala continua recebendo', !!DB.certificadoDe('A10','U6') && em.emitidos===4);
t('inscrito sem presença (e o recusado) não recebe', !DB.certificadoDe('A10','U9') && !DB.certificadoDe('A10','U5') && em.semPresenca===2);
t('reprocessar não duplica certificado', DB.emitirCertificados('A10').emitidos===0);
t('certificado EaD é verificável pelo código', DB.verificarCertificado(DB.certificadoDe('A10','U7').codigo).valido);
t('participação com certificado não pode mais ser recusada', !DB.recusarParticipacaoEad(r7.presenca.id,'U3','Motivo qualquer').ok);
/* A9 — abertura da STI, 05/10/2026 19:00–20:30, código STI2026 */
DB.definirRelogio('2026-10-05T19:10');
var p8=ead('A9','U8',{polo:'Polo Campinas',codigo:'STI2026'});
var em9=DB.emitirCertificados('A9');
t('participação EaD ainda não validada não gera certificado', p8.ok && em9.pendentesValidacao>=1 && !DB.certificadoDe('A9','U8'), JSON.stringify(em9));
var p5=ead('A9','U5',{polo:'Polo Alphaville',codigo:'STI2026'});
t('inscrição com participação EaD registrada não pode ser cancelada', p5.ok && !DB.cancelar(DB.inscricaoAtiva('A9','U5').id,'participante').ok);
t('recusado pode registrar de novo em outra transmissão', p5.presenca.metodo==='ead');
DB.cancelarAtividade('A4','Teste');
DB.definirRelogio('2026-08-26T19:10');
t('atividade cancelada não aceita registro EaD', !ead('A4','U7',{polo:'Polo Campinas',codigo:'CIBER26'}).ok);
DB.definirRelogio('2026-10-05T19:10');

sec('Telas');
var pgAberta=tela('atividade',{id:'A9'},'U7');
t('aluno vê o link da transmissão e o botão de registro',
  pgAberta.indexOf('Transmissão ao vivo')>0 && pgAberta.indexOf('youtube.com')>0 && pgAberta.indexOf('data-ead-registrar="A9"')>0);
t('aluno com registro pendente vê "aguardando validação"', tela('atividade',{id:'A9'},'U8').indexOf('aguardando validação')>0);
t('aluno validado vê a participação validada', tela('atividade',{id:'A10'},'U7').indexOf('Participação EaD <b>validada</b>')>0);
t('aluno recusado vê o motivo', tela('atividade',{id:'A10'},'U5').indexOf('não foi validado')>0);
t('antes da transmissão o registro aparece como "abre em"', tela('atividade',{id:'A10'},'U9').indexOf('O registro abre em')>0);
t('atividade sem transmissão não mostra o cartão EaD', tela('atividade',{id:'A11'},'U7').indexOf('Transmissão ao vivo')<0);
t('perfil administrativo vê o resumo e o atalho da gestão', tela('atividade',{id:'A10'},'U3').indexOf('#/admin/ead/A10')>0);
como('U7');
var dlg=abrir(function(){ abrirRegistroEad('A9'); });
t('diálogo de registro pede polo e código', dlg.corpo.indexOf('Polo EaD')>0 && dlg.corpo.indexOf('Código exibido na transmissão')>0);
t('diálogo sugere o último polo usado', dlg.corpo.indexOf('value="Polo Campinas"')>0);
App.aba='inscricoes';
t('"Minhas inscrições" lista as participações EaD', tela('minhas',{},'U7').indexOf('Participações EaD')>0);
t('quem nunca registrou EaD não vê a lista', tela('minhas',{},'U9').indexOf('Participações EaD')<0);
App.aba=null;
var adm=tela('admin_ead',{id:'A10'},'U3');
t('gestão mostra registros, polos e o código da transmissão',
  adm.indexOf('Registros pela transmissão')>0 && adm.indexOf('Polo Campinas')>0 && adm.indexOf('IAGEN26')>0);
t('gestão lista os registros recusados com o motivo', adm.indexOf('Registros recusados')>0 && adm.indexOf('lista do chat')>0);
t('registro com certificado não oferece recusa', adm.indexOf('data-ead-recusar')<0 && adm.indexOf('certificado emitido')>0);
var adm9=tela('admin_ead',{id:'A9'},'U3');
t('registro pendente oferece validar e recusar', adm9.indexOf('data-ead-validar')>0 && adm9.indexOf('data-ead-recusar')>0 && adm9.indexOf('eadValidarTodas')>0);
var semTr=tela('admin_ead',{id:'A11'},'U3');
t('atividade sem transmissão mostra o formulário para habilitar', semTr.indexOf('eadSalvar')>0 && semTr.indexOf('eadLancar')<0);
t('gestão abre numa atividade com transmissão por padrão', (App.eadAtv=null, tela('admin_ead',{},'U3').indexOf('habilitado')>0));
t('certificado cita a participação pela transmissão',
  tela('certificado',{id:DB.certificadoDe('A10','U7').id},'U7').indexOf('participação EaD')>0);
t('certificado de quem esteve na sala não muda',
  tela('certificado',{id:DB.certificadoDe('A10','U6').id},'U6').indexOf('participação EaD')<0);
t('painel gerencial destaca os presentes pela transmissão', tela('admin_dashboard',{},'U2').indexOf('pela transmissão (EaD)')>0);
App.checkinAtv='A9';
t('lista geral de presenças inclui os registros EaD', tela('admin_checkin',{},'U3').indexOf('EAD')>0);
[['atividade',{id:'A9'},'U7'],['minhas',{},'U7'],['admin_ead',{id:'A10'},'U3'],['admin_ead',{id:'A9'},'U2']].forEach(function(c){
  var h=tela(c[0],c[1],c[2]);
  t('tela '+c[0]+' ['+c[2]+'] sem "undefined" nem "NaN"', h.indexOf('undefined')<0 && h.indexOf('NaN')<0);
});

sec('Permissões');
como('U5');
t('aluno não gerencia participação EaD', !App.pode('ead') && App.rotasPermitidas().indexOf('admin_ead')<0);
t('menu do aluno não traz a gestão EaD', JSON.stringify(App.menu()).indexOf('#/admin/ead')<0);
como('U3');
t('organizador gerencia participação EaD', App.pode('ead') && App.rotasPermitidas().indexOf('admin_ead')>=0);
t('menu do organizador traz "Participação EaD"', JSON.stringify(App.menu()).indexOf('#/admin/ead')>0);
como('U2');
t('administrador gerencia participação EaD', App.pode('ead') && JSON.stringify(App.menu()).indexOf('#/admin/ead')>0);
location.hash='#/admin/ead/A10';
t('rota #/admin/ead/A10 resolve para a gestão da atividade', App.rota().nome==='admin_ead' && App.rota().params.id==='A10');

sec('Bases antigas (sem as chaves do EaD)');
delete DB.state().transmissoes; delete DB.state().recusasEad; delete DB.state().tentativasEad;
t('transmissões são recriadas sob demanda', DB.transmissaoAtiva('A10'));
t('consultas não quebram sem recusas nem tentativas',
  DB.recusasEad('A10').length===0 && DB.tentativasRestantesEad('A10','U9')===DB.MAX_TENTATIVAS_EAD);

print('\n---------------------------------------');
print(ok+' aprovados, '+fail+' falhas');
