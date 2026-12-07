/* ============================================================
   seed.js — Base de demonstração (usuários, locais, eventos, atividades, inscrições...).
   ============================================================ */
(function (DB) {
  const { codigoCertificado, codigoCheckin, iso, uid, uidCracha } = DB;

  const HOJE = new Date('2026-08-24T09:00:00');   // referência da base de demonstração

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
      { id: 'V1', eventoId: 'E1', atividadeId: null, usuarioId: 'U5',  funcao: 'Recepção e credenciamento', horas: 8,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', validada: true,  validadaPor: 'U2', validadaEm: '2026-04-20T10:00', observacao: 'Atuou nos 3 dias de credenciamento.' },
      { id: 'V2', eventoId: 'E1', atividadeId: 'A2', usuarioId: 'U9',  funcao: 'Monitoria de laboratório',  horas: 4,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', validada: true,  validadaPor: 'U2', validadaEm: '2026-04-20T10:00', observacao: '' },
      { id: 'V3', eventoId: 'E1', atividadeId: null, usuarioId: 'U14', funcao: 'Apoio de transmissão',      horas: 6,  tipo: 'ac',  registradoEm: '2026-04-18T10:00', validada: true,  validadaPor: 'U2', validadaEm: '2026-04-20T10:00', observacao: '' },
      { id: 'V4', eventoId: 'E4', atividadeId: 'A7', usuarioId: 'U10', funcao: 'Organização do hackathon',  horas: 12, tipo: 'ac',  registradoEm: '2026-08-20T09:00', validada: false, observacao: 'Escala prevista de 12h — aguardando validação do professor.' },
      { id: 'V5', eventoId: 'E5', atividadeId: 'A8', usuarioId: 'U11', funcao: 'Secretaria da sessão',      horas: 4,  tipo: 'apo', registradoEm: '2026-08-20T09:00', validada: true,  validadaPor: 'U3', validadaEm: '2026-09-10T18:00', observacao: 'Registro como APO (stricto sensu).' }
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
      transmissoes: transmissoesIniciais(), recusasEad: [], tentativasEad: {},
      validadoresPresenca: [],
      relogio: null,
      log: [{ id: uid('LG'), quando: '2026-08-24T09:00', usuarioId: 'U1', acao: 'Base de demonstração carregada' }],
      sessaoId: null
    };
  }

  /* Atividades transmitidas ao vivo pela TV Mackenzie no YouTube, com registro EaD habilitado.
     O link é o do canal; a organização troca pelo link da transmissão de cada atividade. */
  function transmissoesIniciais() {
    const canal = 'https://www.youtube.com/@TVMackenzie/live';
    return [
      { atividadeId: 'A4',  ativa: true, url: canal, codigo: 'CIBER26', atualizadaPor: 'U3', atualizadaEm: '2026-08-20T10:00' },
      { atividadeId: 'A9',  ativa: true, url: canal, codigo: 'STI2026', atualizadaPor: 'U2', atualizadaEm: '2026-08-20T10:00' },
      { atividadeId: 'A10', ativa: true, url: canal, codigo: 'IAGEN26', atualizadaPor: 'U2', atualizadaEm: '2026-08-20T10:00' }
    ];
  }

  Object.assign(DB, {
    HOJE, seed, transmissoesIniciais
  });
})(DB);
