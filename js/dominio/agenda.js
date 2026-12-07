/* ============================================================
   agenda.js — RN01/RN02/RN15 — conflitos de agenda, capacidade e avisos de agendamento.
   ============================================================ */
(function (DB) {
  const { agora, confirmadas, evento, fmtData, fmtDataHora, fmtHora, local, state, textoChave } = DB;

  /* ============================================================
     RN01 / RN02 / RN15 — conflitos de agenda e capacidade
     ============================================================ */
  function sobrepoe(aIni, aFim, bIni, bFim) {
    return new Date(aIni) < new Date(bFim) && new Date(bIni) < new Date(aFim);
  }

  /** Verifica conflitos de local/horário e capacidade. Retorna lista de problemas. */
  function validarAgendamento({ localId, inicio, fim, vagas, modalidade, link, ignorarAtividadeId, cargaHoraria }) {
    const probs = [];
    if (!inicio || !fim) probs.push({ rn: null, msg: 'Informe data e horário de início e término.' });
    if (inicio && fim && new Date(fim) <= new Date(inicio))
      probs.push({ rn: null, msg: 'O horário de término deve ser posterior ao de início.' });

    const loc = local(localId);
    if (modalidade !== 'digital') {
      if (!loc) { probs.push({ rn: null, msg: 'Selecione um local para atividades presenciais ou híbridas.' }); return probs; }
      if (!loc.ativo) probs.push({ rn: null, msg: 'O local "' + loc.nome + '" está desativado.' });

      if (loc.tipo === 'fisico' && inicio && fim) {
        // RN01 — sobreposição no mesmo local
        state().atividades.forEach(a => {
          if (a.id === ignorarAtividadeId) return;
          if (a.localId !== localId) return;
          if (a.status === 'cancelada') return;
          if (a.modalidade === 'digital') return;
          if (sobrepoe(inicio, fim, a.inicio, a.fim)) {
            probs.push({ rn: 'RN01', msg: 'Conflito de agenda: "' + a.titulo + '" já ocupa ' + loc.nome +
              ' de ' + fmtHora(a.inicio) + ' a ' + fmtHora(a.fim) + ' em ' + fmtData(a.inicio) + '.' });
          }
        });
        // bloqueios / indisponibilidades
        (loc.bloqueios || []).forEach(b => {
          if (inicio && fim && sobrepoe(inicio, fim, b.inicio, b.fim)) {
            probs.push({ rn: 'RN01', msg: 'O local está bloqueado neste período (' + b.motivo + ').' });
          }
        });
        // RN02 — capacidade do local
        if (vagas !== null && vagas !== undefined && vagas !== '' && loc.capacidade !== null && Number(vagas) > loc.capacidade) {
          probs.push({ rn: 'RN02', msg: 'As ' + vagas + ' vagas excedem a capacidade de ' + loc.capacidade +
            ' lugares de ' + loc.nome + '.' });
        }
        // RN15 — não reduzir vagas abaixo do já confirmado
        if (ignorarAtividadeId && vagas !== null && vagas !== '') {
          const conf = confirmadas(ignorarAtividadeId);
          if (Number(vagas) < conf)
            probs.push({ rn: 'RN15', msg: 'Já existem ' + conf + ' inscrições confirmadas; não é possível definir menos de ' + conf + ' vagas.' });
        }
      }
    } else {
      // RN11 — digital pode ser ilimitado
      if (vagas !== null && vagas !== '' && Number(vagas) <= 0)
        probs.push({ rn: 'RN11', msg: 'Para atividade digital, deixe as vagas em branco (ilimitado) ou informe um número positivo.' });
    }

    /* Vagas e carga horária são contagens: o banco guarda as vagas como número inteiro,
       e vaga ou hora negativa não existe. Sem isto o erro só aparecia depois, vindo do banco. */
    const vagasInformadas = vagas !== null && vagas !== undefined && vagas !== '';
    if (vagasInformadas && !Number.isInteger(Number(vagas)))
      probs.push({ rn: 'RN02', msg: 'Informe as vagas como um número inteiro (sem casas decimais).' });
    else if (vagasInformadas && Number(vagas) <= 0 && modalidade !== 'digital')
      probs.push({ rn: 'RN02', msg: 'Informe um número de vagas maior que zero.' });
    if (cargaHoraria !== undefined && cargaHoraria !== null && String(cargaHoraria).trim() !== '' &&
        !(Number(cargaHoraria) > 0))
      probs.push({ rn: 'US17', msg: 'Informe uma carga horária maior que zero.' });

    /* US24 — atividade digital exige link/plataforma
       US04 — atividade híbrida exige local físico E link */
    if (modalidade !== 'presencial' && !String(link || '').trim()) {
      probs.push({ rn: 'US24', msg: modalidade === 'hibrido'
        ? 'Atividade híbrida exige o link/plataforma de acesso, além do local físico.'
        : 'Atividade digital exige o link ou a plataforma de acesso (ex.: Teams).' });
    }
    /* o link é exibido aos inscritos como endereço clicável: não pode executar código */
    if (DB.linkPerigoso(link)) {
      probs.push({ rn: 'US24', msg: 'Link de acesso inválido: informe um endereço que comece com https:// ou o nome da plataforma.' });
    }
    return probs;
  }

  /* ---------- US02 — impactos antes de desativar ou bloquear um local ---------- */
  /** Eventos/atividades futuros já agendados no local. */
  function agendamentosFuturos(localId) {
    return state().atividades.filter(a =>
      a.localId === localId && a.status !== 'cancelada' && new Date(a.fim) >= agora()
    ).sort((x, y) => x.inicio < y.inicio ? -1 : 1);
  }
  /** Atividades que caem dentro de um período que se pretende bloquear. */
  function agendamentosNoPeriodo(localId, inicio, fim) {
    return state().atividades.filter(a =>
      a.localId === localId && a.status !== 'cancelada' && sobrepoe(inicio, fim, a.inicio, a.fim)
    ).sort((x, y) => x.inicio < y.inicio ? -1 : 1);
  }

  /** F03 — locais livres para um intervalo, considerando capacidade mínima */
  function locaisDisponiveis(inicio, fim, capacidadeMinima) {
    return state().locais.filter(l => l.ativo).map(l => {
      const probs = validarAgendamento({ localId: l.id, inicio, fim, vagas: capacidadeMinima || null,
        modalidade: l.tipo === 'digital' ? 'digital' : 'presencial' });
      return { local: l, disponivel: probs.length === 0, problemas: probs };
    });
  }

  /** Dois títulos descrevem provavelmente a mesma atividade? */
  function tituloParecido(a, b) {
    const x = textoChave(a), y = textoChave(b);
    if (!x || !y) return false;
    if (x === y) return true;
    if (x.length >= 12 && y.length >= 12 && (x.indexOf(y) >= 0 || y.indexOf(x) >= 0)) return true;
    const palavras = s => s.split(' ').filter(p => p.length > 3);
    const A = palavras(x), B = palavras(y);
    if (A.length < 3 || B.length < 3) return false;
    const comuns = A.filter(p => B.indexOf(p) >= 0).length;
    return comuns / Math.min(A.length, B.length) >= 0.8;
  }

  /** Nomes de convidados citados no campo livre "convidados". */
  function listaConvidados(txt) {
    return String(txt || '')
      .replace(/\([^)]*\)/g, ' ')                     // instituição entre parênteses não identifica a pessoa
      .split(/[;,\/|]|\be\b/i)
      .map(p => textoChave(p.replace(/\b(dr|dra|prof|profa|eng|sr|sra|me|msc|phd)\b\.?/gi, '')))
      .filter(p => p.length >= 6);
  }

  /**
   * Situações que merecem um "tem certeza?" antes de gravar a atividade.
   * Retorna [{ tipo, titulo, msg }] — vazio quando não há nada a confirmar.
   */
  function avisosAgendamento(d) {
    const avisos = [];
    if (!d || !d.inicio || !d.fim) return avisos;
    if (new Date(d.fim) <= new Date(d.inicio)) return avisos;

    const dia = String(d.inicio).slice(0, 10);
    const outras = state().atividades.filter(a =>
      a.id !== d.ignorarAtividadeId && a.status !== 'cancelada');
    const jaCitadas = {};
    const ondeFica = a => (a.modalidade === 'digital' ? 'online'
      : (local(a.localId) ? 'em ' + local(a.localId).nome : 'em local a definir'));

    /* 1. mesma atividade cadastrada duas vezes no mesmo dia */
    outras.forEach(a => {
      if (String(a.inicio).slice(0, 10) !== dia) return;
      if (!tituloParecido(a.titulo, d.titulo)) return;
      jaCitadas[a.id] = true;
      avisos.push({
        tipo: 'duplicada',
        titulo: 'Já existe uma atividade igual neste dia',
        msg: '"' + a.titulo + '" já está agendada em ' + fmtData(a.inicio) + ', das ' +
             fmtHora(a.inicio) + ' às ' + fmtHora(a.fim) + ', ' + ondeFica(a) +
             ' (' + (evento(a.eventoId) ? evento(a.eventoId).sigla : 'evento') + '). ' +
             'Confirme se não é a mesma sessão sendo cadastrada de novo.'
      });
    });

    /* 2. mesmo palestrante em duas atividades ao mesmo tempo */
    const meus = listaConvidados(d.convidados);
    if (meus.length) {
      outras.forEach(a => {
        if (jaCitadas[a.id]) return;
        if (!sobrepoe(d.inicio, d.fim, a.inicio, a.fim)) return;
        const outros = listaConvidados(a.convidados);
        const igual = meus.find(m => outros.some(o => o === m || o.indexOf(m) >= 0 || m.indexOf(o) >= 0));
        if (!igual) return;
        jaCitadas[a.id] = true;
        avisos.push({
          tipo: 'palestrante',
          titulo: 'O convidado já está em outra atividade nesse horário',
          msg: '"' + a.titulo + '" acontece ' + fmtData(a.inicio) + ', das ' + fmtHora(a.inicio) +
               ' às ' + fmtHora(a.fim) + ', com o(a) mesmo(a) convidado(a). Verifique a agenda dele(a) antes de confirmar.'
        });
      });
    }

    /* 3. duas atividades do mesmo evento disputando o mesmo público */
    outras.forEach(a => {
      if (jaCitadas[a.id]) return;
      if (a.eventoId !== d.eventoId) return;
      if (!sobrepoe(d.inicio, d.fim, a.inicio, a.fim)) return;
      jaCitadas[a.id] = true;
      avisos.push({
        tipo: 'choque',
        titulo: 'Choque na programação do evento',
        msg: '"' + a.titulo + '" ocorre no mesmo horário (' + fmtHora(a.inicio) + '–' + fmtHora(a.fim) +
             ' de ' + fmtData(a.inicio) + '), ' + ondeFica(a) +
             '. Quem quiser participar das duas terá de escolher.'
      });
    });

    /* 4. fora do período divulgado do evento */
    const ev = evento(d.eventoId);
    if (ev && ev.dataInicio && ev.dataFim && (dia < ev.dataInicio || String(d.fim).slice(0, 10) > ev.dataFim)) {
      avisos.push({
        tipo: 'periodo',
        titulo: 'Data fora do período do evento',
        msg: '"' + ev.titulo + '" acontece de ' + fmtData(ev.dataInicio) + ' a ' +
             fmtData(ev.dataFim) + '. Esta atividade ficaria fora desse período — ' +
             'ajuste a data ou o período do evento para a programação não confundir os alunos.'
      });
    }

    /* 5. agendamento no passado */
    if (new Date(d.inicio) < agora()) {
      avisos.push({
        tipo: 'passado',
        titulo: 'Data já passou',
        msg: 'O início (' + fmtDataHora(d.inicio) + ') é anterior ao horário atual do sistema. ' +
             'A atividade não aparecerá como próxima para os alunos.'
      });
    }
    return avisos;
  }

  /** Locais livres no intervalo — usado para sugerir saída quando há conflito. */
  function alternativasDeLocal(inicio, fim, vagas, ignorarLocalId) {
    if (!inicio || !fim) return [];
    return locaisDisponiveis(inicio, fim, vagas)
      .filter(r => r.disponivel && r.local.id !== ignorarLocalId && r.local.tipo === 'fisico')
      .map(r => r.local)
      .sort((a, b) => (a.capacidade || 0) - (b.capacidade || 0));
  }

  Object.assign(DB, {
    sobrepoe, validarAgendamento, agendamentosFuturos, agendamentosNoPeriodo,
    locaisDisponiveis, tituloParecido, avisosAgendamento, alternativasDeLocal
  });
})(DB);
