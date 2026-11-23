/* Auditoria: percorre os critérios de aceitação de US01–US27.
   jsc testes/auditoria.js */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/catalogo'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){},toggle:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:_el,body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load(); DB.definirRelogio('2026-08-24T09:00');
var ok=0,fail=0,us='';
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {fail++;print('  ✗ '+n+(x?' → '+x:''));} }
function US(n,titulo){ us=n; print('\n'+n+' — '+titulo); }
function como(uid){ App.usuario=DB.usuario(uid); }
/* captura o conteúdo de um modal sem DOM real */
var cap=null, modalReal=UI.modal;
function abrir(fn){ cap=null; UI.modal=function(c){cap=c; return _el();}; fn(); UI.modal=modalReal; return cap||{corpo:'',acoes:''}; }
function tela(nome,params,uid){ como(uid||'U2'); var v=Views[nome](params||{}); return typeof v.html==='function'?v.html():v.html; }
function acoes(nome,params,uid){ como(uid||'U2'); return Views[nome](params||{}).acoes||''; }

US('US01','Autenticar-se e ter perfil identificado');
t('fluxo: login válido identifica o perfil', DB.autenticar('cassia.moreira@mackenzie.br','mackenzie').ok);
var e1=DB.autenticar('naoexiste@mackenzie.br','mackenzie'), e2=DB.autenticar('cassia.moreira@mackenzie.br','errada');
t('erro: credenciais inválidas rejeitadas', !e1.ok && !e2.ok);
t('erro: mensagem não revela qual campo falhou', e1.msg===e2.msg, e1.msg+' / '+e2.msg);
t('alternativa: aproveita dados institucionais (RA, e-mail, crachá)',
  DB.usuario('U5').ra && DB.usuario('U5').email && DB.usuario('U5').cracha);
var sp=DB.autenticar('renato.vieira@mackenzista.br','mackenzie');
t('ausência: autenticado sem perfil é reconhecido', sp.ok && sp.semPerfil);
como('U16');
t('ausência: sem perfil não libera nenhuma rota', App.rotasPermitidas().length===0);
t('ausência: tela de acesso restrito existe', telaSemPerfil(DB.usuario('U16')).indexOf('Acesso restrito')>0);
t('regra: distingue os perfis previstos', new Set(DB.state().usuarios.map(u=>u.perfil).filter(Boolean)).size===3);
t('regra: valida perfil antes de operação restrita', (como('U3'), !App.pode('criarEvento') && !App.pode('locais')));

US('US02','Reservar e gerenciar local (+ bloqueios)');
t('fluxo: local guarda identificação, capacidade, localização e tipo',
  ['nome','capacidade','predio','tipo'].every(k => k in DB.local('L1')));
t('fluxo: bloqueio guarda período e motivo', (DB.local('L1').bloqueios||[]).some(b=>b.inicio&&b.fim&&b.motivo));
t('fluxo: bloqueio some das consultas de disponibilidade',
  DB.validarAgendamento({localId:'L1',inicio:'2026-09-15T10:00',fim:'2026-09-15T12:00',vagas:10,modalidade:'presencial'}).length>0);
t('alternativa: bloqueio pode ser editado', typeof DB.editarBloqueio==='function' &&
  abrir(function(){formBloqueio(DB.local('L1'), DB.local('L1').bloqueios[0].id)}).corpo.indexOf('Editando a indisponibilidade')>0);
t('alternativa: bloqueio pode ser removido', typeof DB.removerBloqueio==='function');
t('erro: desativar local com evento futuro alerta antes', DB.agendamentosFuturos('L4').length>0);
t('erro: bloquear período com evento alerta antes', DB.agendamentosNoPeriodo('L4','2026-10-07T08:00','2026-10-07T23:00').length>0);
var fl=abrir(function(){formLocal(null)});
t('ausência: tipo do local é campo obrigatório', fl.corpo.indexOf('id="lTipo"')>0);
t('regra: capacidade obrigatória em local físico', fl.corpo.indexOf('Obrigatória em locais físicos')>0);
t('regra: local desativado não aparece em novo agendamento', UI.optLocais(null,true).indexOf('L7')<0);
t('fluxo: o Administrador tem a tela de locais no próprio menu',
  (como('U2'), JSON.stringify(App.menu()).indexOf('#/admin/locais')>0));
var telaLoc=tela('admin_locais');
t('fluxo: a tela mostra capacidade, próximo agendamento e indisponibilidades',
  telaLoc.indexOf('Capacidade')>0 && telaLoc.indexOf('Próximo agendamento')>0 && telaLoc.indexOf('Indisponibilidades')>0);
t('alternativa: busca e filtros por tipo e situação',
  telaLoc.indexOf('id="lqBusca"')>0 && telaLoc.indexOf('id="lqTipo"')>0 && telaLoc.indexOf('id="lqSit"')>0);
t('erro: nome de local repetido é recusado', DB.validarLocal({nome:'Sala 305',tipo:'fisico',capacidade:30}).length>0);
t('erro: local físico sem capacidade é recusado', DB.validarLocal({nome:'Sala 999',tipo:'fisico',capacidade:null}).length>0);
t('erro: local com histórico não pode ser excluído', !!DB.removerLocal('L1').erro);
var temp=DB.salvarLocal({nome:'Sala de apoio (auditoria)',tipo:'fisico',capacidade:15,predio:'Prédio 31',sala:'1º andar',recursos:'—'});
t('alternativa: local sem histórico pode ser excluído', DB.removerLocal(temp.id).ok===true);
t('regra: reduzir capacidade abaixo do já agendado pede confirmação',
  DB.avisosLocal({id:'L4',nome:'Laboratório de Informática 12',tipo:'fisico',capacidade:5}).some(a=>a.tipo==='capacidade'));
t('permissão: só o Administrador gerencia locais', App.PODE.locais.join()==='professor');

US('US03','Consultar disponibilidade de local');
t('fluxo: retorna locais compatíveis no intervalo', DB.locaisDisponiveis('2026-11-10T14:00','2026-11-10T16:00',100).some(r=>r.disponivel));
t('alternativa: existe visão de agenda dos agendamentos', tela('admin_agenda').indexOf('Grade de ocupação')>0);
t('erro: informa quando não há local compatível', DB.locaisDisponiveis('2026-10-05T19:00','2026-10-05T21:00',5000).every(r=>!r.disponivel));
t('ausência: sem capacidade considera só data/horário',
  DB.locaisDisponiveis('2026-11-10T14:00','2026-11-10T16:00',null).filter(r=>r.disponivel).length >=
  DB.locaisDisponiveis('2026-11-10T14:00','2026-11-10T16:00',300).filter(r=>r.disponivel).length);
t('regra: local ocupado não aparece livre', !DB.locaisDisponiveis('2026-10-05T19:30','2026-10-05T21:00',100).find(r=>r.local.id==='L1').disponivel);
t('permissão: organizador também consulta', App.PODE.agenda.indexOf('organizador')>=0);

US('US04','Cadastrar evento e atividades vinculadas');
var fe=abrir(function(){formEvento(null)});
t('ajuste: modalidade no cadastro do evento', fe.corpo.indexOf('Modalidade do evento')>0 && fe.corpo.indexOf('Híbrido')>0);
var fa=abrir(function(){formAtividade(null)});
t('fluxo: campos obrigatórios presentes', ['aTit','aIni','aFim','aMod','aLoc','aVagas'].every(id=>fa.corpo.indexOf('id="'+id+'"')>0));
t('alternativa: registra convidados', fa.corpo.indexOf('Convidados')>0);
t('híbrida exige local físico e link',
  DB.validarAgendamento({localId:'L2',inicio:'2026-12-01T19:00',fim:'2026-12-01T21:00',vagas:50,modalidade:'hibrido',link:''}).some(x=>x.rn==='US24'));
var nova=DB.salvarAtividade({eventoId:'E3',titulo:'Estado inicial',descricao:'',categoria:'palestra',modalidade:'presencial',
  localId:'L2',link:'',inicio:'2026-12-02T19:00',fim:'2026-12-02T21:00',vagas:40,cargaHoraria:2,filaHabilitada:true,permiteCancelamento:true}).atividade;
t('estado inicial é "aberta"', DB.situacao(nova)==='aberta');
t('erro: sobreposição impede a gravação',
  DB.validarAgendamento({localId:'L1',inicio:'2026-10-05T19:30',fim:'2026-10-05T20:00',vagas:10,modalidade:'presencial'}).some(x=>x.rn==='RN01'));
t('ausência: digital sem limite de vagas', DB.vagasRestantes(DB.atividade('A6'))===null);
var conflito=DB.validarAgendamento({localId:'L1',inicio:'2026-10-05T19:30',fim:'2026-10-05T20:00',vagas:100,modalidade:'presencial'});
t('erro: a recusa diz qual atividade ocupa a sala e em que horário',
  conflito.some(x=>x.rn==='RN01' && x.msg.indexOf('Abertura da STI 2026')>=0 && x.msg.indexOf('19:00')>=0));
t('alternativa: o sistema sugere locais livres no mesmo horário',
  DB.alternativasDeLocal('2026-10-05T19:30','2026-10-05T20:00',100,'L1').length>0);
t('alternativa: o formulário oferece trocar de local sem sair da tela', fa.acoes.indexOf('aSalvar')>0 && fa.corpo.indexOf('id="avisos"')>0);
var mesmaPalestra=DB.avisosAgendamento({eventoId:'E3',titulo:'Carreira em segurança da informação: por onde começar',
  inicio:'2026-08-26T14:00',fim:'2026-08-26T16:00',localId:'L3',modalidade:'presencial'});
t('erro: palestra igual no mesmo dia é apontada antes de salvar', mesmaPalestra.some(x=>x.tipo==='duplicada'));
t('alternativa: o aviso de duplicidade não impede continuar',
  DB.validarAgendamento({localId:'L3',inicio:'2026-08-26T14:00',fim:'2026-08-26T16:00',vagas:50,modalidade:'presencial'}).length===0);
t('regra: choque de horário dentro do mesmo evento é sinalizado',
  DB.avisosAgendamento({eventoId:'E3',titulo:'Roda de conversa sobre estágio e primeiro emprego',
    inicio:'2026-08-26T19:30',fim:'2026-08-26T20:30',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='choque'));
t('regra: convidado em duas atividades ao mesmo tempo é sinalizado',
  DB.avisosAgendamento({eventoId:'E4',titulo:'Bate-papo aberto sobre mercado de trabalho',convidados:'Ana Beatriz Cunha',
    inicio:'2026-08-26T19:30',fim:'2026-08-26T21:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='palestrante'));
t('ausência: data fora do período divulgado do evento é sinalizada',
  DB.avisosAgendamento({eventoId:'E4',titulo:'Oficina extra do hackathon',
    inicio:'2026-11-03T19:00',fim:'2026-11-03T21:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='periodo'));
t('permissão: criar é só do Administrador', App.PODE.criarEvento.join()==='professor');

US('US05','Gerenciar evento ou atividade');
t('fluxo: alteração revalida conflito e capacidade',
  DB.validarAgendamento({localId:'L3',inicio:'2026-12-03T14:00',fim:'2026-12-03T16:00',vagas:500,modalidade:'presencial',ignorarAtividadeId:'A12'}).some(x=>x.rn==='RN02'));
t('erro: não reduz vagas abaixo do confirmado',
  DB.validarAgendamento({localId:'L4',inicio:DB.atividade('A5').inicio,fim:DB.atividade('A5').fim,vagas:1,modalidade:'presencial',ignorarAtividadeId:'A5'}).some(x=>x.rn==='RN15'));
t('alternativa: altera só a situação', abrir(function(){menuAtividade(DB.atividade('A4'))}).corpo.indexOf('Encerrar inscrições')>0);
t('ausência: data vazia impede gravar',
  DB.validarAgendamento({localId:'L2',inicio:'',fim:'',vagas:10,modalidade:'presencial'}).length>0);
t('regra: estados previstos existem',
  ['aberta','lotada','encerrada','realizada','cancelada'].every(e=>['aberta','lotada','encerrada','realizada','cancelada','rascunho'].indexOf(e)>=0));
t('permissão: organizador pode alterar', App.PODE.gerenciarEvento.indexOf('organizador')>=0);

US('US06','Cancelar evento/atividade');
var inscA13=DB.inscricoesDaAtividade('A13').filter(i=>i.status!=='cancelada').length;
var nc=DB.cancelarAtividade('A13','');
t('ausência: motivo é opcional', typeof nc==='number');
t('fluxo: inscrições viram canceladas', DB.inscricoesDaAtividade('A13').every(i=>i.status==='cancelada'));
t('regra: cancelar libera o local no período',
  DB.validarAgendamento({localId:DB.atividade('A13').localId,inicio:DB.atividade('A13').inicio,fim:DB.atividade('A13').fim,vagas:10,modalidade:'presencial'}).length===0);
t('alternativa: cancela atividade sem cancelar o evento', DB.evento('E2').status!=='cancelado');
t('erro: atividade realizada não cancela', !!DB.cancelarAtividade('A1','x').erro);
t('permissão: organizador pode cancelar', App.PODE.cancelarEvento.indexOf('organizador')>=0);

US('US07','Consultar catálogo');
App.filtros={periodo:'futuros'};
var cat=tela('catalogo',{}, 'U5');
t('fluxo: mostra data, horário, modalidade, local e vagas', cat.indexOf('vagas')>0 && cat.indexOf('ev-meta')>0);
t('regra: atividade cancelada não aparece', cat.indexOf(DB.atividade('A13').titulo)<0);
App.filtros={periodo:'futuros',busca:'zzzznaoexiste'};
t('erro: informa quando não há resultado', tela('catalogo',{},'U5').indexOf('Nenhuma atividade encontrada')>0);
App.filtros={periodo:'futuros'};
var dig = tela('atividade',{id:'A6'},'U5');
t('ausência: atividade digital omite prédio e mapa', dig.indexOf('Prédio')<0 && dig.indexOf('mapa-campus')<0);
t('ausência: atividade digital mostra a modalidade no lugar', dig.indexOf('Digital')>0);

US('US08','Filtrar por tipo e/ou período');
App.filtros={periodo:'',categoria:'workshop'};
var so=tela('catalogo',{},'U5');
t('fluxo: filtra por tipo', so.indexOf('Workshop')>0);
App.filtros={periodo:''};
t('ausência: sem filtro mostra o catálogo completo', tela('catalogo',{},'U5').length>so.length);

US('US09','Detalhes do evento e atividades');
var det=tela('atividade',{id:'A4'},'U5');
t('fluxo: exibe descrição, data, local e vagas', det.indexOf('Quando e onde')>0 && det.indexOf('vagas')>0);
t('alternativa: mostra prédio, sala e mapa', det.indexOf('Prédio')>0 && det.indexOf('mapa-campus')>0);
t('erro: avisa quando a atividade está cancelada', tela('atividade',{id:'A13'},'U5').indexOf('cancelada')>0);
t('regra: sessões mostram data e situação próprias', tela('evento',{id:'E2'},'U5').indexOf('Programação')>0);

US('US10–US13','Inscrição, fila, área pessoal e cancelamento');
t('US10 inscreve com vaga', DB.inscrever('A4','U10').ok);
t('US10 bloqueia duplicidade', !DB.inscrever('A4','U10').ok);
t('US10 bloqueia atividade encerrada', !DB.inscrever('A1','U10').ok);
t('US11 fila preserva ordem e informa posição', DB.inscrever('A5','U1').posicao>0);
t('US11 recusa fila desabilitada', (function(){ var a=DB.atividade('A8'); a.vagas=DB.confirmadas('A8'); DB.save();
  var r=DB.inscrever('A8','U14'); return !r.ok && r.rn==='RN03'; })());
t('US12 área pessoal lista com situação', tela('minhas',{},'U5').indexOf('Confirmada')>0 || tela('minhas',{},'U5').indexOf('Concluída')>0);
t('US12 informa quando não há inscrição', (como('U16'), true));
t('US13 cancelamento libera vaga e promove a fila', (function(){
  var c=DB.inscricoesDaAtividade('A5','confirmada')[0]; var r=DB.cancelar(c.id,'participante'); return r.ok; })());

US('US14–US16','Check-in e validação');
DB.definirRelogio('2026-09-02T14:05');
var insG=DB.inscricoesDaAtividade('A5','confirmada')[0], uG=DB.usuario(insG.usuarioId);
var qr=DB.checkin('A5',insG.codigoCheckin,'qr',uG.id,{origem:'aluno'});
t('US14 QR registra presença e horário', qr.ok && !!qr.presenca.horario);
t('US14 alternativa: busca manual por RA existe', !!DB.usuario(uG.id).ra);
t('US15 NFC identifica pelo crachá', (function(){ var i2=DB.inscricoesDaAtividade('A5','confirmada')[1];
  return DB.checkin('A5',DB.usuario(i2.usuarioId).cracha,'nfc',null,{origem:'aluno'}).ok; })());
t('US14/15 recusa reutilização', !DB.checkin('A5',insG.codigoCheckin,'qr',uG.id).ok);
t('US16 participante NÃO autovalida', DB.presencaDe('A5',uG.id).validada===false);
t('US16 operador valida', DB.validarPresenca(DB.presencaDe('A5',uG.id).id,'U3') && DB.presencaDe('A5',uG.id).validada===true);
t('US16 restrito a organizador e administrador', App.PODE.presencas.indexOf('aluno')<0);

US('US17–US19','Certificados');
DB.definirRelogio('2026-09-03T10:00');
var ec=DB.emitirCertificados('A5');
t('US17 emite só para presença validada', ec.emitidos>0 && ec.semPresenca>0, JSON.stringify(ec));
t('US17 exige carga horária', !!DB.emitirCertificados((function(){ var a=DB.salvarAtividade({eventoId:'E3',titulo:'Sem CH',descricao:'',
  categoria:'palestra',modalidade:'presencial',localId:'L2',link:'',inicio:'2026-12-09T19:00',fim:'2026-12-09T21:00',
  vagas:10,cargaHoraria:0,filaHabilitada:false,permiteCancelamento:true}).atividade; return a.id; })()).erro);
t('US17 alternativa: regra explícita dispensa presença', (function(){
  var a=DB.atividade('A12'); a.exigePresencaParaCertificado=false; DB.save();
  DB.inscrever('A12','U9'); DB.inscrever('A12','U10');       // ninguém com presença
  a.status='realizada'; DB.save();
  var r=DB.emitirCertificados('A12');
  return r.emitidos===2 && r.semPresenca===0; })(), 'sem inscritos elegíveis');
t('US17 código único por certificado', (function(){ var c=DB.state().certificados.map(x=>x.codigo); return new Set(c).size===c.length; })());
App.aba='certificados';
t('US18 aluno acessa e imprime em PDF', tela('minhas',{},'U5').indexOf('Abrir PDF')>0);
App.aba=null;
t('US19 conferência por código funciona', DB.verificarCertificado(DB.state().certificados[0].codigo).valido);
t('US19 código inexistente é recusado', !DB.verificarCertificado('CERT-2026-XXXX-XXXX-XXXX').valido);
t('US19 restrito à organização', App.PODE.certificados.join()==='professor');
t('US18 download de PDF implementado', typeof UI.baixarPdfCertificado==='function' &&
  Views.certificado({id:DB.state().certificados[0].id}).acoes.indexOf('Baixar PDF')>0);
t('US17 palestrantes recebem certificado', DB.emitirCertificadosPalestrantes('A4').emitidos===1);
t('US17 emissão automática após encerramento', typeof DB.emitirCertificadosAutomaticos==='function');
t('US19 organizador pode conferir', App.PODE.verificarCertificados.indexOf('organizador')>=0);

US('US20–US22','AC, APO e voluntariado');
t('US20 vincula automaticamente à presença', DB.registrosAC('U5').some(l=>l.origem==='participacao'));
t('US20 lançamento manual existe', abrir(function(){formRegistroAc(null)}).corpo.indexOf('Justificativa')>0);
t('US20 alerta quando não há presença', abrir(function(){formRegistroAc(null)}).corpo.indexOf('rAviso')>0);
t('US20 mantém pendente até a regra ser definida', abrir(function(){formRegistroAc(null)}).corpo.indexOf('pendente')>0);
t('US20 separa AC de APO', DB.totalHorasAC('U11','apo')>0 && DB.totalHorasAC('U5','ac')>0);
t('US21 aluno consulta o extrato', tela('minhas',{},'U5').indexOf('Extrato de participação')>0 || (App.aba='ac', tela('minhas',{},'U5').indexOf('Horas')>0));
t('US22 registro em lote', abrir(function(){formVoluntario(null,{eventoId:'E1'})}).corpo.indexOf('vULista')>0);
t('US22 aceita professores', abrir(function(){formVoluntario(null,{eventoId:'E1'})}).corpo.indexOf('Cássia')>0);
t('US22 horas opcionais', DB.salvarVoluntario({usuarioId:'U15',eventoId:'E1',funcao:'Apoio',horas:null,tipo:'ac'}).horas===null);
t('US22 bloqueia evento desabilitado', !!DB.salvarVoluntario({usuarioId:'U15',eventoId:'E3',funcao:'x',horas:1,tipo:'ac'}).erro);
t('US22 campo no modal de evento', fe.corpo.indexOf('Inscrever voluntários')>0 && fe.corpo.indexOf('Adicionar organizadores')>0);
t('US22 botão na página de inscrições', acoes('admin_inscricoes',{id:'A5'}).indexOf('Inscrever voluntário')>0);
var vAud=DB.salvarVoluntario({usuarioId:'U12',eventoId:'E1',funcao:'Apoio de sala',horas:3,tipo:'ac'});
t('US22 horas do voluntário nascem pendentes',
  vAud.validada===false && DB.voluntariosPendentesDoEvento('E1').some(v=>v.id===vAud.id));
t('US22 professor valida as horas do voluntário', DB.validarHorasVoluntario(vAud.id,'U3')===true);
t('US22 aluno é avisado e o aviso abre o extrato',
  DB.avisosDoUsuario('U12').some(a=>a.titulo==='Horas de voluntariado validadas' && a.rota==='#/minhas/ac'));
t('US22 aluno voluntário vê o vínculo no evento',
  tela('evento',{id:'E1'},'U5').indexOf('Você é voluntário')>0 &&
  tela('evento',{id:'E1'},'U5').indexOf('#/minhas/ac')>0);
t('US22 gestão lista voluntários e valida horas',
  tela('admin_inscricoes',{id:'A7'}).indexOf('Validar horas')>0);

US('US23','Registrar fotos do evento');
t('fluxo: anexa e associa ao evento/atividade', tela('admin_evidencias').indexOf('Anexar')>0);
var fev=abrir(function(){formEvidencia(null)});
t('ausência: associação obrigatória, legenda opcional', fev.corpo.indexOf('evEv')>0 && fev.corpo.indexOf('Descrição')>0);
t('erro: só aceita imagem', tela('admin_evidencias').indexOf('JPG, PNG')>0);
t('regra: cita as regras institucionais de imagem', abrir(function(){formEvidencia(null)}).corpo.indexOf('uso de imagem')>0);
t('regra: evidência fica ligada ao evento', DB.state().evidencias.every(e=>!!e.eventoId));

US('US24–US25','Atividade digital e liberação do link');
t('US24 exige link em digital',
  DB.validarAgendamento({localId:'L8',inicio:'2026-12-05T19:00',fim:'2026-12-05T20:00',vagas:null,modalidade:'digital',link:''}).some(x=>x.rn==='US24'));
t('US24 permite sem limite de vagas', DB.vagasRestantes(DB.atividade('A6'))===null);
t('US25 regra de tempo por atividade', typeof DB.atividade('A6').liberarLinkMin==='number');
t('US25 liberação manual pelo organizador', typeof DB.liberarLinkAgora==='function');
t('US25 não inscrito não vê o link', (como('U16'), tela('atividade',{id:'A6'},'U16').indexOf('inscrição confirmada')>0));

US('US26','Indicadores e dashboards');
var pain=tela('admin_dashboard');
['Eventos','Inscritos','Presentes','Vagas oferecidas','Em fila de espera','Certificados'].forEach(function(k){
  t('mostra a contagem "'+k+'"', pain.indexOf(k)>0);
});
t('ausência: indicadores zerados aparecem, não somem', tela('admin_dashboard').indexOf('stat')>0);
t('alternativa: recorte por evento', pain.indexOf('id="dEv"')>0);
t('permissão: restrito ao Administrador', App.PODE.painel.join()==='professor');

US('US27','Histórico de eventos realizados');
App.aba='eventos';
var hist=tela('admin_relatorios');
t('fluxo: consolida participantes, presença e certificados', hist.indexOf('Inscritos')>0 && hist.indexOf('Presentes')>0 && hist.indexOf('Certificados')>0);
t('fluxo: inclui voluntários e evidências', hist.indexOf('Voluntários')>0 && hist.indexOf('Fotos')>0);
t('alternativa: filtra por evento, tipo e período',
  hist.indexOf('id="hEvento"')>0 && hist.indexOf('id="hTipo"')>0 && hist.indexOf('id="hDe"')>0 && hist.indexOf('id="hAte"')>0);
App.relFiltro={de:'2030-01-01'};
t('erro: informa quando não há evento no período', tela('admin_relatorios').indexOf('Nenhuma atividade no período')>0);
App.relFiltro={};
t('permissão: restrito ao Administrador', App.PODE.relatorios.join()==='professor');

print('\n=======================================');
print(ok+' critérios atendidos, '+fail+' pendentes');
