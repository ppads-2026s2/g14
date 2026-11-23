# Arquitetura do Sistema

> Plataforma de gestão de eventos acadêmicos, atividades complementares e controle de presença.

## 1. Visão geral

Este documento descreve a arquitetura de software da plataforma. O sistema utiliza o ecossistema JavaScript de ponta a ponta — no front-end e na lógica de serviços e testes executada em Node.js — e integra-se ao Supabase como plataforma de *Backend as a Service* (BaaS), com PostgreSQL.

## 2. Pilha tecnológica

### Linguagem principal

- **JavaScript (ES6+)** em todas as camadas da aplicação: front-end e scripts de execução e testes no back-end.

### Camada de apresentação

- **Vanilla JS modular**, com orquestração reativa de estado (`estado.js`) e roteamento via hash (`roteador.js`).
- **CSS moderno e desacoplado**, centralizado em `styles.css`.
- **Views declarativas e componentes modulares** para cada perfil de acesso.

### Banco de dados e BaaS

- **Supabase:** persistência, controle de acesso e autenticação.
- **PostgreSQL:** banco relacional que garante integridade referencial por meio de *constraints*, *triggers* e tipos estruturados.

### Ambiente de testes e execução

- **Node.js:** execução automatizada de suítes de testes de regras de negócio, segurança, permissões e validação estrutural da arquitetura.

## 3. Topologia e fluxo de dados

```mermaid
flowchart TB
    subgraph browser[Cliente / Navegador]
        views[Views: Admin / Participante] --> ui[Componentes de UI]
        ui --> domain[Módulos de domínio / regras]
        domain --> core[Core: estado / roteador]
        core --> infra[Infra: Supabase Client / sincronização]
    end

    infra -->|Chamadas REST / Auth via PostgREST| gateway[Supabase Cloud: Auth & API Gateway]
    gateway --> postgres[PostgreSQL Engine<br/>Tabelas, integridade relacional, RLS e triggers]
```

## 4. Estrutura do código

O código-fonte segue uma separação de responsabilidades (*Separation of Concerns*). Essa organização permite testar módulos isoladamente e reduz a dependência entre a interface e as regras de negócio.

```text
g14/
├── css/
│   └── styles.css                    # Folhas de estilo da aplicação
├── docs/                             # Documentação funcional e arquitetural
│   ├── arquitetura.md                # Este documento
│   ├── casos-de-uso.md
│   ├── modelo-dominio.md
│   ├── user_stories.md
│   └── visao.md
├── js/
│   ├── app/                          # Orquestração do ciclo de vida da aplicação
│   │   ├── app.js                    # Ponto de entrada do SPA
│   │   ├── layout.js                 # Gerenciador de layouts e menus
│   │   ├── permissoes.js             # Controle de níveis de acesso (RBAC)
│   │   ├── roteador.js               # Mapeamento de rotas e navegação
│   │   ├── sessao.js                 # Gestão do usuário autenticado
│   │   └── vigia-presenca.js         # Monitoramento assíncrono de presença
│   ├── core/                         # Mecanismos fundamentais e utilitários
│   │   ├── estado.js                 # Store reativo de dados em memória
│   │   ├── formato.js                # Formatadores de data, hora e texto
│   │   ├── namespace.js              # Isolamento de escopo global
│   │   ├── relogio.js                # Provedor temporal sincronizado
│   │   └── util.js                   # Helpers e funções puras
│   ├── data/
│   │   └── seed.js                   # Dados iniciais para testes e desenvolvimento
│   ├── dominio/                      # Regras de negócio sem acoplamento à UI
│   │   ├── ac.js                     # Regras de Atividades Complementares
│   │   ├── agenda.js                 # Regras de agendamento de eventos
│   │   ├── autenticacao.js           # Lógica de login e permissões
│   │   ├── avisos.js                 # Notificações e alertas
│   │   ├── certificados.js           # Emissão e critérios de certificação
│   │   ├── eventos.js                # Ciclo de vida de eventos e oficinas
│   │   ├── evidencias.js             # Submissão de comprovantes
│   │   ├── inscricoes.js             # Validação e reserva de vagas
│   │   ├── locais.js                 # Gestão de salas e capacidade
│   │   ├── presencas.js              # Registro e conferência de presença
│   │   └── voluntariado.js           # Gestão de funções de apoio
│   ├── infra/                        # Integrações externas e persistência
│   │   ├── supabase-client.js        # Conexão e consultas ao Supabase
│   │   └── sincronizacao.js          # Sincronização entre memória local e PostgreSQL
│   ├── ui/                           # Componentes reutilizáveis de interface
│   │   ├── ajudantes.js              # Manipuladores de DOM e templates
│   │   └── ui.js                     # Modais, feedbacks visuais e toasts
│   └── views/                        # Telas organizadas por domínio e perfil
│       ├── admin/                    # Painéis e formulários administrativos
│       │   └── ac.js, checkin.js, dashboard.js, eventos.js, ...
│       └── participante/             # Telas do aluno ou participante
│           └── catalogo.js, presenca.js, certificado.js, ...
└── testes/                           # Suítes executadas via Node.js
    ├── _ambiente-node.js             # Polyfills e setup do ambiente headless
    ├── arquitetura.js                # Validação estática de camadas e convenções
    ├── auditoria.js                  # Testes de rastreabilidade e logs
    ├── permissoes.js                 # Validação de segurança e RBAC
    ├── regras.js                     # Testes unitários das regras de domínio
    └── telas.js                      # Testes de integridade das views
```

## 5. Destaques arquiteturais

### 5.1. Desacoplamento entre domínio e apresentação

As funções de negócio em `js/dominio/` não acessam o DOM diretamente. Elas recebem estruturas de dados, executam validações e retornam resultados ou lançam erros tratáveis.

Esse isolamento permite executar a suíte `testes/regras.js` diretamente no Node.js, sem precisar abrir um navegador.

### 5.2. Persistência híbrida e resiliência

A arquitetura combina estado local com Supabase e PostgreSQL:

- `js/infra/supabase-client.js` encapsula as chamadas JavaScript à API do Supabase.
- `js/core/estado.js` mantém uma cópia reativa dos dados em memória no cliente, reduzindo requisições redundantes e oferecendo resposta imediata na interface.
- `js/infra/sincronizacao.js` coordena a comunicação bidirecional entre o estado do cliente e as tabelas relacionais do PostgreSQL.

### 5.3. Controle de acesso baseado em papéis (RBAC)

O sistema define papéis distintos, como **Administrador** e **Participante**:

- **Na interface:** o roteador (`roteador.js`) e as regras de renderização (`permissoes.js`) impedem que participantes acessem rotas ou módulos administrativos.
- **No banco de dados:** políticas de *Row Level Security* (RLS) no PostgreSQL controlam leitura e escrita. No protótipo, como não há Supabase Auth, as políticas liberam a chave publishable (`supabase/migrations/20261122_politicas_escrita.sql`); em produção seriam escritas com `auth.uid()` para restringir cada linha ao usuário autenticado.

### 5.4. Sincronização temporal controlada

Para validar períodos de inscrição, abertura de check-in e encerramento de eventos, o sistema utiliza um relógio unificado (`relogio.js`). Isso reduz divergências de fuso horário e o impacto de alterações no relógio local do dispositivo do participante.

### 5.5. Arquitetura testável (*Architecture as Code*)

O teste `testes/arquitetura.js` analisa os arquivos e verifica convenções e limites entre camadas. Por exemplo, impede que o domínio importe elementos da interface ou que as rotas violem o encapsulamento dos módulos.