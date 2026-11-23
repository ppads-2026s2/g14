/* ============================================================
   ead.js — Participação EaD: alunos que acompanham o evento pela
   transmissão ao vivo da TV Mackenzie no YouTube.

   O registro vira uma presença comum (metodo 'ead'), então entra sozinho
   na lista de presenças, no extrato de AC, nos indicadores e na emissão
   de certificados. O que muda é a forma de comprovar que o aluno assistiu:

     1. a organização habilita a transmissão na atividade e define um código;
     2. o código é exibido/falado durante a transmissão ao vivo;
     3. o aluno informa o polo e o código dentro do horário da transmissão;
     4. a organização confere a lista e valida (ou recusa, com motivo).

   Regras:
     EAD01 — só há registro EaD em atividade com transmissão habilitada
     EAD02 — o registro é do próprio aluno (ou lançado pela organização)
     EAD03 — o código informado precisa ser o exibido na transmissão;
             após 3 erros o registro passa a depender da organização
     RN08  — uma presença por aluno e atividade (presencial ou EaD)
     RN16  — só vale dentro do horário da transmissão
   ============================================================ */
(function (DB) {
  const { JANELA_DEPOIS, agora, atividade, certificadoDe, fmtHora, inscricaoAtiva, log, notificar,
          presencaDe, save, state, transmissoesIniciais, uid, usuario, validarPresenca } = DB;

  const CANAL_EAD = 'TV Mackenzie — YouTube';
  const MAX_TENTATIVAS_EAD = 3;
  const EQUIPE = ['professor', 'organizador'];

  /* ---------- armazenamento (criado sob demanda: bases antigas não têm estas chaves) ---------- */
  function transmissoes() {
    const s = state();
    if (!Array.isArray(s.transmissoes)) s.transmissoes = transmissoesIniciais();
    return s.transmissoes;
  }
  function recusas() { const s = state(); if (!Array.isArray(s.recusasEad)) s.recusasEad = []; return s.recusasEad; }
  function tentativas() { const s = state(); if (!s.tentativasEad) s.tentativasEad = {}; return s.tentativasEad; }
  const chave = (atvId, uId) => atvId + '|' + uId;

  /* ---------- transmissão da atividade ---------- */
  const transmissaoDe = atvId => transmissoes().find(t => t.atividadeId === atvId) || null;
  function transmissaoAtiva(atvId) { const t = transmissaoDe(atvId); return !!(t && t.ativa); }
  const atividadesComTransmissao = () => state().atividades.filter(a => transmissaoAtiva(a.id));

  /** Código como é comparado: maiúsculo, só letras e números ("mack-26 " = "MACK26"). */
  const normalizarCodigoEad = c => String(c === null || c === undefined ? '' : c).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const linkYoutubeValido = url => /^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\/\S+$/i.test(String(url || '').trim());

  function gerarCodigoTransmissao() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sem 0/O e 1/I: o código é lido na tela
    let s = '';
    for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  function salvarTransmissao(atvId, dados, operadorId) {
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Selecione uma atividade.' };
    const op = usuario(operadorId);
    if (!op || !EQUIPE.includes(op.perfil)) return { ok: false, msg: 'Sem permissão para configurar a transmissão.' };

    const ativa = !!dados.ativa;
    const url = String(dados.url || '').trim();
    const codigo = normalizarCodigoEad(dados.codigo);
    if (ativa || url) {
      if (!linkYoutubeValido(url))
        return { ok: false, campo: 'url', msg: 'Informe o link da transmissão no YouTube (https://www.youtube.com/… ou https://youtu.be/…).' };
    }
    if (ativa && (codigo.length < 4 || codigo.length > 12))
      return { ok: false, campo: 'codigo', msg: 'Defina o código da transmissão com 4 a 12 letras ou números.' };

    let t = transmissaoDe(atvId);
    if (!t) { t = { atividadeId: atvId }; transmissoes().push(t); }
    const mudou = t.ativa !== ativa;
    Object.assign(t, { ativa, url, codigo, atualizadaPor: operadorId, atualizadaEm: agora().toISOString() });
    save();
    if (mudou) log('Registro EaD ' + (ativa ? 'habilitado' : 'desabilitado') + ' em "' + atv.titulo + '"', operadorId);
    return { ok: true, transmissao: t, msg: ativa ? 'Transmissão habilitada para registro EaD.' : 'Registro EaD desabilitado nesta atividade.' };
  }

  /* RN16 — o registro abre quando a transmissão começa (antes disso o código ainda
     não foi exibido) e fecha um pouco depois do término. */
  function janelaEad(atv) {
    const abre = new Date(atv.inicio);
    const fecha = new Date(atv.fim); fecha.setMinutes(fecha.getMinutes() + JANELA_DEPOIS);
    const n = agora();
    return { abre, fecha, aberta: n >= abre && n <= fecha, antesDaHora: n < abre, encerrada: n > fecha };
  }

  /* ---------- consultas ---------- */
  const participacoesEad = atvId => state().presencas.filter(p => p.metodo === 'ead' && (!atvId || p.atividadeId === atvId));
  const participacoesEadDoUsuario = uId => state().presencas.filter(p => p.metodo === 'ead' && p.usuarioId === uId);
  function participacaoEadDe(atvId, uId) { const p = presencaDe(atvId, uId); return p && p.metodo === 'ead' ? p : null; }
  const recusasEad = atvId => recusas().filter(r => !atvId || r.atividadeId === atvId);
  const ultimaRecusaEad = (atvId, uId) => recusas().find(r => r.atividadeId === atvId && r.usuarioId === uId) || null;
  const tentativasRestantesEad = (atvId, uId) => Math.max(0, MAX_TENTATIVAS_EAD - (tentativas()[chave(atvId, uId)] || 0));

  function resumoEad(atvId) {
    const lista = participacoesEad(atvId);
    const polos = {};
    lista.forEach(p => { const k = (p.ead && p.ead.polo) || '—'; polos[k] = (polos[k] || 0) + 1; });
    return { total: lista.length, pendentes: lista.filter(p => !p.validada).length,
             validadas: lista.filter(p => p.validada).length, recusadas: recusasEad(atvId).length, polos };
  }

  /* ============================================================
     Registro da participação
     dados: { polo, codigo, observacao, origem: 'aluno' | 'operador', operadorId, ignorarJanela }
     ============================================================ */
  function registrarParticipacaoEad(atvId, usuarioId, dados) {
    dados = dados || {};
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Atividade não encontrada.' };
    if (atv.status === 'cancelada') return { ok: false, msg: 'Esta atividade foi cancelada.' };

    const tr = transmissaoDe(atvId);
    if (!tr || !tr.ativa)
      return { ok: false, rn: 'EAD01', msg: 'Esta atividade não tem registro EaD habilitado pela transmissão da TV Mackenzie.' };

    const usr = usuario(usuarioId);
    if (!usr || usr.perfil !== 'aluno')
      return { ok: false, rn: 'EAD02', msg: 'O registro de participação EaD é exclusivo para alunos.' };

    const porOperador = dados.origem === 'operador';
    if (porOperador) {
      const op = usuario(dados.operadorId);
      if (!op || !EQUIPE.includes(op.perfil)) return { ok: false, rn: 'EAD02', msg: 'Sem permissão para lançar participação EaD.' };
    }

    // RN08 — não contabilizar duas vezes (nem misturar presença na sala com EaD)
    const ja = presencaDe(atvId, usuarioId);
    if (ja)
      return { ok: false, rn: 'RN08', duplicado: true, usuario: usr,
        msg: ja.metodo === 'ead'
          ? 'Participação EaD já registrada às ' + fmtHora(ja.horario) + '.'
          : 'Já existe presença registrada na sala às ' + fmtHora(ja.horario) + ' — não é possível registrar também pela transmissão.' };

    const polo = String(dados.polo || '').trim().replace(/\s+/g, ' ');
    if (polo.length < 2 || polo.length > 80)
      return { ok: false, campo: 'polo', usuario: usr, msg: 'Informe o polo EaD.' };

    // RN16 — dentro do horário da transmissão (a organização pode lançar depois, como exceção)
    const j = janelaEad(atv);
    if (!j.aberta && !(porOperador && dados.ignorarJanela))
      return { ok: false, rn: 'RN16', foraDaJanela: true, usuario: usr,
        msg: j.antesDaHora
          ? 'O registro abre às ' + fmtHora(j.abre) + ', quando a transmissão começar.'
          : 'O registro desta transmissão encerrou às ' + fmtHora(j.fecha) + '. Procure a organização do evento.' };

    // EAD03 — o código exibido na transmissão é o que evidencia que o aluno assistiu
    if (!porOperador) {
      const k = chave(atvId, usuarioId);
      if (tentativasRestantesEad(atvId, usuarioId) <= 0)
        return { ok: false, rn: 'EAD03', bloqueado: true, usuario: usr,
          msg: 'Limite de tentativas atingido. Procure a organização do evento para registrar sua participação.' };
      const informado = normalizarCodigoEad(dados.codigo);
      if (!informado) return { ok: false, campo: 'codigo', usuario: usr, msg: 'Informe o código exibido na transmissão.' };
      if (informado !== tr.codigo) {
        tentativas()[k] = (tentativas()[k] || 0) + 1; save();
        const rest = tentativasRestantesEad(atvId, usuarioId);
        log('Código de transmissão incorreto em "' + atv.titulo + '"', usuarioId);
        return { ok: false, rn: 'EAD03', codigoInvalido: true, restantes: rest, bloqueado: rest <= 0, usuario: usr,
          msg: rest > 0
            ? 'Código incorreto. Confira o código exibido na transmissão (' + rest + ' tentativa(s) restante(s)).'
            : 'Código incorreto e limite de tentativas atingido. Procure a organização do evento.' };
      }
    }

    const ins = inscricaoAtiva(atvId, usuarioId);
    const p = {
      id: uid('P'), atividadeId: atvId, usuarioId, inscricaoId: ins ? ins.id : null,
      horario: agora().toISOString(), metodo: 'ead',
      operadorId: porOperador ? dados.operadorId : null,
      origem: porOperador ? 'operador' : 'aluno',
      // como na carteirinha: o que o próprio aluno registra aguarda a conferência da organização
      validada: porOperador, validadaPor: porOperador ? dados.operadorId : null,
      foraDaJanela: !j.aberta,
      ead: { polo, canal: CANAL_EAD, codigoConferido: !porOperador, observacao: String(dados.observacao || '').trim() }
    };
    state().presencas.push(p);
    delete tentativas()[chave(atvId, usuarioId)];
    save();
    log('Participação EaD registrada (' + polo + ') em "' + atv.titulo + '"', usuarioId);
    if (porOperador) {
      notificar(usuarioId, { tipo: 'presenca', titulo: 'Participação EaD registrada',
        texto: 'A organização registrou sua participação pela transmissão de "' + atv.titulo + '".',
        rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    }
    return { ok: true, usuario: usr, presenca: p, inscricao: ins || null, pendente: !p.validada,
      msg: p.validada ? 'Participação EaD registrada.' : 'Participação EaD registrada — aguardando validação da organização.' };
  }

  /* ============================================================
     Validação pela organização
     ============================================================ */
  function validarParticipacoesEad(atvId, operadorId) {
    let n = 0;
    participacoesEad(atvId).filter(p => !p.validada).forEach(p => { if (validarPresenca(p.id, operadorId)) n++; });
    return n;
  }

  /** Recusa um registro EaD: ele deixa de contar como presença e o aluno é avisado do motivo. */
  function recusarParticipacaoEad(presencaId, operadorId, motivo) {
    const op = usuario(operadorId);
    if (!op || !EQUIPE.includes(op.perfil)) return { ok: false, msg: 'Sem permissão para recusar participação EaD.' };
    const idx = state().presencas.findIndex(x => x.id === presencaId);
    const p = idx >= 0 ? state().presencas[idx] : null;
    if (!p || p.metodo !== 'ead') return { ok: false, msg: 'Registro EaD não encontrado.' };
    const txt = String(motivo || '').trim();
    if (txt.length < 3) return { ok: false, campo: 'motivo', msg: 'Informe o motivo da recusa — ele é enviado ao aluno.' };
    if (certificadoDe(p.atividadeId, p.usuarioId))
      return { ok: false, msg: 'Já existe certificado emitido para esta participação; ela não pode mais ser recusada.' };

    const atv = atividade(p.atividadeId);
    state().presencas.splice(idx, 1);
    recusas().unshift({ id: uid('RE'), atividadeId: p.atividadeId, usuarioId: p.usuarioId, motivo: txt,
      polo: (p.ead && p.ead.polo) || '', registradaEm: p.horario, recusadaEm: agora().toISOString(), recusadaPor: operadorId });
    delete tentativas()[chave(p.atividadeId, p.usuarioId)];   // o aluno pode registrar de novo, se ainda estiver no horário
    save();
    log('Participação EaD recusada em "' + (atv ? atv.titulo : '') + '" — ' + txt, p.usuarioId);
    notificar(p.usuarioId, { tipo: 'presenca', prioridade: 'alta', titulo: 'Participação EaD não validada',
      texto: 'Seu registro pela transmissão de "' + (atv ? atv.titulo : '') + '" não foi validado. Motivo: ' + txt,
      rota: '#/atividade/' + p.atividadeId, atividadeId: p.atividadeId });
    return { ok: true, msg: 'Registro recusado e aluno avisado.' };
  }

  Object.assign(DB, {
    CANAL_EAD, MAX_TENTATIVAS_EAD, transmissaoDe, transmissaoAtiva, atividadesComTransmissao,
    normalizarCodigoEad, linkYoutubeValido, gerarCodigoTransmissao, salvarTransmissao, janelaEad,
    participacoesEad, participacoesEadDoUsuario, participacaoEadDe, recusasEad, ultimaRecusaEad,
    tentativasRestantesEad, resumoEad, registrarParticipacaoEad, validarParticipacoesEad, recusarParticipacaoEad
  });
})(DB);
