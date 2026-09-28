/* ============================================================
   relogio.js — Relógio do protótipo: texto na barra superior e diálogo para simular horário
   ============================================================ */

/* ============================================================
   Relógio do protótipo (permite demonstrar o alerta de presença)
   ============================================================ */
function textoRelogio() {
  const n = DB.agora();
  return DB.fmtDiaSemana(n) + ', ' + DB.fmtData(n) + ' · ' + DB.fmtHora(n);
}

function modalRelogio() {
  const s = DB.state();
  const proximas = s.atividades.filter(a => a.status !== 'cancelada')
    .sort((a, b) => a.inicio < b.inicio ? -1 : 1);
  const minhas = App.usuario && !App.ehProfessor()
    ? DB.inscricoesDoUsuario(App.usuario.id).filter(i => i.status === 'confirmada').map(i => i.atividadeId)
    : null;
  const sugeridas = proximas.filter(a => !minhas || minhas.includes(a.id)).slice(0, 6);

  UI.modal({
    titulo: 'Relógio do protótipo',
    sub: 'Simule outro momento para ver o sistema na hora do evento.',
    corpo:
      '<div class="janela ' + (s.relogio ? '' : 'aberta') + '" style="margin-bottom:14px"><span class="rel">🕐</span>' +
        '<div><b>Agora: ' + UI.esc(textoRelogio()) + '</b>' +
        '<div class="txt-sub">' + (s.relogio ? 'Horário simulado.' : 'Horário real do computador.') + '</div></div></div>' +
      (sugeridas.length ? '<div class="field"><label>Pular para o início de uma atividade</label><div class="stack">' +
        sugeridas.map(a => '<button class="btn btn-block" style="justify-content:flex-start;text-align:left" data-ir-hora="' + a.id + '">' +
          '<span>' + UI.cat(a.categoria).ic + '</span><span style="flex:1">' + UI.esc(a.titulo.length > 46 ? a.titulo.slice(0, 44) + '…' : a.titulo) +
          '<span class="txt-sub" style="display:block">' + DB.fmtData(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</span></span></button>').join('') +
        '</div></div>' : '') +
      '<div class="field"><label>Ou escolha data e hora</label><input type="datetime-local" id="relCustom" value="' +
        UI.paraInput(DB.iso(DB.agora())) + '"></div>',
    acoes: '<button class="btn" id="relReal">Voltar ao horário real</button>' +
           '<button class="btn" data-fechar>Fechar</button>' +
           '<button class="btn btn-primary" id="relOk">Aplicar horário</button>',
    aoAbrir: ov => {
      const aplicar = (iso) => {
        DB.definirRelogio(iso);
        App.alertaDispensado = {};
        UI.fecharModal();
        UI.toast(iso ? 'Horário simulado: ' + textoRelogio() : 'Voltou ao horário real.', 'ok');
        App.render();
      };
      ov.querySelectorAll('[data-ir-hora]').forEach(b => b.onclick = () => {
        const a = DB.atividade(b.dataset.irHora);
        const d = new Date(a.inicio); d.setMinutes(d.getMinutes() + 5);   // 5 min após começar
        aplicar(DB.iso(d));
      });
      ov.querySelector('#relOk').onclick = () => aplicar(ov.querySelector('#relCustom').value);
      ov.querySelector('#relReal').onclick = () => aplicar(null);
    }
  });
}
