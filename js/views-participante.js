/* ============================================================
   views-participante.js — F05, F06, F07, F08, F10, F15
   ============================================================ */
const Views = window.Views || (window.Views = {});
const E = UI.esc;

/* ============================================================
   F05 — Catálogo e descoberta
   ============================================================ */
Views.catalogo = function (params) {
  const f = App.filtros;
  return {
    titulo: 'Catálogo de eventos',
    crumb: 'Participante',
    html: function () {
      const s = DB.state();
      // US07 — atividades canceladas saem do catálogo (ficam no histórico administrativo)
      let atvs = s.atividades.filter(a => a.status !== 'cancelada');

      if (f.busca) {
        const q = f.busca.toLowerCase();
        atvs = atvs.filter(a => (a.titulo + ' ' + a.descricao + ' ' + (a.convidados || '') + ' ' +
          (DB.evento(a.eventoId)?.titulo || '')).toLowerCase().includes(q));
      }
      if (f.categoria) atvs = atvs.filter(a => a.categoria === f.categoria);
      if (f.modalidade) atvs = atvs.filter(a => a.modalidade === f.modalidade);
      if (f.evento) atvs = atvs.filter(a => a.eventoId === f.evento);
      if (f.periodo === 'futuros') atvs = atvs.filter(a => new Date(a.fim) >= DB.agora());
      if (f.periodo === 'passados') atvs = atvs.filter(a => new Date(a.fim) < DB.agora());
      if (f.periodo === 'disponiveis') atvs = atvs.filter(a => DB.situacao(a) === 'aberta');
      atvs.sort((a, b) => a.inicio < b.inicio ? -1 : 1);

      const proximos = s.eventos.filter(e => new Date(e.dataFim) >= DB.agora() && e.status !== 'cancelado');

      let h = '';

      /* destaque dos eventos principais */
      h += '<h2 style="margin-bottom:12px">Eventos em cartaz</h2><div class="ev-grid" style="margin-bottom:26px">';
      proximos.forEach(ev => {
        const lista = DB.atividadesDoEvento(ev.id);
        const abertas = lista.filter(a => DB.situacao(a) === 'aberta').length;
        h += '<div class="ev-card" data-ir="#/evento/' + ev.id + '">' +
          '<div class="ev-cover" style="background:linear-gradient(135deg,' + ev.cor + ',' + sombra(ev.cor) + ')">' +
            '<span class="when">' + DB.fmtDataCurta(ev.dataInicio) + ' – ' + DB.fmtDataCurta(ev.dataFim) + '</span>' +
            '<span class="kind">' + E(ev.sigla) + '</span></div>' +
          '<div class="ev-body"><div class="ttl">' + E(ev.titulo) + '</div></div>' +
          '<div class="ev-foot"><span class="tag">' + lista.length + ' atividades</span>' +
            (abertas ? '<span class="badge ok"><i class="dot"></i>' + abertas + ' com inscrição</span>' : '') +
            '<span class="right muted">→</span></div></div>';
      });
      h += '</div>';

      /* filtros */
      h += '<h2 style="margin-bottom:12px">Todas as atividades</h2>';
      h += '<div class="filters">' +
        '<input type="search" id="fBusca" placeholder="Buscar atividade ou palestrante…" value="' + E(f.busca || '') + '">' +
        '<select id="fCategoria"><option value="">Todos os tipos</option>' +
          Object.keys(UI.CATEGORIAS).map(k => '<option value="' + k + '"' + (f.categoria === k ? ' selected' : '') + '>' + UI.CATEGORIAS[k].nome + '</option>').join('') + '</select>' +
        '<select id="fPeriodo">' +
          [['futuros','Próximas'],['disponiveis','Com vaga'],['passados','Já realizadas'],['','Todas']]
            .map(o => '<option value="' + o[0] + '"' + (f.periodo === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
        (f.evento ? '<button class="btn btn-sm" id="fLimpar">Limpar filtros</button>' : '') +
        '<span class="right muted">' + atvs.length + ' atividade(s)</span>' +
        '</div>';

      h += atvs.length ? '<div class="ev-grid">' + atvs.map(cardAtividade).join('') + '</div>'
                       : UI.vazio('🔎', 'Nenhuma atividade encontrada', 'Ajuste os filtros para ver outras opções.');
      return h;
    },
    mount: function (root) {
      const set = (id, campo) => {
        const el = UI.$('#' + id, root); if (!el) return;
        el.onchange = () => { App.filtros[campo] = el.value; App.render(); };
        if (el.type === 'search') el.oninput = debounce(() => { App.filtros[campo] = el.value; App.render(true); }, 260);
      };
      set('fBusca', 'busca'); set('fCategoria', 'categoria'); set('fPeriodo', 'periodo');
      const lp = UI.$('#fLimpar', root);
      if (lp) lp.onclick = () => { App.filtros = { periodo: 'futuros' }; App.render(); };
    }
  };
};

function sombra(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - 45), g = Math.max(0, ((n >> 8) & 255) - 35), b = Math.max(0, (n & 255) - 25);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function debounce(fn, ms) { let t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

function cardAtividade(a) {
  const ev = DB.evento(a.eventoId);
  const sit = DB.situacao(a);
  const c = UI.cat(a.categoria), m = UI.mod(a.modalidade);
  const minha = App.usuario ? DB.inscricaoAtiva(a.id, App.usuario.id) : null;
  return '<div class="ev-card" data-ir="#/atividade/' + a.id + '">' +
    '<div class="ev-cover" style="background:linear-gradient(135deg,' + (ev ? ev.cor : '#444') + ',' + sombra(ev ? ev.cor : '#444444') + ')">' +
      '<span class="when">' + DB.fmtDataCurta(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</span>' +
      '<span class="kind">' + c.ic + ' ' + c.nome + '</span></div>' +
    '<div class="ev-body">' +
      '<div class="ttl">' + E(a.titulo) + '</div>' +
      '<div class="ev-meta">' +
        '<div><span>🗓️</span>' + E(DB.fmtPeriodo(a.inicio, a.fim)) + '</div>' +
        '<div><span>' + m.ic + '</span>' + E(UI.local(a)) + '</div>' +
      '</div>' +
      UI.barraVagas(a) +
    '</div>' +
    '<div class="ev-foot">' + UI.badgeSituacao(sit) +
      (minha ? UI.badgeInscricao(minha.status) : '') +
      '<span class="right muted">' + a.cargaHoraria + 'h</span></div></div>';
}

/* ============================================================
   Detalhe do evento
   ============================================================ */
Views.evento = function (params) {
  const ev = DB.evento(params.id);
  if (!ev) return { titulo: 'Evento não encontrado', html: () => UI.vazio('❓', 'Evento não encontrado') };
  return {
    titulo: ev.titulo, crumb: 'Catálogo · ' + ev.sigla,
    sub: ev.descricao,
    html: function () {
      const atvs = DB.atividadesDoEvento(ev.id);
      const ind = DB.indicadores(ev.id);
      let h = '<div class="grid g-2-1">';
      h += '<div><div class="card"><div class="card-head"><div><h2>Programação</h2>' +
        '<div class="sub">' + atvs.length + ' atividades</div></div></div>' +
        '<div class="card-body tight">';
      if (!atvs.length) h += UI.vazio('📭', 'Nenhuma atividade cadastrada ainda');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Data e horário</th><th>Local</th><th class="num">Vagas</th><th>Situação</th></tr></thead><tbody>';
        atvs.forEach(a => {
          const c = UI.cat(a.categoria);
          h += '<tr style="cursor:pointer" data-ir="#/atividade/' + a.id + '">' +
            '<td><div style="font-weight:600">' + c.ic + ' ' + E(a.titulo) + '</div>' +
              '<div class="sub">' + c.nome + ' · ' + a.cargaHoraria + 'h' + (a.convidados ? ' · ' + E(a.convidados) : '') + '</div></td>' +
            '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
            '<td>' + UI.mod(a.modalidade).ic + ' ' + E(UI.local(a)) + '</td>' +
            '<td class="num nowrap">' + (a.vagas === null ? '<span class="tag">ilimitado</span>' : DB.confirmadas(a.id) + '/' + a.vagas) + '</td>' +
            '<td>' + UI.badgeSituacao(DB.situacao(a)) + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div></div>';

      h += '<div class="stack">' +
        '<div class="card"><div class="card-head"><h2>Sobre o evento</h2></div><div class="card-body">' +
          '<dl class="kv">' +
            '<dt>Período</dt><dd>' + DB.fmtData(ev.dataInicio) + ' a ' + DB.fmtData(ev.dataFim) + '</dd>' +
            '<dt>Situação</dt><dd>' + E(ev.status) + '</dd>' +
            '<dt>Público</dt><dd>' + E(ev.publico) + '</dd>' +
            '<dt>Coordenação</dt><dd>' + E(DB.usuario(ev.organizadorId)?.nome || '—') + '</dd>' +
          '</dl></div></div>' +
        '<div class="grid g2">' +
          stat('Atividades', ind.atividades) + stat('Inscritos', ind.inscricoes) +
          stat('Presenças', ind.presentes) + stat('Certificados', ind.certificados) +
        '</div>' +
        (DB.state().evidencias.filter(x => x.eventoId === ev.id).length ?
          '<div class="card"><div class="card-head"><h2>Registro do evento</h2></div><div class="card-body">' +
          '<div class="photo-grid">' + DB.state().evidencias.filter(x => x.eventoId === ev.id).slice(0, 4).map(fotoMini).join('') + '</div></div></div>' : '') +
        '</div>';
      h += '</div>';
      return h;
    }
  };
};

function stat(lb, vl, hint) {
  return '<div class="stat"><div class="lb">' + E(lb) + '</div><div class="vl">' + vl + '</div>' +
    (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>';
}
function fotoMini(ev) {
  const src = ev.dataUrl || placeholderFoto(ev);
  return '<div class="photo"><img src="' + src + '" alt="' + E(ev.descricao) + '">' +
    '<div class="cap">' + E(ev.descricao || ev.nome) + '<div class="sub">' + DB.fmtData(ev.criadaEm) + '</div></div></div>';
}
function placeholderFoto(ev) {
  const cor = ev.cor || '#5a6472';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">' +
    '<rect width="320" height="200" fill="' + cor + '" opacity="0.16"/>' +
    '<rect width="320" height="200" fill="none"/>' +
    '<circle cx="160" cy="86" r="30" fill="' + cor + '" opacity="0.34"/>' +
    '<rect x="70" y="130" width="180" height="10" rx="5" fill="' + cor + '" opacity="0.28"/>' +
    '<rect x="105" y="150" width="110" height="8" rx="4" fill="' + cor + '" opacity="0.2"/></svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

/* ============================================================
   F06/F07/F15 — Detalhe da atividade e inscrição
   ============================================================ */
Views.atividade = function (params) {
  const a = DB.atividade(params.id);
  if (!a) return { titulo: 'Atividade não encontrada', html: () => UI.vazio('❓', 'Atividade não encontrada') };
  const ev = DB.evento(a.eventoId);
  return {
    titulo: a.titulo,
    crumb: 'Catálogo · ' + (ev ? ev.sigla : ''),
    html: function () {
      const sit = DB.situacao(a);
      const minha = App.usuario ? DB.inscricaoAtiva(a.id, App.usuario.id) : null;
      const loc = DB.local(a.localId);
      const rest = DB.vagasRestantes(a);
      const c = UI.cat(a.categoria), m = UI.mod(a.modalidade);
      const acesso = DB.linkLiberado(a);   // US25 — regra definida pelo organizador

      let h = '<div class="grid g-2-1">';

      /* coluna principal */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-body">' +
        '<div class="inline" style="margin-bottom:10px">' + UI.badgeSituacao(sit) +
          '<span class="tag">' + c.ic + ' ' + c.nome + '</span>' +
          '<span class="tag">' + a.cargaHoraria + 'h</span>' +
        '</div>' +
        '<h1 style="margin-bottom:8px">' + E(a.titulo) + '</h1>' +
        '<p class="muted" style="font-size:14px;line-height:1.65">' + E(a.descricao) + '</p>' +
        (a.convidados ? '<p style="font-size:13.5px;margin-top:10px"><b>Com:</b> ' + E(a.convidados) + '</p>' : '') +
        (ev ? '<p style="margin-top:12px"><a href="#/evento/' + ev.id + '">Ver a programação completa do ' + E(ev.sigla) + ' →</a></p>' : '') +
        '</div></div>';

      /* informações de local / acesso */
      h += '<div class="card"><div class="card-head"><h2>Quando e onde</h2></div><div class="card-body">' +
        '<dl class="kv">' +
        '<dt>Data</dt><dd>' + DB.fmtDiaSemana(a.inicio) + ', ' + DB.fmtData(a.inicio) + '</dd>' +
        '<dt>Horário</dt><dd>' + DB.fmtHora(a.inicio) + ' às ' + DB.fmtHora(a.fim) + '</dd>' +
        (a.modalidade !== 'digital' && loc
          ? '<dt>Local</dt><dd>' + E(loc.nome) + '<div class="txt-sub">' + E(loc.predio) + ' · ' + E(loc.sala) + '</div></dd>'
          : '<dt>Onde</dt><dd>' + m.ic + ' ' + m.nome + '</dd>') +
        '</dl>';

      /* US25 — link liberado no momento apropriado, conforme regra do organizador */
      if (a.modalidade !== 'presencial' && a.link) {
        h += '<div class="divider"></div>';
        if (!minha || minha.status !== 'confirmada') {
          h += UI.alerta('info', 'O link aparece aqui para quem tem inscrição confirmada.');
        } else if (!acesso.liberado) {
          h += UI.alerta('info', 'Link liberado a partir de <b>' + DB.fmtDataHora(acesso.abre) + '</b>.');
        } else {
          h += UI.alerta('ok', 'Acesso liberado: <a href="' + E(a.link) + '" target="_blank" rel="noopener">' + E(a.link) + '</a>');
        }
      }
      if (a.modalidade !== 'digital' && loc) h += '<div class="divider"></div>' + mapaCampus(loc);
      h += '</div></div>';
      h += '</div>';

      /* coluna lateral — inscrição */
      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><h2>Inscrição</h2></div><div class="card-body">';
      h += '<div style="margin-bottom:12px">' + UI.barraVagas(a) + '</div>';

      if (!App.usuario) {
        h += UI.alerta('info', 'Identifique-se para se inscrever.');
      } else if (App.ehProfessor()) {
        h += UI.alerta('info', 'Perfil administrativo — veja a <a href="#/admin/inscricoes/' + a.id + '">gestão de inscrições</a>.');
      } else if (minha) {
        if (minha.reconfirmacaoPendente) h += blocoReconfirmacao(a, minha);

        h += UI.alerta(minha.status === 'confirmada' ? 'ok' : (minha.status === 'espera' ? 'warn' : 'info'),
          minha.status === 'confirmada' ? 'Sua inscrição está <b>confirmada</b>.' :
          minha.status === 'espera' ? 'Na <b>fila de espera</b> — posição <b>' + minha.posicao + '</b> de ' +
            DB.naFila(a.id).length + '.' :
          'Participação <b>concluída</b>.');

        const pres = DB.presencaDe(a.id, App.usuario.id);
        if (minha.status === 'confirmada' && !pres) {
          h += blocoJanelaCheckin(a, minha);
          h += '<div class="qr-box" style="margin:12px 0">' + UI.qrSvg(minha.codigoCheckin, 150) +
            '<div class="qr-code-txt">' + E(minha.codigoCheckin) + '</div>' +
            '<div class="txt-sub" style="margin-top:5px">Alternativa ao crachá</div></div>';
        }
        if ((minha.status === 'confirmada' || minha.status === 'espera') && !pres) {
          if (a.permiteCancelamento)
            h += '<button class="btn btn-danger btn-block" data-cancelar="' + minha.id + '">Cancelar inscrição</button>';
          else h += '<div class="txt-sub">Esta atividade não permite cancelamento.</div>';
        }
        if (pres) {
          const cert = DB.certificadoDe(a.id, App.usuario.id);
          h += '<div class="divider"></div>' +
            UI.alerta(pres.validada ? 'ok' : 'warn',
              pres.validada
                ? 'Presença confirmada às <b>' + DB.fmtHora(pres.horario) + '</b> pela ' + (pres.metodo === 'nfc' ? 'carteirinha' : pres.metodo.toUpperCase()) + '.'
                : 'Presença registrada às <b>' + DB.fmtHora(pres.horario) + '</b>, <b>aguardando validação</b> do professor.');
          if (cert) h += '<a class="btn btn-dark btn-block" href="#/certificado/' + cert.id + '">Ver certificado</a>';
        }
      } else if (sit === 'aberta') {
        h += '<button class="btn btn-primary btn-block" data-inscrever="' + a.id + '">Inscrever-se</button>';
      } else if (sit === 'lotada' && a.filaHabilitada) {
        const fila = DB.naFila(a.id).length;
        h += UI.alerta('warn', 'Lotada. Na fila de espera você entraria na posição <b>' + (fila + 1) + '</b> — ' +
          'quem sai libera a vaga para o primeiro da fila.');
        h += '<button class="btn btn-dark btn-block" data-inscrever="' + a.id + '">Entrar na fila de espera</button>';
      } else if (sit === 'lotada') {
        h += UI.alerta('warn', 'Lotada, sem fila de espera. Acompanhe o catálogo: se as vagas forem ampliadas, ela reabre.');
      } else if (sit === 'cancelada') {
        h += UI.alerta('danger', 'Esta atividade foi <b>cancelada</b> pela organização.' +
          (a.motivoCancelamento ? ' Motivo: ' + E(a.motivoCancelamento) + '.' : ''));
      } else {
        h += UI.alerta('info', 'Esta atividade está <b>' + sit + '</b> e não aceita novas inscrições.');
      }
      h += '</div></div>';

      h += '</div></div>';
      return h;
    },
    mount: function (root) {
      const bi = UI.$('[data-inscrever]', root);
      if (bi) bi.onclick = () => {
        const r = DB.inscrever(a.id, App.usuario.id);
        if (!r.ok) UI.toast(r.msg, 'danger');
        else UI.toast(r.msg, r.tipo === 'espera' ? 'warn' : 'ok');
        App.render();
      };
      ligarReconfirmacao(root);
      const bp = UI.$('[data-confirmar-presenca]', root);
      if (bp) bp.onclick = () => abrirConfirmacaoPresenca(bp.dataset.confirmarPresenca);
      const bc = UI.$('[data-cancelar]', root);
      if (bc) bc.onclick = () => UI.confirmar('Cancelar inscrição',
        'Cancelar sua inscrição em <b>' + E(a.titulo) + '</b>? A vaga vai para o primeiro da fila.',
        () => {
          const r = DB.cancelar(bc.dataset.cancelar, 'participante');
          if (!r.ok) return UI.toast(r.msg, 'danger');
          UI.toast(r.msg, 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila de espera.' : null);
          App.render();
        }, 'Cancelar inscrição', true);
    }
  };
};

/* ============================================================
   Campus Higienópolis — mapa oficial da universidade
   Imagem: img/mapa-campus.jpg (recorte do mapa publicado pelo Mackenzie).
   As posições abaixo são as dos marcadores numerados no próprio mapa.
   ============================================================ */
const PREDIOS = {
  'Prédio 19': { x: 42.2, y: 15.8, portaria: 'Portaria 01 ou 02 — Rua Itambé' },
  'Prédio 20': { x: 50.0, y: 26.4, portaria: 'Portaria 02 — Rua Itambé' },
  'Prédio 30': { x: 58.7, y: 46.1, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 31': { x: 71.1, y: 47.6, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 33': { x: 74.7, y: 54.3, portaria: 'Portaria 03 — Rua Maria Antônia' },
  'Prédio 41': { x: 90.2, y: 90.3, portaria: 'Portaria 07 — Rua da Consolação' },
  'Prédio 45': { x: 33.0, y: 21.8, portaria: 'Portaria 05 — Rua Piauí' },
  'Prédio 50': { x: 30.6, y: 59.4, portaria: 'Portaria 06 — Rua Piauí' }
};
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent('Universidade Presbiteriana Mackenzie, Rua da Consolação, 930, São Paulo');

function mapaCampus(loc) {
  const pos = PREDIOS[loc.predio];
  const pin = pos
    ? '<span class="mapa-pin" style="left:' + pos.x + '%;top:' + pos.y + '%">' +
        '<i></i><b>' + E(loc.predio) + '</b></span>'
    : '';

  return '<div class="mapa">' +
      '<img src="img/mapa-campus.jpg" alt="Mapa do campus Higienópolis da Universidade Presbiteriana Mackenzie" loading="lazy">' +
      pin +
      '<a class="mapa-zoom" href="img/mapa-campus-completo.jpg" target="_blank" rel="noopener" title="Abrir o mapa completo">⤢</a>' +
    '</div>' +
    '<div class="txt-sub" style="margin-top:9px;line-height:1.65">' +
      '<b>' + E(loc.predio) + '</b>' + (loc.edificio ? ' — ' + E(loc.edificio) : '') + ', ' + E(loc.sala) + '.' +
      (pos ? '<br>Entre pela <b>' + E(pos.portaria) + '</b>.' : '') +
      '<br><a href="img/mapa-campus-completo.jpg" target="_blank" rel="noopener">Mapa completo do campus</a>' +
      ' · <a href="' + MAPS_URL + '" target="_blank" rel="noopener">Abrir no Google Maps</a>' +
    '</div>';
}

/* ============================================================
   F08 — Área do participante
   ============================================================ */
Views.minhas = function (params) {
  return {
    titulo: 'Minha área',
    crumb: 'Participante',
    html: function () {
      const u = App.usuario;
      if (!u) return UI.vazio('🔒', 'Identifique-se para acessar sua área');
      const ins = DB.inscricoesDoUsuario(u.id);
      const aba = App.aba || 'inscricoes';

      let h = '';

      /* pendências que exigem ação do aluno agora */
      App.pendenciasDePresenca().forEach(i => {
        const at = DB.atividade(i.atividadeId);
        h += '<div class="reconf" style="border-color:#c7e6d7;background:var(--ok-soft)">' +
          '<div class="t" style="color:#0b5c3a">🔴 "' + E(at.titulo) + '" está acontecendo agora</div>' +
          '<div class="x" style="color:#0b5c3a">Aproxime a carteirinha do leitor da sala até ' +
          DB.fmtHora(DB.janelaCheckin(at).fecha) + '.</div>' +
          '<button class="btn btn-primary btn-sm" data-confirmar-presenca="' + i.id + '">📡 Confirmar presença</button></div>';
      });
      ins.filter(i => i.reconfirmacaoPendente).forEach(i => {
        h += blocoReconfirmacao(DB.atividade(i.atividadeId), i);
      });

      h += '<div class="tabs">' +
        [['inscricoes', 'Minhas inscrições'], ['cracha', 'Meu identificador'],
         ['certificados', 'Certificados'], ['ac', 'Atividades complementares']]
          .map(t => '<button data-aba="' + t[0] + '" class="' + (aba === t[0] ? 'active' : '') + '">' + t[1] + '</button>').join('') +
        '</div>';

      if (aba === 'inscricoes') {
        h += '<div class="card"><div class="card-head"><div><h2>Inscrições e reservas</h2>' +
          '</div></div><div class="card-body tight">';
        if (!ins.length) h += UI.vazio('📭', 'Você ainda não tem inscrições', 'Explore o catálogo de eventos da FCI.');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Quando</th><th>Local / acesso</th><th>Situação</th><th></th></tr></thead><tbody>';
          ins.forEach(i => {
            const a = DB.atividade(i.atividadeId); if (!a) return;
            const pres = DB.presencaDe(a.id, u.id);
            const presente = !!pres;
            const cert = DB.certificadoDe(a.id, u.id);
            const podeCancelar = (i.status === 'confirmada' || i.status === 'espera') && a.permiteCancelamento && !presente;
            const janela = DB.janelaCheckin(a);
            const podeConfirmar = i.status === 'confirmada' && !presente && janela.aberta;
            h += '<tr><td><a href="#/atividade/' + a.id + '" style="font-weight:600;color:inherit">' + E(a.titulo) + '</a>' +
              '<div class="sub">' + E(DB.evento(a.eventoId)?.sigla || '') + ' · ' + UI.cat(a.categoria).nome + ' · ' + a.cargaHoraria + 'h' +
              (i.status === 'espera' ? ' · <b>posição ' + i.posicao + ' na fila</b>' : '') + '</div></td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '<div class="sub">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) + '</div></td>' +
              '<td>' + UI.mod(a.modalidade).ic + ' ' + E(UI.local(a)) +
                (i.status === 'confirmada' && DB.linkLiberado(a).liberado
                  ? '<div class="sub"><a href="' + E(a.link) + '" target="_blank" rel="noopener">Entrar na sala</a></div>' : '') + '</td>' +
              '<td>' + UI.badgeInscricao(i.status) +
                (i.reconfirmacaoPendente ? ' <span class="badge warn">remarcada</span>' : '') +
                (presente ? (pres.validada ? ' <span class="badge ok">presente</span>'
                                           : ' <span class="badge warn">presença a validar</span>') : '') + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                (podeConfirmar ? '<button class="btn btn-sm btn-primary" data-confirmar-presenca="' + i.id + '">📡 Confirmar presença</button> ' : '') +
                (cert ? '<a class="btn btn-sm" href="#/certificado/' + cert.id + '">Certificado</a> ' : '') +
                (podeCancelar ? '<button class="btn btn-sm btn-danger" data-cancelar="' + i.id + '">Cancelar</button>' : '') +
              '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }

      if (aba === 'cracha') {
        const ativas = ins.filter(i => i.status === 'confirmada' && new Date(DB.atividade(i.atividadeId).fim) >= DB.agora());
        h += '<div class="grid g-1-2">';
        h += '<div class="card"><div class="card-head"><div><h2>Crachá institucional</h2><div class="sub">Leitura por NFC/MIFARE</div></div></div><div class="card-body">' +
          '<div class="badge-nfc"><span class="wave">📡</span><div><div style="font-weight:600">UID do cartão</div>' +
          '<div class="mono">' + E(u.cracha) + '</div></div></div>' +
          '<div class="txt-sub" style="margin-top:10px">No horário da atividade, aproxime a carteirinha do leitor da sala: o chip identifica seu RA e registra a presença.</div>' +
          '<div class="divider"></div><dl class="kv"><dt>Nome</dt><dd>' + E(u.nome) + '</dd>' +
          (u.ra ? '<dt>RA</dt><dd class="mono">' + E(u.ra) + '</dd>' : '') +
          '<dt>Unidade</dt><dd>' + E(u.unidade) + '</dd></dl></div></div>';

        h += '<div class="card"><div class="card-head"><h2>Identificadores de check-in</h2></div><div class="card-body">';
        if (!ativas.length) h += UI.vazio('🎫', 'Nenhuma atividade futura confirmada');
        else {
          h += '<div class="grid g2">';
          ativas.forEach(i => {
            const a = DB.atividade(i.atividadeId);
            h += '<div class="qr-box">' + UI.qrSvg(i.codigoCheckin, 140) +
              '<div class="qr-code-txt">' + E(i.codigoCheckin) + '</div>' +
              '<div class="txt-sub" style="margin-top:6px;font-weight:600">' + E(a.titulo) + '</div>' +
              '<div class="txt-sub">' + DB.fmtData(a.inicio) + ' · ' + DB.fmtHora(a.inicio) + '</div></div>';
          });
          h += '</div>';
          h += '<div class="txt-sub" style="margin-top:12px">No protótipo, quem vale é o código escrito abaixo do QR.</div>';
        }
        h += '</div></div></div>';
      }

      if (aba === 'certificados') {
        const certs = DB.certificadosDoUsuario(u.id);
        h += '<div class="card"><div class="card-head"><h2>Meus certificados</h2></div><div class="card-body tight">';
        if (!certs.length) h += UI.vazio('📜', 'Nenhum certificado ainda', 'Eles aparecem quando a presença é validada.');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Evento</th><th>Data</th><th class="num">Carga horária</th><th>Código</th><th></th></tr></thead><tbody>';
          certs.forEach(c => {
            const a = DB.atividade(c.atividadeId);
            h += '<tr><td style="font-weight:600">' + E(a.titulo) + '</td>' +
              '<td class="sub">' + E(DB.evento(a.eventoId)?.titulo || '—') + '</td>' +
              '<td class="nowrap">' + DB.fmtData(a.inicio) + '</td>' +
              '<td class="num">' + c.cargaHoraria + 'h</td>' +
              '<td class="mono">' + E(c.codigo) + '</td>' +
              '<td style="text-align:right"><a class="btn btn-sm btn-dark" href="#/certificado/' + c.id + '">Abrir PDF</a></td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }

      if (aba === 'ac') {
        const linhas = DB.registrosAC(u.id);
        const totalAC = DB.totalHorasAC(u.id, 'ac');
        const totalAPO = DB.totalHorasAC(u.id, 'apo');
        h += '<div class="grid g2" style="margin-bottom:16px">' +
          stat('Horas de AC', totalAC + 'h', 'participação e voluntariado') +
          stat('Horas de APO', totalAPO + 'h', 'stricto sensu') + '</div>';
        h += '<div class="card"><div class="card-head"><div><h2>Extrato de participação</h2></div>' +
          '<div class="right"><button class="btn btn-sm" onclick="window.print()">Imprimir extrato</button></div></div><div class="card-body tight">';
        if (!linhas.length) h += UI.vazio('🧾', 'Nenhum registro ainda');
        else {
          h += '<div class="table-wrap"><table><thead><tr><th>Data</th><th>Evento</th><th>Atividade / função</th><th>Origem</th><th>Tipo</th><th class="num">Horas</th><th>Comprovante</th></tr></thead><tbody>';
          linhas.forEach(l => {
            h += '<tr><td class="nowrap">' + DB.fmtData(l.data) + '</td>' +
              '<td class="sub">' + E(l.evento) + '</td>' +
              '<td style="font-weight:550">' + E(l.atividade) + '</td>' +
              '<td>' + ({ voluntariado: '<span class="badge brand">Voluntariado</span>',
                          manual: '<span class="badge">Lançamento manual</span>' }[l.origem] ||
                        '<span class="badge info">Participação</span>') +
                (l.pendente ? ' <span class="badge warn">pendente</span>' : '') + '</td>' +
              '<td><span class="tag">' + (l.tipo === 'apo' ? 'APO' : 'AC') + '</span></td>' +
              '<td class="num">' + l.horas + 'h</td>' +
              '<td class="mono sub">' + (l.comprovante ? E(l.comprovante) : '—') + '</td></tr>';
          });
          h += '</tbody></table></div>';
        }
        h += '</div></div>';
      }
      return h;
    },
    mount: function (root) {
      UI.$$('[data-aba]', root).forEach(b => b.onclick = () => { App.aba = b.dataset.aba; App.render(); });
      ligarReconfirmacao(root);
      UI.$$('[data-confirmar-presenca]', root).forEach(b =>
        b.onclick = () => abrirConfirmacaoPresenca(b.dataset.confirmarPresenca));
      UI.$$('[data-cancelar]', root).forEach(b => b.onclick = () => {
        const i = DB.state().inscricoes.find(x => x.id === b.dataset.cancelar);
        const a = DB.atividade(i.atividadeId);
        UI.confirmar('Cancelar inscrição', 'Cancelar sua inscrição em <b>' + E(a.titulo) + '</b>?', () => {
          const r = DB.cancelar(b.dataset.cancelar, 'participante');
          if (!r.ok) return UI.toast(r.msg, 'danger');
          UI.toast(r.msg, 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila.' : null);
          App.render();
        }, 'Cancelar inscrição', true);
      });
    }
  };
};

/* ============================================================
   F10 — Certificado (visualização / impressão em PDF)
   ============================================================ */
Views.certificado = function (params) {
  const c = DB.certificado(params.id);
  if (!c) return { titulo: 'Certificado', html: () => UI.vazio('❓', 'Certificado não encontrado') };
  const u = DB.usuario(c.usuarioId), a = DB.atividade(c.atividadeId), ev = DB.evento(a.eventoId);
  return {
    titulo: 'Certificado', crumb: 'Documento',
    acoes: '<button class="btn btn-primary" onclick="window.print()">Salvar em PDF / imprimir</button>',
    html: function () {
      return '<div class="no-print" style="margin-bottom:16px">' +
        UI.alerta('info', 'Use <b>Salvar em PDF / imprimir</b> para gerar o arquivo. O código abaixo pode ser conferido em <a href="#/admin/certificados">Certificados → Verificar</a>.') + '</div>' +
        '<div class="cert-sheet">' +
        '<div class="ch"><div class="u">Universidade Presbiteriana Mackenzie</div>' +
        '<div class="u" style="letter-spacing:.08em">Faculdade de Computação e Informática</div>' +
        '<h2>Certificado de Participação</h2></div>' +
        '<div class="txt">Certificamos que</div>' +
        '<div class="who">' + E(u.nome) + '</div>' +
        '<div class="txt">' + (u.ra ? 'RA ' + E(u.ra) + ', ' : '') +
          'participou da atividade <b>' + E(a.titulo) + '</b>' +
          (ev ? ', integrante do evento <b>' + E(ev.titulo) + '</b>' : '') +
          ', realizada em ' + E(DB.fmtData(a.inicio)) + ', na modalidade ' + UI.mod(a.modalidade).nome.toLowerCase() +
          (a.modalidade !== 'digital' && DB.local(a.localId) ? ' (' + E(DB.local(a.localId).nome) + ')' : '') +
          ', com carga horária de <b>' + c.cargaHoraria + ' hora(s)</b>.</div>' +
        '<div class="sig">' +
          '<div class="sigline">Profa. Daniela Ferreira<br><span class="muted">Diretora da FCI</span></div>' +
          '<div class="sigline">Profa. Cássia Moreira<br><span class="muted">Coordenação de Extensão</span></div>' +
        '</div>' +
        '<div class="cert-verify">' + UI.qrSvg(c.codigo, 88) +
          '<div class="info">Código único de verificação<br><b>' + E(c.codigo) + '</b><br>' +
          'Emitido em ' + E(DB.fmtDataHora(c.emitidoEm)) + ' · São Paulo/SP<br>' +
          'Autenticidade conferida pela Coordenação de Extensão da FCI.</div></div>' +
        '</div>';
    }
  };
};

/* ============================================================
   RN17 — Reconfirmação após remarcação de data/horário/local
   ============================================================ */
function blocoReconfirmacao(a, ins) {
  return '<div class="reconf">' +
    '<div class="t">⚠️ Esta atividade foi remarcada</div>' +
    '<div class="x">Agora é <b>' + DB.fmtDiaSemana(a.inicio) + ', ' + DB.fmtData(a.inicio) + '</b>, das <b>' +
      DB.fmtHora(a.inicio) + '</b> às <b>' + DB.fmtHora(a.fim) + '</b>, em <b>' + E(UI.local(a)) + '</b>.<br>' +
      'Você ainda consegue participar?</div>' +
    '<div class="inline">' +
      '<button class="btn btn-primary btn-sm" data-reconfirmar="' + ins.id + '">Sim, continuo indo</button>' +
      '<button class="btn btn-sm btn-danger" data-desistir="' + ins.id + '">Não poderei ir</button>' +
    '</div></div>';
}

function ligarReconfirmacao(root) {
  UI.$$('[data-reconfirmar]', root).forEach(b => b.onclick = () => {
    DB.reconfirmar(b.dataset.reconfirmar);
    UI.toast('Participação reconfirmada. Obrigado!', 'ok');
    App.render();
  });
  UI.$$('[data-desistir]', root).forEach(b => b.onclick = () => {
    const ins = DB.state().inscricoes.find(x => x.id === b.dataset.desistir);
    const a = DB.atividade(ins.atividadeId);
    UI.confirmar('Liberar a vaga',
      'Sua inscrição em <b>' + E(a.titulo) + '</b> será cancelada e a vaga vai para a fila de espera.',
      () => {
        const r = DB.cancelar(b.dataset.desistir, 'participante');
        if (!r.ok) return UI.toast(r.msg, 'danger');
        UI.toast('Vaga liberada.', 'ok', r.promovido ? DB.usuario(r.promovido.usuarioId).nome + ' foi promovido da fila.' : null);
        App.render();
      }, 'Cancelar minha inscrição', true);
  });
}

/* ============================================================
   F09 — Janela de check-in e confirmação pela carteirinha
   ============================================================ */
function blocoJanelaCheckin(a, ins) {
  const j = DB.janelaCheckin(a);
  if (j.aberta) {
    return '<div class="janela aberta" style="margin-bottom:12px"><span class="rel">🔴</span>' +
      '<div><b>A atividade está acontecendo agora</b>' +
      '<div class="txt-sub" style="color:inherit;opacity:.85">Confirme sua presença até ' + DB.fmtHora(j.fecha) + '.</div></div></div>' +
      '<button class="btn btn-primary btn-block" data-confirmar-presenca="' + ins.id + '" style="margin-bottom:10px">' +
      '📡 Confirmar presença com a carteirinha</button>';
  }
  if (j.antesDaHora) {
    const min = j.minutosParaAbrir;
    const quando = min < 60 ? 'em ' + min + ' min'
      : (min < 60 * 24 ? 'às ' + DB.fmtHora(j.abre) : DB.fmtData(j.abre) + ', às ' + DB.fmtHora(j.abre));
    return '<div class="janela" style="margin-bottom:12px"><span class="rel">🕐</span>' +
      '<div><b>Confirmação de presença abre ' + quando + '</b>' +
      '<div class="txt-sub">' + DB.JANELA_ANTES + ' min antes do início — você recebe um aviso.</div></div></div>';
  }
  return '<div class="janela fechada" style="margin-bottom:12px"><span class="rel">🔒</span>' +
    '<div><b>Janela de presença encerrada</b>' +
    '<div class="txt-sub">Fechou às ' + DB.fmtHora(j.fecha) + '. Procure a organização.</div></div></div>';
}

/**
 * Alerta de confirmação de presença.
 * Simula o leitor da sala: o aluno aproxima a carteirinha (chip MIFARE/NFC)
 * e o sistema valida se ele está inscrito e dentro do horário da atividade.
 */
function abrirConfirmacaoPresenca(insId) {
  const ins = DB.state().inscricoes.find(x => x.id === insId);
  if (!ins) return;
  const a = DB.atividade(ins.atividadeId);
  const u = DB.usuario(ins.usuarioId);
  const j = DB.janelaCheckin(a);
  const temNfcReal = typeof window !== 'undefined' && 'NDEFReader' in window;

  UI.modal({
    titulo: 'Confirme sua presença',
    sub: a.titulo,
    largura: 'narrow',
    corpo:
      '<div class="janela aberta" style="margin-bottom:16px"><span class="rel">📍</span>' +
        '<div><b>' + E(UI.local(a)) + '</b>' +
        '<div class="txt-sub" style="color:inherit;opacity:.85">' + DB.fmtHora(a.inicio) + '–' + DB.fmtHora(a.fim) +
        ' · confirme até ' + DB.fmtHora(j.fecha) + '</div></div></div>' +
      '<div class="leitor" id="leitor">' +
        '<div class="anel" id="anel">💳</div>' +
        '<h3 id="leitorT">Aproxime sua carteirinha</h3>' +
        '<p id="leitorP">Encoste o cartão Mackenzie no leitor da sala. A organização confirma a lista depois.</p>' +
        '<div class="cartao"><div class="chip"></div><div>' +
          '<div class="nm">' + E(u.nome) + '</div>' +
          '<div class="ra">RA ' + E(u.ra || '—') + ' · chip ' + E(u.cracha) + '</div>' +
        '</div></div>' +
      '</div>' +
      '<div style="margin-top:14px" id="acoesLeitor">' +
        '<button class="btn btn-primary btn-block" id="aproximar">Aproximar carteirinha (simular leitura)</button>' +
        (temNfcReal ? '<button class="btn btn-block" id="nfcReal" style="margin-top:8px">Usar o NFC deste aparelho</button>' : '') +
        '<button class="btn btn-block btn-ghost" id="porQr" style="margin-top:8px">Usar meu QR Code</button>' +
      '</div>' +
      '<div id="resPresenca"></div>',
    acoes: '<button class="btn" id="agoraNao">Agora não</button>',
    aoAbrir: ov => {
      const leitor = ov.querySelector('#leitor');
      const anel = ov.querySelector('#anel');

      const registrar = (identificador, metodo) => {
        const r = DB.checkin(a.id, identificador, metodo, u.id, { origem: 'aluno' });
        const box = ov.querySelector('#resPresenca');
        if (r.ok) {
          leitor.classList.add('lido');
          anel.textContent = '✓';
          ov.querySelector('#leitorT').textContent = 'Leitura registrada!';
          ov.querySelector('#leitorP').textContent =
            'Às ' + DB.fmtHora(r.presenca.horario) + '. Você recebe um aviso quando a organização validar.';
          ov.querySelector('#acoesLeitor').innerHTML =
            '<button class="btn btn-primary btn-block" data-fechar>Pronto</button>';
          UI.toast('Leitura registrada em "' + a.titulo + '"', 'ok', 'Aguardando validação da organização.');
          setTimeout(() => { UI.fecharModal(); App.render(); }, 2200);
        } else {
          box.innerHTML = '<div style="margin-top:12px">' + UI.alerta('danger', E(r.msg)) + '</div>';
          UI.toast('Não foi possível registrar', 'danger', r.msg);
        }
      };

      ov.querySelector('#aproximar').onclick = () => {
        anel.textContent = '📡';
        ov.querySelector('#leitorT').textContent = 'Lendo o chip…';
        setTimeout(() => registrar(u.cracha, 'nfc'), 800);
      };

      const qr = ov.querySelector('#porQr');
      if (qr) qr.onclick = () => registrar(ins.codigoCheckin, 'qr');

      const nfc = ov.querySelector('#nfcReal');
      if (nfc) nfc.onclick = async () => {
        try {
          const leitorNfc = new window.NDEFReader();
          await leitorNfc.scan();
          ov.querySelector('#leitorT').textContent = 'Aguardando o cartão…';
          leitorNfc.onreading = (ev) => registrar(u.cracha, 'nfc', ev);
        } catch (e) {
          UI.toast('Não foi possível acessar o NFC deste aparelho.', 'warn', 'Use a simulação acima.');
        }
      };

      ov.querySelector('#agoraNao').onclick = () => {
        App.alertaDispensado[ins.id] = true;
        UI.fecharModal();
        UI.toast('Você pode confirmar depois em "Minhas inscrições".', 'info');
      };
    }
  });
}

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
                       cancelamento: '✕', presenca: '📡', certificado: '📜', comunicado: '📣', geral: '🔔' };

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
