/* ============================================================
   US27 — Relatórios de inscrições, presenças e participação por evento.
   Desenha as abas "Inscrições", "Presenças", "Participação" e "Conferência"
   da tela de Relatórios (js/views/admin/relatorios.js). Os números vêm de
   js/dominio/relatorios.js; aqui só há apresentação.
   ============================================================ */
const RelatoriosEventos = (function () {
  const ABAS = [['inscricoes', 'Inscrições'], ['presencas', 'Presenças'],
                ['participacao', 'Participação'], ['conferencia', 'Conferência']];
  const LIMITE = 200;
  const METODOS = { nfc: 'Carteirinha', qr: 'QR Code', ead: 'EaD', avulso: 'Avulso', manual: 'Manual' };
  const pct = v => (v === null || v === undefined ? '—' : v + '%');
  const opt = (valor, rotulo, sel) => '<option value="' + E(valor) + '"' + (sel === valor ? ' selected' : '') + '>' + E(rotulo) + '</option>';

  /* A atividade escolhida só vale dentro do evento escolhido. */
  function filtroAtual() {
    const f = Object.assign({}, App.relFiltro);
    if (f.atividade) {
      const a = DB.atividade(f.atividade);
      if (!a || (f.evento && a.eventoId !== f.evento)) f.atividade = '';
    }
    return f;
  }

  function barra(f, aba) {
    const atvs = DB.state().atividades.filter(a => !f.evento || a.eventoId === f.evento)
      .sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
    let h = '<div class="filters no-print">' +
      '<select id="hEvento"><option value="">Todos os eventos</option>' + UI.optEventos(f.evento) + '</select>' +
      '<select id="hAtividade"><option value="">Todas as atividades</option>' +
        atvs.map(a => opt(a.id, DB.fmtDataCurta(a.inicio) + ' — ' + a.titulo, f.atividade)).join('') + '</select>' +
      '<select id="hTipo"><option value="">Todos os tipos</option>' +
        Object.keys(UI.CATEGORIAS).map(k => opt(k, UI.CATEGORIAS[k].nome, f.tipo)).join('') + '</select>' +
      '<label class="txt-sub" for="hDe">de</label><input type="date" id="hDe" aria-label="Período: de" value="' + E(f.de || '') + '" style="max-width:160px">' +
      '<label class="txt-sub" for="hAte">até</label><input type="date" id="hAte" aria-label="Período: até" value="' + E(f.ate || '') + '" style="max-width:160px">';
    if (aba === 'inscricoes')
      h += '<select id="hStatus"><option value="">Todas as situações</option>' +
        [['confirmada', 'Confirmadas'], ['espera', 'Em espera'], ['cancelada', 'Canceladas'], ['concluida', 'Concluídas']]
          .map(s => opt(s[0], s[1], f.status)).join('') + '</select>';
    if (aba === 'presencas') {
      h += '<select id="hValidacao"><option value="">Validadas e a validar</option>' +
        opt('validada', 'Só validadas', f.validacao) + opt('a-validar', 'Só a validar', f.validacao) + '</select>' +
        '<select id="hMetodo"><option value="">Todos os métodos</option>' +
        Object.keys(DB.resumoPresencas({}).metodos).map(m => opt(m, METODOS[m] || m, f.metodo)).join('') + '</select>';
    }
    if (aba === 'inscricoes' || aba === 'presencas')
      h += '<input type="search" id="hBusca" placeholder="Buscar por nome ou RA…" value="' + E(f.busca || '') + '">';
    return h + '<button class="btn btn-sm" id="hLimpar">Limpar</button></div>';
  }

  function cartoes(f) {
    const c = DB.consolidado(f);
    return '<div class="grid g4" style="margin-bottom:18px">' +
      stat('Inscrições confirmadas', c.confirmadas, c.espera + ' na fila · ' + c.canceladas + ' canceladas') +
      stat('Ocupação das vagas', pct(c.ocupacao), c.atividades + ' atividade(s) no recorte') +
      stat('Presenças registradas', c.presencas, c.aValidar ? '<b>' + c.aValidar + '</b> aguardando validação' : 'todas validadas') +
      stat('Comparecimento', pct(c.comparecimento), c.certificados + ' certificado(s) emitido(s)') + '</div>';
  }

  function cabecalho(titulo, sub, idCsv) {
    return '<div class="card-head"><div><h2>' + E(titulo) + '</h2>' + (sub ? '<div class="sub">' + E(sub) + '</div>' : '') + '</div>' +
      '<div class="right no-print"><button class="btn btn-sm" id="' + idCsv + '">Exportar CSV</button>' +
      '<button class="btn btn-sm" onclick="window.print()">Imprimir</button></div></div>';
  }
  const nomeEvento = a => { const ev = DB.evento(a.eventoId); return ev ? ev.sigla || ev.titulo : '—'; };
  const celulaAtividade = a => '<td style="font-weight:600">' + E(a.titulo) +
    '<div class="sub">' + E(nomeEvento(a)) + ' · ' + UI.cat(a.categoria).nome + ' · ' + DB.fmtData(a.inicio) + '</div></td>';
  const rodape = (n, total) => total > n
    ? '<div class="txt-sub" style="padding:10px 14px">Exibindo ' + n + ' de ' + total + ' registros. O CSV traz todos.</div>' : '';

  function abaInscricoes(f) {
    const r = DB.resumoInscricoes(f), lista = DB.listaInscritos(f);
    let h = cartoes(f) + '<div class="card" style="margin-bottom:18px">' +
      cabecalho('Inscrições por atividade', 'Vagas, confirmados, fila e cancelamentos', 'relCsvIns') + '<div class="card-body tight">';
    if (!r.linhas.length) return h + UI.vazio('🗂️', 'Nenhuma atividade no período', 'Ajuste os filtros.') + '</div></div>';
    h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th class="num">Vagas</th><th class="num">Confirmadas</th>' +
      '<th class="num">Na fila</th><th class="num">Canceladas</th><th>Ocupação</th><th>Situação</th></tr></thead><tbody>';
    r.linhas.forEach(l => {
      h += '<tr>' + celulaAtividade(l.atividade) + '<td class="num">' + (l.vagas === null ? 'sem limite' : l.vagas) + '</td>' +
        '<td class="num">' + l.confirmadas + '</td><td class="num">' + l.espera + '</td><td class="num">' + l.canceladas + '</td>' +
        '<td style="min-width:120px">' + (l.ocupacao === null ? '<span class="muted">—</span>' :
          l.ocupacao + '%<div class="vagas-bar ' + (l.ocupacao >= 100 ? 'full' : l.ocupacao >= 75 ? 'mid' : '') + '"><i style="width:' + Math.min(100, l.ocupacao) + '%"></i></div>') + '</td>' +
        '<td>' + UI.badgeSituacao(l.situacao) + '</td></tr>';
    });
    h += '</tbody></table></div></div></div>';
    h += '<div class="card"><div class="card-head"><div><h2>Inscritos</h2><div class="sub">' + lista.length + ' inscrição(ões) no recorte</div></div></div><div class="card-body tight">';
    if (!lista.length) return h + UI.vazio('👥', 'Nenhuma inscrição encontrada', 'Ajuste os filtros ou a busca.') + '</div></div>';
    h += '<div class="table-wrap"><table><thead><tr><th>Participante</th><th>RA</th><th>Atividade</th><th>Situação</th><th>Inscrito em</th></tr></thead><tbody>';
    lista.slice(0, LIMITE).forEach(l => {
      h += '<tr><td style="font-weight:600">' + E(l.nome) + '<div class="sub">' + E(l.email) + '</div></td><td class="mono">' + E(l.ra || '—') + '</td>' +
        '<td>' + E(l.atividade.titulo) + '</td><td>' + UI.badgeInscricao(l.inscricao.status) +
        (l.inscricao.status === 'espera' ? '<div class="sub">posição ' + E(l.inscricao.posicao) + '</div>' : '') + '</td>' +
        '<td class="nowrap sub">' + (l.inscricao.criadaEm ? DB.fmtDataHora(l.inscricao.criadaEm) : '—') + '</td></tr>';
    });
    return h + '</tbody></table></div>' + rodape(Math.min(LIMITE, lista.length), lista.length) + '</div></div>';
  }

  function abaPresencas(f) {
    const lista = DB.listaPresencas(f), r = DB.resumoPresencas(f);
    let h = cartoes(f) + '<div class="card">' + cabecalho('Presenças registradas',
      r.total + ' no recorte · ' + r.validadas + ' validadas · ' + r.aValidar + ' a validar' +
      (r.avulsas ? ' · ' + r.avulsas + ' sem inscrição' : ''), 'relCsvPres') + '<div class="card-body tight">';
    if (!lista.length) return h + UI.vazio('📡', 'Nenhuma presença encontrada', 'Ajuste os filtros ou a busca.') + '</div></div>';
    h += '<div class="table-wrap"><table><thead><tr><th>Participante</th><th>RA</th><th>Atividade</th><th>Método</th><th>Horário</th><th>Situação</th></tr></thead><tbody>';
    lista.slice(0, LIMITE).forEach(l => {
      const p = l.presenca;
      h += '<tr><td style="font-weight:600">' + E(l.nome) + (l.avulso ? ' <span class="badge">sem inscrição</span>' : '') + '</td>' +
        '<td class="mono">' + E(l.ra || '—') + '</td><td>' + E(l.atividade.titulo) + '</td>' +
        '<td>' + E(METODOS[p.metodo] || p.metodo) + '</td><td class="nowrap sub">' + (p.horario ? DB.fmtDataHora(p.horario) : '—') +
        (p.foraDaJanela ? '<div class="sub">fora da janela</div>' : '') + '</td>' +
        '<td><span class="badge ' + (p.validada ? 'ok' : 'warn') + '"><i class="dot"></i>' + (p.validada ? 'Validada' : 'A validar') + '</span></td></tr>';
    });
    return h + '</tbody></table></div>' + rodape(Math.min(LIMITE, lista.length), lista.length) + '</div></div>';
  }

  function abaParticipacao(f) {
    const eventos = DB.participacaoPorEvento(f), atvs = DB.participacaoPorAtividade(f);
    let h = cartoes(f);
    if (!atvs.length) return h + '<div class="card"><div class="card-body">' + UI.vazio('🗂️', 'Nenhuma atividade no período', 'Ajuste os filtros.') + '</div></div>';
    h += '<div class="card" style="margin-bottom:18px"><div class="card-head"><div><h2>Consolidado por evento</h2>' +
      '<div class="sub">Participantes únicos contam cada pessoa uma vez, mesmo em várias atividades</div></div></div><div class="card-body tight">' +
      '<div class="table-wrap"><table><thead><tr><th>Evento</th><th class="num">Atividades</th><th class="num">Inscritos</th>' +
      '<th class="num">Presenças</th><th class="num">Participantes únicos</th><th class="num">Comparecimento</th><th class="num">Certificados</th></tr></thead><tbody>' +
      eventos.map(e => '<tr><td style="font-weight:600">' + E(e.evento ? e.evento.titulo : '—') + '</td><td class="num">' + e.atividades + '</td>' +
        '<td class="num">' + e.inscritos + '</td><td class="num">' + e.presentes + '</td><td class="num">' + e.participantesUnicos + '</td>' +
        '<td class="num">' + pct(e.comparecimento) + '</td><td class="num">' + e.certificados + '</td></tr>').join('') +
      '</tbody></table></div></div></div>';
    h += '<div class="card">' + cabecalho('Participação por atividade', 'Inscritos × presentes; as faltas só contam depois que a atividade termina', 'relCsvPart') +
      '<div class="card-body tight"><div class="table-wrap"><table><thead><tr><th>Atividade</th><th class="num">Inscritos</th><th class="num">Presentes</th>' +
      '<th class="num">EaD</th><th class="num">Sem inscrição</th><th class="num">Faltas</th><th class="num">Comparecimento</th><th class="num">Certificados</th></tr></thead><tbody>' +
      atvs.map(l => '<tr>' + celulaAtividade(l.atividade) + '<td class="num">' + l.inscritos + '</td><td class="num">' + l.presentes + '</td>' +
        '<td class="num">' + l.ead + '</td><td class="num">' + l.avulsos + '</td><td class="num">' + (l.faltas === null ? '—' : l.faltas) + '</td>' +
        '<td class="num">' + pct(l.comparecimento) + '</td><td class="num">' + l.certificados + '</td></tr>').join('') +
      '</tbody></table></div></div></div>';
    return h;
  }

  function abaConferencia(f) {
    const achados = DB.conferirDados(f);
    let h = '<div class="card"><div class="card-head"><div><h2>Conferência dos dados</h2>' +
      '<div class="sub">Compara inscrições, presenças e certificados do recorte atual</div></div></div><div class="card-body">';
    if (!achados.length) return h + UI.alerta('ok', '<b>Tudo confere.</b> Nenhuma divergência entre inscrições, presenças e certificados.') + '</div></div>';
    h += UI.alerta('warn', '<b>' + achados.length + ' ponto(s) para revisar.</b> Os de erro pedem correção; os de aviso podem ser exceções legítimas.') +
      '<div class="table-wrap"><table><thead><tr><th>Gravidade</th><th>O que foi encontrado</th><th></th></tr></thead><tbody>' +
      achados.map(a => '<tr><td><span class="badge ' + (a.gravidade === 'erro' ? 'danger' : 'warn') + '">' + (a.gravidade === 'erro' ? 'Erro' : 'Aviso') + '</span></td>' +
        '<td>' + E(a.texto) + '</td><td class="nowrap" style="text-align:right">' +
        (a.atividadeId ? '<a class="btn btn-sm" href="#/admin/inscricoes/' + E(a.atividadeId) + '">Abrir atividade</a>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>';
    return h + '</div></div>';
  }

  function html(aba) {
    const f = filtroAtual();
    return barra(f, aba) + ({ inscricoes: abaInscricoes, presencas: abaPresencas,
      participacao: abaParticipacao, conferencia: abaConferencia }[aba] || abaInscricoes)(f);
  }

  function montar(raiz) {
    const f = filtroAtual();
    [['#hAtividade', 'atividade'], ['#hStatus', 'status'], ['#hValidacao', 'validacao'], ['#hMetodo', 'metodo']].forEach(par => {
      const el = UI.$(par[0], raiz); if (!el) return;
      el.onchange = () => { App.relFiltro = Object.assign({}, App.relFiltro, { [par[1]]: el.value }); App.render(); };
    });
    const busca = UI.$('#hBusca', raiz);
    if (busca) busca.oninput = debounce(() => { App.relFiltro = Object.assign({}, App.relFiltro, { busca: busca.value }); App.render(true); }, 260);
    [['#relCsvIns', 'relatorio-inscricoes.csv', DB.linhasCsvInscricoes], ['#relCsvPres', 'relatorio-presencas.csv', DB.linhasCsvPresencas],
     ['#relCsvPart', 'relatorio-participacao.csv', DB.linhasCsvParticipacao]].forEach(x => {
      const el = UI.$(x[0], raiz); if (el) el.onclick = () => baixarCsv(x[1], x[2](f));
    });
  }

  return { ABAS, html, montar };
})();
