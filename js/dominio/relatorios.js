/* ============================================================
   relatorios.js — US27 — relatórios de inscrições, presenças e participação,
   com filtros por evento, totais consolidados e conferência dos dados.
   Só lê o estado: nada aqui grava, e nada aqui conhece a interface.
   ============================================================ */
(function (DB) {
  const { atividade, evento, situacao, state, usuario } = DB;

  const ATIVAS = ['confirmada', 'concluida'];

  /* ============================================================
     Filtros — evento, atividade, tipo, período e busca por nome/RA
     ============================================================ */
  const dia = v => String(v || '').slice(0, 10);
  const pct = (parte, todo) => (todo ? Math.round(parte / todo * 100) : 0);

  function atividadesFiltradas(f) {
    f = f || {};
    return state().atividades.filter(a =>
      (!f.evento || a.eventoId === f.evento) &&
      (!f.atividade || a.id === f.atividade) &&
      (!f.tipo || a.categoria === f.tipo) &&
      (!f.de || dia(a.inicio) >= f.de) &&
      (!f.ate || dia(a.inicio) <= f.ate)
    ).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  }

  function casaBusca(busca, textos) {
    const q = DB.textoChave(busca);
    return !q || DB.textoChave(textos.join(' ')).includes(q);
  }

  /* Nome e RA de quem tem a presença: aluno cadastrado ou participante avulso. */
  function identidade(p) {
    const u = p.usuarioId ? usuario(p.usuarioId) : null;
    if (u) return { nome: u.nome, ra: u.ra || '', email: u.email || '', avulso: false };
    const av = p.avulso || {};
    return { nome: av.nome || '—', ra: av.ra || '', email: av.email || '', avulso: true };
  }

  /* ============================================================
     Inscrições — resumo por atividade e lista nominal
     ============================================================ */
  function resumoInscricoes(f) {
    const linhas = atividadesFiltradas(f).map(a => {
      const ins = state().inscricoes.filter(i => i.atividadeId === a.id);
      const por = s => ins.filter(i => i.status === s).length;
      const confirmadas = por('confirmada') + por('concluida');
      const ilimitada = a.vagas === null || a.vagas === undefined;
      return {
        atividade: a, evento: evento(a.eventoId), situacao: situacao(a),
        vagas: ilimitada ? null : a.vagas, confirmadas, espera: por('espera'), canceladas: por('cancelada'),
        total: ins.length, ocupacao: ilimitada ? null : pct(confirmadas, a.vagas),
        reconfirmacoesPendentes: ins.filter(i => i.reconfirmacaoPendente).length
      };
    });
    const soma = campo => linhas.reduce((s, l) => s + l[campo], 0);
    const comLimite = linhas.filter(l => l.vagas !== null);
    return {
      linhas,
      totais: {
        atividades: linhas.length, confirmadas: soma('confirmadas'), espera: soma('espera'),
        canceladas: soma('canceladas'), vagas: comLimite.reduce((s, l) => s + l.vagas, 0),
        ocupacao: pct(comLimite.reduce((s, l) => s + l.confirmadas, 0), comLimite.reduce((s, l) => s + l.vagas, 0)),
        reconfirmacoesPendentes: soma('reconfirmacoesPendentes')
      }
    };
  }

  function listaInscritos(f) {
    f = f || {};
    const ids = new Set(atividadesFiltradas(f).map(a => a.id));
    return state().inscricoes.filter(i => ids.has(i.atividadeId) && (!f.status || i.status === f.status))
      .map(i => {
        const u = usuario(i.usuarioId) || {};
        return { inscricao: i, atividade: atividade(i.atividadeId), nome: u.nome || '—', ra: u.ra || '', email: u.email || '' };
      })
      .filter(l => casaBusca(f.busca, [l.nome, l.ra, l.email]))
      .sort((a, b) => a.atividade.inicio === b.atividade.inicio
        ? a.nome.localeCompare(b.nome, 'pt-BR')
        : (a.atividade.inicio < b.atividade.inicio ? 1 : -1));
  }

  /* ============================================================
     Presenças — lista nominal e resumo por situação
     ============================================================ */
  function listaPresencas(f) {
    f = f || {};
    const ids = new Set(atividadesFiltradas(f).map(a => a.id));
    return state().presencas.filter(p => ids.has(p.atividadeId) &&
        (!f.validacao || (f.validacao === 'validada' ? p.validada : !p.validada)) &&
        (!f.metodo || p.metodo === f.metodo))
      .map(p => Object.assign({ presenca: p, atividade: atividade(p.atividadeId) }, identidade(p)))
      .filter(l => casaBusca(f.busca, [l.nome, l.ra, l.email]))
      .sort((a, b) => (a.presenca.horario < b.presenca.horario ? 1 : -1));
  }

  function resumoPresencas(f) {
    const lista = listaPresencas(Object.assign({}, f, { validacao: '', metodo: '', busca: '' }));
    const metodos = {};
    lista.forEach(l => { metodos[l.presenca.metodo] = (metodos[l.presenca.metodo] || 0) + 1; });
    return {
      total: lista.length,
      validadas: lista.filter(l => l.presenca.validada).length,
      aValidar: lista.filter(l => !l.presenca.validada).length,
      foraDaJanela: lista.filter(l => l.presenca.foraDaJanela).length,
      avulsas: lista.filter(l => l.avulso).length,
      metodos
    };
  }

  /* ============================================================
     Participação — inscritos × presentes, por atividade e por evento
     ============================================================ */
  function participacaoPorAtividade(f) {
    return atividadesFiltradas(f).map(a => {
      const ins = state().inscricoes.filter(i => i.atividadeId === a.id && ATIVAS.includes(i.status));
      const pres = state().presencas.filter(p => p.atividadeId === a.id);
      const idsPresentes = new Set(pres.map(p => p.usuarioId).filter(Boolean));
      const inscritosPresentes = ins.filter(i => idsPresentes.has(i.usuarioId)).length;
      const sit = situacao(a);
      const terminou = sit === 'encerrada' || sit === 'realizada';
      return {
        atividade: a, evento: evento(a.eventoId), situacao: sit,
        inscritos: ins.length, presentes: pres.length, inscritosPresentes,
        ead: pres.filter(p => p.metodo === 'ead').length,
        avulsos: pres.filter(p => !p.usuarioId).length,
        validadas: pres.filter(p => p.validada).length,
        faltas: terminou ? ins.length - inscritosPresentes : null,
        comparecimento: ins.length ? pct(inscritosPresentes, ins.length) : null,
        certificados: state().certificados.filter(c => c.atividadeId === a.id && !c.revogado).length
      };
    });
  }

  function participacaoPorEvento(f) {
    const linhas = participacaoPorAtividade(f);
    const porEvento = {};
    linhas.forEach(l => {
      const id = l.atividade.eventoId;
      const g = porEvento[id] || (porEvento[id] = { evento: l.evento, atividades: 0, inscritos: 0, presentes: 0,
        inscritosPresentes: 0, certificados: 0, participantes: new Set() });
      g.atividades++; g.inscritos += l.inscritos; g.presentes += l.presentes;
      g.inscritosPresentes += l.inscritosPresentes; g.certificados += l.certificados;
      state().presencas.filter(p => p.atividadeId === l.atividade.id)
        .forEach(p => g.participantes.add(p.usuarioId || 'avulso:' + (p.avulso && (p.avulso.ra || p.avulso.email || p.avulso.nome))));
    });
    return Object.keys(porEvento).map(id => {
      const g = porEvento[id];
      return { evento: g.evento, atividades: g.atividades, inscritos: g.inscritos, presentes: g.presentes,
        participantesUnicos: g.participantes.size, certificados: g.certificados,
        comparecimento: g.inscritos ? pct(g.inscritosPresentes, g.inscritos) : null };
    }).sort((a, b) => String(a.evento && a.evento.titulo).localeCompare(String(b.evento && b.evento.titulo), 'pt-BR'));
  }

  /* Totais do recorte atual — alimentam os cartões do topo de cada aba. */
  function consolidado(f) {
    const ins = resumoInscricoes(f).totais;
    const pr = resumoPresencas(f);
    const part = participacaoPorAtividade(f);
    const inscritos = part.reduce((s, l) => s + l.inscritos, 0);
    const presentesInscritos = part.reduce((s, l) => s + l.inscritosPresentes, 0);
    return {
      atividades: ins.atividades, confirmadas: ins.confirmadas, espera: ins.espera, canceladas: ins.canceladas,
      ocupacao: ins.ocupacao, presencas: pr.total, validadas: pr.validadas, aValidar: pr.aValidar,
      certificados: part.reduce((s, l) => s + l.certificados, 0),
      comparecimento: inscritos ? pct(presentesInscritos, inscritos) : null
    };
  }

  /* ============================================================
     Conferência — aponta registros que não batem entre si
     ============================================================ */
  function conferirDados(f) {
    const achados = [];
    const atvs = atividadesFiltradas(f);
    const ids = new Set(atvs.map(a => a.id));
    const marca = (tipo, gravidade, texto, atvId) => achados.push({ tipo, gravidade, texto, atividadeId: atvId || null });
    const nomeAtv = id => { const a = atividade(id); return a ? a.titulo : id; };

    atvs.forEach(a => {
      const conf = state().inscricoes.filter(i => i.atividadeId === a.id && ATIVAS.includes(i.status)).length;
      if (a.vagas !== null && a.vagas !== undefined && conf > a.vagas)
        marca('vagas', 'erro', '"' + a.titulo + '" tem ' + conf + ' inscritos confirmados para ' + a.vagas + ' vagas.', a.id);
      const fila = state().inscricoes.filter(i => i.atividadeId === a.id && i.status === 'espera')
        .map(i => i.posicao).sort((x, y) => x - y);
      if (fila.some((pos, k) => pos !== k + 1))
        marca('fila', 'aviso', 'A fila de espera de "' + a.titulo + '" não está numerada em sequência (1, 2, 3…).', a.id);
    });

    const vistas = {};
    state().presencas.filter(p => ids.has(p.atividadeId)).forEach(p => {
      if (!atividade(p.atividadeId)) return;
      const chave = p.atividadeId + '|' + (p.usuarioId || 'avulso:' + JSON.stringify(p.avulso || p.id));
      if (vistas[chave]) marca('duplicada', 'erro', 'Presença duplicada em "' + nomeAtv(p.atividadeId) + '" para ' + identidade(p).nome + '.', p.atividadeId);
      vistas[chave] = true;
      if (p.usuarioId && !usuario(p.usuarioId))
        marca('sem-usuario', 'erro', 'Presença em "' + nomeAtv(p.atividadeId) + '" aponta para um usuário que não existe.', p.atividadeId);
      const semInscricao = p.usuarioId && p.metodo !== 'ead' && !state().inscricoes.some(i =>
        i.atividadeId === p.atividadeId && i.usuarioId === p.usuarioId && ATIVAS.includes(i.status));
      if (semInscricao)
        marca('sem-inscricao', 'aviso', identidade(p).nome + ' tem presença em "' + nomeAtv(p.atividadeId) + '" sem inscrição ativa.', p.atividadeId);
    });

    state().certificados.filter(c => ids.has(c.atividadeId) && !c.revogado && c.tipo !== 'palestrante').forEach(c => {
      const ok = state().presencas.some(p => p.atividadeId === c.atividadeId && p.usuarioId === c.usuarioId && p.validada);
      if (!ok) marca('certificado', 'erro', 'Certificado emitido em "' + nomeAtv(c.atividadeId) + '" sem presença validada do titular.', c.atividadeId);
    });

    const ordem = { erro: 0, aviso: 1 };
    return achados.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade]);
  }

  /* ============================================================
     Exportação — linhas prontas para CSV (com proteção contra fórmulas)
     ============================================================ */
  function celulaSegura(v) {
    const s = String(v === null || v === undefined ? '' : v);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  }
  const seguras = linhas => linhas.map(l => l.map(celulaSegura));

  function linhasCsvInscricoes(f) {
    return seguras([['Evento', 'Atividade', 'Data', 'Participante', 'RA', 'E-mail', 'Situação', 'Posição na fila', 'Inscrito em']]
      .concat(listaInscritos(f).map(l => [
        (evento(l.atividade.eventoId) || {}).titulo || '', l.atividade.titulo, dia(l.atividade.inicio), l.nome, l.ra, l.email,
        l.inscricao.status, l.inscricao.posicao || '', l.inscricao.criadaEm || ''
      ])));
  }
  function linhasCsvPresencas(f) {
    return seguras([['Evento', 'Atividade', 'Data', 'Participante', 'RA', 'Método', 'Horário', 'Situação', 'Fora da janela']]
      .concat(listaPresencas(f).map(l => [
        (evento(l.atividade.eventoId) || {}).titulo || '', l.atividade.titulo, dia(l.atividade.inicio), l.nome, l.ra,
        l.presenca.metodo, l.presenca.horario || '', l.presenca.validada ? 'validada' : 'a validar',
        l.presenca.foraDaJanela ? 'sim' : 'não'
      ])));
  }
  function linhasCsvParticipacao(f) {
    const n = v => (v === null || v === undefined ? '' : v);
    return seguras([['Evento', 'Atividade', 'Data', 'Inscritos', 'Presentes', 'Presentes inscritos', 'EaD', 'Avulsos', 'Faltas', 'Comparecimento (%)', 'Certificados']]
      .concat(participacaoPorAtividade(f).map(l => [
        l.evento ? l.evento.titulo : '', l.atividade.titulo, dia(l.atividade.inicio), l.inscritos, l.presentes,
        l.inscritosPresentes, l.ead, l.avulsos, n(l.faltas), n(l.comparecimento), l.certificados
      ])));
  }

  Object.assign(DB, {
    atividadesFiltradas, resumoInscricoes, listaInscritos, listaPresencas, resumoPresencas,
    participacaoPorAtividade, participacaoPorEvento, consolidado, conferirDados,
    celulaSegura, linhasCsvInscricoes, linhasCsvPresencas, linhasCsvParticipacao
  });
})(DB);
