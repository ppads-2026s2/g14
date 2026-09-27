/* ============================================================
   db.js — Persistência (localStorage) + Regras de Negócio
   Protótipo sem banco de dados: todo o estado vive no navegador.
   ============================================================ */

const DB = (function () {
  const KEY = 'sge_fci_v2';
  const HOJE = new Date('2026-08-24T09:00:00');   // referência da base de demonstração
  let S = null;

  /* Janela em que o check-in é aceito: o aluno só confirma presença se estiver
     no horário da atividade (é isso que evidencia que ele esteve na palestra). */
  const JANELA_ANTES = 30;    // minutos antes do início
  const JANELA_DEPOIS = 30;   // minutos após o término

  /** "Agora" do sistema. O protótipo permite simular outro horário para demonstração. */
  function agora() {
    const r = state().relogio;
    return r ? new Date(r) : new Date();
  }
  function definirRelogio(isoOuNulo) { state().relogio = isoOuNulo || null; save(); }

  function janelaCheckin(atv) {
    const abre = new Date(atv.inicio); abre.setMinutes(abre.getMinutes() - JANELA_ANTES);
    const fecha = new Date(atv.fim);   fecha.setMinutes(fecha.getMinutes() + JANELA_DEPOIS);
    const n = agora();
    return {
      abre, fecha, aberta: n >= abre && n <= fecha,
      antesDaHora: n < abre, encerrada: n > fecha,
      minutosParaAbrir: Math.round((abre - n) / 60000)
    };
  }

  /* ---------- utilidades ---------- */
  const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const iso = (d) => new Date(d).toISOString().slice(0, 16);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function codigoCheckin() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 8; i++) s += c[Math.floor(Math.random() * c.length)];
    return 'FCI-' + s.slice(0, 4) + '-' + s.slice(4);
  }
  function codigoCertificado() {
    const c = '0123456789ABCDEF';
    let s = '';
    for (let i = 0; i < 12; i++) s += c[Math.floor(Math.random() * c.length)];
    return 'CERT-2026-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8);
  }
  function uidCracha() {
    const c = '0123456789ABCDEF';
    let s = '04';
    for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  /* ============================================================
     SEED — dados iniciais do protótipo
     ============================================================ */
  function seed() {
    const usuarios = [
      { id: 'U1', nome: 'Daniela Ferreira',    email: 'daniela.ferreira@mackenzie.br',  perfil: 'professor',        cargo: 'Diretora da FCI',                unidade: 'FCI', ra: null,        cracha: '04A1B2C3' },
      { id: 'U2', nome: 'Cássia Moreira',      email: 'cassia.moreira@mackenzie.br',    perfil: 'professor',  cargo: 'Coordenadora de Extensão',       unidade: 'FCI', ra: null,        cracha: '04B2C3D4' },
      { id: 'U3', nome: 'Elisângela Souza',    email: 'elisangela.souza@mackenzie.br',  perfil: 'organizador',  cargo: 'Apoio à Coordenação de Extensão', unidade: 'FCI', ra: null,      cracha: '04C3D4E5' },
      { id: 'U4', nome: 'Bruno Tavares',       email: 'bruno.tavares@mackenzie.br',     perfil: 'organizador',  cargo: 'Equipe de apoio / Check-in',     unidade: 'FCI', ra: null,        cracha: '04D4E5F6' },
      { id: 'U5', nome: 'Isadora Castelo',     email: 'isadora.castelo@mackenzista.br', perfil: 'aluno', cargo: 'Aluna — Ciência da Computação',  unidade: 'FCI', ra: '32210455',  cracha: '04E5F6A1' },
      { id: 'U6', nome: 'Lucas Prado',         email: 'lucas.prado@mackenzista.br',     perfil: 'aluno', cargo: 'Aluno — Sistemas de Informação', unidade: 'FCI', ra: '32215588',  cracha: '04F6A1B2' },
      { id: 'U7', nome: 'Marina Okamoto',      email: 'marina.okamoto@mackenzista.br',  perfil: 'aluno', cargo: 'Aluna — Análise e Des. Sistemas',unidade: 'FCI', ra: '32219911',  cracha: '04A7B8C9' },
      { id: 'U8', nome: 'Rafael Nogueira',     email: 'rafael.nogueira@mackenzista.br', perfil: 'aluno', cargo: 'Aluno — Engenharia de Software', unidade: 'FCI', ra: '32213377',  cracha: '04B8C9D1' },
      { id: 'U9', nome: 'Beatriz Lima',        email: 'beatriz.lima@mackenzista.br',    perfil: 'aluno', cargo: 'Aluna — Ciência de Dados',       unidade: 'FCI', ra: '32217744',  cracha: '04C9D1E2' },
      { id: 'U10',nome: 'Thiago Rocha',        email: 'thiago.rocha@mackenzista.br',    perfil: 'aluno', cargo: 'Aluno — Ciência da Computação',  unidade: 'FCI', ra: '32211122',  cracha: '04D1E2F3' },
      { id: 'U11',nome: 'Camila Ferraz',       email: 'camila.ferraz@mackenzista.br',   perfil: 'aluno', cargo: 'Aluna — Mestrado (stricto sensu)',unidade:'FCI', ra: '31900021',  cracha: '04E2F3A4', stricto: true },
      { id: 'U12',nome: 'Pedro Antunes',       email: 'pedro.antunes@mackenzista.br',   perfil: 'aluno', cargo: 'Aluno — Direito',                unidade: 'FDIR',ra: '32104466',  cracha: '04F3A4B5' },
      { id: 'U13',nome: 'Juliana Reis',        email: 'juliana.reis@mackenzista.br',    perfil: 'aluno', cargo: 'Aluna — Engenharia Elétrica',    unidade: 'EE',  ra: '32106699',  cracha: '04A4B5C6' },
      { id: 'U14',nome: 'Gustavo Marques',     email: 'gustavo.marques@mackenzista.br', perfil: 'aluno', cargo: 'Aluno — Sistemas de Informação', unidade: 'FCI', ra: '32212233',  cracha: '04B5C6D7' },
      { id: 'U15',nome: 'Larissa Antunes',     email: 'larissa.antunes@mackenzista.br', perfil: 'aluno', cargo: 'Aluna — Ciência da Computação',  unidade: 'FCI', ra: '32218855',  cracha: '04C6D7E8' },
      /* autenticado na universidade, mas ainda sem perfil atribuído no sistema */
      { id: 'U16',nome: 'Renato Vieira',       email: 'renato.vieira@mackenzista.br',   perfil: null,    cargo: 'Cadastro em regularização',      unidade: 'FCI', ra: '32220099',  cracha: '04D7E8F9' }
    ];

    /* Prédios reais do campus Higienópolis (mapa oficial da universidade).
       Os números de sala são fictícios — servem só para o protótipo. */
    const locais = [
      { id: 'L1', nome: 'Auditório Ruy Barbosa', tipo: 'fisico', capacidade: 400,
        predio: 'Prédio 19', edificio: 'Ed. Ashbel Green Simonton', sala: 'Térreo',
        recursos: 'Projetor, som, transmissão', ativo: true,
        bloqueios: [{ id: 'B1', inicio: '2026-09-14T08:00', fim: '2026-09-16T22:00', motivo: 'Manutenção do sistema de som' }] },
      { id: 'L2', nome: 'Anfiteatro da FCI', tipo: 'fisico', capacidade: 180,
        predio: 'Prédio 31', edificio: 'Ed. Paulo Breda Filho', sala: '1º andar',
        recursos: 'Projetor, som', ativo: true, bloqueios: [] },
      { id: 'L3', nome: 'Sala 305', tipo: 'fisico', capacidade: 60,
        predio: 'Prédio 31', edificio: 'Ed. Paulo Breda Filho', sala: '3º andar',
        recursos: 'Projetor, quadro', ativo: true, bloqueios: [] },
      { id: 'L4', nome: 'Laboratório de Informática 12', tipo: 'fisico', capacidade: 40,
        predio: 'Prédio 33', edificio: 'Ed. Rev. Matthias Gomes dos Santos', sala: '2º andar',
        recursos: '40 estações, projetor', ativo: true, bloqueios: [] },
      { id: 'L5', nome: 'Sala 208', tipo: 'fisico', capacidade: 50,
        predio: 'Prédio 31', edificio: 'Ed. Paulo Breda Filho', sala: '2º andar',
        recursos: 'Projetor', ativo: true, bloqueios: [] },
      { id: 'L6', nome: 'Praça de Convivência', tipo: 'fisico', capacidade: 250,
        predio: 'Prédio 19', edificio: 'Ed. Ashbel Green Simonton', sala: 'Térreo',
        recursos: 'Espaço aberto, tomadas', ativo: true, bloqueios: [] },
      { id: 'L7', nome: 'Sala 101 (desativada)', tipo: 'fisico', capacidade: 35,
        predio: 'Prédio 41', edificio: 'Ed. João Calvino', sala: '1º andar',
        recursos: '—', ativo: false, bloqueios: [] },
      { id: 'L8', nome: 'Microsoft Teams — FCI', tipo: 'digital', capacidade: null,
        predio: '—', edificio: '', sala: '—',
        recursos: 'Sala virtual institucional', ativo: true, bloqueios: [] }
    ];

    const eventos = [
      { id: 'E1', titulo: 'WTT 2026 — Week Tech & Trends', sigla: 'WTT',
        organizadores: ['U2', 'U3'],
        modalidade: 'hibrido', voluntariadoHabilitado: true,
        descricao: 'Semana de tecnologia e tendências da FCI, com palestras de convidados nacionais e internacionais, workshops práticos e sessões de carreira.',
        dataInicio: '2026-04-13', dataFim: '2026-04-17', status: 'realizado', organizadorId: 'U2', cor: '#1a5fb4', publico: 'Alunos da FCI e demais unidades' },
      { id: 'E2', titulo: 'Semana de Tecnologia e Inovação 2026', sigla: 'STI',
        organizadores: ['U2', 'U3', 'U4'],
        modalidade: 'hibrido', voluntariadoHabilitado: true,
        descricao: 'Principal evento do segundo semestre da FCI. Reúne palestras, oficinas, hackathon e mostra de projetos, com participação de alunos de toda a universidade.',
        dataInicio: '2026-10-05', dataFim: '2026-10-09', status: 'publicado', organizadorId: 'U2', cor: '#a8141f', publico: 'Toda a universidade' },
      { id: 'E3', titulo: 'Ciclo de Palestras de Extensão — 2º semestre', sigla: 'CPE',
        organizadores: ['U3'],
        modalidade: 'presencial', voluntariadoHabilitado: false,
        descricao: 'Encontros quinzenais com profissionais do mercado e pesquisadores convidados, abertos a toda a comunidade acadêmica.',
        dataInicio: '2026-08-26', dataFim: '2026-11-25', status: 'publicado', organizadorId: 'U3', cor: '#0f7a4d', publico: 'Alunos da FCI' },
      { id: 'E4', titulo: 'Hackathon FCI 2026', sigla: 'HACK',
        organizadores: ['U2', 'U4'],
        modalidade: 'presencial', voluntariadoHabilitado: true,
        descricao: 'Maratona de programação de 30 horas com desafios propostos por empresas parceiras.',
        dataInicio: '2026-09-19', dataFim: '2026-09-20', status: 'publicado', organizadorId: 'U2', cor: '#8a5a00', publico: 'Alunos da FCI' },
      { id: 'E5', titulo: 'Jornada de Pós-Graduação (stricto sensu)', sigla: 'JPG',
        organizadores: ['U3'],
        modalidade: 'presencial', voluntariadoHabilitado: true,
        descricao: 'Sessões de apresentação de pesquisa dos programas de mestrado e doutorado, com registro de APO.',
        dataInicio: '2026-09-09', dataFim: '2026-09-10', status: 'publicado', organizadorId: 'U3', cor: '#5a2d82', publico: 'Pós-graduação' }
    ];

    const atividades = [
      /* ---- WTT 2026 (passado / realizado) ---- */
      { id: 'A1', eventoId: 'E1', titulo: 'Abertura do WTT 2026 e palestra magna: o futuro do trabalho em TI',
        descricao: 'Sessão de abertura com a direção da FCI seguida de palestra magna sobre transformação das carreiras de tecnologia.',
        categoria: 'palestra', modalidade: 'presencial', localId: 'L1', link: '',
        inicio: '2026-04-13T19:00', fim: '2026-04-13T21:00', vagas: 400, cargaHoraria: 2,
        filaHabilitada: true, permiteCancelamento: true, status: 'realizada', liberarLinkMin: 60,
        convidados: 'Dra. Helena Vasques (USP); Eng. Marcos Pilar (Itaú)', exigePresencaParaCertificado: true },
      { id: 'A2', eventoId: 'E1', titulo: 'Workshop: introdução a containers e Kubernetes',
        descricao: 'Oficina prática no laboratório da FCI. Traga seu notebook — há estações disponíveis.',
        categoria: 'workshop', modalidade: 'presencial', localId: 'L4', link: '',
        inicio: '2026-04-14T14:00', fim: '2026-04-14T18:00', vagas: 40, cargaHoraria: 4,
        filaHabilitada: true, permiteCancelamento: true, status: 'realizada', liberarLinkMin: 60,
        convidados: 'Eng. Rodrigo Yamada (Red Hat)', exigePresencaParaCertificado: true },
      { id: 'A3', eventoId: 'E1', titulo: 'Mesa-redonda internacional: IA responsável (transmissão)',
        descricao: 'Mesa-redonda com convidados internacionais, transmitida ao vivo pelo Teams.',
        categoria: 'seminario', modalidade: 'digital', localId: 'L8', link: 'https://teams.microsoft.com/l/meetup-join/fci-wtt-ia-responsavel',
        inicio: '2026-04-16T18:00', fim: '2026-04-16T20:00', vagas: null, cargaHoraria: 2,
        filaHabilitada: false, permiteCancelamento: true, status: 'realizada', liberarLinkMin: 60,
        convidados: 'Prof. Alan Whitfield (Univ. of Edinburgh)', exigePresencaParaCertificado: true },

      /* ---- Ciclo de Palestras (próximo / aberto) ---- */
      { id: 'A4', eventoId: 'E3', titulo: 'Carreira em segurança da informação: por onde começar',
        descricao: 'Panorama das áreas de segurança ofensiva e defensiva, certificações e primeiros passos para estágio.',
        categoria: 'palestra', modalidade: 'presencial', localId: 'L2', link: '',
        inicio: '2026-08-26T19:00', fim: '2026-08-26T21:00', vagas: 180, cargaHoraria: 2,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Ana Beatriz Cunha (CISO, Banco Neo)', exigePresencaParaCertificado: true },
      { id: 'A5', eventoId: 'E3', titulo: 'Oficina: versionamento com Git em times ágeis',
        descricao: 'Oficina prática de fluxo de trabalho com Git, revisão de código e integração contínua.',
        categoria: 'oficina', modalidade: 'presencial', localId: 'L4', link: '',
        inicio: '2026-09-02T14:00', fim: '2026-09-02T17:00', vagas: 40, cargaHoraria: 3,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Prof. Fábio Lopes', exigePresencaParaCertificado: true },
      { id: 'A6', eventoId: 'E3', titulo: 'Palestra digital: engenharia de plataformas na prática',
        descricao: 'Sessão totalmente online, sem limite de vagas, transmitida pelo Teams.',
        categoria: 'palestra', modalidade: 'digital', localId: 'L8', link: 'https://teams.microsoft.com/l/meetup-join/fci-cpe-plataformas',
        inicio: '2026-09-16T19:30', fim: '2026-09-16T21:00', vagas: null, cargaHoraria: 1.5,
        filaHabilitada: false, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Eng. Priscila Duarte (Nubank)', exigePresencaParaCertificado: true },

      /* ---- Hackathon ---- */
      { id: 'A7', eventoId: 'E4', titulo: 'Hackathon FCI 2026 — maratona de 30 horas',
        descricao: 'Desafios propostos por empresas parceiras. Equipes de 3 a 5 pessoas. Inscrição individual; formação de equipes no local.',
        categoria: 'hackathon', modalidade: 'presencial', localId: 'L6', link: '',
        inicio: '2026-09-19T09:00', fim: '2026-09-20T15:00', vagas: 120, cargaHoraria: 30,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Bancas: Itaú, Totvs e Serasa', exigePresencaParaCertificado: true },

      /* ---- Jornada de Pós (APO) ---- */
      { id: 'A8', eventoId: 'E5', titulo: 'Sessão de apresentação de pesquisa — linha Engenharia de Software',
        descricao: 'Apresentações de mestrandos e doutorandos com arguição de banca. Registro válido como APO.',
        categoria: 'seminario', modalidade: 'presencial', localId: 'L3', link: '',
        inicio: '2026-09-09T14:00', fim: '2026-09-09T18:00', vagas: 55, cargaHoraria: 4,
        filaHabilitada: false, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Programa de Pós-Graduação em Computação Aplicada', exigePresencaParaCertificado: true, apo: true },

      /* ---- STI 2026 (outubro) ---- */
      { id: 'A9', eventoId: 'E2', titulo: 'Abertura da STI 2026',
        descricao: 'Cerimônia de abertura com a direção da FCI e apresentação da programação da semana.',
        categoria: 'palestra', modalidade: 'presencial', localId: 'L1', link: '',
        inicio: '2026-10-05T19:00', fim: '2026-10-05T20:30', vagas: 420, cargaHoraria: 1.5,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Profa. Daniela Ferreira (Diretora da FCI)', exigePresencaParaCertificado: true },
      { id: 'A10', eventoId: 'E2', titulo: 'Painel: mercado de dados e IA generativa nas empresas',
        descricao: 'Painel com profissionais de grandes empresas discutindo adoção de IA generativa.',
        categoria: 'palestra', modalidade: 'hibrido', localId: 'L2', link: 'https://teams.microsoft.com/l/meetup-join/fci-sti-painel-ia',
        inicio: '2026-10-06T19:00', fim: '2026-10-06T21:00', vagas: 180, cargaHoraria: 2,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Convidados de Itaú, Serasa e Totvs', exigePresencaParaCertificado: true },
      { id: 'A11', eventoId: 'E2', titulo: 'Workshop: desenvolvimento de APIs seguras',
        descricao: 'Oficina prática em laboratório com foco em autenticação, autorização e proteção de APIs.',
        categoria: 'workshop', modalidade: 'presencial', localId: 'L4', link: '',
        inicio: '2026-10-07T14:00', fim: '2026-10-07T18:00', vagas: 40, cargaHoraria: 4,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Prof. Thomaz Aquino', exigePresencaParaCertificado: true },
      { id: 'A12', eventoId: 'E2', titulo: 'Curso rápido: fundamentos de computação quântica',
        descricao: 'Curso introdutório em quatro encontros compactados em uma tarde.',
        categoria: 'curso', modalidade: 'presencial', localId: 'L3', link: '',
        inicio: '2026-10-08T13:30', fim: '2026-10-08T18:30', vagas: 55, cargaHoraria: 5,
        filaHabilitada: true, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Dra. Sofia Almeida (IBM Research)', exigePresencaParaCertificado: true },
      { id: 'A13', eventoId: 'E2', titulo: 'Mostra de projetos de extensão e encerramento',
        descricao: 'Exposição dos projetos desenvolvidos no semestre e encerramento da STI 2026.',
        categoria: 'seminario', modalidade: 'presencial', localId: 'L6', link: '',
        inicio: '2026-10-09T18:00', fim: '2026-10-09T21:00', vagas: 250, cargaHoraria: 3,
        filaHabilitada: false, permiteCancelamento: true, status: 'aberta', liberarLinkMin: 60,
        convidados: 'Profa. Cássia Moreira', exigePresencaParaCertificado: true }
    ];

    /* ---------- inscrições, presenças e certificados ---------- */
    const inscricoes = [];
    const presencas = [];
    const certificados = [];
    const alunos = usuarios.filter(u => u.perfil === 'aluno');

    function inscrever(atvId, usuarioId, status, quando, posicao) {
      const i = {
        id: uid('I'), atividadeId: atvId, usuarioId, status,
        criadaEm: quando, posicao: posicao || null,
        codigoCheckin: codigoCheckin(), canceladaEm: null, promovidaEm: null
      };
      inscricoes.push(i);
      return i;
    }

    // WTT — atividades realizadas, com presença e certificados emitidos
    const wttPresentes = {
      A1: ['U5','U6','U7','U8','U9','U10','U11','U12','U13','U14'],
      A2: ['U5','U8','U9','U14','U15'],
      A3: ['U5','U6','U7','U9','U10','U11','U13','U15']
    };
    const wttFaltas = { A1: ['U15'], A2: ['U6','U10'], A3: ['U8'] };

    Object.keys(wttPresentes).forEach(atvId => {
      const atv = atividades.find(a => a.id === atvId);
      wttPresentes[atvId].forEach((uId, k) => {
        const ins = inscrever(atvId, uId, 'concluida', '2026-04-0' + ((k % 8) + 1) + 'T10:00');
        const h = new Date(atv.inicio); h.setMinutes(h.getMinutes() - 25 + k * 3);
        presencas.push({ id: uid('P'), atividadeId: atvId, usuarioId: uId, inscricaoId: ins.id,
          horario: iso(h), metodo: k % 3 === 0 ? 'nfc' : (k % 3 === 1 ? 'qr' : 'nfc'), operadorId: 'U4',
          origem: k % 2 === 0 ? 'aluno' : 'operador', validada: true, validadaPor: 'U2' });
        certificados.push({ id: uid('C'), codigo: codigoCertificado(), atividadeId: atvId, usuarioId: uId,
          emitidoEm: iso(new Date(new Date(atv.fim).getTime() + 86400000)), cargaHoraria: atv.cargaHoraria, revogado: false });
      });
      (wttFaltas[atvId] || []).forEach(uId => inscrever(atvId, uId, 'concluida', '2026-04-05T10:00'));
    });

    // Ciclo de palestras — inscrições futuras
    ['U5','U6','U7','U9','U12','U13'].forEach((u, k) => inscrever('A4', u, 'confirmada', '2026-08-1' + (k + 1) + 'T11:00'));
    // A5 (oficina Git, 40 vagas) — deixamos lotada para demonstrar a fila de espera (RN04/RN05)
    const naListaA5 = alunos.filter(u => !['U12', 'U13'].includes(u.id));  // esses dois ficam na fila
    naListaA5.forEach((u, k) => inscrever('A5', u.id, 'confirmada', '2026-08-1' + (k % 9) + 'T09:00'));
    // completa as 40 vagas com participantes sintéticos
    let sinteticos = 0;
    while (inscricoes.filter(i => i.atividadeId === 'A5' && i.status === 'confirmada').length < 40) {
      sinteticos++;
      const su = {
        id: 'S' + sinteticos, nome: 'Participante FCI ' + String(sinteticos).padStart(2, '0'),
        email: 'aluno' + sinteticos + '@mackenzista.br', perfil: 'aluno',
        cargo: 'Aluno(a) — FCI', unidade: 'FCI', ra: '3221' + String(4000 + sinteticos), cracha: uidCracha()
      };
      usuarios.push(su);
      inscrever('A5', su.id, 'confirmada', '2026-08-12T09:00');
    }
    // fila de espera já existente na A5
    inscrever('A5', 'U12', 'espera', '2026-08-20T08:30', 1);
    inscrever('A5', 'U13', 'espera', '2026-08-20T09:10', 2);

    ['U5','U6','U8','U9','U10','U11','U14','U15'].forEach((u, k) => inscrever('A6', u, 'confirmada', '2026-08-1' + (k % 9) + 'T14:00'));
    ['U6','U8','U10','U14','U15'].forEach((u, k) => inscrever('A7', u, 'confirmada', '2026-08-1' + (k + 2) + 'T20:00'));
    ['U11'].forEach(u => inscrever('A8', u, 'confirmada', '2026-08-18T16:00'));
    ['U5','U7','U9','U12','U13'].forEach((u, k) => inscrever('A9', u, 'confirmada', '2026-08-2' + k + 'T10:00'));
    ['U5','U6','U9'].forEach((u, k) => inscrever('A10', u, 'confirmada', '2026-08-2' + k + 'T10:30'));
    ['U7','U8','U15'].forEach((u, k) => inscrever('A11', u, 'confirmada', '2026-08-2' + k + 'T11:00'));
    // uma inscrição cancelada, para o histórico
    const cx = inscrever('A12', 'U6', 'cancelada', '2026-08-14T13:00');
    cx.canceladaEm = '2026-08-19T17:20';

    /* ---------- voluntários (F11 / RN13) ---------- */
    const voluntarios = [
      { id: 'V1', eventoId: 'E1', atividadeId: null, usuarioId: 'U5',  funcao: 'Recepção e credenciamento', horas: 8,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', observacao: 'Atuou nos 3 dias de credenciamento.' },
      { id: 'V2', eventoId: 'E1', atividadeId: 'A2', usuarioId: 'U9',  funcao: 'Monitoria de laboratório',  horas: 4,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', observacao: '' },
      { id: 'V3', eventoId: 'E1', atividadeId: null, usuarioId: 'U14', funcao: 'Apoio de transmissão',      horas: 6,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', observacao: '' },
      { id: 'V4', eventoId: 'E4', atividadeId: 'A7', usuarioId: 'U10', funcao: 'Organização do hackathon',  horas: 12, tipo: 'ac',  registradoEm: '2026-08-20T09:00', observacao: 'Escala prevista de 12h.' },
      { id: 'V5', eventoId: 'E5', atividadeId: 'A8', usuarioId: 'U11', funcao: 'Secretaria da sessão',      horas: 4,  tipo: 'apo', registradoEm: '2026-08-20T09:00', observacao: 'Registro como APO (stricto sensu).' }
    ];

    /* ---------- evidências (F12 / RN14) ---------- */
    const evidencias = [
      { id: 'EV1', eventoId: 'E1', atividadeId: 'A1', nome: 'abertura-wtt-plateia.jpg', descricao: 'Plateia do Auditório Ruy Barbosa durante a abertura', dataUrl: null, cor: '#1a5fb4', criadaEm: '2026-04-13T21:30', autorId: 'U2' },
      { id: 'EV2', eventoId: 'E1', atividadeId: 'A1', nome: 'palestra-magna.jpg',       descricao: 'Palestra magna — Dra. Helena Vasques',            dataUrl: null, cor: '#a8141f', criadaEm: '2026-04-13T21:32', autorId: 'U2' },
      { id: 'EV3', eventoId: 'E1', atividadeId: 'A2', nome: 'workshop-k8s-lab12.jpg',   descricao: 'Workshop de containers no Laboratório de Informática 12',        dataUrl: null, cor: '#0f7a4d', criadaEm: '2026-04-14T18:10', autorId: 'U3' },
      { id: 'EV4', eventoId: 'E1', atividadeId: 'A3', nome: 'mesa-redonda-teams.png',   descricao: 'Captura da transmissão da mesa-redonda',          dataUrl: null, cor: '#8a5a00', criadaEm: '2026-04-16T20:05', autorId: 'U3' }
    ];

    /* ---------- avisos já enviados (F16) ---------- */
    const avisos = [
      { id: 'AV1', usuarioId: 'U5', tipo: 'certificado', prioridade: 'normal',
        titulo: 'Certificado disponível',
        texto: 'Seu certificado da palestra magna do WTT 2026 já está disponível para download.',
        quando: '2026-04-14T09:00', lida: true, rota: '#/minhas' },
      { id: 'AV2', usuarioId: 'U5', tipo: 'inscricao', prioridade: 'normal',
        titulo: 'Inscrição confirmada',
        texto: 'Sua inscrição em "Carreira em segurança da informação: por onde começar" está confirmada.',
        quando: '2026-08-11T11:00', lida: false, rota: '#/atividade/A4' },
      { id: 'AV3', usuarioId: 'U12', tipo: 'fila', prioridade: 'alta',
        titulo: 'Você está na fila de espera',
        texto: 'A oficina de Git está lotada. Você é o 1º da fila e será promovido automaticamente se alguém cancelar.',
        quando: '2026-08-20T08:30', lida: false, rota: '#/atividade/A5' }
    ];

    /* registros de AC lançados manualmente pelo organizador (US20) */
    const registrosAcManuais = [
      { id: 'RM1', usuarioId: 'U13', atividadeId: 'A3', horas: 2, tipo: 'ac',
        observacao: 'Participou pela transmissão; presença confirmada pela lista do Teams.',
        registradoEm: '2026-04-17T10:00', registradoPor: 'U3', pendente: false }
    ];

    return {
      versao: 7, usuarios, locais, eventos, atividades,
      inscricoes, presencas, certificados, voluntarios, evidencias, avisos, registrosAcManuais,
      relogio: null,
      log: [{ id: uid('LG'), quando: '2026-08-24T09:00', usuarioId: 'U1', acao: 'Base de demonstração carregada' }],
      sessaoId: null
    };
  }

  /* ============================================================
     Persistência
     ============================================================ */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { S = JSON.parse(raw); if (S && S.versao === 7) return S; }
    } catch (e) { /* storage indisponível — segue em memória */ }
    S = seed(); save(); return S;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignora quota */ }
  }
  function reset() { S = seed(); save(); return S; }
  function state() { return S || load(); }

  function log(acao, usuarioId) {
    state().log.unshift({ id: uid('LG'), quando: iso(new Date()), usuarioId: usuarioId || S.sessaoId, acao });
    S.log = S.log.slice(0, 200); save();
  }

  /* ============================================================
     Consultas
     ============================================================ */
  const usuario = id => state().usuarios.find(u => u.id === id);
  const local   = id => state().locais.find(l => l.id === id);
  const evento  = id => state().eventos.find(e => e.id === id);
  const atividade = id => state().atividades.find(a => a.id === id);
  const certificado = id => state().certificados.find(c => c.id === id);

  const atividadesDoEvento = evId =>
    state().atividades.filter(a => a.eventoId === evId).sort((a, b) => a.inicio < b.inicio ? -1 : 1);

  const inscricoesDaAtividade = (atvId, status) =>
    state().inscricoes.filter(i => i.atividadeId === atvId && (!status || i.status === status));

  const inscricoesDoUsuario = uId =>
    state().inscricoes.filter(i => i.usuarioId === uId)
      .sort((a, b) => (atividade(a.atividadeId)?.inicio || '') < (atividade(b.atividadeId)?.inicio || '') ? 1 : -1);

  const confirmadas = atvId =>
    state().inscricoes.filter(i => i.atividadeId === atvId && (i.status === 'confirmada' || i.status === 'concluida')).length;

  const naFila = atvId =>
    state().inscricoes.filter(i => i.atividadeId === atvId && i.status === 'espera')
      .sort((a, b) => (a.posicao || 0) - (b.posicao || 0));

  const presencasDaAtividade = atvId => state().presencas.filter(p => p.atividadeId === atvId);
  const temPresenca = (atvId, uId) => state().presencas.some(p => p.atividadeId === atvId && p.usuarioId === uId);
  const certificadosDoUsuario = uId => state().certificados.filter(c => c.usuarioId === uId && !c.revogado);
  const certificadoDe = (atvId, uId) => state().certificados.find(c => c.atividadeId === atvId && c.usuarioId === uId && !c.revogado);
  const inscricaoAtiva = (atvId, uId) =>
    state().inscricoes.find(i => i.atividadeId === atvId && i.usuarioId === uId &&
      (i.status === 'confirmada' || i.status === 'espera' || i.status === 'concluida'));

  /* vagas restantes — null = ilimitado (RN11) */
  function vagasRestantes(atv) {
    if (atv.vagas === null || atv.vagas === undefined) return null;
    return Math.max(0, atv.vagas - confirmadas(atv.id));
  }

  /* estado efetivo: aberta / lotada / encerrada / realizada / cancelada */
  function situacao(atv) {
    if (atv.status === 'cancelada') return 'cancelada';
    if (atv.status === 'realizada') return 'realizada';
    if (atv.status === 'rascunho') return 'rascunho';
    if (atv.status === 'encerrada') return 'encerrada';
    if (new Date(atv.fim) < agora()) return 'encerrada';
    const v = vagasRestantes(atv);
    if (v !== null && v <= 0) return 'lotada';
    return 'aberta';
  }

  /* ============================================================
     US01 — Autenticação
     Protótipo: uma senha única de demonstração. A mensagem de erro é
     sempre a mesma, sem revelar se o problema foi o usuário ou a senha.
     ============================================================ */
  const SENHA_DEMO = 'mackenzie';
  const PERFIS_VALIDOS = ['aluno', 'organizador', 'professor'];

  function autenticar(email, senha) {
    const e = String(email || '').trim().toLowerCase();
    const u = state().usuarios.find(x => (x.email || '').toLowerCase() === e);
    if (!u || String(senha || '') !== SENHA_DEMO)
      return { ok: false, msg: 'E-mail ou senha inválidos.' };
    return { ok: true, usuario: u, semPerfil: !perfilValido(u) };
  }
  const perfilValido = u => !!u && PERFIS_VALIDOS.indexOf(u.perfil) >= 0;

  /* ============================================================
     F16 — Avisos aos alunos
     Sem servidor de e-mail/push: o aviso fica na caixa do usuário
     dentro do sistema, que é o canal previsto no escopo mínimo.
     ============================================================ */
  function notificar(usuarioId, dados) {
    if (!usuarioId) return null;
    const av = {
      id: uid('AV'), usuarioId,
      tipo: dados.tipo || 'geral',
      prioridade: dados.prioridade || 'normal',
      titulo: dados.titulo, texto: dados.texto,
      quando: iso(agora()), lida: false,
      rota: dados.rota || null, atividadeId: dados.atividadeId || null
    };
    state().avisos.unshift(av); save();
    return av;
  }

  /** Envia o mesmo aviso a todos os inscritos ativos de uma atividade. */
  function notificarInscritos(atvId, dados, incluirFila) {
    const alvos = state().inscricoes.filter(i => i.atividadeId === atvId &&
      (i.status === 'confirmada' || i.status === 'concluida' || (incluirFila && i.status === 'espera')));
    alvos.forEach(i => notificar(i.usuarioId, Object.assign({ atividadeId: atvId }, dados)));
    return alvos.length;
  }

  const avisosDoUsuario = uId => state().avisos.filter(a => a.usuarioId === uId);
  const avisosNaoLidos = uId => avisosDoUsuario(uId).filter(a => !a.lida);
  function marcarAvisoLido(id) { const a = state().avisos.find(x => x.id === id); if (a) { a.lida = true; save(); } }
  function marcarTodosLidos(uId) { avisosDoUsuario(uId).forEach(a => a.lida = true); save(); }
  function removerAviso(id) { S.avisos = state().avisos.filter(a => a.id !== id); save(); }

  /* ============================================================
     RN01 / RN02 / RN15 — conflitos de agenda e capacidade
     ============================================================ */
  function sobrepoe(aIni, aFim, bIni, bFim) {
    return new Date(aIni) < new Date(bFim) && new Date(bIni) < new Date(aFim);
  }

  /** Verifica conflitos de local/horário e capacidade. Retorna lista de problemas. */
  function validarAgendamento({ localId, inicio, fim, vagas, modalidade, link, ignorarAtividadeId }) {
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

    /* US24 — atividade digital exige link/plataforma
       US04 — atividade híbrida exige local físico E link */
    if (modalidade !== 'presencial' && !String(link || '').trim()) {
      probs.push({ rn: 'US24', msg: modalidade === 'hibrido'
        ? 'Atividade híbrida exige o link/plataforma de acesso, além do local físico.'
        : 'Atividade digital exige o link ou a plataforma de acesso (ex.: Teams).' });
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


  /* ============================================================
     Avisos de agendamento — o que NÃO impede salvar, mas precisa
     de confirmação humana (duplicidade, choque de programação…).
     Diferente de validarAgendamento(), que devolve impedimentos.
     ============================================================ */

  /** Normaliza texto para comparação: sem acento, sem pontuação, minúsculo. */
  function textoChave(s) {
    return String(s === null || s === undefined ? '' : s).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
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
        msg: '"' + ev.titulo + '" acontece de ' + fmtData(ev.dataInicio + 'T00:00') + ' a ' +
             fmtData(ev.dataFim + 'T00:00') + '. Esta atividade ficaria fora desse período — ' +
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
    S.locais = state().locais.filter(x => x.id !== id);
    save(); log('Local excluído: ' + l.nome);
    return { ok: true, nome: l.nome };
  }

  /* ============================================================
     RN03 / RN04 / RN05 / RN06 — inscrição, fila e cancelamento
     ============================================================ */
  function inscrever(atvId, uId) {
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Atividade não encontrada.' };

    const sit = situacao(atv);
    if (['encerrada', 'realizada', 'cancelada', 'rascunho'].includes(sit))
      return { ok: false, rn: 'F06', msg: 'Esta atividade está ' + sit + ' e não aceita novas inscrições.' };

    // RN06 — uma inscrição ativa por atividade
    if (inscricaoAtiva(atvId, uId))
      return { ok: false, rn: 'RN06', msg: 'Você já possui uma inscrição ativa nesta atividade.' };

    const restantes = vagasRestantes(atv);

    // RN11 — digital sem limite / RN03 — respeita as vagas
    if (restantes === null || restantes > 0) {
      const i = {
        id: uid('I'), atividadeId: atvId, usuarioId: uId, status: 'confirmada',
        criadaEm: iso(new Date()), posicao: null, codigoCheckin: codigoCheckin(),
        canceladaEm: null, promovidaEm: null
      };
      state().inscricoes.push(i); save();
      log('Inscrição confirmada em "' + atv.titulo + '"', uId);
      notificar(uId, { tipo: 'inscricao', titulo: 'Inscrição confirmada',
        texto: 'Sua inscrição em "' + atv.titulo + '" está confirmada para ' +
               fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
        rota: '#/atividade/' + atv.id, atividadeId: atv.id });
      return { ok: true, tipo: 'confirmada', inscricao: i, msg: 'Inscrição confirmada!' };
    }

    // RN04 — sem vagas: fila de espera, se habilitada
    if (!atv.filaHabilitada)
      return { ok: false, rn: 'RN03', msg: 'Atividade lotada e sem fila de espera habilitada.' };

    const fila = naFila(atvId);
    const pos = fila.length ? Math.max(...fila.map(f => f.posicao || 0)) + 1 : 1;
    const i = {
      id: uid('I'), atividadeId: atvId, usuarioId: uId, status: 'espera',
      criadaEm: iso(new Date()), posicao: pos, codigoCheckin: codigoCheckin(),
      canceladaEm: null, promovidaEm: null
    };
    state().inscricoes.push(i); save();
    log('Entrou na fila de espera (posição ' + pos + ') de "' + atv.titulo + '"', uId);
    notificar(uId, { tipo: 'fila', prioridade: 'alta', titulo: 'Você entrou na fila de espera',
      texto: '"' + atv.titulo + '" está com todas as vagas preenchidas. Você é o ' + pos +
             'º da fila e será promovido automaticamente se alguém cancelar.',
      rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    return { ok: true, tipo: 'espera', inscricao: i, posicao: pos,
      msg: 'Atividade lotada — você entrou na fila de espera na posição ' + pos + '.' };
  }

  function cancelar(insId, porQuem) {
    const ins = state().inscricoes.find(i => i.id === insId);
    if (!ins) return { ok: false, msg: 'Inscrição não encontrada.' };
    const atv = atividade(ins.atividadeId);
    if (!atv.permiteCancelamento && porQuem === 'participante')
      return { ok: false, msg: 'O organizador não permite cancelamento nesta atividade.' };
    if (ins.status === 'cancelada') return { ok: false, msg: 'Esta inscrição já está cancelada.' };
    if (temPresenca(ins.atividadeId, ins.usuarioId))
      return { ok: false, msg: 'Não é possível cancelar: já existe presença registrada.' };

    const eraConfirmada = ins.status === 'confirmada';
    ins.status = 'cancelada';
    ins.canceladaEm = iso(new Date());
    ins.posicao = null;
    reordenarFila(ins.atividadeId);
    save();
    log('Inscrição cancelada em "' + atv.titulo + '"', ins.usuarioId);
    notificar(ins.usuarioId, { tipo: 'cancelamento', titulo: 'Inscrição cancelada',
      texto: 'Sua inscrição em "' + atv.titulo + '" foi cancelada e a vaga foi liberada.',
      rota: '#/minhas', atividadeId: atv.id });

    let promovido = null;
    if (eraConfirmada) promovido = promoverFila(ins.atividadeId);   // RN04/RN05 — Fluxo E
    return { ok: true, msg: 'Inscrição cancelada.', promovido };
  }

  function reordenarFila(atvId) {
    naFila(atvId).forEach((i, k) => { i.posicao = k + 1; });
    save();
  }

  /** RN05 — promove o primeiro elegível da fila quando abre vaga */
  function promoverFila(atvId) {
    const atv = atividade(atvId);
    if (!atv) return null;
    const restantes = vagasRestantes(atv);
    if (restantes !== null && restantes <= 0) return null;
    const fila = naFila(atvId);
    if (!fila.length) return null;
    const prim = fila[0];
    prim.status = 'confirmada';
    prim.posicao = null;
    prim.promovidaEm = iso(new Date());
    reordenarFila(atvId);
    save();
    log('Promovido da fila de espera para confirmado em "' + atv.titulo + '"', prim.usuarioId);
    notificar(prim.usuarioId, { tipo: 'promocao', prioridade: 'alta',
      titulo: 'Abriu vaga — sua inscrição foi confirmada!',
      texto: 'Alguém cancelou e você saiu da fila de espera de "' + atv.titulo + '". Sua vaga está garantida para ' +
             fmtData(atv.inicio) + ', às ' + fmtHora(atv.inicio) + '.',
      rota: '#/atividade/' + atv.id, atividadeId: atv.id });
    return prim;
  }

  /* ============================================================
     US25 — Liberação do link da atividade digital
     Regra padrão: X minutos antes do início (definido pelo organizador).
     O organizador também pode liberar manualmente antes da hora.
     ============================================================ */
  function linkLiberado(atv) {
    if (!atv || atv.modalidade === 'presencial' || !atv.link) return { liberado: false, motivo: 'sem-link' };
    if (atv.linkLiberadoManualmente) return { liberado: true, motivo: 'manual' };
    const min = atv.liberarLinkMin === null || atv.liberarLinkMin === undefined ? 60 : Number(atv.liberarLinkMin);
    const abre = new Date(atv.inicio); abre.setMinutes(abre.getMinutes() - min);
    return { liberado: agora() >= abre, abre, minutos: min, motivo: 'regra' };
  }
  function liberarLinkAgora(atvId) {
    const a = atividade(atvId); if (!a) return 0;
    a.linkLiberadoManualmente = true; save();
    const n = notificarInscritos(atvId, { tipo: 'comunicado', prioridade: 'alta',
      titulo: 'Link de acesso liberado',
      texto: 'O link de "' + a.titulo + '" já está disponível na página da atividade.',
      rota: '#/atividade/' + atvId });
    log('Link liberado manualmente em "' + a.titulo + '"');
    return n;
  }

  /* ============================================================
     RN07 / RN08 — check-in
     ============================================================ */
  /** identificador: código de check-in (QR), UID do crachá (NFC) ou RA (manual) */
  function checkin(atvId, identificador, metodo, operadorId, opts) {
    opts = opts || {};
    const atv = atividade(atvId);
    if (!atv) return { ok: false, msg: 'Selecione uma atividade.' };
    const idt = (identificador || '').trim().toUpperCase();
    if (!idt) return { ok: false, msg: 'Informe ou leia um identificador.' };

    let ins = null, usr = null;

    /* escolhe a inscrição mais relevante do participante nesta atividade:
       ativa > em espera > qualquer outra (evita cair numa inscrição cancelada antiga) */
    function inscricaoRelevante(uId) {
      const c = state().inscricoes.filter(i => i.atividadeId === atvId && i.usuarioId === uId);
      return c.find(i => i.status === 'confirmada' || i.status === 'concluida') ||
             c.find(i => i.status === 'espera') || c[0] || null;
    }

    if (metodo === 'qr') {
      ins = state().inscricoes.find(i => (i.codigoCheckin || '').toUpperCase() === idt);
      if (!ins) return { ok: false, rn: 'RN07', msg: 'Código não reconhecido.', detalhe: idt };
      usr = usuario(ins.usuarioId);
    } else if (metodo === 'nfc') {
      usr = state().usuarios.find(u => (u.cracha || '').toUpperCase() === idt);
      if (!usr) return { ok: false, rn: 'RN07', msg: 'Crachá MIFARE/NFC não vinculado a nenhum usuário.', detalhe: idt };
      ins = inscricaoRelevante(usr.id);
    } else {
      usr = state().usuarios.find(u => (u.ra || '') === idt);
      if (!usr) return { ok: false, rn: 'RN07', msg: 'RA não encontrado.', detalhe: idt };
      ins = inscricaoRelevante(usr.id);
    }

    // RN07 — precisa estar inscrito na atividade correspondente
    if (!ins || ins.atividadeId !== atvId)
      return { ok: false, rn: 'RN07', msg: (usr ? usr.nome : 'Participante') + ' não está inscrito nesta atividade.', usuario: usr };
    if (ins.status === 'cancelada')
      return { ok: false, rn: 'RN07', msg: 'Inscrição cancelada — check-in recusado.', usuario: usr };
    if (ins.status === 'espera')
      return { ok: false, rn: 'RN07', msg: usr.nome + ' está na fila de espera (posição ' + ins.posicao + '), sem vaga confirmada.', usuario: usr };

    // RN08 — não contabilizar duas vezes
    const jaTem = state().presencas.find(p => p.atividadeId === atvId && p.usuarioId === ins.usuarioId);
    if (jaTem)
      return { ok: false, rn: 'RN08', msg: 'Presença já registrada às ' + fmtHora(jaTem.horario) + '. Reutilização recusada.', usuario: usr, duplicado: true };

    // RN16 — a presença só vale dentro do horário da atividade.
    // É isso que evidencia que o aluno esteve de fato na palestra.
    const j = janelaCheckin(atv);
    if (!j.aberta && !opts.ignorarJanela) {
      return { ok: false, rn: 'RN16', usuario: usr, foraDaJanela: true,
        msg: j.antesDaHora
          ? 'Ainda não é hora: o check-in abre às ' + fmtHora(j.abre) + ' (' + JANELA_ANTES + ' min antes do início).'
          : 'A janela de check-in desta atividade encerrou às ' + fmtHora(j.fecha) + '.' };
    }

    const p = {
      id: uid('P'), atividadeId: atvId, usuarioId: ins.usuarioId, inscricaoId: ins.id,
      horario: iso(agora()), metodo, operadorId: operadorId || null,
      origem: opts.origem || (operadorId && operadorId !== ins.usuarioId ? 'operador' : 'aluno'),
      // quem registra pelo próprio celular/carteirinha entra como pendente de validação do professor
      validada: opts.origem === 'aluno' ? false : true,
      validadaPor: opts.origem === 'aluno' ? null : (operadorId || null),
      foraDaJanela: !j.aberta
    };
    state().presencas.push(p); save();
    log('Check-in registrado (' + metodo.toUpperCase() + ') em "' + atv.titulo + '"', ins.usuarioId);
    if (p.validada) {
      notificar(ins.usuarioId, { tipo: 'presenca', titulo: 'Presença confirmada',
        texto: 'Sua presença em "' + atv.titulo + '" foi registrada às ' + fmtHora(p.horario) + '.',
        rota: '#/minhas', atividadeId: atv.id });
    }
    return { ok: true, msg: p.validada ? 'Presença registrada.' : 'Presença registrada — aguardando validação do professor.',
             usuario: usr, presenca: p, inscricao: ins, pendente: !p.validada };
  }

  /** Professor confirma que a presença registrada é legítima. */
  function validarPresenca(presencaId, professorId) {
    const p = state().presencas.find(x => x.id === presencaId);
    if (!p) return false;
    p.validada = true; p.validadaPor = professorId || null; save();
    const atv = atividade(p.atividadeId);
    log('Presença validada em "' + (atv ? atv.titulo : '') + '"', p.usuarioId);
    notificar(p.usuarioId, { tipo: 'presenca', titulo: 'Presença validada',
      texto: 'O professor validou sua presença em "' + (atv ? atv.titulo : '') + '".',
      rota: '#/minhas', atividadeId: p.atividadeId });
    return true;
  }
  function validarTodasPresencas(atvId, professorId) {
    let n = 0;
    state().presencas.filter(p => p.atividadeId === atvId && !p.validada)
      .forEach(p => { if (validarPresenca(p.id, professorId)) n++; });
    return n;
  }
  const presencasPendentes = atvId =>
    state().presencas.filter(p => p.atividadeId === atvId && !p.validada);
  const temPresencaValidada = (atvId, uId) =>
    state().presencas.some(p => p.atividadeId === atvId && p.usuarioId === uId && p.validada);
  const presencaDe = (atvId, uId) =>
    state().presencas.find(p => p.atividadeId === atvId && p.usuarioId === uId);

  function removerPresenca(presencaId) {
    const idx = state().presencas.findIndex(p => p.id === presencaId);
    if (idx < 0) return false;
    state().presencas.splice(idx, 1); save();
    return true;
  }

  /* ============================================================
     RN09 / RN10 — certificados
     ============================================================ */
  function emitirCertificados(atvId) {
    const atv = atividade(atvId);
    const res = { emitidos: 0, jaExistiam: 0, semPresenca: 0, pendentesValidacao: 0, erro: null };
    if (!atv) return res;
    // US17 — carga horária é campo obrigatório do certificado
    if (!atv.cargaHoraria || Number(atv.cargaHoraria) <= 0) {
      res.erro = 'Defina a carga horária da atividade antes de emitir os certificados.';
      return res;
    }

    inscricoesDaAtividade(atvId).forEach(ins => {
      if (ins.status === 'cancelada' || ins.status === 'espera') return;
      const presente = temPresencaValidada(atvId, ins.usuarioId);
      // RN09 — somente com presença registrada E validada (salvo regra explícita da atividade)
      if (!presente && atv.exigePresencaParaCertificado) {
        if (temPresenca(atvId, ins.usuarioId)) res.pendentesValidacao++; else res.semPresenca++;
        return;
      }
      if (certificadoDe(atvId, ins.usuarioId)) { res.jaExistiam++; return; }
      state().certificados.push({
        id: uid('C'), codigo: codigoCertificado(),  // RN10 — identificador único
        atividadeId: atvId, usuarioId: ins.usuarioId,
        emitidoEm: iso(new Date()), cargaHoraria: atv.cargaHoraria, revogado: false
      });
      if (ins.status === 'confirmada') ins.status = 'concluida';
      notificar(ins.usuarioId, { tipo: 'certificado', titulo: 'Certificado disponível',
        texto: 'Seu certificado de "' + atv.titulo + '" (' + atv.cargaHoraria + 'h) já pode ser baixado.',
        rota: '#/minhas', atividadeId: atv.id });
      res.emitidos++;
    });
    save();
    if (res.emitidos) log(res.emitidos + ' certificado(s) emitido(s) para "' + atv.titulo + '"');
    return res;
  }

  function verificarCertificado(codigo) {
    const cod = (codigo || '').trim().toUpperCase();
    const c = state().certificados.find(x => x.codigo.toUpperCase() === cod);
    if (!c) return { valido: false, msg: 'Código não localizado na base da FCI.' };
    if (c.revogado) return { valido: false, msg: 'Certificado revogado.', certificado: c };
    return { valido: true, certificado: c, usuario: usuario(c.usuarioId), atividade: atividade(c.atividadeId) };
  }

  /* ============================================================
     F11 — atividades complementares / APO / voluntariado
     ============================================================ */
  /** Consolida horas de participação (com presença) + voluntariado por usuário */
  function registrosAC(uId) {
    const linhas = [];
    state().presencas.filter(p => p.usuarioId === uId).forEach(p => {
      const atv = atividade(p.atividadeId); if (!atv) return;
      const ev = evento(atv.eventoId);
      linhas.push({
        tipo: atv.apo ? 'apo' : 'ac', origem: 'participacao',
        evento: ev ? ev.titulo : '—', atividade: atv.titulo,
        data: atv.inicio, horas: atv.cargaHoraria,
        comprovante: certificadoDe(p.atividadeId, uId)?.codigo || null
      });
    });
    (state().registrosAcManuais || []).filter(r => r.usuarioId === uId).forEach(r => {
      const atv = atividade(r.atividadeId);
      const ev = atv ? evento(atv.eventoId) : null;
      linhas.push({
        tipo: r.tipo, origem: 'manual', pendente: !!r.pendente,
        evento: ev ? ev.titulo : '—', atividade: (atv ? atv.titulo : 'Registro avulso'),
        data: r.registradoEm, horas: r.horas,
        comprovante: atv ? (certificadoDe(r.atividadeId, uId)?.codigo || null) : null
      });
    });
    state().voluntarios.filter(v => v.usuarioId === uId).forEach(v => {
      const ev = evento(v.eventoId);
      const atv = v.atividadeId ? atividade(v.atividadeId) : null;
      linhas.push({
        tipo: v.tipo, origem: 'voluntariado',
        evento: ev ? ev.titulo : '—', atividade: v.funcao + (atv ? ' — ' + atv.titulo : ''),
        data: v.registradoEm, horas: v.horas, comprovante: null
      });
    });
    return linhas.sort((a, b) => a.data < b.data ? 1 : -1);
  }

  function totalHorasAC(uId, tipo) {
    return registrosAC(uId).filter(l => (!tipo || l.tipo === tipo) && !l.pendente)
      .reduce((s, l) => s + Number(l.horas || 0), 0);
  }

  /** US20 — lançamento manual de participação para fins de AC/APO. */
  function salvarRegistroAc(dados) {
    const s = state();
    s.registrosAcManuais = s.registrosAcManuais || [];
    if (dados.id) {
      const r = s.registrosAcManuais.find(x => x.id === dados.id);
      Object.assign(r, dados); save(); return r;
    }
    const r = Object.assign({ id: uid('RM'), registradoEm: iso(agora()), pendente: false }, dados);
    s.registrosAcManuais.push(r); save();
    const atv = atividade(r.atividadeId);
    log('Participação em AC registrada para ' + (usuario(r.usuarioId)?.nome || '') +
        (atv ? ' em "' + atv.titulo + '"' : ''));
    notificar(r.usuarioId, { tipo: 'certificado', titulo: 'Horas registradas',
      texto: r.horas + 'h de ' + (r.tipo === 'apo' ? 'APO' : 'atividade complementar') +
             (atv ? ' por "' + atv.titulo + '"' : '') + ' foram lançadas no seu extrato.',
      rota: '#/minhas' });
    return r;
  }
  function removerRegistroAc(id) {
    S.registrosAcManuais = (state().registrosAcManuais || []).filter(r => r.id !== id); save();
  }

  /** US22 — o voluntariado precisa estar habilitado no evento. */
  function voluntariadoHabilitado(eventoId) {
    const ev = evento(eventoId);
    return !!(ev && ev.voluntariadoHabilitado);
  }

  const voluntariosDoEvento = evId => state().voluntarios.filter(v => v.eventoId === evId);
  const jaEhVoluntario = (evId, uId) => state().voluntarios.some(v => v.eventoId === evId && v.usuarioId === uId);

  /** US22 — registro em lote: mesma função/horas para várias pessoas. */
  function salvarVoluntariosEmLote(lista) {
    const res = { registrados: 0, repetidos: 0, erro: null };
    if (!lista || !lista.length) return res;
    if (!voluntariadoHabilitado(lista[0].eventoId)) {
      res.erro = 'O registro de voluntariado não está habilitado para este evento.';
      return res;
    }
    lista.forEach(d => {
      if (jaEhVoluntario(d.eventoId, d.usuarioId)) { res.repetidos++; return; }
      const r = salvarVoluntario(d);
      if (!r || !r.erro) res.registrados++;
    });
    return res;
  }

  /* ---------- equipe do evento (US22) ---------- */
  function organizadoresDoEvento(evId) {
    const ev = evento(evId);
    return ((ev && ev.organizadores) || []).map(id => usuario(id)).filter(Boolean);
  }
  function definirOrganizadores(evId, ids) {
    const ev = evento(evId); if (!ev) return;
    const antes = ev.organizadores || [];
    ev.organizadores = ids.slice(); save();
    ids.filter(id => antes.indexOf(id) < 0).forEach(id =>
      notificar(id, { tipo: 'comunicado', titulo: 'Você entrou na equipe de um evento',
        texto: 'Você foi incluído(a) como organizador(a) de "' + ev.titulo + '".',
        rota: '#/admin/eventos' }));
  }

  /* ============================================================
     CRUD administrativo
     ============================================================ */
  function salvarLocal(dados) {
    const s = state();
    if (dados.id) {
      const l = local(dados.id); Object.assign(l, dados); save(); log('Local atualizado: ' + l.nome); return l;
    }
    const l = Object.assign({ id: uid('L'), bloqueios: [], ativo: true }, dados);
    s.locais.push(l); save(); log('Local cadastrado: ' + l.nome); return l;
  }
  function bloquearLocal(localId, inicio, fim, motivo) {
    const l = local(localId);
    l.bloqueios = l.bloqueios || [];
    l.bloqueios.push({ id: uid('B'), inicio, fim, motivo });
    save(); log('Indisponibilidade registrada em ' + l.nome);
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
    l.bloqueios = (l.bloqueios || []).filter(b => b.id !== bloqueioId); save();
  }
  function salvarEvento(dados) {
    const s = state();
    if (dados.id) { const e = evento(dados.id); Object.assign(e, dados); save(); log('Evento atualizado: ' + e.titulo); return e; }
    const e = Object.assign({ id: uid('E'), status: 'publicado', cor: '#a8141f' }, dados);
    s.eventos.push(e); save(); log('Evento criado: ' + e.titulo); return e;
  }
  /**
   * Salva a atividade e reage às alterações que afetam quem já está inscrito:
   *  - mudança de data/horário/local  → avisa todos e pede reconfirmação (RN17)
   *  - aumento de vagas               → promove automaticamente quem está na fila
   */
  function salvarAtividade(dados) {
    const s = state();

    if (!dados.id) {
      const nova = Object.assign({ id: uid('A'), status: 'aberta', convidados: '', exigePresencaParaCertificado: true }, dados);
      s.atividades.push(nova); save(); log('Atividade criada: ' + nova.titulo);
      return { atividade: nova, mudancas: [], notificados: 0, promovidos: [] };
    }

    const a = atividade(dados.id);
    const antes = { inicio: a.inicio, fim: a.fim, localId: a.localId, modalidade: a.modalidade, vagas: a.vagas, link: a.link };
    Object.assign(a, dados); save();
    log('Atividade atualizada: ' + a.titulo);

    /* o que mudou para quem já estava inscrito */
    const mudancas = [];
    if (antes.inicio !== a.inicio || antes.fim !== a.fim)
      mudancas.push('data e horário (agora ' + fmtData(a.inicio) + ', ' + fmtHora(a.inicio) + '–' + fmtHora(a.fim) + ')');
    if (antes.localId !== a.localId)
      mudancas.push('local (agora ' + (local(a.localId) ? local(a.localId).nome : 'a definir') + ')');
    if (antes.modalidade !== a.modalidade)
      mudancas.push('modalidade (agora ' + a.modalidade + ')');
    if (antes.link !== a.link && a.modalidade !== 'presencial')
      mudancas.push('link de acesso');

    let notificados = 0;
    if (mudancas.length) {
      /* RN17 — alteração que afeta a participação exige reconfirmação do aluno */
      const exigeReconfirmar = antes.inicio !== a.inicio || antes.fim !== a.fim || antes.localId !== a.localId;
      state().inscricoes.filter(i => i.atividadeId === a.id && (i.status === 'confirmada' || i.status === 'espera'))
        .forEach(i => { if (exigeReconfirmar) { i.reconfirmacaoPendente = true; i.remarcadaEm = iso(agora()); } });
      notificados = notificarInscritos(a.id, {
        tipo: 'remarcacao', prioridade: 'alta',
        titulo: exigeReconfirmar ? 'Atividade remarcada — confirme se você ainda vai' : 'Informações da atividade foram atualizadas',
        texto: '"' + a.titulo + '" teve alteração de ' + mudancas.join(' e ') + '.' +
               (exigeReconfirmar ? ' Confirme se você ainda pode participar; se não puder, cancele para liberar a vaga.' : ''),
        rota: '#/atividade/' + a.id
      }, true);
      save();
    }

    /* aumento de vagas libera a fila de espera */
    const promovidos = [];
    if (antes.vagas !== a.vagas && (a.vagas === null || (antes.vagas !== null && a.vagas > antes.vagas))) {
      let prox;
      while ((prox = promoverFila(a.id))) promovidos.push(prox);
    }
    return { atividade: a, mudancas, notificados, promovidos };
  }

  /** Cancela a atividade, cancela as inscrições e avisa todo mundo (inclusive a fila). */
  function cancelarAtividade(atvId, motivo) {
    const a = atividade(atvId);
    if (!a) return 0;
    // US06 — um evento/atividade já realizado não pode ser cancelado
    if (a.status === 'realizada') return { erro: 'Esta atividade já foi marcada como realizada e não pode ser cancelada.' };
    const notificados = notificarInscritos(atvId, {
      tipo: 'cancelamento', prioridade: 'alta',
      titulo: 'Atividade cancelada',
      texto: '"' + a.titulo + '", prevista para ' + fmtData(a.inicio) + ' às ' + fmtHora(a.inicio) +
             ', foi cancelada pela organização.' + (motivo ? ' Motivo: ' + motivo : '') +
             ' Sua inscrição foi cancelada automaticamente.',
      rota: '#/catalogo'
    }, true);
    a.status = 'cancelada';
    a.motivoCancelamento = motivo || '';
    a.canceladaEm = iso(agora());
    inscricoesDaAtividade(atvId).forEach(i => {
      if (i.status !== 'cancelada') { i.status = 'cancelada'; i.canceladaEm = iso(agora()); i.posicao = null; }
    });
    save(); log('Atividade "' + a.titulo + '" cancelada' + (motivo ? ' — ' + motivo : ''));
    return notificados;
  }

  /** Cancela o evento inteiro: todas as atividades ainda não realizadas. */
  function cancelarEvento(evId, motivo) {
    const ev = evento(evId);
    let notificados = 0, atvs = 0;
    atividadesDoEvento(evId).forEach(a => {
      if (a.status === 'cancelada' || a.status === 'realizada') return;
      notificados += cancelarAtividade(a.id, motivo);
      atvs++;
    });
    ev.status = 'cancelado'; ev.motivoCancelamento = motivo || ''; save();
    log('Evento "' + ev.titulo + '" cancelado — ' + atvs + ' atividade(s)');
    return { atividades: atvs, notificados };
  }

  /** Comunicado livre do professor para os inscritos de uma atividade. */
  function comunicar(atvId, titulo, texto, incluirFila) {
    const a = atividade(atvId);
    const n = notificarInscritos(atvId, {
      tipo: 'comunicado', prioridade: 'normal', titulo: titulo,
      texto: texto, rota: '#/atividade/' + atvId
    }, incluirFila);
    log('Comunicado enviado a ' + n + ' inscrito(s) de "' + a.titulo + '"');
    return n;
  }

  /** Aluno reconfirma que continua participando após uma remarcação. */
  function reconfirmar(insId) {
    const i = state().inscricoes.find(x => x.id === insId);
    if (!i) return false;
    i.reconfirmacaoPendente = false; i.reconfirmadaEm = iso(agora()); save();
    const a = atividade(i.atividadeId);
    log('Participação reconfirmada em "' + a.titulo + '"', i.usuarioId);
    return true;
  }

  function mudarStatusAtividade(atvId, status, motivo) {
    if (status === 'cancelada') return cancelarAtividade(atvId, motivo);
    const a = atividade(atvId); a.status = status;
    save(); log('Atividade "' + a.titulo + '" marcada como ' + status);
    return 0;
  }
  function salvarVoluntario(dados) {
    const s = state();
    if (!voluntariadoHabilitado(dados.eventoId))
      return { erro: 'O registro de voluntariado não está habilitado para este evento. Habilite na edição do evento.' };
    if (!dados.id && jaEhVoluntario(dados.eventoId, dados.usuarioId))
      return { erro: (usuario(dados.usuarioId)?.nome || 'Esta pessoa') + ' já está registrada como voluntário neste evento.' };
    if (dados.id) { const v = s.voluntarios.find(x => x.id === dados.id); Object.assign(v, dados); save(); return v; }
    const v = Object.assign({ id: uid('V'), registradoEm: iso(agora()) }, dados);
    s.voluntarios.push(v); save();
    log('Voluntário registrado: ' + usuario(v.usuarioId)?.nome);
    notificar(v.usuarioId, { tipo: 'comunicado', titulo: 'Voluntariado registrado',
      texto: 'Sua atuação como "' + v.funcao + '" em ' + (evento(v.eventoId)?.titulo || 'um evento') +
             '" foi registrada' + (v.horas ? ' (' + v.horas + 'h)' : ' — as horas serão informadas depois') + '.',
      rota: '#/minhas' });
    return v;
  }
  function removerVoluntario(id) {
    S.voluntarios = state().voluntarios.filter(v => v.id !== id); save();
  }
  function salvarEvidencia(dados) {
    const e = Object.assign({ id: uid('EV'), criadaEm: iso(new Date()) }, dados);
    state().evidencias.push(e); save(); log('Evidência anexada: ' + e.nome); return e;
  }
  function removerEvidencia(id) {
    S.evidencias = state().evidencias.filter(e => e.id !== id); save();
  }

  /* ============================================================
     Indicadores (F13)
     ============================================================ */
  function indicadores(eventoId) {
    const atvs = state().atividades.filter(a => !eventoId || a.eventoId === eventoId);
    const ids = atvs.map(a => a.id);
    const ins = state().inscricoes.filter(i => ids.includes(i.atividadeId));
    const pres = state().presencas.filter(p => ids.includes(p.atividadeId));
    const certs = state().certificados.filter(c => ids.includes(c.atividadeId) && !c.revogado);
    const confirm = ins.filter(i => i.status === 'confirmada' || i.status === 'concluida').length;
    const vagasTotais = atvs.reduce((s, a) => s + (a.vagas || 0), 0);
    const alcancados = new Set(pres.map(p => p.usuarioId)).size;
    const realizadas = atvs.filter(a => situacao(a) === 'realizada' || situacao(a) === 'encerrada').length;

    return {
      eventos: eventoId ? 1 : state().eventos.length,
      atividades: atvs.length,
      realizadas,
      inscricoes: confirm,
      espera: ins.filter(i => i.status === 'espera').length,
      cancelamentos: ins.filter(i => i.status === 'cancelada').length,
      presentes: pres.length,
      alunosAlcancados: alcancados,
      certificados: certs.length,
      vagasTotais,
      ocupacao: vagasTotais ? Math.round(confirm / vagasTotais * 100) : 0,
      comparecimento: confirm ? Math.round(pres.length / confirm * 100) : 0,
      horasAC: state().voluntarios.reduce((s, v) => s + Number(v.horas || 0), 0) +
               pres.reduce((s, p) => s + Number(atividade(p.atividadeId)?.cargaHoraria || 0), 0),
      evidencias: state().evidencias.filter(e => !eventoId || e.eventoId === eventoId).length,
      voluntarios: state().voluntarios.filter(v => !eventoId || v.eventoId === eventoId).length,
      presencasPendentes: pres.filter(p => !p.validada).length,
      reconfirmacoesPendentes: ins.filter(i => i.reconfirmacaoPendente).length,
      canceladas: atvs.filter(a => a.status === 'cancelada').length
    };
  }

  /* ---------- formatação (usada também pelo restante do app) ---------- */
  const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const DIAS = ['dom','seg','ter','qua','qui','sex','sáb'];
  function fmtData(d) { const x = new Date(d); return String(x.getDate()).padStart(2,'0') + ' ' + MESES[x.getMonth()] + ' ' + x.getFullYear(); }
  function fmtDataCurta(d) { const x = new Date(d); return String(x.getDate()).padStart(2,'0') + '/' + String(x.getMonth()+1).padStart(2,'0'); }
  function fmtHora(d) { const x = new Date(d); return String(x.getHours()).padStart(2,'0') + ':' + String(x.getMinutes()).padStart(2,'0'); }
  function fmtDiaSemana(d) { return DIAS[new Date(d).getDay()]; }
  function fmtDataHora(d) { return fmtData(d) + ' · ' + fmtHora(d); }
  function fmtPeriodo(ini, fim) {
    const a = new Date(ini), b = new Date(fim);
    const mesmoDia = a.toDateString() === b.toDateString();
    return mesmoDia ? fmtData(ini) + ' · ' + fmtHora(ini) + '–' + fmtHora(fim)
                    : fmtDataHora(ini) + ' → ' + fmtDataHora(fim);
  }

  async function sincronizarSupabase() {
     const { data, error } = await supabaseClient
       .from('usuario')
       .select('id, nome, email, perfil')
       .limit(10);
      
     if (error) {
       console.error('Erro ao sincronizar usuários:', error);
       return { ok: false, error };
     }

     console.log('Usuários vindos do Supabase:', data);
   
     return { ok: true, data };
  } 
   
  return {
    HOJE, agora, definirRelogio, janelaCheckin, JANELA_ANTES, JANELA_DEPOIS,
    autenticar, perfilValido, SENHA_DEMO,
    notificar, notificarInscritos, avisosDoUsuario, avisosNaoLidos,
    marcarAvisoLido, marcarTodosLidos, removerAviso, comunicar,
    validarPresenca, validarTodasPresencas, presencasPendentes,
    agendamentosFuturos, agendamentosNoPeriodo, linkLiberado, liberarLinkAgora,
    salvarRegistroAc, removerRegistroAc, voluntariadoHabilitado,
    salvarVoluntariosEmLote, voluntariosDoEvento, jaEhVoluntario,
    organizadoresDoEvento, definirOrganizadores,
    temPresencaValidada, presencaDe, cancelarAtividade, cancelarEvento, reconfirmar,
    load, save, reset, state, log, uid, iso, clone, codigoCheckin,
    usuario, local, evento, atividade, certificado,
    atividadesDoEvento, inscricoesDaAtividade, inscricoesDoUsuario, confirmadas, naFila,
    presencasDaAtividade, temPresenca, certificadosDoUsuario, certificadoDe, inscricaoAtiva,
    vagasRestantes, situacao, sobrepoe, validarAgendamento, locaisDisponiveis,
    avisosAgendamento, alternativasDeLocal, validarLocal, avisosLocal, removerLocal,
    textoChave, tituloParecido,
    inscrever, cancelar, promoverFila, reordenarFila,
    checkin, removerPresenca,
    emitirCertificados, verificarCertificado,
    registrosAC, totalHorasAC,
    salvarLocal, bloquearLocal, editarBloqueio, removerBloqueio, salvarEvento, salvarAtividade,
    mudarStatusAtividade, salvarVoluntario, removerVoluntario, salvarEvidencia, removerEvidencia,
    indicadores, sincronizarSupabase,
    fmtData, fmtDataCurta, fmtHora, fmtDataHora, fmtPeriodo, fmtDiaSemana
  };
})();
