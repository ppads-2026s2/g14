# Checklist para publicação do PPADS G14

## Pré-requisitos

- Confirmar com a equipe o host e a origem da publicação. A branch padrão é main. A URL padrão de Pages retornou 404 e nenhum ambiente ou workflow foi identificado.
- Confirmar com a equipe a titularidade do projeto Supabase. Rodar a auditoria de catálogo de leitura para confirmar RLS, grants, colunas e assinaturas. A consulta HTTP já mostrou linhas visíveis em usuario e inscricao para visitantes. A leitura anônima de presenca foi negada.
- Homologar o SQL de contenção, as políticas por perfil e as RPCs em um projeto de teste. A contenção é uma etapa. Conferir grants herdados e políticas permissivas existentes; a visibilidade do catálogo público deve ser explícita.
- Restringir usuario à própria identidade e a consultas administrativas com dados mínimos. Restringir inscricao ao participante e à equipe autorizada. Conferir SELECT, INSERT, UPDATE e DELETE nas tabelas administrativas para professor, organizador da atividade e aluno.
- Conferir e versionar as cinco RPCs de presença com os parâmetros de js/infra/presencas-remoto.js. Restringir EXECUTE e verificar identidade e vínculo com a atividade dentro das funções que escrevem.
- Conferir overloads de inscrição antes de adotar o SQL v3. Ele adiciona p_ator às cinco funções. Revisar a assinatura aceita pelo frontend, revogar as antigas abertas e confirmar o retorno inteiro da reconfirmação. Adotar uma versão inédita de migration após comparar com o histórico real.

## Casos de aceitação

| Cenário | Resultado esperado |
|---|---|
| Visitante abre o site | O login abre sem carregar usuarios e inscrições. Nenhum segredo em assets ou no console. |
| Aluno, organizador e professor entram | Cada conta vê e opera apenas o permitido. Logout e recarregamento reconciliam a sessão. |
| Inscrição, fila, cancelamento e reconfirmação | Em dados de teste, as RPCs resolvem as assinaturas esperadas e respeitam identidade e escopo. |
| QR/NFC e presença | Testar inscrito via QR e carteirinha, avulso pelo operador, duplicidade, recusa fora da janela e validação autorizada. |
| CRUD administrativo | Criar, editar e excluir registros descartáveis em staging. Zero linhas ou permissão negada deixam a gravação pendente. |
| Site publicado | Conferir HTTPS e assets, repetir login/logout e trilhas de leitura com contas de teste. Escritas somente em ambiente e registros autorizados. |

## PR proposto

**Título** Integrar Supabase Auth, presença e persistência administrativa do PPADS G14

**Base proposta** main, sujeita à confirmação da equipe. **Head local** prep/g14-publicacao.

Inclui integração de login, inscrições e presença, confirmação de persistência administrativa, testes locais e preparação de auditoria. Coordenar index.html e testes/executar.js com participação EaD. Manter o PR em rascunho até confirmar a origem de publicação e homologar permissões e fluxos com contas de teste.
