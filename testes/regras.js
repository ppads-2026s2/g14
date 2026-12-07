/* Testes das regras de negócio — rodar com JavaScriptCore:
   jsc testes/regras.js   (a partir da raiz do projeto) */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
load('testes/_carregar.js'); carregarDominio(); DB.load();
DB.definirRelogio('2026-08-24T09:00');
var ok=0,fail=0;
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {fail++;print('  ✗ '+n+(x?' → '+x:''));} }
function sec(n){ print('\n== '+n+' =='); }

sec('US01 — perfis');
t('três perfis atribuíveis na base', new Set(DB.state().usuarios.map(u=>u.perfil).filter(Boolean)).size===3);
t('há um usuário sem perfil para o caso de regularização', DB.state().usuarios.some(u=>!DB.perfilValido(u)));
t('Cássia é Administradora/Gestora', DB.usuario('U2').perfil==='professor');
t('Elisângela é Organizadora', DB.usuario('U3').perfil==='organizador');
t('Isadora é aluna', DB.usuario('U5').perfil==='aluno');

sec('US02/US03 — locais, conflitos e capacidade');
t('detecta sobreposição no mesmo local', DB.validarAgendamento({localId:'L1',inicio:'2026-10-05T19:30',fim:'2026-10-05T20:00',vagas:100,modalidade:'presencial'}).some(x=>x.rn==='RN01'));
t('bloqueia vagas acima da capacidade', DB.validarAgendamento({localId:'L3',inicio:'2026-11-10T14:00',fim:'2026-11-10T16:00',vagas:200,modalidade:'presencial'}).some(x=>x.rn==='RN02'));
t('respeita indisponibilidade do local', DB.validarAgendamento({localId:'L1',inicio:'2026-09-15T10:00',fim:'2026-09-15T12:00',vagas:50,modalidade:'presencial'}).length>0);
t('horário livre é aprovado', DB.validarAgendamento({localId:'L2',inicio:'2026-11-10T14:00',fim:'2026-11-10T16:00',vagas:100,modalidade:'presencial'}).length===0);
var disp = DB.locaisDisponiveis('2026-10-05T19:30','2026-10-05T21:00',150);
t('local ocupado não aparece livre', !disp.find(x=>x.local.id==='L1').disponivel);
t('sobra ao menos um local', disp.some(x=>x.disponivel));
t('detecta agendamentos futuros do local', DB.agendamentosFuturos('L4').length>0);
t('detecta atividade no período a bloquear', DB.agendamentosNoPeriodo('L4','2026-10-07T08:00','2026-10-07T23:00').length>0);
t('período livre não acusa conflito', DB.agendamentosNoPeriodo('L4','2027-01-05T08:00','2027-01-05T12:00').length===0);

sec('US02 — cadastro de locais (validação)');
t('recusa local sem nome', DB.validarLocal({nome:'  ',tipo:'fisico',capacidade:30}).length>0);
t('recusa nome repetido', DB.validarLocal({nome:'Sala 305',tipo:'fisico',capacidade:30}).length>0);
t('nome repetido ignora acento e caixa', DB.validarLocal({nome:'anfiteatro da fci',tipo:'fisico',capacidade:50}).length>0);
t('editar o próprio local não acusa duplicidade', DB.validarLocal({id:'L3',nome:'Sala 305',tipo:'fisico',capacidade:60}).length===0);
t('recusa local físico sem capacidade', DB.validarLocal({nome:'Sala nova',tipo:'fisico',capacidade:null}).length>0);
t('aceita local digital sem capacidade', DB.validarLocal({nome:'Zoom FCI',tipo:'digital',capacidade:null}).length===0);
t('avisa ao reduzir capacidade abaixo do já agendado',
   DB.avisosLocal({id:'L4',nome:'Laboratório de Informática 12',tipo:'fisico',capacidade:10}).some(a=>a.tipo==='capacidade'));
t('aumentar capacidade não gera aviso', DB.avisosLocal({id:'L4',nome:'Laboratório de Informática 12',tipo:'fisico',capacidade:60}).length===0);
t('não exclui local com histórico', !!DB.removerLocal('L1').erro);
var novoLocal = DB.salvarLocal({nome:'Sala de reuniões da direção',tipo:'fisico',capacidade:20,predio:'Prédio 31',sala:'4º andar',recursos:'TV'});
t('cadastra local novo', !!DB.local(novoLocal.id));
t('exclui local nunca usado', DB.removerLocal(novoLocal.id).ok===true && !DB.local(novoLocal.id));
t('exclusão de local inexistente é recusada', !!DB.removerLocal('L999').erro);

sec('RN01 — sala ocupada no mesmo dia e horário');
var ocupada = DB.validarAgendamento({localId:'L1',inicio:'2026-10-05T19:30',fim:'2026-10-05T20:30',vagas:100,modalidade:'presencial'});
t('recusa reserva em sala já em uso', ocupada.some(x=>x.rn==='RN01'));
t('mensagem diz qual atividade ocupa e quando',
   ocupada.some(x=>x.rn==='RN01' && x.msg.indexOf('Abertura da STI 2026')>=0 && x.msg.indexOf('19:00')>=0));
var alt = DB.alternativasDeLocal('2026-10-05T19:30','2026-10-05T20:30',100,'L1');
t('sugere locais livres no mesmo horário', alt.length>0 && !alt.some(l=>l.id==='L1'));
t('sugestão respeita a capacidade pedida', alt.every(l=>l.capacidade===null || l.capacidade>=100));
t('sugestão não inclui local desativado', !alt.some(l=>l.id==='L7'));

sec('US04 — avisos que pedem confirmação (não bloqueiam)');
var dupl = DB.avisosAgendamento({eventoId:'E3',titulo:'Carreira em segurança da informação: por onde começar',
  inicio:'2026-08-26T14:00',fim:'2026-08-26T16:00',localId:'L3',modalidade:'presencial'});
t('avisa palestra igual no mesmo dia', dupl.some(x=>x.tipo==='duplicada'));
t('aviso não vira impedimento',
   DB.validarAgendamento({localId:'L3',inicio:'2026-08-26T14:00',fim:'2026-08-26T16:00',vagas:50,modalidade:'presencial'}).length===0);
t('mesma palestra em outro dia não acusa duplicidade',
   !DB.avisosAgendamento({eventoId:'E3',titulo:'Carreira em segurança da informação: por onde começar',
     inicio:'2026-09-23T14:00',fim:'2026-09-23T16:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='duplicada'));
t('título diferente no mesmo dia não acusa duplicidade',
   !DB.avisosAgendamento({eventoId:'E3',titulo:'Roda de conversa sobre estágio e primeiro emprego',
     inicio:'2026-08-26T14:00',fim:'2026-08-26T16:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='duplicada'));
t('editar a própria atividade não acusa duplicidade dela mesma',
   !DB.avisosAgendamento({eventoId:'E3',titulo:'Carreira em segurança da informação: por onde começar',
     inicio:'2026-08-26T19:00',fim:'2026-08-26T21:00',localId:'L2',modalidade:'presencial',ignorarAtividadeId:'A4'}).some(x=>x.tipo==='duplicada'));
t('avisa choque de programação dentro do evento',
   DB.avisosAgendamento({eventoId:'E3',titulo:'Roda de conversa sobre estágio e primeiro emprego',
     inicio:'2026-08-26T19:30',fim:'2026-08-26T20:30',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='choque'));
t('avisa convidado em duas atividades ao mesmo tempo',
   DB.avisosAgendamento({eventoId:'E4',titulo:'Bate-papo aberto sobre mercado de trabalho',convidados:'Ana Beatriz Cunha',
     inicio:'2026-08-26T19:30',fim:'2026-08-26T21:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='palestrante'));
t('avisa data fora do período do evento',
   DB.avisosAgendamento({eventoId:'E4',titulo:'Oficina extra do hackathon',
     inicio:'2026-11-03T19:00',fim:'2026-11-03T21:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='periodo'));
t('avisa agendamento no passado',
   DB.avisosAgendamento({eventoId:'E3',titulo:'Sessão de recuperação de conteúdo',
     inicio:'2026-08-20T19:00',fim:'2026-08-20T21:00',localId:'L3',modalidade:'presencial'}).some(x=>x.tipo==='passado'));
t('atividade sem problema nenhum não gera aviso',
   DB.avisosAgendamento({eventoId:'E3',titulo:'Encontro sobre computação quântica aplicada',
     inicio:'2026-11-11T19:00',fim:'2026-11-11T21:00',localId:'L3',modalidade:'presencial'}).length===0);
var fantasma = DB.salvarAtividade({eventoId:'E3',titulo:'Sessão de teste que será cancelada',descricao:'',
  categoria:'palestra',modalidade:'presencial',localId:'L3',link:'',inicio:'2026-11-25T19:00',fim:'2026-11-25T21:00',
  vagas:30,cargaHoraria:2,filaHabilitada:false,permiteCancelamento:true,convidados:''}).atividade;
t('atividade ativa gera aviso de duplicidade',
   DB.avisosAgendamento({eventoId:'E3',titulo:'Sessão de teste que será cancelada',
     inicio:'2026-11-25T19:00',fim:'2026-11-25T21:00',localId:'L2',modalidade:'presencial'}).some(x=>x.tipo==='duplicada'));
DB.cancelarAtividade(fantasma.id,'Teste automatizado');
t('atividade cancelada não gera aviso de duplicidade',
   !DB.avisosAgendamento({eventoId:'E3',titulo:'Sessão de teste que será cancelada',
     inicio:'2026-11-25T19:00',fim:'2026-11-25T21:00',localId:'L2',modalidade:'presencial'}).some(x=>x.tipo==='duplicada'));
t('local volta a ficar livre depois do cancelamento',
   DB.validarAgendamento({localId:'L3',inicio:'2026-11-25T19:00',fim:'2026-11-25T21:00',vagas:30,modalidade:'presencial'}).length===0);

sec('US04/US24 — modalidade e link');
t('evento tem modalidade', ['presencial','hibrido','remoto'].indexOf(DB.evento('E2').modalidade)>=0);
t('digital sem link é recusada', DB.validarAgendamento({localId:'L8',inicio:'2026-11-05T19:00',fim:'2026-11-05T21:00',vagas:null,modalidade:'digital',link:''}).some(x=>x.rn==='US24'));
t('digital com link passa', DB.validarAgendamento({localId:'L8',inicio:'2026-11-05T19:00',fim:'2026-11-05T21:00',vagas:null,modalidade:'digital',link:'https://teams.microsoft.com/x'}).length===0);
t('híbrida exige link além do local', DB.validarAgendamento({localId:'L2',inicio:'2026-11-05T19:00',fim:'2026-11-05T21:00',vagas:100,modalidade:'hibrido',link:''}).some(x=>x.rn==='US24'));

sec('Dados inválidos no agendamento — vagas, carga horária e link');
var base={localId:'L2',inicio:'2026-11-05T19:00',fim:'2026-11-05T21:00',modalidade:'presencial'};
var va=function(extra){ return DB.validarAgendamento(Object.assign({}, base, extra)); };
t('vagas = 0 é recusado', va({vagas:0}).some(x=>/maior que zero/.test(x.msg)));
t('vagas negativas são recusadas', va({vagas:-5}).some(x=>/maior que zero/.test(x.msg)));
t('vagas com decimal são recusadas', va({vagas:2.5}).some(x=>/inteiro/.test(x.msg)));
t('vagas válidas continuam passando', va({vagas:100}).length===0);
t('vagas em branco continuam passando (sem limite informado)', va({vagas:null}).length===0);
t('carga horária 0 é recusada', va({vagas:100,cargaHoraria:'0'}).some(x=>/carga horária/.test(x.msg)));
t('carga horária negativa é recusada', va({vagas:100,cargaHoraria:'-3'}).some(x=>/carga horária/.test(x.msg)));
t('carga horária em branco mantém o padrão (não bloqueia)', va({vagas:100,cargaHoraria:''}).length===0);
t('carga horária válida passa', va({vagas:100,cargaHoraria:'1.5'}).length===0);
t('quem não informa carga horária não é afetado', va({vagas:100}).length===0);
var dig={localId:'L8',inicio:'2026-11-05T19:00',fim:'2026-11-05T21:00',vagas:null,modalidade:'digital'};
t('link javascript: é recusado', DB.validarAgendamento(Object.assign({link:'javascript:alert(1)'},dig)).some(x=>/Link de acesso inválido/.test(x.msg)));
t('link data: é recusado', DB.validarAgendamento(Object.assign({link:' DATA:text/html,x'},dig)).length>0);
t('nome de plataforma continua aceito como link', DB.validarAgendamento(Object.assign({link:'Teams — sala da FCI'},dig)).length===0);
t('endereço https continua aceito', DB.validarAgendamento(Object.assign({link:'https://teams.microsoft.com/x'},dig)).length===0);
t('só endereço http(s) vira link clicável', DB.linkWeb('https://x.y') && DB.linkWeb('HTTP://x.y') && !DB.linkWeb('javascript:alert(1)') && !DB.linkWeb('Teams'));

sec('US10/US11 — inscrição, lotação e fila');
t('A5 está lotada', DB.situacao(DB.atividade('A5'))==='lotada');
var r=DB.inscrever('A5','U2');
t('lotada envia para a fila', r.ok && r.tipo==='espera');
t('posição preservada', r.posicao===3, 'pos='+r.posicao);
t('aviso de fila enviado', DB.avisosDoUsuario('U2').some(a=>a.tipo==='fila'));
t('inscrição duplicada bloqueada', !DB.inscrever('A5','U2').ok);
var primeiro=DB.naFila('A5')[0], conf=DB.inscricoesDaAtividade('A5','confirmada')[0];
var rc=DB.cancelar(conf.id,'admin');
t('cancelar promove o 1º da fila', rc.promovido && rc.promovido.id===primeiro.id);
t('promovido recebe aviso', DB.avisosDoUsuario(primeiro.usuarioId).some(a=>a.tipo==='promocao'));
var naFila=DB.naFila('A5').length;
var res=DB.salvarAtividade({id:'A5', vagas: DB.atividade('A5').vagas + naFila});
t('aumentar vagas esvazia a fila', res.promovidos.length===naFila && DB.naFila('A5').length===0);

sec('US05 — remarcação pede reconfirmação');
var alvos=DB.inscricoesDaAtividade('A4','confirmada').length;
var r2=DB.salvarAtividade({id:'A4', inicio:'2026-09-02T19:00', fim:'2026-09-02T21:00'});
t('mudança de data detectada', r2.mudancas.length>0);
t('inscritos avisados', r2.notificados===alvos, r2.notificados+'/'+alvos);
t('inscrições marcadas para reconfirmar', DB.inscricoesDaAtividade('A4','confirmada').every(i=>i.reconfirmacaoPendente));
var um=DB.inscricoesDaAtividade('A4','confirmada')[0];
DB.reconfirmar(um.id);
t('aluno reconfirma', !DB.inscricoesDaAtividade('A4','confirmada').find(i=>i.id===um.id).reconfirmacaoPendente);
t('mudar só o link não pede reconfirmação',
  DB.salvarAtividade({id:'A6', link:'https://teams.microsoft.com/novo'}).mudancas.length===1 &&
  DB.inscricoesDaAtividade('A6','confirmada').every(i=>!i.reconfirmacaoPendente));

sec('US06 — cancelamento');
var inscA9=DB.inscricoesDaAtividade('A9').filter(i=>i.status!=='cancelada').length;
var n=DB.cancelarAtividade('A9','Palestrante impossibilitado.');
t('todos avisados', n===inscA9, n+'/'+inscA9);
t('inscrições canceladas', DB.inscricoesDaAtividade('A9').every(i=>i.status==='cancelada'));
t('motivo registrado no aviso', DB.state().avisos.some(a=>a.tipo==='cancelamento'&&a.texto.indexOf('Palestrante')>0));
t('não aceita nova inscrição', !DB.inscrever('A9','U6').ok);
t('atividade já realizada não cancela', !!DB.cancelarAtividade('A1','x').erro);
t('A1 continua realizada', DB.atividade('A1').status==='realizada');

sec('US25 — liberação do link');
DB.definirRelogio('2026-09-16T10:00');
t('antes da regra fica fechado', !DB.linkLiberado(DB.atividade('A6')).liberado);
DB.definirRelogio('2026-09-16T18:50');
t('dentro da janela abre', DB.linkLiberado(DB.atividade('A6')).liberado);
DB.definirRelogio('2026-09-16T10:00');
t('organizador libera manualmente', DB.liberarLinkAgora('A6')>0 && DB.linkLiberado(DB.atividade('A6')).liberado);
t('presencial não tem link', !DB.linkLiberado(DB.atividade('A4')).liberado);

sec('US14/US15/US16 — presença');
DB.definirRelogio('2026-08-24T09:00');
var ins=DB.inscricoesDaAtividade('A7','confirmada')[0], u=DB.usuario(ins.usuarioId);
t('fora do horário é recusado', !DB.checkin('A7',u.cracha,'nfc',u.id,{origem:'aluno'}).ok);
DB.definirRelogio('2026-09-19T09:05');
var c2=DB.checkin('A7',u.cracha,'nfc',u.id,{origem:'aluno'});
t('no horário é aceito', c2.ok, c2.msg);
t('leitura do aluno entra pendente', c2.presenca.validada===false);
t('registrada como carteirinha', c2.presenca.metodo==='nfc' && c2.presenca.origem==='aluno');
t('reutilização recusada', !DB.checkin('A7',u.cracha,'nfc',u.id,{origem:'aluno'}).ok);
var fora=DB.state().usuarios.find(x=>x.perfil==='aluno' && !DB.inscricaoAtiva('A7',x.id));
t('não inscrito recusado', !DB.checkin('A7',fora.cracha,'nfc','U3').ok);
DB.definirRelogio('2026-09-25T10:00');
var out=DB.usuario(DB.inscricoesDaAtividade('A7','confirmada')[1].usuarioId);
t('depois da janela é recusado', !DB.checkin('A7',out.cracha,'nfc','U3').ok);
t('operador registra por exceção', DB.checkin('A7',out.cracha,'nfc','U3',{ignorarJanela:true,origem:'operador'}).ok);
t('presença do aluno segue pendente', DB.presencasPendentes('A7').length>0);
t('operador valida em lote', DB.validarTodasPresencas('A7','U3')>0 && DB.presencasPendentes('A7').length===0);
t('aluno avisado da validação', DB.avisosDoUsuario(u.id).some(a=>a.titulo==='Presença validada'));

sec('US17/US19 — certificados');
var e2=DB.emitirCertificados('A7');
t('emite após validação', e2.emitidos>0, JSON.stringify(e2));
t('aluno avisado do certificado', DB.avisosDoUsuario(u.id).some(a=>a.tipo==='certificado'));
var cods=DB.state().certificados.map(x=>x.codigo);
t('códigos únicos', new Set(cods).size===cods.length);
t('verificação por código funciona', DB.verificarCertificado(cods[0]).valido);
t('código inexistente recusado', !DB.verificarCertificado('CERT-2026-0000-0000-0000').valido);
var semCh=DB.salvarAtividade({eventoId:'E3',titulo:'Sem carga horária',descricao:'',categoria:'palestra',
  modalidade:'presencial',localId:'L2',link:'',inicio:'2026-11-11T19:00',fim:'2026-11-11T21:00',
  vagas:50,cargaHoraria:0,filaHabilitada:false,permiteCancelamento:true}).atividade;
t('sem carga horária não emite', !!DB.emitirCertificados(semCh.id).erro);

sec('US17 — palestrantes e emissão automática');
var pal=DB.emitirCertificadosPalestrantes('A4');
t('palestrante recebe certificado', pal.emitidos===1, JSON.stringify(pal));
var pal2=DB.emitirCertificadosPalestrantes('A4');
t('palestrante não é duplicado', pal2.emitidos===0 && pal2.jaExistiam===1, JSON.stringify(pal2));
var certPal=DB.state().certificados.find(c=>c.tipo==='palestrante' && c.atividadeId==='A4');
t('verificação mostra o nome do palestrante', /Ana Beatriz Cunha/.test(DB.verificarCertificado(certPal.codigo).usuario.nome));
var grupos=DB.salvarAtividade({eventoId:'E3',titulo:'Mesa com bancas',descricao:'',categoria:'palestra',
  modalidade:'presencial',localId:'L2',link:'',inicio:'2026-11-11T19:00',fim:'2026-11-11T21:00',
  vagas:20,cargaHoraria:1,filaHabilitada:false,permiteCancelamento:true,
  convidados:'Bancas: Itaú, Totvs e Serasa'}).atividade;
t('grupos não viram palestrantes', DB.emitirCertificadosPalestrantes(grupos.id).emitidos===0);
t('palestrante exige carga horária', !!DB.emitirCertificadosPalestrantes(semCh.id).erro);
DB.emitirCertificadosAutomaticos();
t('emissão automática cobre atividades encerradas',
  DB.state().certificados.some(c=>c.tipo==='palestrante' && c.atividadeId==='A1' && /Helena Vasques/.test(c.nome)));
var totalAuto=DB.state().certificados.length;
DB.emitirCertificadosAutomaticos();
t('emissão automática é idempotente', DB.state().certificados.length===totalAuto);

sec('US20 — lançamento manual de AC');
var antes=DB.totalHorasAC('U6','ac');
DB.salvarRegistroAc({usuarioId:'U6',atividadeId:'A3',horas:2,tipo:'ac',observacao:'Assistiu pela transmissão.',registradoPor:'U3',pendente:false});
t('lançamento entra no extrato', DB.registrosAC('U6').some(l=>l.origem==='manual'));
t('horas somam no total', DB.totalHorasAC('U6','ac')===antes+2);
var pend=DB.salvarRegistroAc({usuarioId:'U8',atividadeId:'A3',horas:2,tipo:'ac',observacao:'Aguardando regra.',registradoPor:'U3',pendente:true});
var semPend=DB.registrosAC('U8').filter(l=>!l.pendente).reduce(function(x,l){return x+Number(l.horas||0)},0);
t('lançamento pendente não soma', DB.totalHorasAC('U8','ac')===semPend);
DB.removerRegistroAc(pend.id);
t('lançamento pode ser removido', !DB.registrosAC('U8').some(l=>l.origem==='manual'));

sec('US22 — voluntariado');
t('WTT aceita voluntários', DB.voluntariadoHabilitado('E1'));
t('CPE não aceita', !DB.voluntariadoHabilitado('E3'));
t('registro recusado em evento desabilitado', !!DB.salvarVoluntario({usuarioId:'U6',eventoId:'E3',funcao:'Apoio',horas:4,tipo:'ac'}).erro);
var vok=DB.salvarVoluntario({usuarioId:'U6',eventoId:'E1',funcao:'Recepção',horas:null,tipo:'ac'});
t('aceito sem horas (complementa depois)', vok && !vok.erro && vok.horas===null);
t('voluntário é avisado', DB.avisosDoUsuario('U6').some(a=>a.titulo==='Voluntariado registrado'));
t('U11 tem horas de APO', DB.totalHorasAC('U11','apo')>0);

sec('US22 — equipe do evento e registro em lote');
t('evento tem organizadores', DB.organizadoresDoEvento('E2').length>=2);
DB.definirOrganizadores('E2', ['U2','U3','U1']);
t('organizadores podem ser redefinidos', DB.organizadoresDoEvento('E2').length===3);
t('quem sai da equipe é removido', !DB.organizadoresDoEvento('E2').some(u=>u.id==='U4'));
t('quem entra é avisado', DB.avisosDoUsuario('U1').some(a=>a.titulo==='Você entrou na equipe de um evento'));
var lote = DB.salvarVoluntariosEmLote([
  {usuarioId:'U7', eventoId:'E4', funcao:'Recepção', horas:6, tipo:'ac'},
  {usuarioId:'U9', eventoId:'E4', funcao:'Recepção', horas:6, tipo:'ac'},
  {usuarioId:'U2', eventoId:'E4', funcao:'Coordenação de bancas', horas:null, tipo:'ac'}
]);
t('registro em lote grava todos', lote.registrados===3, JSON.stringify(lote));
t('professor também pode ser voluntário', DB.voluntariosDoEvento('E4').some(v=>DB.usuario(v.usuarioId).perfil!=='aluno'));
t('horas em branco são aceitas', DB.voluntariosDoEvento('E4').some(v=>v.horas===null));
var relote = DB.salvarVoluntariosEmLote([{usuarioId:'U7', eventoId:'E4', funcao:'Apoio', horas:2, tipo:'ac'}]);
t('lote ignora quem já é voluntário', relote.repetidos===1 && relote.registrados===0);
t('individual bloqueia duplicidade', !!DB.salvarVoluntario({usuarioId:'U7',eventoId:'E4',funcao:'x',horas:1,tipo:'ac'}).erro);
t('lote recusado em evento desabilitado',
  !!DB.salvarVoluntariosEmLote([{usuarioId:'U10',eventoId:'E3',funcao:'x',horas:1,tipo:'ac'}]).erro);
t('horas de voluntariado entram no extrato', DB.registrosAC('U7').some(l=>l.origem==='voluntariado'));

/* US22 — validação das horas pelo professor */
var antesVol=DB.totalHorasAC('U12','ac');
var vNovo=DB.salvarVoluntario({usuarioId:'U12',eventoId:'E1',funcao:'Apoio de sala',horas:3,tipo:'ac'});
t('horas novas do voluntário nascem pendentes',
  vNovo.validada===false && DB.voluntariosPendentesDoEvento('E1').some(v=>v.id===vNovo.id));
t('horas pendentes não somam no extrato', DB.totalHorasAC('U12','ac')===antesVol);
t('extrato marca as horas como a validar',
  DB.registrosAC('U12').some(l=>l.origem==='voluntariado' && l.pendente));
t('professor valida as horas', DB.validarHorasVoluntario(vNovo.id,'U3')===true && vNovo.validada===true);
t('horas validadas somam no extrato', DB.totalHorasAC('U12','ac')===antesVol+3);
t('aluno é avisado da validação com link para o extrato',
  DB.avisosDoUsuario('U12').some(a=>a.titulo==='Horas de voluntariado validadas' && a.rota==='#/minhas/ac'));
DB.salvarVoluntario({id:vNovo.id,usuarioId:'U12',eventoId:'E1',funcao:'Apoio de sala',horas:5,tipo:'ac'});
t('alterar as horas exige nova validação', vNovo.validada===false);
var nVal=DB.validarTodasHorasVoluntario('E4','U2');
t('validação em lote do evento', nVal>=2 &&
  DB.voluntariosDoEvento('E4').filter(v=>Number(v.horas||0)>0).every(v=>v.validada===true));

sec('Permissão no domínio — inscrever, cancelar e promover');
// atividade auxiliar sobreposta à A11 (07/10, 14h–18h), onde U7, U8 e U15 estão confirmados
DB.state().atividades.push(Object.assign({}, DB.atividade('A11'),
  {id:'AX', titulo:'Atividade sobreposta', inicio:'2026-10-07T17:00', fim:'2026-10-07T19:00', vagas:1, filaHabilitada:true}));
var pr=DB.inscrever('AX','U6','U5');
t('aluno não inscreve outra pessoa', !pr.ok && pr.rn==='PERM', JSON.stringify(pr));
t('usuário sem perfil não inscreve', DB.inscrever('AX','U16','U16').rn==='PERM');
pr=DB.inscrever('AX','U6','U2');
t('professor inscreve outra pessoa', pr.ok && pr.tipo==='confirmada', JSON.stringify(pr));
var insU6=pr.inscricao;
t('aluno não cancela inscrição alheia', DB.cancelar(insU6.id,'participante','U5').rn==='PERM');
DB.atividade('AX').permiteCancelamento=false;
t('aluno não fura "não permite cancelamento" passando origem admin',
  !DB.cancelar(insU6.id,'admin','U6').ok && insU6.status==='confirmada');
DB.atividade('AX').permiteCancelamento=true;
var fx=DB.inscrever('AX','U9','U9');
t('lotada: aluno entra na fila', fx.ok && fx.tipo==='espera');
t('aluno não promove da fila', DB.promover(fx.inscricao.id,'U9').rn==='PERM');
t('promover sem vaga é recusado', !DB.promover(fx.inscricao.id,'U2').ok);
DB.atividade('AX').vagas=2;
t('professor promove quando há vaga', DB.promover(fx.inscricao.id,'U2').ok && fx.inscricao.status==='confirmada' && fx.inscricao.posicao===null);
t('aluno cancela a própria inscrição', DB.cancelar(insU6.id,'participante','U6').ok);

sec('Conflito de horário entre atividades do mesmo aluno');
var cf=DB.inscrever('AX','U7','U7');
t('confirmado em A11 não se inscreve na sobreposta', !cf.ok && cf.rn==='HORARIO' && /Workshop/.test(cf.msg), cf.msg);
t('conflitoDeHorario aponta a atividade', DB.conflitoDeHorario('AX','U7').id==='A11');
t('quem não tem nada no horário passa', !DB.conflitoDeHorario('AX','U5'));
var insA11=DB.inscricaoAtiva('A11','U7');
DB.cancelar(insA11.id,'participante','U7');
t('depois de cancelar a A11, o conflito some', !DB.conflitoDeHorario('AX','U7'));

sec('Minhas inscrições — cancelar e se inscrever de novo');
var antes=DB.inscricoesDoUsuario('U14').length;
var ri=DB.inscrever('A13','U14','U14');
DB.cancelar(ri.inscricao.id,'participante','U14');
var ri2=DB.inscrever('A13','U14','U14');
t('reinscrição após cancelar é aceita', ri2.ok && ri2.tipo==='confirmada');
t('o histórico guarda as duas inscrições', DB.inscricoesDoUsuario('U14').length===antes+2);
var linhasA13=DB.inscricoesPorAtividadeDoUsuario('U14').filter(i=>i.atividadeId==='A13');
t('a lista do aluno mostra a atividade uma vez, como confirmada',
  linhasA13.length===1 && linhasA13[0].status==='confirmada', JSON.stringify(linhasA13.map(i=>i.status)));
t('cancelada que não foi refeita continua aparecendo',
  DB.inscricoesPorAtividadeDoUsuario('U6').some(i=>i.atividadeId==='A12' && i.status==='cancelada'));
DB.state().atividades=DB.state().atividades.filter(a=>a.id!=='AX');
DB.state().inscricoes=DB.state().inscricoes.filter(i=>i.atividadeId!=='AX');

sec('US07 — catálogo');
t('cancelada não conta como disponível', DB.situacao(DB.atividade('A9'))==='cancelada');

sec('US26 — indicadores');
var ind=DB.indicadores();
t('indicadores calculados', ind.atividades>0 && ind.presentes>0 && ind.certificados>0);
t('inclui pendências e cancelamentos', 'presencasPendentes' in ind && ind.canceladas>0);
t('recorte por evento funciona', DB.indicadores('E1').atividades===3);

/* Ordem dos eventos nas listas: por data, não pela ordem de cadastro. */
(function(){
  var guardados=DB.state().eventos.map(function(e){return e.id;}).join(',');
  DB.state().eventos.push({id:'E-NOVO',titulo:'Evento recém-criado',sigla:'NOVO',dataInicio:'2027-03-10',dataFim:'2027-03-12',status:'publicado',cor:'#1a5fb4'});
  var recentes=DB.eventosPorData();
  t('evento recém-criado com a data mais nova vem no topo', recentes[0].id==='E-NOVO', recentes[0].id);
  t('lista vem da data mais nova para a mais antiga', recentes.every(function(e,i){
    return !i || new Date(recentes[i-1].dataInicio)>=new Date(e.dataInicio); }));
  var proximos=DB.eventosPorData(null,true);
  t('ordem crescente põe o mais antigo primeiro e o novo por último', proximos[proximos.length-1].id==='E-NOVO' &&
    proximos.every(function(e,i){ return !i || new Date(proximos[i-1].dataInicio)<=new Date(e.dataInicio); }));
  t('ordenar não mexe na ordem guardada', DB.state().eventos.slice(0,-1).map(function(e){return e.id;}).join(',')===guardados);
  DB.state().eventos.push({id:'E-SEMDATA',titulo:'Sem data'});
  t('evento sem data não quebra e fica no fim', DB.eventosPorData().slice(-1)[0].id==='E-SEMDATA');
  DB.state().eventos=DB.state().eventos.filter(function(e){return e.id!=='E-NOVO'&&e.id!=='E-SEMDATA';});
})();

print('\n---------------------------------------');
print(ok+' aprovados, '+fail+' falhas');
