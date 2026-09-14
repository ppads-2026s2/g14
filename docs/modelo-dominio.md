Sistema de Gestão de Eventos e Auditórios (FCI) - Modelo de Domínio

Este documento descreve as classes conceituais, seus atributos e as associações que compõem o contexto lógico da aplicação de gestão de eventos. O modelo não espelha componentes de software ou tabelas de banco de dados, focando estritamente nos conceitos e regras de negócio oriundas do mundo real.


1. Dicionário de Classes Conceituais e Atributos

As entidades de negócios primárias e seus dados intrínsecos são delineados abaixo.


| Classe Conceitual | Descrição da Classe | Atributos Mapeados |
| :--- | :--- | :--- |
| **Usuário** | Representa qualquer pessoa autenticada na plataforma da universidade. | `identificacaoInstitucional`, `nome`, `email`, `perfil` (Papel: Admin, Participante, etc.) |
| **Local** | Espaço alocável para a execução de eventos (podendo ser físico ou sala digital). | `nomeIdentificador`, `capacidadeMaxima`, `localizacaoFisica`, `tipoLocal` (Físico/Digital), `statusDisponibilidade` |
| **BloqueioLocal** | Registro de indisponibilidade programada de um local. | `dataInicio`, `dataFim`, `motivoOpcional` |
| **Evento Principal** | Agrupador macro que pode conter diversas sessões (Atividades). | `titulo`, `descricao`, `status` (Aberto, Lotado, Encerrado, Realizado, Cancelado) |
| **Atividade** | Sessão individual, palestra ou oficina que efetivamente consome capacidade e horário. | `data`, `horarioInicio`, `horarioFim`, `modalidade`, `vagasOferecidas`, `tipoAtividade` |
| **Inscricao** | O registro transacional da reserva de um Participante em uma Atividade. | `dataInscricao`, `situacao` (Confirmado, Espera, Cancelado, Concluído) |
| **CheckIn (Presenca)** | O evento de validação da chegada de um participante na atividade. | `horarioRegistro`, `metodoValidacao` (QR, NFC) |
| **Certificado (Especificação)** | Documento de comprovação de participação emitido após o término. | `codigoVerificacaoUnico`, `cargaHoraria`, `dataEmissao` |
| **RegistroAC (Atividades Complementares)** | Cômputo das horas dedicadas à participação ou voluntariado para fins curriculares. | `quantidadeHoras`, `tipoRegistro` (Participante, Voluntário, Stricto Sensu) |



2. Associações Lógicas

Quadro de relacionamentos entre as classes conceituais modeladas, demonstrando a interação entre as entidades do mundo real.


| Conceito 1 | Relação | Conceito 2 | Multiplicidade |
| :--- | :--- | :--- | :--- |
| **Evento Principal** | Contém | Atividade | `1..*` (Um evento pode ter várias atividades) |
| **Local** | Sedia | Atividade | `1..*` (Um local recebe várias atividades) |
| **Local** | Possui | BloqueioLocal | `0..*` (Pode ter vários bloqueios) |
| **Usuario (Participante)** | Realiza | Inscricao | `0..*` (O usuário pode realizar muitas inscrições) |
| **Atividade** | Recebe | Inscricao | `0..*` (Uma atividade pode receber várias inscrições) |
| **Inscricao** | Registra | CheckIn | `0..1` (O check-in só é realizado para inscritos) |
| **CheckIn** | Gera o direito a | Certificado | `0..1` (Gera um certificado por presença validada) |
| **CheckIn** | Gera | RegistroAC | `0..1` (Gera as horas complementares) |



