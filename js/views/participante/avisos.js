/* ============================================================
   F16 — Caixa de avisos do aluno
   ============================================================ */
/* ============================================================
   F16 — Avisos ao aluno
   ============================================================ */
Views.avisos = function () {
  return {
    titulo: 'Avisos',
    crumb: App.ehProfessor() ? 'Professor' : 'Aluno',
    acoes: '<button class="btn" id="lerTodos">Marcar todos como lidos</button>',
    html: function () {
      const u = App.usuario;
      const todos = DB.avisosDoUsuario(u.id);
      const naoLidos = todos.filter(a => !a.lida);
      const icones = { inscricao: '✓', fila: '⏳', promocao: '🎉', remarcacao: '📅',
                       cancelamento: '✕', presenca: '📡', certificado: '📜', comunicado: '📣',
                       voluntariado: '🤝', geral: '🔔' };

      let h = '';

      /* pendências que exigem ação do aluno */
      const pendentes = DB.inscricoesDoUsuario(u.id).filter(i => i.reconfirmacaoPendente);
      pendentes.forEach(i => { h += blocoReconfirmacao(DB.atividade(i.atividadeId), i); });

      const emAndamento = App.pendenciasDePresenca();
      emAndamento.forEach(i => {
        const a = DB.atividade(i.atividadeId);
        h += '<div class="reconf" style="border-color:#c7e6d7;background:var(--ok-soft)">' +
          '<div class="t" style="color:#0b5c3a">🔴 "' + E(a.titulo) + '" está acontecendo agora</div>' +
          '<div class="x" style="color:#0b5c3a">Aproxime a carteirinha do leitor da sala.</div>' +
          '<button class="btn btn-primary btn-sm" data-confirmar-presenca="' + i.id + '">Confirmar presença</button></div>';
      });

      h += '<div class="card"><div class="card-head"><div><h2>Caixa de avisos</h2>' +
        '</div></div>' +
        '<div class="card-body tight">';
      if (!todos.length) h += UI.vazio('🔔', 'Nenhum aviso ainda', 'Inscrições, vagas, remarcações e certificados aparecem aqui.');
      else todos.forEach(av => {
        h += '<div class="aviso ' + (av.lida ? '' : 'nova ') + (av.prioridade === 'alta' ? 'alta' : '') + '" data-aviso="' + av.id + '">' +
          '<div class="ai ' + av.tipo + '">' + (icones[av.tipo] || '🔔') + '</div>' +
          '<div class="ac"><div class="at">' + E(av.titulo) +
            (av.lida ? '' : '<span class="novo-dot ' + (av.prioridade === 'alta' ? 'alta' : '') + '"></span>') + '</div>' +
            '<div class="ax">' + E(av.texto) + '</div>' +
            '<div class="aq">' + DB.fmtDataHora(av.quando) + '</div></div>' +
          '<button class="arm" data-rmaviso="' + av.id + '" title="Remover">&times;</button></div>';
      });
      h += '</div></div>';
      return h;
    },
    mount: function (root) {
      ligarReconfirmacao(root);
      UI.$$('[data-confirmar-presenca]', root).forEach(b =>
        b.onclick = () => abrirConfirmacaoPresenca(b.dataset.confirmarPresenca));
      UI.$$('[data-aviso]', root).forEach(el => el.onclick = (e) => {
        if (e.target.closest('[data-rmaviso]')) return;
        const av = DB.state().avisos.find(x => x.id === el.dataset.aviso);
        DB.marcarAvisoLido(av.id);
        if (av.rota) App.ir(av.rota); else App.render();
      });
      UI.$$('[data-rmaviso]', root).forEach(b => b.onclick = (e) => {
        e.stopPropagation(); DB.removerAviso(b.dataset.rmaviso); App.render();
      });
      const lt = UI.$('#lerTodos');
      if (lt) lt.onclick = () => { DB.marcarTodosLidos(App.usuario.id); UI.toast('Avisos marcados como lidos.', 'ok'); App.render(); };
    }
  };
};
