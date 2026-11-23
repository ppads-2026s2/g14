/* Renderiza todas as telas, nos três perfis e em quatro momentos do tempo.
   jsc testes/telas.js */
var _s={}; var localStorage={getItem:k=>(k in _s?_s[k]:null),setItem:(k,v)=>{_s[k]=String(v)}};
var window={}; var location={hash:'#/catalogo'};
var _el=function(){return {querySelector:function(){return null},querySelectorAll:function(){return []},
  appendChild:function(){},addEventListener:function(){},classList:{add:function(){}},style:{}}};
var document={addEventListener:function(){},querySelector:function(){return null},querySelectorAll:function(){return []},
  getElementById:function(){return null},createElement:_el,body:{appendChild:function(){}}};
load('testes/_carregar.js'); carregarAplicacao();
DB.load();

var telas=[['catalogo',{}],['evento',{id:'E2'}],['evento',{id:'E1'}],['atividade',{id:'A4'}],['atividade',{id:'A5'}],
 ['atividade',{id:'A6'}],['atividade',{id:'A7'}],['minhas',{}],['avisos',{}],
 ['certificado',{id:DB.state().certificados[0].id}],
 ['admin_locais',{}],['admin_agenda',{}],['admin_eventos',{}],['admin_inscricoes',{id:'A5'}],
 ['admin_inscricoes',{id:'A7'}],['admin_checkin',{}],['admin_certificados',{}],['admin_ac',{}],
 ['admin_evidencias',{}],['admin_dashboard',{}],['admin_relatorios',{}]];
var abas={ minhas:['inscricoes','cracha','certificados','ac'],
           admin_ac:['consolidado','voluntarios','lancamentos'],
           admin_relatorios:['eventos','participantes','auditoria'] };
var ok=0,err=0,avisos=[];

function varrer(rotulo){
  ['U5','U3','U2'].forEach(function(uid){
    App.usuario=DB.usuario(uid);
    telas.forEach(function(t){
      (abas[t[0]]||[null]).forEach(function(aba){
        App.aba=aba;
        var nome=t[0]+(aba?' ('+aba+')':'')+' ['+App.usuario.perfil+'] '+rotulo;
        try{
          var v=Views[t[0]](t[1]);
          var h=typeof v.html==='function'?v.html():v.html;
          if(typeof h!=='string'||h.length<40) throw new Error('HTML vazio');
          if(h.indexOf('undefined')>=0) avisos.push(nome+': contém "undefined"');
          if(h.indexOf('NaN')>=0) avisos.push(nome+': contém "NaN"');
          layout(h,v); ok++;
        }catch(e){ err++; print('  ✗ '+nome+' → '+e); }
      });
    });
  });
}
DB.definirRelogio('2026-08-24T09:00'); varrer('(véspera)');
DB.definirRelogio('2026-09-19T09:05'); varrer('(evento em andamento)');
DB.definirRelogio('2026-11-30T09:00'); varrer('(pós-evento)');
DB.definirRelogio('2026-08-24T09:00');
DB.salvarAtividade({id:'A4',inicio:'2026-09-08T19:00',fim:'2026-09-08T21:00'});
DB.cancelarAtividade('A10','Palestrante indisponível.');
varrer('(remarcada + cancelada)');

/* PDF real: substitui o jsPDF do CDN por um fake que registra texto e download. */
var pdfTextos=[], pdfSalvo=null;
function PdfFake(){ this.internal={pageSize:{getWidth:function(){return 297}}}; }
PdfFake.prototype.setDrawColor=function(){}; PdfFake.prototype.setLineWidth=function(){};
PdfFake.prototype.rect=function(){}; PdfFake.prototype.line=function(){};
PdfFake.prototype.setFont=function(){}; PdfFake.prototype.setFontSize=function(){};
PdfFake.prototype.text=function(s){ pdfTextos.push(String(s)); };
PdfFake.prototype.splitTextToSize=function(s){ return [s]; };
PdfFake.prototype.save=function(n){ pdfSalvo=n; };
window.jspdf={jsPDF:PdfFake};
try{
  var cPdf=DB.state().certificados[0];
  var nomePdf=UI.baixarPdfCertificado(cPdf.id);
  var tudo=pdfTextos.join('|');
  if(nomePdf!==pdfSalvo || tudo.indexOf(DB.nomeCertificado(cPdf))<0 || tudo.indexOf(cPdf.codigo)<0)
    throw new Error('PDF não contém titular/código');
  ok++;
  pdfTextos=[]; pdfSalvo=null;
  DB.emitirCertificadosPalestrantes('A4');
  var cPal=DB.state().certificados.find(function(c){return c.tipo==='palestrante' && c.atividadeId==='A4';});
  UI.baixarPdfCertificado(cPal.id);
  if(pdfTextos.join('|').indexOf('Certificado de Palestrante')<0) throw new Error('template de palestrante ausente');
  ok++;
}catch(e){ err++; print('  ✗ PDF → '+e); }
delete window.jspdf;

try{ var lg=telaLogin();
  ['Isadora','Elisângela','Cássia'].forEach(function(n){ if(lg.indexOf(n)<0) throw new Error('faltou '+n); });
  ok++; }catch(e){ err++; print('  ✗ telaLogin → '+e); }

['futuros','passados','disponiveis',''].forEach(function(p){
  App.filtros={periodo:p,categoria:'workshop'};
  try{ Views.catalogo({}).html(); ok++; }catch(e){ err++; print('  ✗ filtro '+p+' → '+e); }
});

avisos.slice(0,8).forEach(function(a){ print('  ⚠ '+a); });
print('\n'+ok+' renderizações sem erro, '+err+' falhas, '+avisos.length+' avisos');
