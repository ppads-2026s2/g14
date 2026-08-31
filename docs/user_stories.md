# Sistema de Gestão de Eventos e Auditórios (FCI) — Detalhamento de User Stories

---

## US01 — Autenticar-se e ter perfil identificado no sistema

**Papel ou tipo de usuário:** Para todos os usuários

**Objetivo:** Como usuário, quero acessar as funcionalidades do sistema de acordo com o meu perfil.

**Benefício ou razão da necessidade:** Para conceder as permissões de acesso necessárias para cada tipo de usuário, encapsulando informações de acordo com a necessidade de cada um deles.

**Critérios de aceitação:**
- **Fluxo principal:** O usuário se autentica no sistema (login institucional ou credenciais próprias); o sistema identifica seu perfil (Administrador/Gestor, Organizador/Equipe de apoio, Participante ou Validador/Operador de check-in) e disponibiliza apenas as funcionalidades e informações compatíveis com esse perfil.
- **Situações alternativas:** Quando disponível, o sistema deve aproveitar dados de identificação institucional já existentes (ex.: login único da universidade), evitando solicitar novamente informações que a instituição já possua.
- **Erros e impedimentos:** Tentativa de acesso com credenciais inválidas deve ser rejeitada, com mensagem que não revele se o problema foi usuário inexistente ou senha incorreta.
- **Ausência de dados:** Usuário autenticado, mas sem perfil associado no sistema, deve receber acesso restrito (sem funcionalidades administrativas ou operacionais) até que um perfil seja definido/regularizado por um Administrador.
- **Regras de negócio:**
   - O sistema deve distinguir claramente os perfis previstos: Administrador/Gestor, Organizador/Equipe de apoio, Participante e Validador/Operador de check-in.
   - Operações administrativas (cadastro/alteração de locais, eventos, vagas etc.) devem ser estritamente restritas ao perfil Administrador/Gestor.
   - O sistema deve validar o perfil do usuário antes de executar qualquer operação restrita, bloqueando e sinalizando tentativas de acesso a funcionalidades fora do escopo do perfil autenticado.
   - Sempre que possível, o sistema deve reaproveitar dados de identificação institucional já disponíveis, evitando redundância de cadastro.
- **Diferenças de permissão:**
   - **Administrador/Gestor:** administra locais, eventos, atividades, vagas, inscrições, presenças, certificados, evidências, voluntários e informações gerenciais.
   - **Organizador/Equipe de apoio:** auxilia na operação dos eventos — inscrições, check-in, presença, evidências e registros de voluntários — conforme suas permissões.
   - **Participante:** consulta eventos e atividades, realiza/cancela inscrições, acompanha sua situação, realiza check-in e consulta certificados.
   - **Validador/Operador de check-in:** perfil operacional que valida identificadores de participantes no momento da atividade, caso essa separação de permissões seja adotada pela equipe.

**Prioridade inicial:** Must (requisito essencial — nenhuma outra funcionalidade pode ser distribuída ou protegida corretamente sem identificação de usuário e distinção de perfis).

**Telas ou fluxos relacionados:** Tela de acesso (login por perfil, ou por e-mail institucional/senha com mensagem de erro genérica); caso de usuário autenticado sem perfil atribuído (acesso restrito); menu e rotas exibidos conforme o perfil (Aluno, Organizador, Professor).

---

## US02 — Reservar e gerenciar local (salas/auditórios)

**Papel ou tipo de usuário:** Administrador/Gestor

**Objetivo:** Como Administrador/Gestor, quero cadastrar, consultar, alterar e desativar locais (salas, auditórios e outros espaços), registrando identificação, capacidade, localização, tipo (físico/digital) e eventuais períodos de indisponibilidade ou bloqueio (ex.: manutenção, reserva externa), para que os eventos possam ser corretamente planejados e associados a espaços realmente disponíveis.

**Benefício ou razão da necessidade:** Para manter uma base confiável de locais e de sua real disponibilidade, evitando informações desatualizadas, incompatíveis ou agendamentos em espaços que, na prática, não estarão disponíveis.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador informa identificação, capacidade, localização e tipo (físico/digital) do local; o sistema salva o cadastro e o disponibiliza para uso no planejamento de eventos. Adicionalmente, o Administrador pode registrar períodos de indisponibilidade ou bloqueio para esse local, informando o período e, opcionalmente, o motivo; o sistema passa a excluir esse período das consultas de disponibilidade (US03).
- **Situações alternativas:** Administrador pode alterar dados de um local já cadastrado (ex.: capacidade, localização), desativá-lo quando não estiver mais disponível para uso, ou remover/editar um bloqueio já registrado caso a indisponibilidade deixe de existir.
- **Erros e impedimentos:**
   - O sistema deve impedir a desativação de um local que possua eventos futuros já agendados sem antes alertar o administrador sobre o conflito.
   - O sistema deve alertar o administrador se já houver um evento agendado no local durante o período que se deseja bloquear, permitindo decidir como proceder antes de confirmar o bloqueio.
- **Ausência de dados:**
   - Se o tipo do local (físico/digital) não for informado, o sistema não deve permitir a conclusão do cadastro, pois essa informação é obrigatória para o controle de vagas e de conflitos de agenda (F03).
   - Motivo do bloqueio é opcional; o sistema deve permitir o registro apenas com local e período.
- **Regras de negócio:**
   - A capacidade do local deve ser obrigatoriamente registrada para locais físicos, pois será usada no controle de vagas (RN02).
   - Locais desativados não podem ser selecionados em novos agendamentos.
   - Um bloqueio ativo torna o local indisponível para novos agendamentos no período correspondente.
   - Bloqueios não removem automaticamente eventos já agendados; a resolução do conflito depende de ação administrativa (RN15).
- **Diferenças de permissão:** Somente o perfil Administrador/Gestor pode cadastrar, alterar, desativar ou bloquear locais.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Locais e auditórios" (`#/admin/locais`); sub-telas "Novo local"/"Editar local" e "Indisponibilidades — {local}".

---

## US03 — Consultar disponibilidade de local (data/horário)

**Papel ou tipo de usuário:** Administrador/Gestor (e Organizador/Equipe de apoio, ao apoiar o planejamento)

**Objetivo:** Como Administrador/Gestor, quero consultar quais locais estão disponíveis para uma data e intervalo de horário específicos, considerando a capacidade necessária, para planejar um evento sem risco de conflito de agenda.

**Benefício ou razão da necessidade:** Para auxiliar no planejamento de eventos e garantir que o local escolhido comporte o público esperado.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador informa data, horário e capacidade necessária; o sistema retorna a lista de locais compatíveis e disponíveis naquele intervalo.
- **Situações alternativas:** Administrador pode visualizar os agendamentos já existentes de um local específico para apoiar o planejamento (visão de agenda), mesmo sem estar cadastrando um evento novo.
- **Erros e impedimentos:** O sistema deve informar claramente quando não houver nenhum local compatível disponível para a data, horário e capacidade exigidos.
- **Ausência de dados:** Se a capacidade necessária não for informada, o sistema deve considerar apenas o critério de data/horário, retornando todos os locais livres no intervalo.
- **Regras de negócio:**
   - Um local físico não pode aparecer como disponível se já houver evento/atividade sobreposto no mesmo horário (RN01).
   - Locais com indisponibilidade ou bloqueio registrado (US02) não devem aparecer como disponíveis no período bloqueado.
- **Diferenças de permissão:** Consulta acessível a Administrador/Gestor e Organizador/Equipe de apoio; participantes não têm acesso a essa consulta administrativa.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Agenda e disponibilidade" (Organizador) / "Agenda e locais" (Professor) — rota `#/admin/agenda`.

---

## US04 — Cadastrar evento e atividades vinculadas

**Papel ou tipo de usuário:** Administrador/Gestor

**Objetivo:** Como Administrador/Gestor, quero criar e registrar a realização de eventos, definindo informações como título, descrição, data, horários, modalidade (presencial, digital ou híbrida), local ou link e a quantidade de vagas. Também quero organizar um evento principal que possa conter várias atividades ou sessões vinculadas, classificando-as (ex.: palestra, workshop, oficina).

**Benefício ou razão da necessidade:** Para centralizar o registro dos eventos promovidos pela FCI, reduzir o trabalho operacional e oferecer aos organizadores uma visão gerencial e integrada do ciclo de eventos.

**Critérios de aceitação:**
- **Fluxo principal:** O Administrador/Gestor seleciona o local físico ou digital, consulta a disponibilidade, e cria o evento ou atividade informando os dados obrigatórios, garantindo que não haja conflitos.
- **Situações alternativas:** O sistema deve permitir registrar convidados e informações relevantes específicas de cada atividade.
- **Modalidade híbrida:** Para eventos híbridos, o sistema deve exigir tanto o local físico quanto o link/plataforma de acesso.
- **Estado inicial:** Ao ser criado com sucesso, o evento/atividade deve iniciar no estado "aberto".
- **Erros e impedimentos:**
   - O sistema deve informar claramente quando não houver local compatível disponível para a data e capacidade exigidas.
   - O sistema deve impedir a criação/gravação do evento e exibir mensagem de erro quando houver sobreposição de horário no mesmo local (RN01).
- **Ausência de dados:** Se a atividade for digital e não houver limitação de plataforma ou da própria atividade, o sistema deve permitir configuração sem limite físico de vagas.
- **Regras de negócio:**
   - Um local físico não pode receber dois eventos/atividades com horários sobrepostos.
   - A capacidade do local físico deve ser obrigatoriamente considerada no planejamento e no controle de vagas de eventos presenciais.
   - Atividades vinculadas a um evento principal devem manter sua própria data, horário, capacidade e situação quando essas informações forem específicas daquela sessão.
   - Qualquer alteração administrativa que afete vagas, local ou horário deve ser validada novamente contra as regras de conflito de agenda e capacidade do local.
- **Diferenças de permissão entre usuários:** As operações administrativas de criar e alterar eventos devem ser estritamente restritas a usuários autorizados.

**Prioridade inicial:** Must (requisito essencial para o funcionamento do sistema).

**Telas ou fluxos relacionados:** "Eventos e atividades" (`#/admin/eventos`) → sub-telas "Novo evento" e "Nova atividade".

---

## US05 — Gerenciar evento ou atividade

**Papel ou tipo de usuário:** Administrador/Gestor ou Organizador/Equipe de apoio

**Objetivo:** Como Administrador/Gestor ou Organizador/Equipe de apoio, quero consultar, alterar e encerrar eventos ou atividades já cadastrados, para manter as informações atualizadas ao longo do ciclo de vida do evento.

**Benefício ou razão da necessidade:** Para refletir mudanças reais (data, horário, local, vagas, situação) sem precisar recriar o evento, mantendo a integridade do planejamento.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador ou Organizador seleciona um evento/atividade existente, altera os campos necessários (ex.: data, horário, vagas, local) e salva; o sistema revalida as regras de conflito e capacidade antes de confirmar a alteração.
- **Situações alternativas:** Administrador ou Organizador pode alterar apenas a situação do evento (ex.: de "aberto" para "encerrado" ou "realizado"), sem alterar demais dados.
- **Erros e impedimentos:** O sistema deve impedir e sinalizar alterações que gerem sobreposição de horário no local ou excedam a capacidade já com inscrições confirmadas.
- **Ausência de dados:** Se o usuário tentar remover um dado obrigatório (ex.: apagar a data sem substituí-la), o sistema deve impedir a gravação até que o campo seja preenchido novamente.
- **Regras de negócio:**
   - Qualquer alteração que afete vagas, local ou horário deve ser revalidada contra as regras de conflito de agenda e capacidade do local (RN15).
   - O evento deve refletir os estados previstos: aberto, lotado, encerrado, realizado ou cancelado.
- **Diferenças de permissão:** Administrador/Gestor e Organizador/Equipe de apoio podem alterar dados de eventos/atividades já cadastrados, conforme as permissões atribuídas ao Organizador para cada evento — recomenda-se avaliar, ao detalhar as telas, se o Organizador terá acesso irrestrito ou limitado a determinados campos.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Eventos e atividades" (`#/admin/eventos`) → sub-telas "Editar evento" e "Editar atividade"; opção de mudar apenas a situação pelo menu ⋯ do card da atividade.

---

## US06 — Cancelar evento/atividade

**Papel ou tipo de usuário:** Administrador/Gestor ou Organizador/Equipe de apoio

**Objetivo:** Como Administrador/Gestor ou Organizador/Equipe de apoio, quero cancelar um evento ou atividade já cadastrada, para comunicar aos participantes e liberar o local associado quando o evento não for mais realizado.

**Benefício ou razão da necessidade:** Para manter o sistema confiável e evitar que participantes contem com um evento que não vai ocorrer, além de liberar o espaço para outros usos.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador ou Organizador seleciona o evento/atividade e confirma o cancelamento; o sistema altera a situação para "cancelado", libera o local no período correspondente e atualiza a situação das inscrições vinculadas.
- **Situações alternativas:** Cancelamento pode ser aplicado a uma atividade específica vinculada a um evento principal, sem cancelar o evento inteiro.
- **Erros e impedimentos:** O sistema deve impedir o cancelamento de um evento já marcado como "realizado".
- **Ausência de dados:** Não há informação obrigatória adicional além da confirmação; motivo pode ser opcional.
- **Regras de negócio:**
   - Um evento cancelado deve liberar o local associado no período correspondente.
   - Participantes inscritos devem ter sua situação de inscrição atualizada (ex.: para "cancelado") quando o evento/atividade for cancelado.
- **Diferenças de permissão:** Administrador/Gestor e Organizador/Equipe de apoio podem cancelar eventos ou atividades, conforme as permissões atribuídas ao Organizador para cada evento — mesma ressalva de escopo da US05.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Eventos e atividades" (`#/admin/eventos`) → modais "Cancelar atividade" e "Cancelar o evento inteiro".

---

## US07 — Consultar catálogo de eventos/atividades disponíveis

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero consultar o catálogo de eventos e atividades disponíveis, com data, horário, modalidade, local e situação das vagas, para decidir em quais participar.

**Benefício ou razão da necessidade:** Para ter uma visão única e centralizada do que está disponível, sem depender de canais dispersos como WhatsApp ou Moodle.

**Critérios de aceitação:**
- **Fluxo principal:** Participante acessa o catálogo; o sistema exibe os eventos/atividades disponíveis com data, horário, modalidade, local e situação das vagas.
- **Situações alternativas:** Participante pode visualizar eventos futuros e suas respectivas sessões/atividades vinculadas diretamente na listagem.
- **Erros e impedimentos:** O sistema deve informar claramente quando não houver eventos/atividades disponíveis no momento da consulta.
- **Ausência de dados:** Quando informações de localização não se aplicarem (ex.: atividade digital), o sistema deve omitir esse campo ou exibir o link/plataforma no lugar.
- **Regras de negócio:**
   - Eventos cancelados ou encerrados não devem aparecer como "disponíveis" no catálogo (podem aparecer no histórico, US27).
- **Diferenças de permissão:** Catálogo visível a todos os perfis autenticados; participantes têm acesso de consulta, sem opções administrativas.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Catálogo de eventos" (`#/catalogo`).

---

## US08 — Filtrar atividades por tipo e/ou período

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero filtrar as atividades do catálogo por tipo (ex.: palestra, oficina, workshop) e/ou por período, para encontrar mais rapidamente o que me interessa.

**Benefício ou razão da necessidade:** Para reduzir o tempo de busca e facilitar a descoberta de atividades relevantes em meio a um grande volume de eventos.

**Critérios de aceitação:**
- **Fluxo principal:** Participante seleciona um ou mais filtros (tipo de atividade e/ou período); o sistema exibe apenas as atividades que atendem aos critérios selecionados.
- **Situações alternativas:** Participante pode combinar múltiplos filtros (ex.: tipo + período) ou removê-los para voltar à listagem completa.
- **Erros e impedimentos:** O sistema deve informar claramente quando nenhum resultado for encontrado para os filtros aplicados, sem apresentar erro técnico.
- **Ausência de dados:** Se nenhum filtro for aplicado, o sistema deve exibir o catálogo completo (comportamento padrão de US07).
- **Regras de negócio:**
   - A filtragem deve considerar apenas eventos/atividades ativos ("aberto" ou "lotado"), a menos que o participante esteja consultando o histórico (US27).
- **Diferenças de permissão:** Disponível a todos os perfis com acesso ao catálogo.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Filtros de tipo, período e busca, dentro da tela "Catálogo de eventos" (`#/catalogo`).

---

## US09 — Visualizar detalhes de um evento e suas atividades

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero visualizar os detalhes de um evento e das atividades vinculadas a ele, para entender o que será oferecido antes de me inscrever.

**Benefício ou razão da necessidade:** Para tomar uma decisão informada sobre participação, evitando inscrições em atividades que não atendam à minha expectativa.

**Critérios de aceitação:**
- **Fluxo principal:** Participante seleciona um evento no catálogo; o sistema exibe detalhes (descrição, data, horário, modalidade, local/link, vagas, classificação) e a lista de atividades/sessões vinculadas.
- **Situações alternativas:** Quando aplicável, o sistema exibe informações de localização (prédio, sala, mapa) junto aos detalhes.
- **Erros e impedimentos:** O sistema deve informar claramente caso o evento consultado tenha sido cancelado ou encerrado, evitando que o participante tente se inscrever em algo indisponível.
- **Ausência de dados:** Se um campo opcional (ex.: descrição detalhada) não estiver preenchido, o sistema deve exibir os detalhes disponíveis sem gerar erro.
- **Regras de negócio:**
   - Atividades vinculadas devem exibir sua própria data, horário, capacidade e situação quando forem específicas da sessão (RN12).
- **Diferenças de permissão:** Disponível a todos os perfis com acesso ao catálogo.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** Telas "Evento" (`#/evento/:id`) e "Atividade" (`#/atividade/:id`).

---

## US10 — Inscrever-se em atividade/evento

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero me inscrever em uma atividade ou evento aberto, para garantir minha participação e acompanhar minha inscrição na área pessoal.

**Benefício ou razão da necessidade:** Para assegurar minha vaga e ter uma confirmação clara da minha participação.

**Critérios de aceitação:**
- **Fluxo principal:** Participante seleciona uma atividade aberta e confirma a inscrição; o sistema valida a disponibilidade de vaga e confirma a inscrição, atualizando a área pessoal do participante.
- **Situações alternativas:** Para atividades digitais sem limite físico de vagas, o sistema permite a inscrição conforme a regra definida para aquela atividade.
- **Erros e impedimentos:**
   - O sistema deve impedir inscrições duplicadas do mesmo participante na mesma atividade (RN06).
   - O sistema deve impedir novas inscrições quando a atividade estiver encerrada, fechada ou realizada.
- **Ausência de dados:** Quando não houver vaga disponível, o sistema não deve confirmar a inscrição diretamente, direcionando o participante para a fila de espera (US11), se habilitada.
- **Regras de negócio:**
   - O número de inscrições confirmadas não deve ultrapassar a quantidade de vagas definida (RN03).
   - Um participante não pode possuir mais de uma inscrição ativa na mesma atividade (RN06).
- **Diferenças de permissão:** Disponível ao perfil Participante.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** Botão de inscrição na tela "Atividade" (`#/atividade/:id`).

---

## US11 — Entrar na fila de espera para atividades lotadas

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero entrar na fila de espera quando uma atividade estiver lotada, para ser promovido automaticamente caso uma vaga seja liberada.

**Benefício ou razão da necessidade:** Para não perder a oportunidade de participar mesmo quando não há vaga disponível no momento da tentativa de inscrição.

**Critérios de aceitação:**
- **Fluxo principal:** Participante tenta se inscrever em atividade lotada com fila habilitada; o sistema o inclui na fila de espera, preservando a ordem de entrada, e informa sua posição.
- **Situações alternativas:** Participante pode consultar sua posição na fila a qualquer momento pela área pessoal (US12).
- **Erros e impedimentos:** O sistema deve impedir a entrada na fila quando essa opção não estiver habilitada para a atividade, informando que não há fila disponível.
- **Ausência de dados:** Não aplicável — a entrada na fila não depende de dados adicionais além da tentativa de inscrição.
- **Regras de negócio:**
   - Quando não houver vagas, novas solicitações devem ir para a fila de espera se ela estiver habilitada (RN04).
   - A promoção da fila deve respeitar a ordem de entrada (RN05).
   - O sistema deve atualizar automaticamente a situação do participante após a promoção.
- **Diferenças de permissão:** Disponível ao perfil Participante.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Posição na fila exibida na tela "Atividade" (`#/atividade/:id`) e em "Minha área" (`#/minhas`).

---

## US12 — Consultar inscrição/participação em atividades/eventos

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero consultar minhas inscrições e reservas em uma área pessoal, para acompanhar minha situação (confirmado, em espera, cancelado, concluído) em cada atividade.

**Benefício ou razão da necessidade:** Para ter uma visão organizada da minha participação, sem precisar recorrer a canais externos.

**Critérios de aceitação:**
- **Fluxo principal:** Participante acessa sua área pessoal; o sistema exibe a lista de inscrições/reservas com a situação atual de cada uma (confirmado, em espera, cancelado, concluído).
- **Situações alternativas:** Participante pode consultar informações necessárias para participação (ex.: link de acesso, local) diretamente a partir da inscrição confirmada.
- **Erros e impedimentos:** O sistema deve informar claramente quando o participante não possuir nenhuma inscrição registrada.
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - A área pessoal deve refletir os estados definidos em F08 (confirmado, em espera, cancelado, concluído).
- **Diferenças de permissão:** Cada participante só pode consultar suas próprias inscrições; Administrador/Organizador podem ter visão consolidada por outra funcionalidade (fora desta US).

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Minha área" (`#/minhas`).

---

## US13 — Cancelar inscrição em evento

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero cancelar minha inscrição em uma atividade quando isso for permitido, para liberar minha vaga caso eu não possa mais participar.

**Benefício ou razão da necessidade:** Para permitir que outra pessoa da fila de espera ocupe a vaga liberada e manter minha área pessoal atualizada.

**Critérios de aceitação:**
- **Fluxo principal:** Participante seleciona uma inscrição confirmada e solicita o cancelamento; o sistema atualiza a situação da inscrição para "cancelado" e libera a vaga.
- **Situações alternativas:** Quando houver fila de espera, a vaga liberada deve ser oferecida automaticamente ao próximo participante elegível (US11/RN05).
- **Erros e impedimentos:** O sistema deve impedir o cancelamento quando essa opção não estiver habilitada pelo organizador para a atividade em questão.
- **Ausência de dados:** Motivo do cancelamento pode ser opcional.
- **Regras de negócio:**
   - Cancelamento só é permitido quando definido pelo organizador para a atividade (F06).
- **Diferenças de permissão:** Participante só pode cancelar a própria inscrição.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Ação de cancelamento dentro de "Minha área" (`#/minhas`).

---

## US14 — Realizar check-in via QR Code

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero apresentar um QR Code individual no momento da atividade, para que minha presença seja registrada de forma rápida.

**Benefício ou razão da necessidade:** Para agilizar minha entrada, sem depender de digitação manual de dados.

**Critérios de aceitação:**
- **Fluxo principal:** Participante apresenta o QR Code disponibilizado em sua área pessoal; o sistema valida a inscrição e registra a presença e o horário do check-in.
- **Situações alternativas:** Quando o dispositivo do operador não conseguir ler o QR Code, deve ser possível uma validação alternativa (ex.: NFC/MIFARE, US15, ou busca manual pelo operador).
- **Erros e impedimentos:**
   - O sistema deve rejeitar o check-in se o participante não estiver inscrito na atividade correspondente (RN07).
   - O sistema deve impedir a contabilização de um check-in já registrado anteriormente (RN08).
- **Ausência de dados:** Não aplicável — o QR Code é gerado automaticamente a partir da inscrição confirmada.
- **Regras de negócio:**
   - Somente participantes devidamente inscritos podem realizar check-in válido (RN07).
   - Um check-in já registrado não pode ser contabilizado novamente (RN08).
- **Diferenças de permissão:** A leitura/validação é realizada pelo Organizador/Equipe de apoio ou Validador/Operador de check-in; o participante apenas apresenta seu código.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** QR Code exibido em "Minha área" (`#/minhas`) e lido na tela "Presenças e validação" (`#/admin/checkin`).

---

## US15 — Realizar check-in via NFC/MIFARE

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero utilizar o chip NFC/MIFARE do meu crachá ou cartão estudantil para realizar check-in, para agilizar ainda mais minha entrada sem precisar abrir um aplicativo ou QR Code.

**Benefício ou razão da necessidade:** Para reduzir filas na entrada e o trabalho manual de digitação de RA, aproveitando um identificador que já carrego comigo.

**Critérios de aceitação:**
- **Fluxo principal:** Participante aproxima o crachá/cartão do leitor NFC/MIFARE; o sistema identifica o participante, valida a inscrição e registra a presença e o horário.
- **Situações alternativas:** Quando a leitura NFC/MIFARE não estiver tecnicamente disponível, o sistema deve permitir o check-in via QR Code (US14) como alternativa.
- **Erros e impedimentos:**
   - O sistema deve rejeitar o check-in se o identificador não corresponder a um participante inscrito na atividade (RN07).
   - O sistema deve impedir reutilização do mesmo identificador para a mesma participação (RN08).
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - A leitura do chip MIFARE/NFC deve ser priorizada quando tecnicamente disponível, mas não é obrigatória para o funcionamento do check-in.
- **Diferenças de permissão:** Leitura/validação realizada pelo Organizador/Equipe de apoio ou Validador/Operador de check-in.

**Prioridade inicial:** Could.

**Telas ou fluxos relacionados:** Alerta "Confirme sua presença" (modal na área do aluno, com o botão "Aproximar carteirinha"); leitura confirmada na tela "Presenças e validação" (`#/admin/checkin`).

---

## US16 — Validar check-in e registrar presença (operador)

**Papel ou tipo de usuário:** Organizador/Equipe de apoio ou Validador/Operador de check-in

**Objetivo:** Como Organizador/Equipe de apoio, quero validar o identificador apresentado pelo participante (QR Code ou NFC/MIFARE) e registrar sua presença, para manter um controle confiável de quem efetivamente compareceu à atividade.

**Benefício ou razão da necessidade:** Para garantir que apenas participantes inscritos e presentes sejam contabilizados, servindo de base para certificação e relatórios.

**Critérios de aceitação:**
- **Fluxo principal:** Operador realiza a leitura do identificador do participante; o sistema valida a inscrição, registra presença e horário, e informa claramente a aceitação da validação.
- **Situações alternativas:** Operador pode realizar a validação por celular ou outro dispositivo compatível com a leitura do identificador.
- **Erros e impedimentos:** O sistema deve informar claramente a rejeição quando o participante não estiver inscrito ou quando o check-in já tiver sido registrado anteriormente, sem contabilizar novamente.
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - Somente participantes devidamente inscritos podem realizar check-in válido (RN07).
   - Um check-in já registrado não pode ser contabilizado novamente (RN08).
- **Diferenças de permissão:** Restrito aos perfis Organizador/Equipe de apoio e Validador/Operador de check-in; Participante não pode autovalidar sua própria presença.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Presenças e validação" (`#/admin/checkin`).

---

## US17 — Emitir certificado em PDF para participante com presença registrada

**Papel ou tipo de usuário:** Administrador/Gestor (emissão) e Participante (destinatário)

**Objetivo:** Como Administrador/Gestor, quero que o sistema gere automaticamente certificados em PDF para participantes com presença registrada, incluindo nome, evento/atividade, data e carga horária, para eliminar a necessidade de reconstrução manual das listas de participantes.

**Benefício ou razão da necessidade:** Para agilizar a emissão de certificados e garantir que apenas quem participou efetivamente os receba.

**Critérios de aceitação:**
- **Fluxo principal:** Após a atividade, o sistema identifica os participantes com presença registrada e gera automaticamente o certificado em PDF, com nome, evento/atividade, data, carga horária e código único de verificação.
- **Situações alternativas:** Caso a atividade tenha regra explícita diferente (ex.: certificado mesmo sem presença, em casos justificados), o sistema deve permitir emissão conforme essa regra específica.
- **Erros e impedimentos:** O sistema não deve gerar certificado para participante sem presença registrada, salvo regra explícita da atividade (RN09).
- **Ausência de dados:** Se a carga horária da atividade não estiver definida, o sistema não deve permitir a emissão até que essa informação seja preenchida, pois é campo obrigatório do certificado.
- **Regras de negócio:**
   - Somente participantes com presença registrada podem receber certificado, salvo regra explícita da atividade (RN09).
   - Cada certificado deve possuir identificador único para conferência (RN10).
- **Diferenças de permissão:** Geração/configuração é responsabilidade do Administrador/Gestor; o participante apenas recebe/acessa o certificado gerado (US18).

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Certificados" (`#/admin/certificados`).

---

## US18 — Acessar certificado

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero acessar os certificados emitidos para mim, para poder utilizá-los como comprovação de participação.

**Benefício ou razão da necessidade:** Para ter acesso rápido e independente aos meus certificados, sem precisar solicitar reemissão manual à organização.

**Critérios de aceitação:**
- **Fluxo principal:** Participante acessa a área de certificados em sua área pessoal; o sistema exibe a lista de certificados emitidos e permite download do PDF.
- **Situações alternativas:** Não aplicável.
- **Erros e impedimentos:** O sistema deve informar claramente quando o participante ainda não possuir certificados emitidos.
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - Um certificado só aparece disponível para o participante após sua emissão (US17), condicionada à presença registrada (RN09).
- **Diferenças de permissão:** Cada participante só pode acessar seus próprios certificados.

**Prioridade inicial:** Must.

**Telas ou fluxos relacionados:** "Minha área" (`#/minhas`) → aba Certificados → tela "Certificado" (`#/certificado/:id`).

---

## US19 — Verificar autenticidade de certificado (código/QR Code)

**Papel ou tipo de usuário:** Organização (verificador — dentro do núcleo, a conferência é uma funcionalidade interna)

**Objetivo:** Como organização, quero conferir a autenticidade de um certificado emitido a partir do seu código único ou QR Code, para confirmar que ele é legítimo e corresponde a uma participação real.

**Benefício ou razão da necessidade:** Para dar credibilidade aos certificados emitidos e evitar fraudes ou adulterações.

**Critérios de aceitação:**
- **Fluxo principal:** Verificador informa o código único do certificado (ou escaneia o QR Code); o sistema confirma se o certificado é válido, exibindo os dados básicos correspondentes (nome, evento, data, carga horária).
- **Situações alternativas:** Não aplicável no núcleo — um portal público de verificação por terceiros é tratado como extensão, fora do escopo mínimo.
- **Erros e impedimentos:** O sistema deve informar claramente quando o código informado não corresponder a nenhum certificado válido.
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - Cada certificado deve possuir identificador único para conferência (RN10).
- **Diferenças de permissão:** No escopo mínimo, a conferência é uma funcionalidade da organização (Administrador/Organizador); disponibilização a terceiros externos é extensão.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Conferência por código único, dentro da tela "Certificados" (`#/admin/certificados`).

---

## US20 — Registrar horas de AC/stricto sensu/APO

**Papel ou tipo de usuário:** Administrador/Gestor ou Organizador/Equipe de apoio

**Objetivo:** Como Organizador/Equipe de apoio, quero registrar a participação de um aluno em uma atividade para fins de contabilização de Atividades Complementares (AC) ou, quando aplicável, de APO/stricto sensu, para apoiar o aproveitamento dessa participação conforme as regras da FCI.

**Benefício ou razão da necessidade:** Para evitar a reconstrução manual de listas de participantes após o evento e garantir que a participação seja corretamente aproveitada.

**Critérios de aceitação:**
- **Fluxo principal:** Organizador seleciona o participante e a atividade correspondente; o sistema registra a participação para fins de AC, mantendo a nomenclatura separada quando o registro equivalente for utilizado como APO/stricto sensu.
- **Situações alternativas:** Registro pode ser vinculado automaticamente à presença já registrada via check-in, quando aplicável.
- **Erros e impedimentos:** O sistema deve alertar quando se tentar registrar horas de AC para um participante sem presença registrada na atividade, salvo regra explícita.
- **Ausência de dados:** Se as regras específicas de aproveitamento (definidas pela FCI) ainda não estiverem parametrizadas, o registro deve ser mantido pendente até a definição, sem impedir a contabilização básica da participação.
- **Regras de negócio:**
   - O sistema deve registrar a participação de públicos elegíveis quando essa atividade estiver habilitada (RN13, aplicado por analogia à AC).
   - A nomenclatura aplicável ao stricto sensu deve ser mantida separada quando o registro equivalente for utilizado como APO.
- **Diferenças de permissão:** Restrito a Administrador/Gestor e Organizador/Equipe de apoio.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Atividades complementares e voluntariado" (Organizador) / "Horas de AC" (Professor) — rota `#/admin/ac` — modal "Lançar horas de AC"/"Editar lançamento".

---

## US21 — Consultar horas de AC

**Papel ou tipo de usuário:** Participante

**Objetivo:** Como Participante, quero consultar as horas de Atividades Complementares (ou equivalente de APO/stricto sensu) que tenho registradas, para acompanhar meu progresso e utilizá-las quando necessário.

**Benefício ou razão da necessidade:** Para ter transparência sobre minha participação registrada, sem depender de solicitação manual à coordenação.

**Critérios de aceitação:**
- **Fluxo principal:** Participante acessa a área pessoal de registros; o sistema exibe as horas/participações registradas para fins de AC ou equivalente.
- **Situações alternativas:** Não aplicável.
- **Erros e impedimentos:** O sistema deve informar claramente quando não houver registros de AC para o participante.
- **Ausência de dados:** Não aplicável.
- **Regras de negócio:**
   - A consulta deve refletir apenas registros já confirmados pela organização (US20).
- **Diferenças de permissão:** Cada participante só pode consultar seus próprios registros; Administrador/Organizador podem ter consulta consolidada por outra funcionalidade administrativa.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Extrato de AC dentro de "Minha área" (`#/minhas`).

---

## US22 — Registrar professores/voluntários relacionados

**Papel ou tipo de usuário:** Administrador/Gestor ou Organizador/Equipe de apoio

**Objetivo:** Como Organizador/Equipe de apoio, quero registrar os voluntários e/ou professores envolvidos na organização de um evento, incluindo suas horas de participação, para possibilitar o aproveitamento dessa colaboração conforme as regras definidas pela FCI.

**Benefício ou razão da necessidade:** Para reconhecer formalmente o trabalho de organização e apoiar o registro de atividades complementares dos voluntários.

**Critérios de aceitação:**
- **Fluxo principal:** Organizador seleciona o evento e registra os voluntários/professores envolvidos, incluindo as horas de participação na organização.
- **Situações alternativas:** Registro pode ser feito individualmente ou em lote, se o sistema oferecer essa opção.
- **Erros e impedimentos:** O sistema deve impedir o registro de horas de voluntariado quando essa atividade não estiver habilitada para o evento correspondente.
- **Ausência de dados:** Se as horas específicas não forem informadas no momento do registro, o sistema pode aceitar o registro da participação e permitir complementação posterior.
- **Regras de negócio:**
   - O sistema deve registrar a participação de voluntários quando essa atividade estiver habilitada (RN13).
- **Diferenças de permissão:** Restrito a Administrador/Gestor e Organizador/Equipe de apoio.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Eventos e atividades" (`#/admin/eventos`) → "Editar evento" (Inscrever voluntários / Adicionar organizadores); "Inscrições e presenças" (`#/admin/inscricoes/:id`) → "Inscrever voluntário"; "AC e voluntariado" (`#/admin/ac`) → "Adicionar voluntário".

---

## US23 — Registrar fotos do evento

**Papel ou tipo de usuário:** Organizador/Equipe de apoio

**Objetivo:** Como Organizador/Equipe de apoio, quero anexar e armazenar fotografias do evento (palestras, palestrantes e/ou participantes), associando-as ao evento ou atividade correspondente, para apoiar relatórios institucionais e de gestão.

**Benefício ou razão da necessidade:** Para preservar um registro visual organizado dos eventos, facilitando sua recuperação posterior.

**Critérios de aceitação:**
- **Fluxo principal:** Organizador seleciona o evento/atividade e anexa uma ou mais fotografias; o sistema armazena as evidências associadas a esse evento/atividade.
- **Situações alternativas:** Fotografias podem ser adicionadas em momentos diferentes (durante ou após o evento), desde que associadas corretamente.
- **Erros e impedimentos:** O sistema deve impedir o upload de arquivos fora dos formatos suportados ou que não correspondam a uma imagem válida.
- **Ausência de dados:** Não aplicável — a associação ao evento é obrigatória, mas descrição/legenda da foto pode ser opcional.
- **Regras de negócio:**
   - Evidências devem permanecer associadas ao evento/atividade correspondente (RN14).
   - O registro de fotografias deve respeitar as regras institucionais aplicáveis (ex.: uso de imagem).
- **Diferenças de permissão:** Restrito a Administrador/Gestor e Organizador/Equipe de apoio.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Evidências dos eventos" (`#/admin/evidencias`) → modal "Anexar evidência".

---

## US24 — Cadastrar atividade digital com link/plataforma de acesso

**Papel ou tipo de usuário:** Administrador/Gestor

**Objetivo:** Como Administrador/Gestor, quero cadastrar uma atividade digital definindo o link ou a plataforma utilizada (ex.: Teams ou equivalente), para que os participantes saibam onde acessar a atividade.

**Benefício ou razão da necessidade:** Para viabilizar eventos digitais de forma organizada, sem depender de divulgação avulsa do link por outros canais.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador cadastra a atividade como digital e informa o link/plataforma de acesso; o sistema associa essa informação à atividade e a disponibiliza no momento apropriado (US25).
- **Situações alternativas:** Atividade digital pode ser cadastrada sem limite de vagas quando não houver limitação da plataforma ou da própria atividade (RN11).
- **Erros e impedimentos:** O sistema deve impedir a conclusão do cadastro de uma atividade digital sem link/plataforma definido, já que essa informação é essencial para a participação.
- **Ausência de dados:** Se o limite de vagas não for aplicável (atividade digital sem limitação), o sistema deve permitir a configuração sem exigir esse campo.
- **Regras de negócio:**
   - Eventos digitais podem ser configurados sem limite de vagas quando não houver limitação da plataforma ou da atividade (RN11).
- **Diferenças de permissão:** Restrito ao perfil Administrador/Gestor.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Campo de link/modalidade dentro de "Novo evento"/"Nova atividade" (`#/admin/eventos`).

---

## US25 — Disponibilizar acesso à atividade digital no momento apropriado

**Papel ou tipo de usuário:** Participante (destinatário) / Administrador/Gestor (define a regra)

**Objetivo:** Como Participante inscrito em uma atividade digital, quero ter acesso ao link/plataforma disponibilizado no momento apropriado definido pelo organizador, para poder participar da atividade sem acessos prematuros ou tardios.

**Benefício ou razão da necessidade:** Para garantir que o acesso seja liberado de forma controlada, evitando divulgação indevida do link antes da hora ou dificuldade de acesso no momento da atividade.

**Critérios de aceitação:**
- **Fluxo principal:** O sistema libera automaticamente o link/plataforma ao participante inscrito, conforme a regra de tempo definida pelo organizador (ex.: X minutos antes do início).
- **Situações alternativas:** Organizador pode liberar o acesso manualmente antes do horário programado, se necessário.
- **Erros e impedimentos:** O sistema deve impedir que participantes não inscritos tenham acesso ao link/plataforma.
- **Ausência de dados:** Se nenhuma regra de tempo específica for definida, o sistema deve assumir uma regra padrão (ex.: liberar no horário de início) — parâmetro a confirmar com os stakeholders.
- **Regras de negócio:**
   - O acesso deve ser disponibilizado ao participante quando chegar o momento apropriado, conforme regra definida pelo organizador.
- **Diferenças de permissão:** Somente participantes inscritos recebem o link/plataforma; Administrador/Gestor define a regra de liberação.

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** Regra de liberação configurada em "Editar evento"/"Editar atividade" (`#/admin/eventos`); botão "Liberar o link agora" (Organizador/Professor); link exibido na tela "Atividade" (`#/atividade/:id`) e em "Minha área" (`#/minhas`) quando liberado.

---

## US26 — Consultar indicadores e dashboards

**Papel ou tipo de usuário:** Administrador/Gestor

**Objetivo:** Como Administrador/Gestor, quero consultar indicadores e dashboards com contagens de eventos, inscritos, presentes, vagas, pessoas em espera e certificados emitidos, para acompanhar a realização dos eventos e apoiar relatórios de gestão da FCI.

**Benefício ou razão da necessidade:** Para ter uma visão gerencial rápida e confiável do desempenho dos eventos, sem precisar consolidar dados manualmente.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador acessa o painel de indicadores; o sistema exibe contagens básicas (eventos, inscritos, presentes, vagas, fila de espera, certificados emitidos) e permite acompanhar a participação do público-alvo.
- **Situações alternativas:** Administrador pode consultar indicadores de eventos já realizados, quando disponível, como parte do histórico.
- **Erros e impedimentos:** O sistema deve informar claramente quando não houver dados suficientes para compor determinado indicador (ex.: evento ainda não iniciado).
- **Ausência de dados:** Indicadores sem dados disponíveis devem ser exibidos como zero ou "sem dados", nunca omitidos silenciosamente, para não gerar interpretação incorreta pelo gestor.
- **Regras de negócio:**
   - O escopo mínimo contempla indicadores e dashboards básicos; relatórios analíticos avançados são tratados como extensão (fora do núcleo obrigatório).
- **Diferenças de permissão:** Restrito ao perfil Administrador/Gestor (podendo se estender ao Organizador/Equipe de apoio para indicadores operacionais, conforme definição futura).

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Painel gerencial" (`#/admin/dashboard`).

---

## US27 — Consultar histórico de eventos/atividades realizadas

**Papel ou tipo de usuário:** Administrador/Gestor

**Objetivo:** Como Administrador/Gestor, quero consultar o histórico de eventos e atividades já realizadas, incluindo participantes, presença, certificados, voluntários e evidências, para apoiar consultas administrativas e a elaboração de relatórios institucionais.

**Benefício ou razão da necessidade:** Para preservar um registro organizado que sirva de prestação de contas e consulta posterior, sem necessidade de reconstrução manual.

**Critérios de aceitação:**
- **Fluxo principal:** Administrador acessa a área de histórico; o sistema exibe os eventos/atividades já realizados, com dados consolidados de participantes, presença, certificados, voluntários e evidências associadas.
- **Situações alternativas:** Administrador pode filtrar o histórico por período, tipo de atividade ou evento específico.
- **Erros e impedimentos:** O sistema deve informar claramente quando não houver eventos realizados no período consultado.
- **Ausência de dados:** Se algum dado complementar (ex.: evidências) não tiver sido registrado para um evento, o sistema deve exibir o histórico disponível sem gerar erro.
- **Regras de negócio:**
   - O histórico deve manter os registros organizados para consultas posteriores e prestação de contas.
- **Diferenças de permissão:** Restrito ao perfil Administrador/Gestor; participantes acessam apenas seu próprio histórico de participação via área pessoal (US12/US18/US21).

**Prioridade inicial:** Should.

**Telas ou fluxos relacionados:** "Relatórios e histórico" (`#/admin/relatorios`).