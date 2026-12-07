# Relatório de testes — Sistema de Gestão de Eventos e Auditórios (G14)

**Data da execução:** 26/11/2026
**Versão testada:** branch `fix/quebras-pos-merge` = `main` (`4c1fece`) + correções das quebras de merge (ainda sem commit)
**Comparação:** a `main` original (`4c1fece`) foi rodada na camada 1 para registrar o "antes"

## Resultado em uma tela

| Camada | O que exercita | Resultado |
|---|---|---|
| 1. Suítes automatizadas | Regras de negócio, telas, permissões, critérios de aceite | **12 de 12 suítes passam** na branch corrigida · na `main` original, **8 de 12 falham** |
| 2. Banco | Migrations do repo num Postgres local + funções de inscrição | 47 de 47 verificações passam · **3 migrations não aplicam do zero** |
| 3. Navegador | Front real dirigido por cliques, gravando no Postgres local | 98 casos: **76 passaram, 19 falharam, 3 observações** |

Nenhum teste tocou o Supabase do grupo: o banco usado é um Postgres em memória montado com as
migrations do repositório. O que isso deixa de fora está em [O que não foi testado](#o-que-não-foi-testado).

## Reteste depois das correções

No mesmo dia, as quebras graves 1, 4 e 5 abaixo foram corrigidas e as camadas 1 e 3 rodaram de novo.
Resultado em [4-reteste-apos-correcoes/](4-reteste-apos-correcoes/): **12 de 12 suítes** e
**79 passaram, 16 falharam, 3 observações** no navegador (antes: 76 / 19 / 3).

| Quebra | Correção | Caso que passou a passar |
|---|---|---|
| 1. Aluno se passa por professor | Nova migration `20261126_inscricoes_ator_da_sessao.sql`: o `p_ator` precisa ser o usuário da sessão (`auth.uid()`). Assinaturas, regras por perfil e mensagens não mudam. **Precisa ser aplicada no Supabase do grupo.** | B09 |
| 4. Link `javascript:` | O formulário recusa esquemas que executam código; a tela só transforma em link clicável o que começa com `http(s)://`. Nome de plataforma ("Teams") continua aceito. | A12 |
| 5. Promoção da fila só na tela | Depois de gravar a atividade, a promoção feita pelo aumento de vagas é enviada ao banco. | R03 |

### Segundo reteste: validações, mensagens e usabilidade

Em seguida foram corrigidas as falhas de código restantes. Resultado em
[5-reteste-validacoes-e-usabilidade/](5-reteste-validacoes-e-usabilidade/): **12 de 12 suítes**
(a de regras ganhou 15 verificações) e **92 passaram, 2 falharam, 4 observações** no navegador.

| Achado | Correção | Casos |
|---|---|---|
| Vagas 0, negativas ou com decimal | O formulário recusa antes de enviar ao banco | A05, A06, A07 |
| Carga horária 0 ou negativa | Recusada. Em branco continua valendo o padrão de 1 h (observação A10) | A08, A09 |
| RA repetido com mensagem técnica | Mensagem em português dizendo para conferir RA e e-mail | C10 |
| Telas não cabiam no celular | Abaixo de 820 px o menu vira gaveta (botão ☰) e o conteúdo usa a largura toda | U04 |
| Clicar fora descartava o formulário | Só fecha ao clicar fora se nada foi digitado; ×, Cancelar e Esc continuam fechando | U10 |
| Erro sumia em ~4 s | Erro e alerta ficam de 8 a 14 s conforme o tamanho, têm botão de fechar e a pilha é limitada a 3 | U11 |
| Campos sem rótulo, "⋯" sem nome, cartões fora do Tab | Rótulos ligados aos campos em todas as telas, nome nos botões e cartões acionáveis pelo teclado | U05–U08 |

**Continuam falhando (dependem do banco, não do código):** B12 e B13 — o banco aceita vagas inválidas e
duas atividades na mesma sala e horário quando a inserção é feita direto na API.

As seções abaixo descrevem o estado **antes** das correções.

## Quebras encontradas

Em ordem de gravidade. O código entre parênteses é o caso em [3-navegador/casos.md](3-navegador/casos.md).

### Graves

**1. Um aluno logado consegue se passar por professor nas inscrições (B09).**
A função `inscrever` do banco recebe quem está operando num parâmetro (`p_ator`) e confia nele.
Logada como aluna, a chamada com o `p_ator` da professora inscreveu outra pessoa e o banco respondeu
"Inscrição confirmada!". O ator deveria vir da sessão (`auth.uid()`), não de um parâmetro.
As outras funções de inscrição (`cancelar_inscricao`, `promover_inscricao`, `reconfirmar_inscricao`,
`marcar_reconfirmacao`) usam o mesmo mecanismo na migration `20261026`; só `inscrever` foi exercitada.

**2. A `main` atual recusa toda inscrição se a migration `20261026` estiver aplicada (B10).**
O front da `main` chama `inscrever` sem `p_ator`; o banco responde "Seu perfil não permite operar
inscrições." É efeito do merge de 23/11 que descartou metade da feature. Corrigido na branch testada:
os 12 casos de inscrição pela tela passam (I01–I12).

**3. A `main` atual não passa nos próprios testes.**
8 das 12 suítes falham: arquivo `leitor-chackin.js` com nome errado, `index.html` com 27 scripts em
dobro e testes de inscrição sem o código correspondente. Registro em
[resumo-main-original.log](1-suites-automatizadas/resumo-main-original.log); depois das correções,
[resumo-branch-corrigida.log](1-suites-automatizadas/resumo-branch-corrigida.log).

**4. Link de atividade aceita `javascript:` (A12).**
O formulário gravou `javascript:alert(1)` como link de acesso de uma atividade digital
([captura](3-navegador/capturas/24-atividade-A12.png)). A página da atividade mostra esse valor como
link clicável para os inscritos. Só professor ou organizador consegue cadastrar, mas quem clicar executa o script.

**5. Aumentar as vagas promove a fila só na tela (R03).**
Ao subir as vagas de 2 para 3, o sistema avisou "1 pessoa(s) promovida(s) da fila de espera", mas no
banco a pessoa continuou em `espera`. Depois de recarregar a página ela volta para a fila.

### Dados errados que o sistema aceita

| Caso | O que foi digitado | O que aconteceu |
|---|---|---|
| A05 | Vagas = 0 | Gravou; "Atividade salva." |
| A06 | Vagas = -5 | Gravou ([captura](3-navegador/capturas/21-atividade-A06.png)) |
| A08 | Carga horária = 0 | Gravou |
| A09 | Carga horária = -3 | Gravou ([captura](3-navegador/capturas/23-atividade-A09.png)) |
| A10 | Carga horária vazia | Gravou |
| A07 | Vagas = 2,5 | A tela disse "Sem conflitos"; o banco recusou e o usuário viu um erro técnico em inglês: `invalid input syntax for type integer: "2.5"` ([captura](3-navegador/capturas/22-atividade-A07.png)) |

Em todos, o painel do formulário mostrava "✓ Sem conflitos: o local está livre e comporta o público informado."

**O banco também não barra (B12, B13).** Inserindo direto na API como professora, o banco aceitou
vagas -5, 5000 vagas numa sala de 60 lugares e duas atividades na mesma sala e horário. Essas regras
existem só no JavaScript da tela.

### Banco não se reconstrói a partir do repositório

- **Presenças não estão versionadas.** Nenhum arquivo cria a tabela `presenca` nem as funções de
  check-in. Por isso três migrations falham do zero: `20261122201000`, `20261123001500` e
  `20261123004500` ([montagem-do-banco.log](2-banco/montagem-do-banco.log)).
- **Faltam colunas.** `legacy_id` (em cinco tabelas), `auth_user_id` e mais 16 colunas de `evento` e
  `atividade` são usadas pelo app e pelos seeds, mas nenhuma migration nem o `tabelas-supabase.md` as cria.
  A lista está em `complementos` dentro de [resultados.json](3-navegador/resultados.json).
- **Ordem dos nomes.** `20261122_politicas_escrita.sql` (libera escrita para todos) ordena **depois**
  de `20261122195000` e `20261122201000`, porque `_` vem depois dos dígitos. Quem aplicar em ordem de
  nome roda as políticas abertas depois de parte das restritivas.

### Mensagens e cadastro

- **RA já cadastrado (C10):** a conta não é criada, mas a mensagem é "Database error saving new user",
  sem dizer que o problema é o RA ([captura](3-navegador/capturas/13-cadastro-ra-repetido.png)).
- **E-mail de fora da universidade (C07):** `fulano@gmail.com` foi aceito e virou aluno. Registrado como
  observação: depende de a regra exigir e-mail institucional.

### Usabilidade

| Caso | Achado |
|---|---|
| U04 | **Não funciona em celular.** A 375 px, 9 das 10 telas têm rolagem horizontal (de +163 a +583 px); o menu lateral ocupa dois terços da tela ([exemplo](3-navegador/capturas/45-celular-catalogo.png)). Só o login se ajusta. |
| U10 | Clicar fora de um formulário preenchido fecha e descarta tudo, sem perguntar. |
| U11 | Mensagens de erro somem sozinhas em ~4,2 s, sem botão de fechar nem histórico. |
| U05 | 31 de 41 campos não têm rótulo ligado ao campo (leitor de tela não anuncia o nome). |
| U06 | 9 campos sem rótulo nenhum, nem visual: filtros de locais, painel, relatórios e catálogo. |
| U07 | Botões "⋯" das atividades sem nome acessível (15 na tela de eventos). |
| U08 | Cartões do catálogo são clicáveis, mas não alcançáveis pela tecla Tab. |
| U01 | 1 erro de console no roteiro inteiro: o da gravação recusada do caso A07. |

Os critérios de U05 a U11 são referências de boa prática aplicadas por mim, não requisitos do documento de escopo.

## O que passou

- **Login (13/13):** campos vazios, senha errada e e-mail inexistente dão a mesma mensagem genérica;
  texto malicioso no e-mail não quebra nada; sessão sobrevive ao F5; aluna não entra na área
  administrativa pela barra de endereço; conta sem perfil cai em acesso restrito.
- **Cadastro (10/12):** nome curto, RA inválido, senha curta, senhas diferentes e e-mail sem @ são
  recusados; cadastro válido cria o aluno no banco e a conta nova consegue entrar; nome com HTML é
  exibido como texto.
- **Evento (10/10):** sem título, sem datas e com datas invertidas é recusado na criação e na edição;
  criar e editar gravam no banco e sobrevivem ao F5; título com HTML não executa.
- **Atividade (9/16):** sem título, datas invertidas ou iguais, vagas acima da capacidade, digital sem
  link e conflito de sala são recusados, dizendo qual atividade ocupa a sala.
- **Inscrição (12/12):** confirma, barra duplicidade, barra conflito de horário citando a outra
  atividade, fila com posição, cancelamento promove a fila no banco, reinscrição, atividade encerrada
  sem botão.
- **Edição com inscritos (3/4):** reduzir vagas abaixo dos confirmados é recusado; remarcar deixa todos
  com reconfirmação pendente no banco; cancelar pede motivo e grava.
- **Locais (6/6):** sem nome, nome repetido (ignorando caixa e acento), sem capacidade, capacidade 0 e
  negativa são recusados.
- **Acesso direto ao banco (10/13):** visitante não lê usuários nem inscrições; aluna só vê as próprias
  inscrições e 1 dos 50 usuários; aluna não altera evento, não apaga atividade, não insere inscrição
  direto na tabela; organizadora não cria evento; o banco recusa término antes do início.

## O que não foi testado

- **O Supabase real do grupo.** Rede, políticas RLS como estão lá hoje, confirmação de e-mail e Storage
  não foram exercitados. Para isso é preciso uma conta de teste e autorização para gravar dados de teste.
- **Check-in e presença contra o banco.** A tabela e as funções não estão no repo. Presença e EaD estão
  cobertas só na camada 1 (regras em memória).
- **Envio de materiais, certificado em PDF e leitura de QR pela câmera.**
- **Duas pessoas disputando a última vaga ao mesmo tempo.** O Postgres em memória tem uma conexão só.
- **Outros navegadores.** Só Edge (Chromium), em 1366×900 e 375×812.

## Como foi feito e como repetir

O front roda sem nenhuma alteração de código. No navegador de teste, o arquivo
`js/infra/supabase-client.js` é trocado por um dublê que repassa cada chamada (`from`, `rpc`, `auth`)
para um Postgres em memória. Esse Postgres é montado com `tabelas-supabase.md`, as migrations de
`supabase/migrations` e os seeds, e cada chamada roda com o papel e o `auth.uid()` de quem está logado.
Todas as contas de teste usam a senha `Senha@123`.

```
# dependências (ficam fora do repo)
mkdir deps && cd deps && npm init -y && npm i @electric-sql/pglite puppeteer-core && cd ..

# camada 1
node testes/executar.js

# camada 2
E2E_DEPS=deps node testes/e2e/banco.mjs --mostrar

# camada 3 (precisa do Edge ou Chrome instalado)
E2E_DEPS=deps node testes/e2e/navegador.mjs docs/evidencias-testes/<data>/3-navegador
```

## Arquivos desta pasta

| Arquivo | Conteúdo |
|---|---|
| [1-suites-automatizadas/](1-suites-automatizadas/) | Resumo da branch corrigida, resumo da `main` original e a saída completa de cada suíte |
| [2-banco/montagem-do-banco.log](2-banco/montagem-do-banco.log) | Cada tabela, migration e seed aplicados, com o erro das que falharam |
| [2-banco/funcoes-de-inscricao.log](2-banco/funcoes-de-inscricao.log) | 47 verificações das funções de inscrição no Postgres |
| [3-navegador/casos.md](3-navegador/casos.md) | Os 98 casos: o que foi feito, esperado, obtido e captura |
| [3-navegador/resultados.json](3-navegador/resultados.json) | Os mesmos resultados em formato de dados, mais a auditoria de usabilidade por tela |
| [3-navegador/capturas/](3-navegador/capturas/) | 47 capturas de tela |
| [3-navegador/chamadas-banco.json](3-navegador/chamadas-banco.json) | Tudo o que o front pediu ao banco e o que o banco respondeu |
| [3-navegador/console.log](3-navegador/console.log) | Erros de console do navegador durante o roteiro |
