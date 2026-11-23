/* ============================================================
   F04 — Eventos e atividades: lista, menu de ações, cancelamento e comunicado
   ============================================================ */
/* ============================================================
   F04 — Eventos e atividades
   ============================================================ */
Views.admin_eventos = function () {
  return {
    titulo: 'Eventos e atividades',
    crumb: 'Professor',
    sub: null,
    acoes: App.pode('criarEvento')
      ? '<button class="btn" id="novoEvento">+ Novo evento</button>' +
        '<button class="btn btn-primary" id="novaAtividade">+ Nova atividade</button>'
      : '',
    html: function () {
      const s = DB.state();
      let h = '';
      s.eventos.forEach(ev => {
        const atvs = DB.atividadesDoEvento(ev.id);
        const ind = DB.indicadores(ev.id);
        h += '<div class="card" style="margin-bottom:18px"><div class="card-head">' +
          '<div style="width:5px;height:34px;border-radius:3px;background:' + ev.cor + '"></div>' +
          '<div><h2>' + E(ev.titulo) + '</h2><div class="sub">' + E(ev.sigla) + ' · ' +
            UI.dataCalendario(ev.dataInicio) + ' a ' + UI.dataCalendario(ev.dataFim) + ' · ' +
            E({ presencial: 'presencial', hibrido: 'híbrido', remoto: 'remoto' }[ev.modalidade] || 'presencial') +
            (ev.voluntariadoHabilitado ? ' · aceita voluntários' : '') + ' · ' +
            'coordenação: ' + E(DB.usuario(ev.organizadorId)?.nome || '—') +
            (function () {
              const eq = DB.organizadoresDoEvento(ev.id).filter(u => u.id !== ev.organizadorId);
              const vol = DB.voluntariosDoEvento(ev.id).length;
              return (eq.length ? ' · equipe: ' + eq.map(u => E(u.nome.split(' ')[0])).join(', ') : '') +
                     (vol ? ' · ' + vol + ' voluntário(s)' : '');
            })() + '</div></div>' +
          '<div class="right">' +
            '<span class="tag">' + ind.inscricoes + ' inscritos</span>' +
            (App.pode('gerenciarEvento') ? '<button class="btn btn-sm" data-edev="' + ev.id + '">Editar evento</button>' : '') +
            (App.pode('criarEvento') ? '<button class="btn btn-sm btn-dark" data-addatv="' + ev.id + '">+ Atividade</button>' : '') +
            (App.pode('cancelarEvento') && ev.status !== 'cancelado' && ev.status !== 'realizado'
              ? '<button class="btn btn-sm btn-danger" data-cxev="' + ev.id + '">Cancelar evento</button>' : '') +
          '</div></div><div class="card-body tight">';
        if (!atvs.length) h += UI.vazio('📭', 'Nenhuma atividade vinculada');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Quando</th><th>Local</th>' +
            '<th class="num">Vagas</th><th>Situação</th><th></th></tr></thead><tbody>';
          atvs.forEach(a => {
            const c = UI.cat(a.categoria);
            const fila = DB.naFila(a.id).length;
            const pres = DB.presencasDaAtividade(a.id).length;
            h += '<tr><td><div style="font-weight:600">' + c.ic + ' ' + E(a.titulo) + '</div>' +
              '<div class="sub">' + c.nome + ' · ' + a.cargaHoraria + 'h' +
              (a.motivoCancelamento ? '<br><span style="color:var(--brand)">Cancelada: ' + E(a.motivoCancelamento) + '</span>' : '') + '</div></td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
              '<td>' + E(UI.local(a)) + '</td>' +
              '<td class="num">' + (a.vagas === null ? '<span class="tag">sem limite</span>' : DB.confirmadas(a.id) + '/' + a.vagas) +
                (fila ? '<div class="sub">' + fila + ' na fila</div>' : '') +
                (pres ? '<div class="sub">' + pres + ' presentes</div>' : '') + '</td>' +
              '<td>' + UI.badgeSituacao(DB.situacao(a)) + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                (App.pode('inscricoes') ? '<a class="btn btn-sm" href="#/admin/inscricoes/' + a.id + '">Gerenciar</a> ' : '') +
                (App.pode('gerenciarEvento') ? '<button class="btn btn-sm" data-edatv="' + a.id + '">Editar</button> ' : '') +
                '<button class="btn btn-sm btn-ghost" data-menu="' + a.id + '">⋯</button>' +
              '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      });
      return h;
    },
    mount: function (root) {
      if (UI.$('#novoEvento')) UI.$('#novoEvento').onclick = () => formEvento(null);
      if (UI.$('#novaAtividade')) UI.$('#novaAtividade').onclick = () => formAtividade(null);
      UI.$$('[data-edev]', root).forEach(b => b.onclick = () => formEvento(DB.evento(b.dataset.edev)));
      UI.$$('[data-addatv]', root).forEach(b => b.onclick = () => formAtividade(null, { eventoId: b.dataset.addatv }));
      UI.$$('[data-edatv]', root).forEach(b => b.onclick = () => formAtividade(DB.atividade(b.dataset.edatv)));
      UI.$$('[data-menu]', root).forEach(b => b.onclick = () => menuAtividade(DB.atividade(b.dataset.menu)));
      UI.$$('[data-cxev]', root).forEach(b => b.onclick = () => formCancelamentoEvento(DB.evento(b.dataset.cxev)));
    }
  };
};

function menuAtividade(a) {
  const inscritos = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: a.titulo, sub: DB.situacao(a) + ' · ' + inscritos + ' inscritos' + (fila ? ' · ' + fila + ' na fila' : ''),
    largura: 'narrow',
    corpo: '<div class="stack">' +
      '<button class="btn btn-block" data-comunicar="1">📣 Comunicar os inscritos</button>' +
      '<a class="btn btn-block" href="#/admin/inscricoes/' + a.id + '">Inscrições e presenças</a>' +
      (App.pode('voluntarios') ? '<button class="btn btn-block" data-addvol="1">🤝 Adicionar voluntário</button>' : '') +
      (a.modalidade !== 'presencial' && a.link && !a.linkLiberadoManualmente
        ? '<button class="btn btn-block" data-liberarlink="1">🔗 Liberar o link agora</button>' : '') +
      (App.pode('gerenciarEvento')
        ? '<div class="divider"></div>' +
          ['aberta:Reabrir inscrições', 'encerrada:Encerrar inscrições', 'realizada:Marcar como realizada']
            .map(o => { const [v, t] = o.split(':');
              return '<button class="btn btn-block" data-st="' + v + '">' + t + '</button>'; }).join('')
        : '') +
      (App.pode('cancelarEvento') && a.status !== 'realizada'
        ? '<button class="btn btn-danger btn-block" data-cancelaratv="1">Cancelar atividade</button>'
        : (a.status === 'realizada' ? UI.alerta('info', 'Atividade já realizada — não pode ser cancelada.') : '')) +
      '</div>',
    acoes: '<button class="btn" data-fechar>Fechar</button>',
    aoAbrir: ov => {
      ov.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
        DB.mudarStatusAtividade(a.id, b.dataset.st);
        if (!(await UI.persistirSupabase())) return;
        App._agendaSincronizando = false;
        UI.fecharModal(); UI.toast('Atividade marcada como ' + b.dataset.st + '.', 'ok'); App.render();
      });
      ov.querySelector('[data-comunicar]').onclick = () => formComunicado(a);
      const bx = ov.querySelector('[data-cancelaratv]');
      if (bx) bx.onclick = () => formCancelamento(a);
      const bv = ov.querySelector('[data-addvol]');
      if (bv) bv.onclick = () => { UI.fecharModal(); formVoluntario(null, { eventoId: a.eventoId, atividadeId: a.id }); };
      const bl = ov.querySelector('[data-liberarlink]');
      if (bl) bl.onclick = async () => {
        const n = DB.liberarLinkAgora(a.id);
        if (!(await UI.persistirSupabase())) return;
        UI.fecharModal(); UI.toast('Link liberado.', 'ok', n + ' inscrito(s) avisado(s).'); App.render();
      };
    }
  });
}

/* ---------- Cancelamento com motivo e aviso automático ---------- */
function formCancelamento(a) {
  const conf = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: 'Cancelar atividade', sub: a.titulo,
    corpo:
      UI.alerta('danger', '<b>' + (conf + fila) + ' pessoa(s)</b> serão avisadas imediatamente: ' + conf +
        ' inscrito(s) confirmado(s)' + (fila ? ' e ' + fila + ' na fila de espera' : '') +
        '. Todas as inscrições serão canceladas e a atividade sai do catálogo.') +
      '<div class="field"><label>Motivo <span class="muted">(aparece no aviso aos alunos)</span></label>' +
      '<textarea id="cxMotivo" placeholder="Ex.: o palestrante precisou desmarcar."></textarea></div>',
    acoes: '<button class="btn" data-fechar>Voltar</button>' +
           '<button class="btn" id="cxRemarcar">Remarcar em vez de cancelar</button>' +
           '<button class="btn btn-primary" id="cxOk">Cancelar atividade e avisar</button>',
    aoAbrir: ov => {
      ov.querySelector('#cxRemarcar').onclick = () => { UI.fecharModal(); formAtividade(a); };
      ov.querySelector('#cxOk').onclick = async () => {
        const motivo = ov.querySelector('#cxMotivo').value.trim();
        const r = DB.cancelarAtividade(a.id, motivo);
        if (r && r.erro) return UI.toast('Não foi possível cancelar', 'danger', r.erro);
        if (!(await UI.persistirSupabase())) return;
        UI.fecharModal();
        UI.toast('Atividade cancelada.', 'warn', r + ' pessoa(s) avisada(s).');
        App._agendaSincronizando = false;
        App.render();
      };
    }
  });
}

/* ---------- Cancelamento do evento inteiro ---------- */
function formCancelamentoEvento(ev) {
  const atvs = DB.atividadesDoEvento(ev.id).filter(a => a.status !== 'cancelada' && a.status !== 'realizada');
  const pessoas = atvs.reduce((n, a) => n + DB.inscricoesDaAtividade(a.id)
    .filter(i => i.status === 'confirmada' || i.status === 'espera').length, 0);
  UI.modal({
    titulo: 'Cancelar o evento inteiro', sub: ev.titulo,
    corpo:
      UI.alerta('danger', '<b>' + atvs.length + ' atividade(s)</b> ainda não realizadas serão canceladas e <b>' +
        pessoas + ' inscrição(ões)</b> serão desfeitas. Todos os envolvidos recebem aviso.') +
      '<ul class="list-clean">' + atvs.map(a => '<li>' + E(a.titulo) + '<div class="sub">' +
        DB.fmtData(a.inicio) + ' · ' + DB.confirmadas(a.id) + ' inscritos</div></li>').join('') + '</ul>' +
      '<div class="divider"></div>' +
      '<div class="field"><label>Motivo <span class="muted">(opcional)</span></label><textarea id="cvMotivo" placeholder="Ex.: greve de transporte na semana do evento."></textarea></div>',
    acoes: '<button class="btn" data-fechar>Voltar</button><button class="btn btn-primary" id="cvOk">Cancelar evento e avisar</button>',
    aoAbrir: ov => ov.querySelector('#cvOk').onclick = async () => {
      const motivo = ov.querySelector('#cvMotivo').value.trim();
      const r = DB.cancelarEvento(ev.id, motivo);
      if (!(await UI.persistirSupabase())) return;
      UI.fecharModal();
      UI.toast('Evento cancelado.', 'warn', r.atividades + ' atividade(s) e ' + r.notificados + ' aviso(s) enviados.');
      App._agendaSincronizando = false;
      App.render();
    }
  });
}

/* ---------- Comunicado livre aos inscritos ---------- */
function formComunicado(a) {
  const conf = DB.inscricoesDaAtividade(a.id).filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
  const fila = DB.naFila(a.id).length;
  UI.modal({
    titulo: 'Comunicar os inscritos', sub: a.titulo,
    corpo:
      '<div class="field"><label>Assunto</label><input type="text" id="cmT" placeholder="Ex.: troca de sala"></div>' +
      '<div class="field"><label>Mensagem</label><textarea id="cmX" placeholder="Ex.: a atividade foi transferida para o Auditório Ruy Barbosa, no Prédio 44."></textarea></div>' +
      (fila ? '<label class="check"><input type="checkbox" id="cmFila" checked><span>Enviar também para as <b>' + fila + '</b> pessoas na fila de espera</span></label>' : '') +
      UI.alerta('info', 'O aviso aparece na caixa de avisos de <b>' + conf + '</b> inscrito(s) assim que você enviar.'),
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="cmOk">Enviar aviso</button>',
    aoAbrir: ov => ov.querySelector('#cmOk').onclick = () => {
      const t = ov.querySelector('#cmT').value.trim(), x = ov.querySelector('#cmX').value.trim();
      if (!t || !x) return UI.toast('Preencha assunto e mensagem.', 'danger');
      const incluiFila = ov.querySelector('#cmFila') ? ov.querySelector('#cmFila').checked : false;
      const n = DB.comunicar(a.id, t, x, incluiFila);
      UI.fecharModal(); UI.toast('Aviso enviado a ' + n + ' pessoa(s).', 'ok'); App.render();
    }
  });
}
