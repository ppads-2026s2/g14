/* ============================================================
   locais.js — US02 — cadastro, bloqueio e exclusão de locais.
   ============================================================ */
(function (DB) {
  const { agendamentosFuturos, local, log, save, state, textoChave, uid } = DB;

  /* ============================================================
     US02 — validação do cadastro de locais
     ============================================================ */
  /** Impedimentos para salvar o local. */
  function validarLocal(dados) {
    const probs = [];
    const nome = String(dados.nome || '').trim();
    if (!nome) probs.push({ msg: 'Informe o nome do local.' });

    const dup = state().locais.find(l => l.id !== dados.id && textoChave(l.nome) === textoChave(nome));
    if (dup) probs.push({ msg: 'Já existe um local chamado "' + dup.nome + '"' +
      (dup.predio && dup.predio !== '—' ? ' (' + dup.predio + ')' : '') +
      '. Dois locais com o mesmo nome se confundem na hora de agendar.' });

    const cap = dados.capacidade;
    if (dados.tipo === 'fisico') {
      if (cap === null || cap === '' || !(Number(cap) > 0))
        probs.push({ msg: 'Locais físicos precisam de capacidade — ela é usada no controle de vagas.' });
      if (cap !== null && cap !== '' && Number(cap) > 5000)
        probs.push({ msg: 'Capacidade acima de 5.000 lugares: confira o número informado.' });
    }
    return probs;
  }

  /** Situações que pedem confirmação ao salvar o local (não impedem). */
  function avisosLocal(dados) {
    const avisos = [];
    if (!dados.id) return avisos;
    const atual = local(dados.id);
    if (!atual) return avisos;

    const nova = dados.capacidade === null || dados.capacidade === '' ? null : Number(dados.capacidade);
    if (nova !== null && atual.capacidade !== null && nova < atual.capacidade) {
      const excedem = agendamentosFuturos(dados.id).filter(a => a.vagas !== null && a.vagas > nova);
      if (excedem.length) avisos.push({
        tipo: 'capacidade',
        titulo: 'Atividades já agendadas passam da nova capacidade',
        msg: excedem.length + ' atividade(s) futura(s) neste local oferecem mais vagas do que os ' + nova +
             ' lugares: ' + excedem.slice(0, 3).map(a => '"' + a.titulo + '" (' + a.vagas + ')').join(', ') +
             (excedem.length > 3 ? ' e outras' : '') + '. Elas continuam valendo — reduza as vagas depois.'
      });
    }
    if (atual.tipo !== dados.tipo) {
      const ags = agendamentosFuturos(dados.id).length;
      if (ags) avisos.push({
        tipo: 'tipo',
        titulo: 'Mudança de tipo com agenda em aberto',
        msg: 'Há ' + ags + ' atividade(s) futura(s) neste local. Mudar de ' +
             (atual.tipo === 'fisico' ? 'físico para digital' : 'digital para físico') +
             ' altera como elas aparecem para os alunos.'
      });
    }
    return avisos;
  }

  /** Exclusão definitiva — só quando o local nunca foi usado. */
  function removerLocal(id) {
    const l = local(id);
    if (!l) return { erro: 'Local não encontrado.' };
    const usos = state().atividades.filter(a => a.localId === id);
    if (usos.length) return { erro: 'Não dá para excluir "' + l.nome + '": ' + usos.length +
      ' atividade(s) do histórico apontam para ele. Desative o local — ele deixa de aceitar novos ' +
      'agendamentos e o histórico continua legível.' };
    (l.bloqueios || []).forEach(b => DB.solicitarExclusaoSupabase?.('bloqueio_local', b.id));
    DB.solicitarExclusaoSupabase?.('local', id);
    state().locais = state().locais.filter(x => x.id !== id);
    save(); log('Local excluído: ' + l.nome);
    return { ok: true, nome: l.nome };
  }

  /* ============================================================
     CRUD administrativo
     ============================================================ */
  function salvarLocal(dados) {
    const s = state();
    if (dados.id) {
      const l = local(dados.id); Object.assign(l, dados); save(); log('Local atualizado: ' + l.nome); return l;
    }
    const l = Object.assign({ bloqueios: [], ativo: true }, dados, { id: uid('L') });
    s.locais.push(l); save(); log('Local cadastrado: ' + l.nome); return l;
  }
  function bloquearLocal(localId, inicio, fim, motivo) {
    const l = local(localId);
    l.bloqueios = l.bloqueios || [];
    const bloqueio = { id: uid('B'), inicio, fim, motivo };
    l.bloqueios.push(bloqueio);
    save(); log('Indisponibilidade registrada em ' + l.nome);
    return bloqueio;
  }
  function editarBloqueio(localId, bloqueioId, dados) {
    const l = local(localId);
    const b = (l.bloqueios || []).find(x => x.id === bloqueioId);
    if (!b) return false;
    Object.assign(b, dados); save();
    log('Indisponibilidade alterada em ' + l.nome);
    return true;
  }
  function removerBloqueio(localId, bloqueioId) {
    const l = local(localId);
    DB.solicitarExclusaoSupabase?.('bloqueio_local', bloqueioId);
    l.bloqueios = (l.bloqueios || []).filter(b => b.id !== bloqueioId); save();
  }

  Object.assign(DB, {
    validarLocal, avisosLocal, removerLocal, salvarLocal, bloquearLocal,
    editarBloqueio, removerBloqueio
  });
})(DB);
