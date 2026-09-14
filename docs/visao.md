**Visão e Escopo — Sistema de Gestão de Eventos e Auditórios (Versão 2)**

_Documento revisado e complementado a partir da primeira versão e da apresentação do tema do projeto_

Base documental: primeira versão do documento de Visão e Escopo e transcrição da apresentação do tema realizada em 17/08/2026. A presente versão mantém o núcleo funcional da primeira versão e incorpora as informações adicionais explicitadas na apresentação.

# 1\. Visão do produto

## 1.1 Contexto e problema

A Faculdade de Computação e Informática (FCI) realiza, ao longo do semestre, uma grande quantidade de eventos acadêmicos e extensionistas, incluindo palestras, seminários, workshops, oficinas, hackathons, cursos e convidados nacionais e internacionais. Entre os principais eventos estão o WTT, realizado em abril, e a Semana de Tecnologia e Inovação (STI), realizada em outubro, que podem envolver cerca de 3.500 alunos da FCI, além de participantes de outras unidades da universidade.  
<br/>Atualmente, parte relevante da organização desses eventos depende de processos operacionais, manuais ou distribuídos em diferentes canais. Informações podem ser divulgadas por canais como WhatsApp e Moodle, enquanto inscrições, controle de presença, certificados, atividades complementares e evidências podem exigir procedimentos separados. Esse cenário aumenta o esforço operacional das equipes responsáveis e dificulta que os alunos tenham uma visão única do que está acontecendo e do que está disponível para participação.  
<br/>Também existem desafios específicos de capacidade e utilização dos espaços. Uma atividade presencial precisa respeitar a capacidade da sala, enquanto atividades digitais podem não possuir limite físico de vagas. Há ainda o risco de duas atividades serem agendadas para o mesmo local e horário.  
<br/>O projeto surge, portanto, como uma oportunidade de automatizar e integrar o ciclo de gestão de eventos da FCI, reduzindo o trabalho operacional e preservando um registro organizado do que ocorreu em cada atividade.

## 1.2 Declaração de visão

Para gestores, organizadores, participantes e equipes de apoio da FCI que precisam planejar, divulgar, organizar e registrar eventos acadêmicos, o Sistema de Gestão de Eventos e Auditórios é uma plataforma de apoio à gestão que centraliza o ciclo dos eventos, desde o cadastro e planejamento de espaços até inscrição, presença, certificação, registro de atividades complementares e armazenamento de evidências.  
<br/>Diferentemente de processos manuais ou ferramentas desconectadas, a solução deverá manter as informações relacionadas em um fluxo integrado, oferecendo aos organizadores uma visão operacional e gerencial dos eventos e aos participantes uma visão clara das atividades disponíveis, suas inscrições, presença e certificados.

## 1.3 Objetivos

- Reduzir o esforço operacional, especialmente das equipes responsáveis pela coordenação e acompanhamento dos eventos.
- Centralizar o registro e a consulta dos eventos promovidos pela FCI.
- Evitar conflitos de uso de salas e outros espaços físicos.
- Considerar a capacidade do local no planejamento e no controle de vagas.
- Permitir a gestão de eventos presenciais e digitais.
- Permitir que um evento principal contenha várias atividades ou sessões, como palestras, oficinas e workshops.
- Oferecer aos participantes um catálogo claro de atividades disponíveis, com datas, horários, local e situação das vagas.
- Automatizar inscrições, cancelamentos e, quando aplicável, fila de espera.
- Automatizar ou agilizar o registro de presença, priorizando a utilização do identificador do crachá/cartão do aluno por NFC/MIFARE quando disponível.
- Automatizar a geração de certificados para participantes com presença registrada.
- Associar mecanismos de verificação aos certificados, como código único e/ou QR Code.
- Registrar atividades complementares (AC) e, quando aplicável, informações equivalentes relacionadas ao stricto sensu/APO.
- Registrar voluntários envolvidos na organização e possibilitar o aproveitamento das horas de participação conforme as regras definidas pela FCI.
- Armazenar evidências dos eventos, como fotografias, para apoiar relatórios institucionais e de gestão.
- Disponibilizar indicadores e dashboards operacionais e gerenciais para acompanhamento da realização dos eventos e alcance do público.
- Preservar um histórico organizado das atividades realizadas para consulta posterior e prestação de contas.
- Preparar uma solução com potencial de implantação na FCI a partir de 2027.

## 1.4 Stakeholders

- Professora Daniela — diretora da Faculdade de Computação e Informática, com interesse na visão gerencial, nos registros dos eventos e nos relatórios de gestão.
- Professora Cássia — coordenadora de extensão, diretamente relacionada à organização e ao acompanhamento dos eventos e das atividades complementares.
- Professora Elisângela — apoio à coordenação de extensão e ao acompanhamento dos eventos e registros de atividades complementares.
- Professores Fábio Lopes e Thomaz — responsáveis pelo acompanhamento do projeto na disciplina.
- Alunos da FCI — principais participantes dos eventos e usuários dos recursos de consulta, inscrição, presença e certificação.
- Voluntários e equipes de apoio — participantes da organização dos eventos, cujo trabalho também pode precisar ser registrado para fins de atividades complementares.
- Participantes de outras unidades da universidade — público externo à FCI que pode participar de eventos abertos, conforme as regras de cada atividade.

## 1.5 Perfis de usuário

- Administrador/Gestor — administra locais, eventos, atividades, vagas, inscrições, presenças, certificados, evidências, voluntários e informações gerenciais, conforme suas permissões.
- Organizador/Equipe de apoio — auxilia na operação dos eventos, incluindo inscrições, check-in, presença, evidências e registros de voluntários, conforme suas permissões.
- Participante — consulta eventos e atividades, realiza/cancela inscrições, acompanha sua situação, realiza check-in, consulta certificados e acompanha registros relacionados à sua participação.
- Validador/Operador de check-in — perfil operacional que pode validar identificadores de participantes no momento da atividade, caso essa separação de permissões seja adotada.

# 2\. Perspectiva do produto

## 2.1 Caracterização

A solução deve ser entendida como um sistema de apoio à gestão do ciclo de eventos da FCI, e não apenas como um sistema de reserva de auditórios. A forma de implementação permanece deliberadamente aberta: a equipe poderá decidir como estruturar a aplicação e em quais plataformas disponibilizá-la, desde que os fluxos funcionais e as regras de negócio essenciais sejam preservados.  
<br/>A proposta tem caráter extensionista e busca atender uma necessidade real da FCI. A ideia do Auditório Inteligente vem sendo amadurecida há aproximadamente um ano no contexto do laboratório de processo de software, e já houve trabalho anterior de TCC que desenvolveu parte da solução. Esse material poderá servir como referência para compreender o que já foi desenvolvido, sem substituir a definição funcional desta versão do projeto.

## 2.2 Referências de experiência

A apresentação do projeto utilizou como referências de experiência plataformas de eventos e aprendizagem, especialmente o Tech Hub, o sistema de presença em atividades do Mackenzie e o Eventim. Essas referências reforçam a necessidade de uma experiência simples para visualizar eventos, consultar detalhes, reservar/inscrever-se, cancelar uma inscrição e acessar informações da atividade.  
<br/>A solução da FCI não deverá reproduzir funcionalidades comerciais de venda ou pagamento de ingressos. O foco é a gestão acadêmica e extensionista de eventos, com inscrição gratuita e controle de participação.

# 3\. Escopo funcional

## F01 — Acesso e perfis de usuário

- Permitir acesso identificado ao sistema.
- Distinguir perfis e respectivas permissões.
- Restringir operações administrativas a usuários autorizados.
- Quando aplicável, aproveitar dados de identificação institucional já disponíveis, evitando solicitar repetidamente informações que a organização já possua.

## F02 — Cadastro e gestão de locais

- Cadastrar, consultar, alterar e desativar salas, auditórios e outros locais.
- Registrar identificação, capacidade e localização.
- Registrar indisponibilidades e bloqueios.
- Permitir identificar se o local é físico ou se a atividade pode ocorrer em ambiente digital.

## F03 — Disponibilidade e conflitos de agenda

- Consultar locais disponíveis para uma data e intervalo de horário.
- Considerar a capacidade necessária.
- Impedir sobreposição de eventos no mesmo local e horário.
- Informar quando não houver local compatível.
- Permitir que a organização visualize os agendamentos existentes para apoiar o planejamento.

## F04 — Cadastro de eventos e atividades

- Criar, consultar, alterar, encerrar e registrar a realização de eventos.
- Registrar título, descrição, data, horários, modalidade, local/link e quantidade de vagas.
- Organizar um evento principal com várias atividades/sessões vinculadas.
- Permitir classificar atividades, por exemplo, como palestra, workshop, oficina, hackathon, curso ou seminário.
- Representar estados como aberto, lotado, encerrado, realizado ou cancelado.
- Permitir eventos presenciais, digitais e, quando necessário, híbridos.
- Permitir registrar convidados e informações relevantes da atividade.

## F05 — Catálogo e descoberta de eventos

- Apresentar os eventos e atividades disponíveis aos participantes.
- Exibir data, horário, modalidade, local, situação das vagas e demais informações relevantes.
- Permitir visualizar detalhes de um evento e suas atividades.
- Permitir filtros por tipo de atividade e/ou período, como palestras, oficinas e workshops.
- Permitir visualizar eventos futuros e suas respectivas sessões.
- Quando aplicável, apresentar informações de localização, como prédio e sala, podendo incluir mapa ou indicação do local.

## F06 — Inscrição e cancelamento

- Permitir inscrição em atividades abertas.
- Confirmar a inscrição enquanto houver vagas.
- Impedir inscrições duplicadas.
- Impedir novas inscrições quando a atividade estiver encerrada, fechada ou realizada.
- Permitir cancelamento quando definido pelo organizador.
- Permitir que o participante consulte suas reservas/inscrições em uma área pessoal.
- Para atividades digitais sem limite físico, permitir inscrição conforme a regra definida para aquela atividade.

## F07 — Fila de espera

- Permitir fila de espera quando o evento estiver lotado e essa opção estiver habilitada.
- Preservar a ordem de entrada.
- Promover automaticamente o primeiro participante elegível quando houver vaga.
- Atualizar a situação do participante após a promoção.

## F08 — Área do participante

- Consultar inscrições e reservas.
- Exibir estados como confirmado, em espera, cancelado e concluído.
- Disponibilizar informações necessárias para participação.
- Disponibilizar o mecanismo de check-in.
- Permitir acesso aos certificados emitidos.
- Permitir consultar registros de participação e, quando aplicável, atividades complementares.

## F09 — Controle de presença / check-in

- Disponibilizar identificador individual de check-in, como QR Code ou mecanismo equivalente.
- Priorizar, quando tecnicamente disponível, a leitura do chip MIFARE/NFC do crachá ou cartão estudantil.
- Permitir que um celular ou outro dispositivo compatível realize a leitura do identificador.
- Validar se o participante está inscrito na atividade correspondente.
- Impedir reutilização do mesmo identificador para a mesma participação.
- Registrar presença e horário do check-in.
- Informar claramente aceitação ou rejeição.
- Reduzir filas na entrada/saída e o trabalho manual de digitação de RA.

## F10 — Certificados

- Gerar certificado somente para participantes com presença registrada, conforme a regra da atividade.
- Gerar o documento em PDF.
- Incluir nome, evento/atividade, data e carga horária.
- Associar código único de verificação.
- Possibilitar QR Code ou mecanismo equivalente para conferir a autenticidade.
- Permitir acesso do participante ao certificado.
- Permitir que a organização confira a validade do certificado.

## F11 — Atividades complementares, APO e voluntariado

- Registrar a participação em atividades para posterior contabilização de atividades complementares.
- Permitir registrar a participação de voluntários na organização.
- Registrar as horas ou informações necessárias para o aproveitamento da participação, conforme regras da FCI.
- Manter separada a nomenclatura aplicável ao stricto sensu, quando o registro equivalente for utilizado como APO.
- Evitar a necessidade de reconstruir manualmente listas de participantes após o evento.

## F12 — Armazenamento de evidências

- Permitir anexar e armazenar evidências relacionadas à realização dos eventos.
- Permitir registrar fotografias de palestras, palestrantes e/ou participantes, respeitando as regras institucionais aplicáveis.
- Associar as evidências ao evento ou atividade correspondente.
- Facilitar a recuperação das evidências para relatórios de gestão.

## F13 — Dashboards e acompanhamento gerencial

- Apresentar contagens básicas de eventos, inscritos, presentes, vagas, pessoas em espera e certificados emitidos.
- Permitir acompanhar a participação do público-alvo.
- Permitir responder perguntas gerenciais, como a quantidade de alunos alcançados em eventos.
- Apresentar informações sobre eventos realizados e, quando possível, seu histórico.
- Dar suporte aos relatórios de gestão da FCI.

## F14 — Relatórios e preservação do histórico

- Manter registro dos eventos e atividades realizadas.
- Permitir consultas administrativas sobre participantes, presença, certificados, voluntários e evidências.
- Oferecer dados que apoiem a elaboração de relatórios institucionais.
- Manter o histórico organizado para consultas posteriores.

## F15 — Eventos digitais e links de acesso

- Permitir registrar atividades digitais.
- Permitir definir o link ou plataforma utilizada para participação, como Teams ou ferramenta equivalente.
- Disponibilizar o acesso ao participante quando chegar o momento apropriado, conforme regra definida pelo organizador.
- Não aplicar limite físico de vagas quando a atividade for configurada como digital e sem limitação.

# 4\. Regras de negócio essenciais

## RN01

Um local físico não pode receber dois eventos/atividades com horários sobrepostos.

## RN02

A capacidade do local deve ser considerada para eventos presenciais.

## RN03

O número de inscrições confirmadas não deve ultrapassar a quantidade de vagas definida.

## RN04

Quando não houver vagas, novas solicitações devem ir para a fila de espera se ela estiver habilitada.

## RN05

A promoção da fila deve respeitar a ordem de entrada.

## RN06

Um participante não pode possuir mais de uma inscrição ativa na mesma atividade.

## RN07

Somente participantes devidamente inscritos podem realizar check-in válido.

## RN08

Um check-in já registrado não pode ser contabilizado novamente.

## RN09

Somente participantes com presença registrada podem receber certificado, salvo regra explícita da atividade.

## RN10

Cada certificado deve possuir identificador único para conferência.

## RN11

Eventos digitais podem ser configurados sem limite de vagas quando não houver limitação da plataforma ou da atividade.

## RN12

Atividades vinculadas a um evento principal devem manter sua própria data/horário, capacidade e situação quando essas informações forem específicas da sessão.

## RN13

O sistema deve registrar a participação de voluntários quando essa atividade estiver habilitada.

## RN14

Evidências devem permanecer associadas ao evento/atividade correspondente.

## RN15

Alterações administrativas que afetem vagas, local ou horário devem respeitar as regras de conflito e capacidade.

# 5\. Fluxos mínimos da solução

## Fluxo A — Planejamento

Administrador cadastra/seleciona o local, consulta disponibilidade e cria o evento/atividade com data, horário, modalidade, capacidade/vagas e local, sem conflito.

## Fluxo B — Publicação e descoberta

Evento/atividade é disponibilizado no catálogo; participante consulta detalhes e pode filtrar atividades de interesse.

## Fluxo C — Inscrição com vaga

Participante seleciona uma atividade, realiza a inscrição e recebe confirmação, passando a visualizar a reserva em sua área pessoal.

## Fluxo D — Evento lotado

Quando não houver vagas, o participante entra na fila; após liberação, o primeiro elegível é promovido conforme as regras.

## Fluxo E — Cancelamento

Participante cancela a inscrição quando permitido; a vaga pode ser disponibilizada para a fila.

## Fluxo F — Presença

Participante confirmado apresenta QR Code ou identificador NFC/MIFARE; o operador valida e o sistema registra a presença e o horário, rejeitando reutilizações.

## Fluxo G — Certificação

Após a atividade, participantes com presença registrada recebem certificado em PDF com código único/QR Code de verificação.

## Fluxo H — Atividades complementares

Participação e/ou voluntariado são registrados para apoiar a contabilização de atividades complementares ou APO, conforme o público.

## Fluxo I — Evidências e gestão

Organizador associa fotografias/evidências ao evento e gestores consultam indicadores e informações para acompanhamento e relatórios.

# 6\. Fora do escopo obrigatório / extensões

- Notificações automáticas por e-mail, SMS ou push podem ser tratadas como extensão.
- Relatórios analíticos avançados, séries históricas complexas e exportações em múltiplos formatos podem ser tratados como extensão; o escopo mínimo inclui indicadores e dashboards básicos.
- Portal público de validação de certificados por terceiros pode ser tratado como extensão; o núcleo exige mecanismo de conferência do código pela organização.
- Integrações completas com sistemas acadêmicos existentes não são obrigatórias nesta versão. O projeto pode, entretanto, considerar o reaproveitamento de dados institucionais e integração futura.
- Venda de ingressos, pagamentos ou cobrança de inscrições permanecem fora do escopo.
- Funcionalidades comerciais típicas de plataformas como Eventim não fazem parte do produto.
- Recursos avançados de mapa de campus podem ser tratados como extensão; a informação básica de prédio/sala deve ser contemplada.
- Uma integração completa com o sistema Oriente/TCC pode ser considerada como referência técnica ou evolução futura, não sendo obrigatória para o núcleo do projeto.

# 7\. Premissas e direcionadores

- O projeto é desenvolvido no contexto extensionista da disciplina e busca atender uma necessidade real da FCI.
- A equipe possui liberdade para definir arquitetura, tecnologias e plataforma, preservando os fluxos e regras essenciais.
- A utilização do chip MIFARE/NFC é uma direção desejada e já foi considerada tecnicamente viável em testes, mas sua adoção definitiva depende das condições de implementação.
- Os dados institucionais e regras de atividades complementares deverão ser definidos com os stakeholders antes da implementação definitiva.
- O sistema deverá reduzir atividades manuais, mas a organização poderá manter operações administrativas de exceção.
- O material de TCC já existente deverá ser consultado para identificar funcionalidades previamente desenvolvidas e oportunidades de reaproveitamento.
- A solução vencedora da disciplina poderá ser implantada pela FCI para uso a partir de 2027, conforme avaliação dos stakeholders.

# 8\. Critérios de sucesso do produto

- Redução perceptível do esforço manual na organização dos eventos.
- Ausência de conflitos de agendamento de espaços gerenciados pelo sistema.
- Controle confiável de capacidade, inscrições e fila de espera.
- Registro de presença rápido e auditável.
- Emissão de certificados sem necessidade de reconstrução manual das listas de participantes.
- Disponibilidade de registros de atividades complementares, voluntariado e evidências.
- Visão centralizada dos eventos disponíveis e das inscrições do participante.
- Disponibilidade de indicadores úteis para os gestores da FCI.
- Capacidade de atender eventos presenciais e digitais.
- Condições de implantação e uso real pela FCI a partir de 2027, caso a solução seja selecionada.

# 9\. Observação sobre a evolução da primeira versão

Esta segunda versão complementa a definição inicial sem substituir seus requisitos essenciais. As principais ampliações decorrentes da apresentação são: 

- identificação explícita dos stakeholders da FCI;
- tratamento de eventos como estruturas que podem conter várias atividades;
- suporte a eventos presenciais e digitais;
- uso desejado de NFC/MIFARE para check-in;
- geração de certificados em PDF com mecanismo de verificação;
- registro de atividades complementares, APO e voluntariado;
- armazenamento de evidências fotográficas;
- dashboards e informações para relatórios de gestão;
- filtros e catálogo de atividades; informações de localização;
- direcionamento para uma possível implantação real em 2027.
