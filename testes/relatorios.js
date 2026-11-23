/* Relatórios de eventos (US27): inscrições, presenças, participação e conferência dos dados.
   Cobre: filtros por evento/atividade/tipo/período/busca, totais consolidados, coerência entre
   os relatórios, conferência de inconsistências, exportação CSV, telas e somente-leitura.
   node testes/_ambiente-node.js testes/relatorios.js   (ou: jsc testes/relatorios.js) */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/admin/relatorios'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){},toggle:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:_el,body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load(); DB.definirRelogio('2026-11-30T09:00');
var ok=0,fail=0;
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {fail++;print('  ✗ '+n+(x?' → '+x:''));} }
function sec(n){ print('\n== '+n+' =='); }
function tela(aba,filtro){ App.usuario=DB.usuario('U2'); App.aba=aba; App.relFiltro=filtro||{}; App.relBusca='';
  var v=Views.admin_relatorios(); return v.html(); }
function restaurar(){ DB.reset({}); DB.definirRelogio('2026-11-30T09:00'); }
function soma(lista,campo){ return lista.reduce(function(s,l){return s+l[campo];},0); }

/* Base de demonstração (relógio no pós-evento): E1 (WTT) é o único evento com presenças.
   E1 tem A1, A2, A3 — 27 inscrições confirmadas e 23 presenças, todas validadas. */

sec('Filtros por evento, atividade, tipo e período');
t('sem filtro traz todas as atividades', DB.atividadesFiltradas({}).length===DB.state().atividades.length);
t('filtrar por evento traz só as atividades dele',
  DB.atividadesFiltradas({evento:'E1'}).length===3 && DB.atividadesFiltradas({evento:'E1'}).every(function(a){return a.eventoId==='E1';}));
t('filtrar por atividade traz uma só', DB.atividadesFiltradas({atividade:'A4'}).length===1);
t('evento inexistente não traz nada', DB.atividadesFiltradas({evento:'E999'}).length===0);
t('filtrar por tipo respeita a categoria', DB.atividadesFiltradas({tipo:'workshop'}).every(function(a){return a.categoria==='workshop';}));
t('período sem atividades devolve vazio', DB.atividadesFiltradas({de:'2030-01-01'}).length===0);
t('período limita pelo início da atividade',
  DB.atividadesFiltradas({de:'2026-04-01',ate:'2026-04-30'}).every(function(a){return String(a.inicio).slice(0,7)==='2026-04';}));
t('filtros se combinam (evento + tipo)',
  DB.atividadesFiltradas({evento:'E1',tipo:'workshop'}).every(function(a){return a.eventoId==='E1'&&a.categoria==='workshop';}));
t('atividade de outro evento zera o recorte', DB.atividadesFiltradas({evento:'E2',atividade:'A1'}).length===0);

sec('Relatório de inscrições');
var ri=DB.resumoInscricoes({});
t('uma linha por atividade', ri.linhas.length===DB.state().atividades.length);
t('totais batem com os indicadores do painel', ri.totais.confirmadas===DB.indicadores().inscricoes && ri.totais.espera===DB.indicadores().espera &&
  ri.totais.canceladas===DB.indicadores().cancelamentos, JSON.stringify(ri.totais));
var a5=ri.linhas.find(function(l){return l.atividade.id==='A5';});
t('oficina lotada: 40 de 40 vagas, ocupação 100%', a5.vagas===40 && a5.confirmadas===40 && a5.ocupacao===100);
t('oficina lotada mostra as 2 pessoas da fila', a5.espera===2);
t('atividade sem limite de vagas não tem ocupação', ri.linhas.find(function(l){return l.atividade.id==='A6';}).ocupacao===null);
t('cancelamento aparece na atividade certa', ri.linhas.find(function(l){return l.atividade.id==='A12';}).canceladas===1);
t('recorte por evento soma só as atividades dele', DB.resumoInscricoes({evento:'E1'}).totais.confirmadas===27);
var li=DB.listaInscritos({evento:'E1'});
t('lista nominal tem uma linha por inscrição', li.length===27);
t('lista nominal traz nome e RA', li.every(function(l){return l.nome && l.nome!=='—';}) && li.some(function(l){return l.ra;}));
t('filtrar por situação na lista', DB.listaInscritos({status:'espera'}).length===2 && DB.listaInscritos({status:'cancelada'}).length===1);
t('lista soma o mesmo que o resumo (sem canceladas/fila)',
  DB.listaInscritos({}).filter(function(l){return l.inscricao.status==='confirmada'||l.inscricao.status==='concluida';}).length===ri.totais.confirmadas);
t('busca por nome ignora acento e caixa', DB.listaInscritos({busca:'ISADORA castelo'}).length>0 && DB.listaInscritos({busca:'isadora'}).every(function(l){return l.nome==='Isadora Castelo';}));
t('busca por RA', DB.listaInscritos({busca:'32210455'}).length>0 && DB.listaInscritos({busca:'32210455'}).every(function(l){return l.ra==='32210455';}));
t('busca sem resultado devolve lista vazia', DB.listaInscritos({busca:'zzzz-ninguem'}).length===0);

sec('Relatório de presenças');
var rp=DB.resumoPresencas({});
t('total de presenças bate com o estado', rp.total===DB.state().presencas.length);
t('validadas + a validar = total', rp.validadas+rp.aValidar===rp.total);
t('soma por método = total', Object.keys(rp.metodos).reduce(function(s,m){return s+rp.metodos[m];},0)===rp.total);
t('recorte por evento: só E1 tem presenças', DB.listaPresencas({evento:'E1'}).length===23 && DB.listaPresencas({evento:'E2'}).length===0);
t('lista traz nome e RA do aluno', DB.listaPresencas({evento:'E1'}).every(function(l){return l.nome!=='—';}));
t('filtro por método', DB.listaPresencas({metodo:'nfc'}).every(function(l){return l.presenca.metodo==='nfc';}) &&
  DB.listaPresencas({metodo:'nfc'}).length+DB.listaPresencas({metodo:'qr'}).length===rp.total);
t('filtro por situação: a base não tem pendentes', DB.listaPresencas({validacao:'a-validar'}).length===0 && DB.listaPresencas({validacao:'validada'}).length===rp.total);
t('presenças vêm da mais recente para a mais antiga',
  DB.listaPresencas({}).every(function(l,k,v){return k===0||v[k-1].presenca.horario>=l.presenca.horario;}));

sec('Participação — inscritos × presentes');
var pa=DB.participacaoPorAtividade({evento:'E1'});
var pa1=pa.find(function(l){return l.atividade.id==='A1';});
t('A1: 11 inscritos, 10 presentes, 1 falta, 91%', pa1.inscritos===11 && pa1.presentes===10 && pa1.faltas===1 && pa1.comparecimento===91, JSON.stringify([pa1.inscritos,pa1.presentes,pa1.faltas,pa1.comparecimento]));
t('A1: certificados emitidos batem com os presentes', pa1.certificados===10);
t('atividade sem inscritos não tem percentual', DB.participacaoPorAtividade({atividade:'A13'})[0].comparecimento===null);
t('comparecimento fica sempre entre 0 e 100', DB.participacaoPorAtividade({}).every(function(l){return l.comparecimento===null||(l.comparecimento>=0&&l.comparecimento<=100);}));
t('inscritos presentes nunca passam dos inscritos', DB.participacaoPorAtividade({}).every(function(l){return l.inscritosPresentes<=l.inscritos;}));
var pe=DB.participacaoPorEvento({});
t('um grupo por evento com atividade no recorte', pe.length===5);
t('soma por evento = soma por atividade (inscritos e presenças)',
  soma(pe,'inscritos')===soma(DB.participacaoPorAtividade({}),'inscritos') && soma(pe,'presentes')===soma(DB.participacaoPorAtividade({}),'presentes'));
var e1=pe.find(function(e){return e.evento.id==='E1';});
t('E1: 3 atividades, 27 inscritos, 23 presenças, 11 pessoas diferentes',
  e1.atividades===3 && e1.inscritos===27 && e1.presentes===23 && e1.participantesUnicos===11, JSON.stringify(e1));
t('E1: comparecimento de 85%', e1.comparecimento===85);
var c1=DB.consolidado({evento:'E1'});
t('consolidado do evento confere com a participação', c1.presencas===e1.presentes && c1.comparecimento===e1.comparecimento && c1.certificados===e1.certificados);
t('consolidado geral confere com o painel gerencial', DB.consolidado({}).presencas===DB.indicadores().presentes &&
  DB.consolidado({}).confirmadas===DB.indicadores().inscricoes && DB.consolidado({}).certificados===DB.indicadores().certificados);
DB.definirRelogio('2026-08-24T09:00');
t('antes do evento as faltas não contam (ainda não aconteceu)', DB.participacaoPorAtividade({atividade:'A5'})[0].faltas===null);
DB.definirRelogio('2026-11-30T09:00');
t('depois do evento as faltas passam a contar', DB.participacaoPorAtividade({atividade:'A5'})[0].faltas===40);

sec('Casos especiais: avulso, EaD e presença a validar');
var atv='A4', ins0=DB.state().inscricoes.find(function(i){return i.atividadeId===atv&&i.status==='confirmada';});
DB.state().presencas.push({id:'p-av',atividadeId:atv,usuarioId:null,inscricaoId:null,metodo:'avulso',avulso:{nome:'Zélia Convidada',ra:'RA-9001',email:''},horario:'2026-09-08T19:00',validada:true});
DB.state().presencas.push({id:'p-ead',atividadeId:atv,usuarioId:'U7',inscricaoId:null,metodo:'ead',horario:'2026-09-08T19:10',validada:false});
DB.state().presencas.push({id:'p-pend',atividadeId:atv,usuarioId:ins0.usuarioId,inscricaoId:ins0.id,metodo:'qr',horario:'2026-09-08T19:05',validada:false,foraDaJanela:true});
var pa4=DB.participacaoPorAtividade({atividade:atv})[0];
t('presença avulsa e EaD entram no total de presentes', pa4.presentes===3 && pa4.avulsos===1 && pa4.ead===1);
t('só inscritos entram em "inscritos presentes" (o avulso fica de fora)', pa4.inscritosPresentes===2);
t('presença sem validação entra no relatório como a validar', DB.resumoPresencas({atividade:atv}).aValidar===2 && DB.resumoPresencas({atividade:atv}).validadas===1);
t('fora da janela é contada', DB.resumoPresencas({atividade:atv}).foraDaJanela===1);
t('avulso aparece na lista com nome e RA próprios', DB.listaPresencas({atividade:atv}).some(function(l){return l.avulso&&l.nome==='Zélia Convidada'&&l.ra==='RA-9001';}));
t('busca encontra o avulso pelo RA', DB.listaPresencas({busca:'ra-9001'}).length===1);
t('participante único: avulso conta como uma pessoa', DB.participacaoPorEvento({atividade:atv})[0].participantesUnicos===3);
restaurar();

sec('Conferência dos dados');
t('a base de demonstração não tem divergências', DB.conferirDados({}).length===0, JSON.stringify(DB.conferirDados({})));
var u5=DB.state().presencas.find(function(p){return p.atividadeId==='A1';});
DB.state().presencas.push(Object.assign({},u5,{id:'dup'}));
t('detecta presença duplicada', DB.conferirDados({}).some(function(a){return a.tipo==='duplicada'&&a.gravidade==='erro';}));
restaurar();
DB.state().presencas.push({id:'ps',atividadeId:'A4',usuarioId:'U8',inscricaoId:null,metodo:'qr',horario:'2026-09-08T19:00',validada:true});
t('detecta presença sem inscrição ativa (aviso)', DB.conferirDados({}).some(function(a){return a.tipo==='sem-inscricao'&&a.gravidade==='aviso';}));
t('presença EaD sem inscrição é normal e não gera aviso', (DB.state().presencas.pop(), DB.state().presencas.push({id:'pe',atividadeId:'A4',usuarioId:'U8',metodo:'ead',horario:'2026-09-08T19:00',validada:true}),
  !DB.conferirDados({}).some(function(a){return a.tipo==='sem-inscricao';})));
restaurar();
DB.state().presencas.push({id:'pf',atividadeId:'A4',usuarioId:'U404',metodo:'qr',horario:'2026-09-08T19:00',validada:true});
t('detecta presença de usuário que não existe', DB.conferirDados({}).some(function(a){return a.tipo==='sem-usuario';}));
restaurar();
DB.state().atividades.find(function(a){return a.id==='A4';}).vagas=2;
t('detecta mais confirmados que vagas', DB.conferirDados({}).some(function(a){return a.tipo==='vagas'&&a.atividadeId==='A4';}));
t('o recorte por evento limita a conferência', !DB.conferirDados({evento:'E1'}).some(function(a){return a.tipo==='vagas';}));
restaurar();
DB.state().inscricoes.filter(function(i){return i.status==='espera';})[0].posicao=5;
t('detecta fila fora de sequência', DB.conferirDados({}).some(function(a){return a.tipo==='fila';}));
restaurar();
DB.state().certificados.push({id:'c-x',codigo:'CERT-X',atividadeId:'A4',usuarioId:'U5',revogado:false});
t('detecta certificado sem presença validada', DB.conferirDados({}).some(function(a){return a.tipo==='certificado'&&a.gravidade==='erro';}));
t('erros vêm antes dos avisos', (DB.state().presencas.push({id:'ps2',atividadeId:'A4',usuarioId:'U8',metodo:'qr',horario:'2026-09-08T19:00',validada:true}),
  DB.conferirDados({}).map(function(a){return a.gravidade;}).join().indexOf('aviso,erro')<0));
restaurar();

sec('Exportação CSV');
t('texto comum passa como está', DB.celulaSegura('Maria Silva')==='Maria Silva' && DB.celulaSegura(42)==='42');
t('valores vazios viram texto vazio', DB.celulaSegura(null)==='' && DB.celulaSegura(undefined)==='');
['=1+1','+55 11','-2','@SOMA(A1)'].forEach(function(f){ t('neutraliza fórmula "'+f+'"', DB.celulaSegura(f)==="'"+f); });
var csvI=DB.linhasCsvInscricoes({evento:'E1'}), csvP=DB.linhasCsvPresencas({evento:'E1'}), csvT=DB.linhasCsvParticipacao({evento:'E1'});
t('CSV de inscrições: cabeçalho + 27 linhas', csvI.length===28 && csvI[0][0]==='Evento');
t('CSV de presenças: cabeçalho + 23 linhas', csvP.length===24 && csvP[0].indexOf('Situação')>=0);
t('CSV de participação: cabeçalho + 3 linhas', csvT.length===4);
t('todas as linhas têm o mesmo número de colunas',
  [csvI,csvP,csvT].every(function(c){return c.every(function(l){return l.length===c[0].length;});}));
DB.state().presencas.push({id:'p-mal',atividadeId:'A4',usuarioId:null,metodo:'avulso',avulso:{nome:'=HYPERLINK("http://x")',ra:'',email:'a@b.co'},horario:'2026-09-08T19:00',validada:true});
t('nome malicioso sai neutralizado no CSV de presenças',
  DB.linhasCsvPresencas({atividade:'A4'}).some(function(l){return l[3]==="'=HYPERLINK(\"http://x\")";}));
restaurar();

sec('Telas — abas e filtros');
var abas=['inscricoes','presencas','participacao','conferencia'];
abas.forEach(function(a){
  var h=tela(a);
  t('aba '+a+' renderiza sem "undefined" nem "NaN"', h.length>200 && h.indexOf('undefined')<0 && h.indexOf('NaN')<0);
});
t('menu de abas traz as quatro novas e mantém as antigas', (function(){ var h=tela('inscricoes');
  return ['Inscrições','Presenças','Participação','Conferência','Histórico de eventos','Participantes','Registro de operações'].every(function(n){return h.indexOf('>'+n+'<')>0;}); })());
t('filtro por evento está em todas as abas novas', abas.every(function(a){ return tela(a).indexOf('id="hEvento"')>0; }));
t('inscrições: tabela por atividade e lista nominal', (function(){ var h=tela('inscricoes',{evento:'E1'});
  return h.indexOf('Inscrições por atividade')>0 && h.indexOf('Isadora Castelo')>0 && h.indexOf('id="relCsvIns"')>0 && h.indexOf('id="hStatus"')>0; })());
t('presenças: tabela nominal, filtros e CSV', (function(){ var h=tela('presencas',{evento:'E1'});
  return h.indexOf('Presenças registradas')>0 && h.indexOf('id="hValidacao"')>0 && h.indexOf('id="hMetodo"')>0 && h.indexOf('id="relCsvPres"')>0; })());
t('participação: consolidado por evento e por atividade', (function(){ var h=tela('participacao');
  return h.indexOf('Consolidado por evento')>0 && h.indexOf('Participação por atividade')>0 && h.indexOf('id="relCsvPart"')>0; })());
t('cartões de resumo aparecem com o comparecimento do evento', tela('participacao',{evento:'E1'}).indexOf('85%')>0);
t('conferência: base limpa mostra "Tudo confere"', tela('conferencia').indexOf('Tudo confere')>0);
DB.state().presencas.push(Object.assign({},DB.state().presencas.find(function(p){return p.atividadeId==='A1';}),{id:'dup2'}));
t('conferência: divergência aparece com link para a atividade', (function(){ var h=tela('conferencia');
  return h.indexOf('Presença duplicada')>0 && h.indexOf('#/admin/inscricoes/A1')>0 && h.indexOf('Tudo confere')<0; })());
restaurar();
t('período sem atividades mostra mensagem clara', ['inscricoes','participacao'].every(function(a){ return tela(a,{de:'2030-01-01'}).indexOf('Nenhuma atividade no período')>0; }) &&
  tela('presencas',{de:'2030-01-01'}).indexOf('Nenhuma presença encontrada')>0);
t('busca sem resultado mostra mensagem clara', tela('inscricoes',{busca:'zzzz'}).indexOf('Nenhuma inscrição encontrada')>0 && tela('presencas',{busca:'zzzz'}).indexOf('Nenhuma presença encontrada')>0);
t('atividade de outro evento é descartada do filtro', (function(){ var h=tela('inscricoes',{evento:'E2',atividade:'A1'});
  return h.indexOf(DB.atividade('A1').titulo)<0 && h.indexOf('Nenhuma atividade no período')<0; })());
DB.state().presencas.push({id:'p-xss',atividadeId:'A4',usuarioId:null,metodo:'avulso',avulso:{nome:'<script>alert(1)</script>',ra:'',email:'x@y.co'},horario:'2026-09-08T19:00',validada:true});
t('nome com HTML é escapado na tela', tela('presencas').indexOf('<script>alert(1)')<0 && tela('presencas').indexOf('&lt;script&gt;')>0);
restaurar();
t('montar() liga os controles sem erro', (function(){ try{ tela('presencas'); RelatoriosEventos.montar(document); return true; }catch(e){ return false; } })());

sec('Somente leitura e permissão');
var antes=JSON.stringify(DB.state());
['atividadesFiltradas','resumoInscricoes','listaInscritos','listaPresencas','resumoPresencas','participacaoPorAtividade',
 'participacaoPorEvento','consolidado','conferirDados','linhasCsvInscricoes','linhasCsvPresencas','linhasCsvParticipacao']
  .forEach(function(fn){ DB[fn]({evento:'E1'}); DB[fn]({}); });
abas.forEach(function(a){ tela(a,{evento:'E1'}); });
t('gerar relatórios não altera nenhum dado', JSON.stringify(DB.state())===antes);
t('relatórios continuam restritos ao Administrador/Gestor', App.PODE.relatorios.join()==='professor');
App.usuario=DB.usuario('U3'); t('organizador não tem a rota', App.rotasPermitidas().indexOf('admin_relatorios')<0);
App.usuario=DB.usuario('U5'); t('aluno não tem a rota', App.rotasPermitidas().indexOf('admin_relatorios')<0);

print('\n---------------------------------------\n'+ok+' aprovados, '+fail+' falhas');
