/* Rotas e permissões por perfil (US01 + distribuição das user stories).
   jsc testes/permissoes.js */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/catalogo'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){},toggle:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:function(){return{querySelector:function(){return null},
  querySelectorAll:function(){return[]},appendChild:function(){},addEventListener:function(){},style:{},classList:{add:function(){}}}},
  body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load();
var ok=0,err=0;
function t(n,c,x){ if(c){ok++;print('  ✓ '+n);} else {err++;print('  ✗ '+n+(x?' → '+x:''));} }
function sec(n){ print('\n== '+n+' =='); }

sec('Roteamento');
[['#/catalogo','catalogo',undefined],['#/evento/E2','evento','E2'],['#/atividade/A4','atividade','A4'],
 ['#/minhas','minhas',undefined],['#/minhas/ac','minhas','ac'],['#/avisos','avisos',undefined],['#/admin/dashboard','admin_dashboard',undefined],
 ['#/admin/inscricoes/A5','admin_inscricoes','A5'],['#/admin/checkin','admin_checkin',undefined],
 ['#','catalogo',undefined]].forEach(function(c){
  location.hash=c[0]; var r=App.rota();
  t('rota '+c[0]+' → '+c[1], r.nome===c[1] && r.params.id===c[2], r.nome+'/'+r.params.id);
});

/* matriz esperada: [ação, aluno, organizador, professor] */
var MATRIZ=[
 ['locais',          false,false,true ],  // US02
 ['agenda',          false,true, true ],  // US03
 ['criarEvento',     false,false,true ],  // US04
 ['gerenciarEvento', false,true, true ],  // US05
 ['cancelarEvento',  false,true, true ],  // US06
 ['presencas',       false,true, true ],  // US16
 ['ead',             false,true, true ],  // participação EaD
 ['certificados',    false,false,true ],  // US17/US19
 ['verificarCertificados', false,true,true ], // US19 — conferir
 ['ac',              false,true, true ],  // US20
 ['voluntarios',     false,true, true ],  // US22
 ['evidencias',      false,true, true ],  // US23
 ['painel',          false,false,true ],  // US26
 ['relatorios',      false,false,true ]   // US27
];
sec('Permissões por user story');
[['U5','aluno',1],['U3','organizador',2],['U2','professor',3]].forEach(function(p){
  App.usuario=DB.usuario(p[0]);
  var erros=MATRIZ.filter(function(m){ return App.pode(m[0])!==m[p[2]]; }).map(function(m){return m[0]});
  t(p[1]+': permissões conferem', erros.length===0, erros.join(', '));
});

sec('Rotas por perfil');
App.usuario=DB.usuario('U5');
t('aluno não acessa área administrativa', App.rotasPermitidas().indexOf('admin_eventos')<0);
t('aluno acessa catálogo e avisos', App.rotasPermitidas().indexOf('catalogo')>=0 && App.rotasPermitidas().indexOf('avisos')>=0);
t('aluno tem 1 grupo de menu', App.menu().length===1);
App.usuario=DB.usuario('U3');
var ro=App.rotasPermitidas();
t('organizador acessa eventos, agenda e presenças',
  ro.indexOf('admin_eventos')>=0 && ro.indexOf('admin_agenda')>=0 && ro.indexOf('admin_checkin')>=0);
t('organizador acessa AC e evidências', ro.indexOf('admin_ac')>=0 && ro.indexOf('admin_evidencias')>=0);
t('organizador NÃO acessa locais', ro.indexOf('admin_locais')<0);
t('organizador acessa conferência de certificados', ro.indexOf('admin_certificados')>=0);
t('organizador NÃO acessa painel nem relatórios', ro.indexOf('admin_dashboard')<0 && ro.indexOf('admin_relatorios')<0);
t('organizador NÃO tem área do aluno', ro.indexOf('minhas')<0);
App.usuario=DB.usuario('U2');
t('administrador tem acesso total', App.rotasPermitidas()===null);
t('menu do administrador tem 4 grupos', App.menu().length===4, App.menu().length);
t('menu do organizador tem 4 grupos', (App.usuario=DB.usuario('U3'), App.menu().length===4), App.menu().length);
App.usuario=DB.usuario('U2');
t('menu do administrador traz "Locais e auditórios"', JSON.stringify(App.menu()).indexOf('#/admin/locais')>0);
t('menu do administrador mantém a agenda', JSON.stringify(App.menu()).indexOf('#/admin/agenda')>0);
App.usuario=DB.usuario('U3');
t('menu do organizador não traz o cadastro de locais', JSON.stringify(App.menu()).indexOf('#/admin/locais')<0);
location.hash='#/admin/locais';
t('rota #/admin/locais resolve para a tela de locais', App.rota().nome==='admin_locais');
App.usuario=DB.usuario('U2');
var telaLocais=Views.admin_locais().html();
t('tela de locais oferece excluir só onde não há histórico',
  telaLocais.indexOf('data-excluir')>0 && telaLocais.split('data-excluir').length-1 < DB.state().locais.length);
t('tela de locais mostra situação e indisponibilidades',
  telaLocais.indexOf('Desativar')>0 && telaLocais.indexOf('indisponibilidade(s)')>0);

sec('Botões restritos no HTML');
App.usuario=DB.usuario('U3');
var evOrg=Views.admin_eventos().html(), acOrg=Views.admin_eventos();
t('organizador não vê "+ Novo evento"', (acOrg.acoes||'').indexOf('Novo evento')<0);
t('organizador não vê "+ Atividade"', evOrg.indexOf('data-addatv')<0);
t('organizador vê "Editar" e "Gerenciar"', evOrg.indexOf('data-edatv')>0 && evOrg.indexOf('admin/inscricoes')>0);
t('organizador não vê "Gerenciar locais"', Views.admin_agenda().html().indexOf('admin/locais')<0);
t('organizador não vê "Emitir certificados"', (Views.admin_inscricoes({id:'A5'}).acoes||'').indexOf('Emitir')<0);
var telaCertOrg = Views.admin_certificados().html();
t('organizador confere mas não emite', telaCertOrg.indexOf('Verificar autenticidade')>0 && telaCertOrg.indexOf('data-emitir')<0);
App.usuario=DB.usuario('U2');
t('administrador vê "+ Novo evento"', (Views.admin_eventos().acoes||'').indexOf('Novo evento')>0);
t('administrador vê "Emitir certificados"', (Views.admin_inscricoes({id:'A5'}).acoes||'').indexOf('Emitir')>0);
t('administrador vê "Gerenciar locais"', Views.admin_agenda().html().indexOf('admin/locais')>0);

sec('US18 — certificado só do titular');
var certU5 = DB.state().certificados.find(function (c) { return c.usuarioId === 'U5'; });
App.usuario = DB.usuario('U5');
t('titular abre seu certificado', Views.certificado({ id: certU5.id }).html().indexOf('Certificado de Participação') > 0);
App.usuario = DB.usuario('U6');
var certAlheio = Views.certificado({ id: certU5.id }).html();
t('outro aluno não abre certificado alheio',
  certAlheio.indexOf('Acesso restrito') > 0 && certAlheio.indexOf('Certificado de Participação') < 0);
App.usuario = DB.usuario('U3');
t('organizador abre certificado de outro participante',
  Views.certificado({ id: certU5.id }).html().indexOf('Certificado de Participação') > 0);
App.usuario = DB.usuario('U2');
t('administrador abre qualquer certificado',
  Views.certificado({ id: certU5.id }).html().indexOf('Certificado de Participação') > 0);

sec('US22 — telas de voluntário');
/* captura o conteúdo do modal sem abrir DOM real */
var capturado=null; var modalReal=UI.modal;
UI.modal=function(cfg){ capturado=cfg; return _el(); };
App.usuario=DB.usuario('U2');
formEvento(DB.evento('E2'));
t('"Editar evento" tem campo de organizadores', capturado.corpo.indexOf('Adicionar organizadores')>0);
t('"Editar evento" tem campo de voluntários', capturado.corpo.indexOf('Inscrever voluntários')>0);
t('lista de organizadores é seleção de não-alunos', capturado.corpo.indexOf('eOrgSel')>0);
formVoluntario(null,{eventoId:'E1'});
t('formulário de voluntário permite lote', capturado.corpo.indexOf('vULista')>0 && capturado.corpo.indexOf('type="checkbox"')>0);
t('formulário aceita alunos e professores', capturado.corpo.indexOf('Cássia')>0 && capturado.corpo.indexOf('Isadora')>0);
t('horas marcadas como opcionais', capturado.corpo.indexOf('(opcional)')>0);
UI.modal=modalReal;

var insc=Views.admin_inscricoes({id:'A7'});
t('página de inscrições tem "Inscrever voluntário"', (insc.acoes||'').indexOf('Inscrever voluntário')>0);
t('botão "Inscrever aluno" foi substituído', (insc.acoes||'').indexOf('Inscrever aluno')<0);
var corpoInsc=insc.html();
t('gestão do evento lista os voluntários', corpoInsc.indexOf('Voluntários do evento')>0);
t('gestão permite validar as horas do voluntário', corpoInsc.indexOf('Validar horas')>0);
App.usuario=DB.usuario('U3');
t('organizador também vê "Inscrever voluntário"', (Views.admin_inscricoes({id:'A7'}).acoes||'').indexOf('Inscrever voluntário')>0);
t('equipe do evento aparece na listagem', Views.admin_eventos().html().indexOf('equipe:')>0);

App.usuario=DB.usuario('U5');
var corpoEv=Views.evento({id:'E1'}).html();
t('aluno voluntário vê o vínculo no evento', corpoEv.indexOf('Você é voluntário')>0 && corpoEv.indexOf('#/minhas/ac')>0);
t('rota #/minhas/ac abre as atividades complementares', Views.minhas({id:'ac'}).html().indexOf('Extrato de participação')>0);

print('\n'+ok+' aprovados, '+err+' falhas');
