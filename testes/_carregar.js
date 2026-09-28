/* Carregador compartilhado pelos testes: carrega os scripts na mesma ordem do index.html.
   (testes/arquitetura.js confere que as duas listas não se distanciaram.)
   Usado por: load('testes/_carregar.js'); carregarDominio() ou carregarAplicacao(); */
var ARQUIVOS_DOMINIO = [
  'js/core/namespace.js',
  'js/core/util.js',
  'js/core/formato.js',
  'js/core/estado.js',
  'js/core/relogio.js',
  'js/data/seed.js',
  'js/dominio/consultas.js',
  'js/dominio/autenticacao.js',
  'js/dominio/avisos.js',
  'js/dominio/agenda.js',
  'js/dominio/locais.js',
  'js/dominio/inscricoes.js',
  'js/dominio/presencas.js',
  'js/dominio/certificados.js',
  'js/dominio/ac.js',
  'js/dominio/voluntariado.js',
  'js/dominio/evidencias.js',
  'js/dominio/eventos.js',
  'js/dominio/indicadores.js'
];
var ARQUIVOS_INTERFACE = [
  'js/ui/ui.js',
  'js/ui/ajudantes.js',
  'js/views/registro.js',
  'js/views/participante/catalogo.js',
  'js/views/participante/evento.js',
  'js/views/participante/atividade.js',
  'js/views/participante/minhas.js',
  'js/views/participante/certificado.js',
  'js/views/participante/presenca.js',
  'js/views/participante/avisos.js',
  'js/views/admin/locais.js',
  'js/views/admin/agenda.js',
  'js/views/admin/eventos.js',
  'js/views/admin/form-evento.js',
  'js/views/admin/inscricoes.js',
  'js/views/admin/checkin.js',
  'js/views/admin/certificados.js',
  'js/views/admin/ac.js',
  'js/views/admin/evidencias.js',
  'js/views/admin/dashboard.js',
  'js/views/admin/relatorios.js',
  'js/app/app.js',
  'js/app/permissoes.js',
  'js/app/roteador.js',
  'js/app/sessao.js',
  'js/app/vigia-presenca.js',
  'js/app/relogio.js',
  'js/app/layout.js',
  'js/app/tela-acesso.js',
  'js/app/render.js',
  'js/app/main.js'
];
function carregarDominio() { ARQUIVOS_DOMINIO.forEach(function (f) { load(f); }); }
function carregarAplicacao() { carregarDominio(); ARQUIVOS_INTERFACE.forEach(function (f) { load(f); }); }
