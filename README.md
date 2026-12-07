# Sistema de Gestão de Eventos e Auditórios — FCI

Protótipo **funcional**. Front-end puro (HTML, CSS e JavaScript, sem frameworks nem build) com
**Supabase** como banco: usuários, locais, eventos, atividades e **inscrições** (com fila de espera)
vivem no banco; o restante (presenças, certificados, avisos...) ainda fica em `localStorage`. As
regras de negócio funcionam de verdade: inscrever, lotar, entrar na fila, cancelar, promover, fazer check-in,
emitir certificado e ver o indicador mudar no painel.

## Inscrições no Supabase

Vaga, duplicidade e fila são decididas **no banco** (`supabase/migrations/20261025_inscricoes.sql`),
não na tela: duas pessoas disputando a última vaga são atendidas uma por vez, e quem cancela libera a
vaga para o primeiro da fila na mesma transação. Detalhes e ordem de setup em `tabelas-supabase.md`.

O banco também confere **quem** está operando (`20261026_inscricoes_permissoes_conflito.sql`): o aluno
só inscreve, cancela e reconfirma a própria inscrição; promover da fila é só da organização; e ninguém
fica inscrito em duas atividades no mesmo horário. Na área do aluno, quem cancelou e voltou a se
inscrever vê a atividade uma única vez, com a inscrição vigente.

Demonstração da fila: `supabase/seed_atividade_lotada.sql` cria a atividade *“Mesa de carreira:
primeiro estágio em tecnologia”* (12/11, 10 vagas) já lotada. Entre como *Isadora* e clique em
**Entrar na fila de espera** — ela fica na posição 1. Rodar o script de novo recomeça a demonstração.
Como a página agora precisa do banco, abra-a por um servidor local (`npx serve`), não por duplo clique.

### Permissões das tabelas

As seis entidades (`usuario`, `local`, `bloqueio_local`, `evento`, `atividade`,
`evento_organizador`) precisam de políticas de **SELECT, INSERT, UPDATE e DELETE**.
Sem as de UPDATE/DELETE, editar um registro existente falha com
*row-level security policy*: o app grava com `upsert`, e o banco executa o caminho
de UPDATE quando a linha já existe. Rode uma vez
`supabase/migrations/20261122_politicas_escrita.sql` no **SQL Editor** do Supabase.

## Como executar

O protótipo inteiro vive na pasta **`prototipo-ads/`** — nada dele depende de arquivos de
fora, e nada de fora depende dele. Duplo clique em **`rode aqui`** e o protótipo abre no
navegador. Não é preciso servidor.

(Se preferir, abrir `index.html` direto dá no mesmo. O `rode aqui` precisa ficar
na mesma pasta do `index.html`; se for movido sozinho, ele avisa.)

## Sobre a interface

A tela fala em português comum: nada de códigos de requisito (`RN03`, `F09`) aparece para
o usuário — as mensagens explicam o que aconteceu e o que fazer. A rastreabilidade com o
documento de Visão e Escopo está na tabela de cobertura no fim deste arquivo e nos
comentários do código.

## Perfis (US01)

São **três logins**, e a divisão segue o detalhamento de user stories:

| Perfil | Login | User stories |
|---|---|---|
| **Aluna** — Participante | Isadora Castelo (RA 32210455) | US07–US15, US18, US21 |
| **Organizadora** — Equipe de apoio | Elisângela Souza | **US03, US05, US06, US16, US20, US22, US23** |
| **Professora** — Administrador/Gestor | Kassya Moreira | todas as do organizador **+ US02, US04, US17, US26, US27** (US19 é da organização) |

Na prática, o que a organizadora **não** vê: cadastro de locais, criação de eventos e
atividades, emissão de certificados, painel gerencial e relatórios. A organização também
pode conferir certificados em **Conferir certificados**.
Ela pode alterar, encerrar e cancelar o que já existe, consultar disponibilidade,
validar presenças, lançar horas de AC, registrar voluntários e anexar fotos.

A tela de acesso também traz **entrada por e-mail e senha** (senha de demonstração:
`mackenzie`), com a mensagem de erro genérica que a US01 exige — ela não revela se o
problema foi o e-mail ou a senha. Entrando como `renato.vieira@mackenzista.br` você vê o
caso de **usuário autenticado sem perfil atribuído**: acesso restrito até um Administrador
regularizar o cadastro. Há ainda um atalho para trocar rapidamente de aluno, útil para ver
a fila de espera do ponto de vista de duas pessoas.

O perfil **Validador/Operador de check-in** não virou login próprio: no protótipo suas
funções (US16) estão dentro do Organizador, como o documento permite ("caso essa
separação de permissões seja adotada"). A story pendente de decisão — permissão temporária
de validador para um evento específico — também não foi implementada.

## Mapa do campus

A tela "como chegar" usa o **mapa oficial do campus Higienópolis**, publicado pela
universidade, com um marcador sobre o prédio da atividade. Os locais cadastrados são
prédios reais:

| Local | Prédio | Edifício |
|---|---|---|
| Auditório Ruy Barbosa | 19 | Ed. Ashbel Green Simonton |
| Praça de Convivência | 19 | Ed. Ashbel Green Simonton |
| Anfiteatro da FCI, salas 208 e 305 | 31 | Ed. Paulo Breda Filho (**Faculdade de Computação e Informática**) |
| Laboratório de Informática 12 | 33 | Ed. Rev. Matthias Gomes dos Santos |
| Sala 101 (desativada) | 41 | Ed. João Calvino |

Cada local indica a portaria mais próxima (Itambé, Piauí, Maria Antônia ou Consolação).
As imagens estão em `img/` — veja `img/FONTE.txt` para a origem.

## Relógio do protótipo

Vários comportamentos dependem da hora (o alerta de presença, a janela de check-in,
o link do evento digital). O botão **🕐** na barra superior permite pular para o início
de qualquer atividade — é assim que se demonstra o alerta de presença sem esperar outubro.

## Como o sistema reage

### Faltou vaga
- Enquanto há vaga, a inscrição é confirmada na hora (RN03).
- Sem vaga e com fila habilitada, o aluno entra na **fila de espera** e vê sua posição (RN04).
- A ordem de entrada é preservada (RN05). Quando alguém cancela, o **primeiro elegível é
  promovido automaticamente** e recebe um aviso de alta prioridade.
- Se o professor **aumentar as vagas**, toda a fila que couber é promovida de uma vez.
- Sem fila habilitada, a tela explica que a atividade só volta a aceitar inscrições se a
  organização ampliar as vagas ou trocar o local.
- Atividade digital sem limite nunca lota (RN11).

### Mudou a data, o horário ou o local
- O formulário avisa **antes de salvar** quantas pessoas já estão inscritas.
- Ao salvar, todos os inscritos (e a fila) recebem um aviso dizendo exatamente o que mudou.
- Cada inscrição fica marcada como **“aguardando reconfirmação”** (RN17): o aluno responde
  *“Sim, continuo indo”* ou *“Não poderei ir”* — e nesse caso a vaga volta para a fila.
- O professor vê na tela da atividade quem ainda não reconfirmou.
- Mudança apenas do link de acesso avisa, mas não exige reconfirmação.

### Cancelou o evento
- O cancelamento **exige um motivo**, que entra no aviso enviado aos alunos.
- Antes de confirmar, o sistema mostra quantas pessoas serão afetadas e oferece
  **remarcar em vez de cancelar** — o caminho preferível, porque preserva as inscrições.
- Todas as inscrições são canceladas, a atividade sai do catálogo e some das telas de
  inscrição. Dá para cancelar **uma atividade** ou o **evento inteiro** de uma vez.

### Avisos aos alunos
Como o protótipo não tem servidor de e-mail (notificações externas são extensão no escopo),
os avisos ficam na **caixa de avisos dentro do sistema**, com contador de não lidos no menu.
São gerados automaticamente em: inscrição confirmada, entrada na fila, promoção da fila,
remarcação, cancelamento, presença registrada, presença validada e certificado disponível.
O professor também pode enviar um **comunicado livre** aos inscritos de uma atividade
(“troca de sala”, “traga o notebook”), com opção de incluir a fila de espera.

## Como funciona a presença

O que comprova que o aluno esteve na palestra é a leitura da carteirinha **no local e na hora**:

1. **Janela de check-in** — abre 30 min antes do início e fecha 30 min depois do término (RN16).
   Fora dela, o sistema recusa e explica o motivo.
2. **Alerta automático** — quando a janela abre, o aluno recebe o alerta *“Confirme sua
   presença”* na tela, com a sala e o horário-limite.
3. **Carteirinha** — o aluno aproxima o cartão Mackenzie do leitor da entrada; o chip
   MIFARE/NFC identifica o RA e a presença é registrada. O QR Code fica como alternativa
   para quem esqueceu a carteirinha.
4. **Validação do professor** — presença registrada pelo próprio aluno entra como
   *“a validar”*. O professor confere a lista e valida (individualmente ou em lote).
5. **Certificado** — só é emitido para presença **validada** (RN09).

O professor também pode registrar presença manualmente e, marcando *“fora do horário”*,
fazer o lançamento de exceção previsto no documento de escopo.

## Participação EaD (TV Mackenzie no YouTube)

Alunos EaD não passam pelo leitor da sala: acompanham o evento pela transmissão ao vivo da
**TV Mackenzie no YouTube**. O registro deles vira uma presença comum (método `ead`), então
aparece na lista de presenças, no extrato de AC, nos indicadores e na emissão de certificados.

1. **Transmissão** — em **Durante o evento → Participação EaD**, a organização habilita o
   registro EaD na atividade, informa o link do YouTube e define (ou gera) o **código de
   participação**.
2. **Código na tela** — o código é exibido e falado durante a transmissão. É ele que
   evidencia que o aluno assistiu.
3. **Registro** — na página da atividade, o aluno abre a transmissão e clica em
   **Registrar participação EaD**, informando o **polo** e o **código**. Não precisa de
   inscrição: assistir pela transmissão não ocupa vaga na sala.
4. **Validação** — o registro entra como *“a validar”*. A organização confere a lista e
   **valida** (individualmente ou em lote) ou **recusa** com um motivo, que é enviado ao aluno.
5. **Certificado** — só sai para participação **validada**, e o texto cita que a atividade
   foi acompanhada pela transmissão.

O que o sistema recusa, e por quê:

| Situação | O que acontece |
|---|---|
| Atividade sem registro EaD habilitado | Recusa — só vale em atividade transmitida |
| Antes do início ou mais de 30 min depois do término | Recusa — o registro acompanha o horário da transmissão |
| Código diferente do exibido | Recusa e conta a tentativa; depois de **3 erros** o registro passa a depender da organização |
| Aluno que já tem presença (na sala ou EaD) | Recusa — uma presença por aluno e atividade; quem registrou EaD também não faz check-in na sala |
| Perfil que não é aluno | Recusa — professor e organizador não registram participação própria |

A organização também pode **lançar a participação pelo RA** (para quem foi confirmado por
outro meio, como a lista do chat) — sem código, já validada e, marcando *“fora do horário”*,
depois de encerrada a transmissão. Registro com certificado emitido não pode mais ser recusado.

As regras estão em `js/dominio/ead.js`; as telas, em `js/views/participante/ead.js` (aluno)
e `js/views/admin/ead.js` (organização). A base de demonstração já traz a transmissão
habilitada em três atividades: *Carreira em segurança da informação* (código `CIBER26`),
*Abertura da STI 2026* (`STI2026`) e *Painel: mercado de dados e IA generativa* (`IAGEN26`).
O link cadastrado é o do canal — troque pelo link da transmissão de cada atividade.

## Locais e auditórios (US02)

O Administrador tem uma tela própria no menu — **Organizar → Locais e auditórios** — para
manter o cadastro dos espaços que podem receber eventos. A tela abre com o panorama do
cadastro (locais ativos, lugares somados, agendamentos futuros e períodos bloqueados),
tem busca por nome, prédio ou recurso e filtro por tipo e situação, e mostra para cada
local o **próximo agendamento** e as indisponibilidades registradas.

As ações por local são **Editar**, **Indisponibilidade** (registrar, alterar ou remover
períodos bloqueados), **Desativar/Reativar** e **Excluir**. A exclusão só aparece em
locais que nunca receberam atividade: quando há histórico, o caminho é desativar — o local
deixa de aceitar novos agendamentos e o que já aconteceu continua legível nos relatórios.
O Organizador não tem acesso a esta tela; ele consulta a disponibilidade em
**Agenda e ocupação**.

## Erros, avisos e confirmações

O protótipo separa duas coisas que costumam virar a mesma mensagem genérica:

**Impede salvar** (o sistema recusa e explica o motivo):

| Situação | O que acontece |
|---|---|
| Sala já reservada no mesmo dia e horário (RN01) | A mensagem diz **qual atividade** ocupa o local, em que dia e de que hora a que hora — e o formulário lista, logo abaixo, os **locais livres naquele mesmo horário**: um clique troca o local e revalida. Se não houver nenhum, sugere mudar o horário ou usar formato digital |
| Período bloqueado do local (RN01) | Recusa citando o motivo da indisponibilidade |
| Vagas acima da capacidade do local (RN02) | Recusa comparando vagas × lugares |
| Reduzir vagas abaixo dos já confirmados (RN15) | Recusa informando quantos já estão confirmados |
| Atividade digital ou híbrida sem link (US24) | Recusa pedindo o link de acesso |
| Nome de local repetido / local físico sem capacidade (US02) | Recusa no cadastro do local, antes de gravar |

**Pede confirmação** (não impede — mostra o aviso em amarelo no formulário e, ao salvar,
abre *"deseja agendar assim mesmo?"*):

| Situação | Aviso |
|---|---|
| Palestra igual já agendada no mesmo dia | Mostra a atividade existente com horário, local e evento — para não cadastrar a mesma sessão duas vezes |
| Mesmo convidado em duas atividades ao mesmo tempo | Aponta a outra atividade e o horário coincidente |
| Duas atividades do mesmo evento no mesmo horário | Avisa que quem quiser ir às duas terá de escolher |
| Data fora do período divulgado do evento | Mostra o período do evento e sugere ajustar um dos dois |
| Agendamento com data já passada | Avisa que a atividade não aparecerá como próxima para os alunos |
| Reduzir a capacidade de um local com atividades futuras maiores | Lista as atividades afetadas; elas continuam valendo |

A comparação de títulos ignora acento, caixa e pontuação, e considera parecidos os títulos
que compartilham a maior parte das palavras — "Carreira em segurança da informação" e
"carreira em seguranca da informacao: por onde começar" caem no mesmo aviso.
Atividades canceladas não geram aviso nem ocupam o local.

## Roteiro de demonstração

**1. Planejamento (professora)**
Entre como *Cássia* → **Agenda e ocupação**. Consulte `05/10/2026`, `19:00–21:00`,
150 pessoas: o Auditório Ruy Barbosa aparece ocupado. Consulte `15/09/2026`: aparece
bloqueado por manutenção. Em **Eventos e atividades → + Atividade**, tente 300 vagas na
Sala 305 (60 lugares) — a RN02 bloqueia.

**1b. Locais e casos de erro (professora)**
Em **Locais e auditórios**, cadastre um local com o nome "Sala 305": o sistema recusa o
nome repetido. Cadastre "Sala 410" sem capacidade: recusa de novo. Salve com 45 lugares e
tente **Excluir** o Auditório Ruy Barbosa — o botão nem aparece, porque ele tem histórico;
use **Desativar** e veja o alerta com as atividades já marcadas.
Agora, em **Eventos e atividades → + Atividade**, marque `05/10/2026`, `19:30–20:30` no
Auditório Ruy Barbosa: o formulário recusa dizendo qual atividade ocupa a sala e oferece
os locais livres naquele horário — clique em um deles para trocar. Por fim, cadastre de
novo "Carreira em segurança da informação: por onde começar" em `26/08/2026`, às 14h,
na Sala 305: não há conflito de sala, então o sistema **deixa salvar**, mas avisa que já
existe uma palestra igual nesse dia e pergunta se você quer continuar.

**2. Faltou vaga (aluno)**
Entre como *Pedro Antunes* (via “entrar como outro aluno”) → **Eventos disponíveis** →
“Oficina: versionamento com Git”. Está lotada; entre na fila e veja sua posição.
Um aviso chega na caixa. Volte como *Cássia* → **Gerenciar** a oficina → cancele um
confirmado: o primeiro da fila é promovido na hora e recebe o aviso.
Alternativa: edite a atividade e **aumente as vagas** — a fila inteira é promovida.

**3. Remarcação**
Como *Cássia*, edite “Carreira em segurança da informação” e mude a data. O formulário
avisa quantos já estão inscritos; ao salvar, todos recebem aviso e ficam pendentes de
reconfirmação. Entre como *Isadora* → o banner pede *“Sim, continuo indo”* ou
*“Não poderei ir”*. Escolha a segunda opção e veja a vaga voltar para a fila.

**4. Cancelamento**
Como *Cássia* → menu **⋯** de uma atividade → **Cancelar atividade**. O sistema mostra
quantas pessoas serão avisadas, exige o motivo e oferece remarcar. Confirme e veja o aviso
chegar na caixa do aluno com o motivo. Há também **Cancelar evento** no cabeçalho.

**5. Presença com a carteirinha**
Entre como *Isadora* e clique no **🕐** da barra superior → escolha uma atividade em que
ela está inscrita (o relógio pula para 5 min depois do início). O alerta
*“Confirme sua presença”* abre sozinho: clique em **Aproximar carteirinha**.
Tente de novo — a RN08 recusa. Volte o relógio para antes do evento e tente confirmar:
a RN16 recusa por estar fora do horário.

**6. Validação e certificado (professora)**
Como *Cássia* → **Presenças e validação**: a entrada da Isadora aparece como *“a validar”*.
Tente emitir o certificado antes de validar — o sistema informa quantos estão pendentes.
Clique em **Validar todas** e emita de novo. A aluna recebe o aviso e o certificado aparece
em **Minhas inscrições → Certificados → Abrir PDF**.

**7. Comunicado**
Como *Cássia* → **⋯ → Comunicar os inscritos**: envie “troca de sala”. O aviso aparece
imediatamente na caixa de todos os inscritos.

**8. Participação EaD**
Entre como *Marina Okamoto* (via “entrar como outro aluno”) e, pelo **🕐**, vá para
`06/10/2026 19:10`. Abra “Painel: mercado de dados e IA generativa nas empresas”: o cartão
**Transmissão ao vivo** oferece o link do YouTube e **Registrar participação EaD**. Informe
um polo e um código errado — o sistema recusa e conta a tentativa. Informe `IAGEN26`: o
registro entra como *“aguardando validação”*. Volte como *Elisângela* → **Participação EaD**:
valide o registro, ou recuse com um motivo e veja o aviso chegar na caixa da aluna.
Como *Cássia*, emita os certificados da atividade — a aluna EaD recebe o dela mesmo sem
ter inscrição.

**9. Registros e gestão**
**AC e voluntariado** (horas consolidadas, AC e APO separados), **Evidências** (fotos
vinculadas ao evento), **Painel gerencial** (alunos alcançados, ocupação, comparecimento)
e **Relatórios** (histórico e registro de operações).

## Relatórios de eventos (US27)

A tela **Relatórios** (`#/admin/relatorios`, só Administrador/Gestor) ganhou quatro abas, todas
filtráveis por **evento, atividade, tipo e período**:

| Aba | O que mostra |
|---|---|
| **Inscrições** | Por atividade: vagas, confirmadas, fila, canceladas e ocupação; abaixo, a lista nominal de inscritos (filtro por situação e busca por nome ou RA) |
| **Presenças** | Lista nominal com método (carteirinha, QR Code, EaD, avulso), horário e situação (validada ou a validar); filtros por situação e método |
| **Participação** | Inscritos × presentes por atividade (faltas, comparecimento, EaD, presenças sem inscrição, certificados) e o consolidado por evento, com participantes únicos |
| **Conferência** | Aponta registros que não batem: presença duplicada, presença sem inscrição ativa, usuário inexistente, mais confirmados que vagas, fila fora de sequência e certificado sem presença validada |

Cada aba tem **Exportar CSV** (com proteção contra fórmulas em planilhas) e **Imprimir**. As faltas
só são contadas depois que a atividade termina. Presença EaD e presença avulsa entram no total de
presentes, mas só os inscritos contam no percentual de comparecimento.

As regras ficam em `js/dominio/relatorios.js` (somente leitura, sem acesso à interface); as telas, em
`js/views/admin/relatorios-eventos.js`. Os testes estão em `testes/relatorios.js`.

## Estrutura

```
rode aqui                   atalho: abre o protótipo no navegador
index.html                  página única (roteamento por hash)
img/                        mapa oficial do campus Higienópolis
css/styles.css              design system do protótipo
js/db.js                    dados semeados + regras de negócio (RN01–RN17),
                            validações que impedem e avisos que pedem confirmação
js/ui.js                    modais, toasts, QR, badges, helpers
js/views-participante.js    catálogo, evento, atividade, área pessoal, certificado
js/views-admin.js           locais (cadastro), agenda, eventos, inscrições, check-in,
                            certificados, AC, evidências, dashboard, relatórios
js/app.js                   sessão, permissões por perfil, roteador, layout
```

## Cobertura das user stories

| US | História | Onde está |
|---|---|---|
| US01 | Autenticar-se e ter perfil identificado | Login por perfil ou por e-mail/senha, com erro genérico; usuário sem perfil cai em acesso restrito; menu e rotas por perfil |
| US02 | Reservar e gerenciar local (+ bloqueios) | **Locais e auditórios** no menu do Administrador — busca, filtros, próximo agendamento por local, cadastro com nome único e capacidade obrigatória em local físico; bloqueios podem ser **editados** ou removidos; exclusão só de local sem histórico (com histórico, desativa); alerta ao desativar local com eventos futuros, ao bloquear período que já tem atividade e ao reduzir capacidade abaixo do já agendado |
| US03 | Consultar disponibilidade de local | Agenda — consulta por data/horário (capacidade opcional) e grade semanal |
| US04 | Cadastrar evento e atividades vinculadas | Eventos — **modalidade do evento** (presencial/híbrido/remoto); híbrida exige local *e* link; estado inicial "aberta"; conflito de sala recusado com sugestão de locais livres e duplicidade de palestra confirmada antes de salvar (ver **Erros, avisos e confirmações**) |
| US05 | Gerenciar evento ou atividade | Editar atividade revalida conflito e capacidade; mudar só a situação pelo menu ⋯ |
| US06 | Cancelar evento/atividade | Cancelar avisando inscritos e fila (motivo opcional, mas recomendado); libera o local no período; atividade **realizada** não pode ser cancelada; dá para cancelar o evento inteiro |
| US07 | Consultar catálogo | Catálogo — canceladas não aparecem como disponíveis |
| US08 | Filtrar por tipo e/ou período | Filtros de tipo, período e busca |
| US09 | Detalhes do evento e atividades | Página do evento e da atividade, com prédio, sala e mapa |
| US10 | Inscrever-se | Botão de inscrição com validação de vaga e duplicidade |
| US11 | Entrar na fila de espera | Fila com posição visível e promoção automática |
| US12 | Consultar inscrição/participação | Minhas inscrições — confirmada, em espera, cancelada, concluída |
| US13 | Cancelar inscrição | Cancelamento libera a vaga para a fila |
| US14 | Check-in via QR Code | QR na área do aluno e na estação de presenças |
| US15 | Check-in via NFC/MIFARE | Carteirinha como via principal; QR como alternativa |
| US16 | Validar check-in e registrar presença | A leitura do aluno entra **pendente**; a organização valida (individual ou em lote); só presença validada gera certificado |
| US17 | Emitir certificado em PDF | Emissão automática ao encerrar + reprocessamento manual; participantes e palestrantes; exige carga horária |
| US18 | Acessar certificado | Minhas inscrições → Certificados → Abrir PDF; só o titular abre o documento (organização pode conferir) |
| US19 | Verificar autenticidade | Conferência por código único, disponível para organização e Admin/Gestor |
| US20 | Registrar horas de AC/APO | Consolidado automático **+ lançamento manual** com alerta quando não há presença e opção "pendente" até a coordenação definir a regra |
| US21 | Consultar horas de AC | Extrato na área do aluno; pendentes não somam no total |
| US22 | Registrar professores/voluntários | Ver a seção **Voluntários e equipe do evento** abaixo |
| US23 | Registrar fotos do evento | Anexo por clique ou arraste, só formatos de imagem, vinculado ao evento/atividade |
| US24 | Cadastrar atividade digital com link | Link obrigatório em atividade digital e híbrida |
| US25 | Liberar o acesso no momento apropriado | Regra por atividade (no início, 15/30/60 min ou 1 dia antes) **+ "Liberar o link agora"** pelo organizador |
| US26 | Indicadores e dashboards | Painel com as seis contagens previstas — eventos, inscritos, presentes, vagas, fila de espera e certificados — sempre exibidas, zeradas quando não há dados |
| US27 | Histórico de eventos realizados | Relatórios com participantes, presença, certificados, voluntários e evidências, filtráveis por evento, tipo e período |

## Voluntários e equipe do evento (US22)

Registra **alunos e professores** que ajudam na organização, com as horas contando
como AC ou APO. Há quatro caminhos até o registro:

| Onde | O que faz |
|---|---|
| **Editar evento → Inscrever voluntários** | Inscreve várias pessoas sem sair do evento; cada uma vira uma etiqueta na lista, e as novas são gravadas ao salvar |
| **Editar evento → Adicionar organizadores** | Define a equipe que opera o evento junto com a coordenação; quem entra recebe aviso |
| **Página de inscrições → “Inscrever voluntário”** | Registra já vinculado àquela atividade |
| **AC e voluntariado → “Adicionar voluntário”** | Registro avulso, com seleção múltipla para lançar **em lote** |

Regras aplicadas: o registro é **bloqueado** quando o evento não habilita voluntariado
(a caixa fica esmaecida e explica o motivo); **horas são opcionais** e podem ser
completadas depois (aparece "a informar" na lista); a mesma pessoa não é registrada duas
vezes no mesmo evento.

**Validação das horas.** Como a presença nas atividades, as horas do voluntariado
precisam do aval do professor antes de contar no extrato:

- o registro nasce **pendente** ("horas a validar"); alterar o valor das horas exige
  nova validação;
- **Gerenciar → Voluntários do evento** lista os voluntários daquele evento com função,
  horas e situação, e traz **Validar horas** por pessoa e **Validar todas as horas**;
- **AC e voluntariado → aba Voluntários** repete a validação no escopo geral;
- ao validar, o aluno recebe a notificação **Horas de voluntariado validadas**, que
  abre direto o extrato em `#/minhas/ac`;
- o aluno voluntário vê o card **Você é voluntário** no evento e na atividade, abaixo da
  inscrição, com função, horas, situação e o atalho para as atividades complementares.

**Voluntário que valida presença.** A equipe pode passar a validação de presença para um
voluntário do evento, e retirar quando quiser:

- nas listas de voluntários (**Gerenciar → Voluntários do evento** e **AC e voluntariado →
  aba Voluntários**), cada aluno voluntário tem o botão **Liberar validação de presença**,
  que vira **Retirar validação de presença** depois de ligado;
- só **professor ou organizador** liga e desliga, e só para **aluno** que já é voluntário
  **daquele evento** (professor e organizador validam pelo próprio perfil);
- o voluntário liberado ganha o menu **Voluntariado → Validar presenças** e abre a tela de
  presenças apenas com as atividades do evento em que foi liberado: registra check-in,
  cadastra participante sem inscrição e valida presenças pendentes;
- ele **não** registra fora do horário (a exceção continua só com o professor) e não ganha
  nenhuma outra tela da equipe;
- o aluno é avisado quando a liberação é ligada e quando é retirada; remover o voluntário
  do evento também retira a liberação.

A liberação fica no Supabase (`voluntario_presenca`, uma linha por evento e voluntário) e é
o banco que confere a permissão em cada presença. Antes de usar, rode
`supabase/migrations/20261207_voluntario_valida_presenca.sql` no **SQL Editor**; sem ela o
botão avisa que a tabela não existe e nada muda. Testes:
`node testes/_ambiente-node.js testes/voluntario-presenca.js` (regras, permissões e telas) e
`node testes/_ambiente-node.js testes/voluntarios-remoto.js` (gravação no Supabase).

> **Mudança de comportamento:** conforme o documento, o botão "Inscrever aluno" da página
> de inscrições virou "Inscrever voluntário". Com isso não há mais inscrição manual de
> aluno por essa tela — o aluno se inscreve pelo catálogo. Se precisar do lançamento
> manual de volta, é fácil reativar.

## Testes

Rodam com o JavaScriptCore que já vem no macOS, a partir da raiz do projeto:

```
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
$JSC testes/auditoria.js    # percorre os critérios de aceitação de US01 a US27
$JSC testes/regras.js       # regras de negócio (RN01–RN17)
$JSC testes/telas.js        # renderiza todas as telas nos 3 perfis, em 4 momentos
$JSC testes/permissoes.js   # rotas, permissões e botões restritos por perfil
```

Sem o `jsc`, o Node roda tudo de uma vez: `node testes/executar.js`. Uma suíte isolada:
`node testes/_ambiente-node.js testes/ead.js`. Os relatórios de eventos têm suíte própria:
`node testes/_ambiente-node.js testes/relatorios.js` (filtros, totais, coerência entre relatórios,
conferência de dados, CSV, telas e somente-leitura).

Resultado atual: **132 critérios de aceitação**, **113 regras de negócio**,
**365 renderizações**, **48 checagens de permissão** e **93 verificações da participação
EaD** (`testes/ead.js`: transmissão, registro, validação, integração com certificados/AC/
indicadores, telas e permissões) — sem pendências.
O `testes/auditoria.js` é o mais útil para conferir cobertura: cada linha nomeia o
critério do documento que está sendo verificado (fluxo principal, situações alternativas,
erros e impedimentos, ausência de dados, regras de negócio e permissões).

## Limitações assumidas (por ser protótipo sem banco)

- **Sem servidor e sem persistência compartilhada.** Os dados existem apenas no navegador
  de quem abre; outro computador vê a base semeada, não as alterações.
- **QR Code é representação visual**, não um código decodificável por leitores reais.
  A validação acontece pelo código alfanumérico exibido abaixo da imagem — que é único
  por inscrição e não reutilizável, exatamente como a regra prevê.
- **NFC/MIFARE é simulado**: o botão *Aproximar carteirinha* faz o papel do leitor da sala.
  Em aparelhos com Web NFC (Chrome no Android), a tela oferece a leitura real do chip;
  no desktop essa opção não aparece.
- **Os avisos ficam dentro do sistema**, não vão por e-mail nem push — notificações
  externas são tratadas como extensão no documento de escopo.
- **O relógio é simulável** para permitir a demonstração; num sistema real seria só o
  relógio do servidor.
- **Os números de sala são fictícios.** Os prédios e edifícios são os reais do campus,
  mas "Sala 305", "Sala 208" e "Laboratório 12" foram inventados para o protótipo.
- **Certificado em PDF** é gerado no navegador com jsPDF (botão *Baixar PDF*);
  a opção *Imprimir* continua disponível como alternativa.
- **Emissão automática** acontece na abertura do sistema para atividades encerradas;
  o botão *Reprocessar/Emitir* da tela de Certificados cobre exceções.
- **Palestrantes** citados no campo *Convidados* da atividade também recebem certificado.
- **Sem autenticação real** — a escolha do perfil representa o login institucional.
- **Sem notificações** por e-mail/push (fora do escopo obrigatório).
- Fotos anexadas grandes podem estourar a cota do `localStorage`; nesse caso a evidência
  é registrada sem a miniatura.
