# PR para main — Integração do PPADS G14

Branch local: prep/g14-publicacao. Candidato com Supabase Auth, CRUD administrativo, inscrições, presença, QR/NFC, certificados e EaD. Importações verificadas e dez suítes locais, incluindo as nove anteriores e EaD.

## Bloqueios antes de tornar o site público

- O repositório informa has_pages=false, sem homepage, workflow ou deploy publicado identificado. Um responsável deve abrir Settings → Pages e conferir Source, branch e pasta, ou o último workflow de Pages, além de Custom domain e URL. Confirmar em Deployments/Environments o último SHA publicado. Caso a organização use hospedagem externa, o proprietário desse projeto deve confirmar repositório, branch de produção, diretório e domínio no painel do provedor.
- No Supabase real, executar primeiro os SQLs de auditoria, apenas leitura. Revisar políticas SELECT/ALL e grants por papel. A migration de contenção preserva o acesso efetivo SELECT de authenticated e aborta se anon mantiver SELECT herdado ou se os grants autenticados mudarem. O recorte de linhas por perfil permanece dependente da verificação das políticas existentes.
- Executar exportar_rpcs_presenca.sql por leitura de catálogo. Comparar cada argumento nomeado e tipo com js/infra/presencas-remoto.js, conferir retorno compatível com ok/msg, EXECUTE e validação do autor e vínculo, e versionar as definições verificadas. As cinco implementações reais ainda dependem da exportação. Conferir também as assinaturas antigas e pendentes de inscrição, sem instalar o SQL v3 por suposição.

## Contratos de presença esperados pelo cliente

| RPC | Chaves enviadas pelo frontend |
|---|---|
| registrar_presenca_inscrito | p_atividade, p_identificador, p_metodo, p_ignorar_janela |
| registrar_presenca_avulso | p_atividade, p_nome, p_email, p_ra, p_ignorar_janela |
| validar_presenca_remota | p_presenca |
| validar_todas_presencas_remotas | p_atividade |
| remover_presenca_remota | p_presenca |

O cliente envia UUIDs para atividade/presença, booleano para ignorar a janela e usa ok e msg no retorno. Conferir defaults, tipos, overloads e ACLs antes de versionar as definições exportadas.

## Verificação e reversão do SQL

1. Executar verificar_leitura_sensivel.sql antes da migration. Guardar a saída sql_reversao privadamente, com tabela, coluna, papel e grantor, e registrar os privilégios e políticas anteriores.
2. Aplicar 20261122195000_bloquear_leitura_anon_sensivel.sql primeiro no ambiente de homologação. Uma exceção aborta a transação inteira. Após aprovação, aplicar no projeto de destino e reler a auditoria: anon sem SELECT de tabela ou coluna nas duas tabelas; authenticated com os mesmos grants e leitura RLS verificada por perfil.
3. Se for necessário reverter, executar os comandos sql_reversao capturados antes, entre BEGIN e COMMIT, com um operador que possa assumir os grantors originais. Conferir a comparação com o catálogo anterior. A reversão pode restaurar a exposição anterior; manter o site privado enquanto ela estiver ativa.

## Aceitação antes da publicação

- Sem alterar registros: conferir o catálogo, o bloqueio anônimo com consulta de zero linhas, a tela de login e os JavaScripts servidos. Com sessões de teste já autenticadas, usar somente SELECT para verificar acesso próprio e restrições entre aluno, professor e organizador. Verificar assinatura das RPCs pelo catálogo, sem invocá-las.
- Em homologação com registros descartáveis e autorização: validar inscrição e cancelamento, QR/NFC, presença avulsa, validação e CRUD. Testar EaD, certificados, restauração e encerramento de sessão. Em produção, reservar escrituras para um ensaio explicitamente autorizado.
- Abrir PR de revisão para main somente após autorização de push e criação do PR. Confirmar permissões de banco e origem da publicação antes do merge. Se o merge disparar deploy automático, autorizar ambos juntos.

## Homologação de presença avulsa na Vercel

O catálogo informado pela equipe confirma a assinatura da RPC e os IDs nulos para avulsos. Em homologação, comparar o corpo instalado com o exportador de auditoria, confirmar dependências e grants e aplicar a migration de autorização como proprietário da RPC. A função pública exige vínculo em evento_organizador para organizadores. Somente professores podem ignorar a janela no check-in avulso. A migration preserva a implementação existente em schema privado e mantém a interface da RPC.

Antes de aplicar, guardar a definição, proprietário e ACL originais com o exportador. Para reverter, em uma transação, remover a nova função pública, mover a função original de ppads_presenca_interna para public, restaurar a ACL capturada e remover o schema vazio. A reversão restaura a regra anterior de autorização.

1. Usar um preview da Vercel do commit candidato ligado ao Supabase de homologação. Conferir que index.html carrega presencas-remoto.js antes de checkin.js. Abrir /#/admin/checkin com um professor ou organizador vinculado e selecionar uma atividade de teste em janela válida.
2. Registrar uma pessoa fictícia sem inscrição, com nome e RA ou e-mail de teste. Confirmar sucesso da RPC e uma única linha com selo SEM INSCRIÇÃO. Recarregar o navegador, preservar a sessão e confirmar que a linha permanece na atividade, no CSV de presença e na seção Presenças sem inscrição do relatório nominal com perfil autorizado.
3. Repetir com organizador de outro evento, com aluno e com organizador vinculado solicitando exceção de horário. Esperar recusa sem novo registro e sem mensagem de sucesso. Fora da janela, verificar a recusa sem exceção e o sucesso da exceção para professor, sempre com dados descartáveis distintos.

### Ordem da proteção de presença

1. Capturar o catálogo no SQL Editor com supabase/auditoria/exportar_rpcs_presenca.sql e supabase/auditoria/verificar_leitura_sensivel.sql. Guardar privadamente definições, proprietário, ACL, políticas e os comandos de reversão. Verificar também chamadas internas no corpo das funções, pois nem toda referência textual aparece em pg_depend.
2. Conferir o histórico de migrations no projeto. Aplicar apenas após aprovação e na ordem: 20261122195000 (contenção anônima), 20261122201000 (avulsos), 20261123001500 (leitura por evento), 20261123004500 (quatro RPCs), 20261123013000 (dados administrativos) e 20261123020000 (versionamento do trigger de cadastro Auth). A última migration substitui as políticas permissivas de `usuario`, `inscricao`, `evento_organizador`, `evento` e `atividade`; por isso deve vir depois de toda a cadeia de presença. A contenção inicial aborta se alterar privilégios efetivos de leitura do papel authenticated. O candidato exige uma sessão válida antes de carregar dados protegidos.
3. Reexecutar as auditorias. Confirmar anon sem leitura em usuario e inscricao, authenticated com leitura esperada por RLS, RPCs públicas sem EXECUTE para anon e implementações privadas sem EXECUTE para authenticated. Com contas e registros de teste autorizados, validar login, inscrições, QR, NFC físico, entrada manual, avulsos, duplicidade, persistência após recarregar e relatório. Usar dois organizadores de eventos diferentes para verificar as recusas de registro, validação individual e em lote, remoção e leitura. Confirmar que o aluno só registra e vê a própria presença, e que apenas professor consegue ignorar a janela.

Para reverter 20261123004500, em uma transação e como proprietário, remover apenas os quatro wrappers públicos com as assinaturas da migration e mover as quatro implementações internas de volta para public usando ALTER FUNCTION ... SET SCHEMA public. Reaplicar as ACLs capturadas e reexecutar a auditoria. Usar DROP com RESTRICT, conferindo dependências antes de prosseguir. Para reverter também as migrations anteriores, seguir a ordem inversa: restaurar a definição do wrapper avulso e a política capturadas antes de 20261123001500, remover o auxiliar sem CASCADE e seguir a reversão de 20261122201000. A reversão da contenção usa os grants capturados por verificar_leitura_sensivel.sql. Revisar o acesso restaurado antes de disponibilizar o site.

## Proteção dos dados administrativos

Antes de `20261123013000_restringir_dados_administrativos.sql`, salvar em arquivo privado o resultado da auditoria consolidada com proprietários, `relrowsecurity`, grants de tabela e coluna e `pg_get_expr` de todas as políticas das cinco tabelas. Salvar também as definições dos triggers existentes em `evento` e `atividade`. A migration deve ser executada pelo proprietário das tabelas e funções; ela não altera registros.

A política final é: eventos e atividades continuam legíveis por `anon`; `usuario`, `inscricao` e `evento_organizador` exigem autenticação e são filtrados por identidade/evento. Alunos leem apenas o próprio usuário e as próprias inscrições. Organizadores leem participantes, inscrições, códigos de check-in e vínculos somente dos próprios eventos, editam apenas esses eventos e atividades e não alteram equipe, responsável ou identidades. Professores mantêm leitura e administração globais. Escrita direta em `usuario` e `inscricao` fica bloqueada para o navegador; cadastro continua em Supabase Auth e inscrições continuam pelas RPCs existentes.

Após aplicar em homologação, repetir a auditoria e confirmar:

1. `anon` possui somente `SELECT` em `evento` e `atividade`, sem privilégios em `usuario`, `inscricao` ou `evento_organizador` e sem DML administrativo.
2. Não existe política `ALL`, `USING (true)` ou `WITH CHECK (true)` de escrita nas cinco tabelas. As únicas expressões verdadeiras são as duas políticas públicas de `SELECT`.
3. Aluno não lê outro usuário nem outro `codigo_checkin`; organizadores de eventos diferentes não cruzam usuários, inscrições, vínculos, alterações ou exclusões; professor mantém o escopo global.
4. Login, restauração de sessão, cadastro Auth, inscrição/cancelamento por RPC, CRUD autorizado, QR, NFC, RA, avulso, validação, remoção, CSV e relatório passam com contas fictícias.

Para reversão, manter o site privado e executar em uma transação, na ordem inversa: remover os triggers `ppadst_proteger_atividade` e `ppadst_proteger_evento`; remover somente as políticas `ppads_*` criadas pela migration; recriar as políticas anteriores exatamente com os comandos capturados; restaurar os grants de tabela e coluna por grantor; remover explicitamente as oito funções (seis auxiliares de autorização e duas funções de trigger) e o schema `ppads_seguranca_interna`, sempre com `RESTRICT`. Repetir a auditoria antes de `COMMIT`. Não usar `CASCADE`. A reversão restaura permissões potencialmente vulneráveis e, portanto, não autoriza republicação.

O teste local de regressão das políticas é `testes/seguranca-dados-rls.sql`. Ele contém trava pelo nome do banco e deve rodar somente num PostgreSQL descartável vazio chamado `g14_seguranca_dados_fixture`.


## Cadastro via Supabase Auth (migração 20261123020000)

O catálogo real confirmou `auth.users` com trigger `ppads_novo_aluno` (AFTER INSERT),
ligado a `public.ppads_criar_perfil_aluno()` (proprietário postgres, SECURITY DEFINER).
A migration 20261123020000 versiona o comportamento já instalado sem associação
por e-mail a perfis antigos, preserva a definição do trigger existente e aborta
caso sua configuração ou proprietário sejam incompatíveis. Teste isolado:
`testes/cadastro-auth.sql` no banco descartável `g14_cadastro_auth_fixture`.

Os 48 perfis legados sem `auth_user_id` devem ser tratados por um procedimento
administrativo de verificação de identidade, nunca por vinculação automática
baseada apenas no e-mail. Para reversão da migration de cadastro, restaurar
privadamente a definição, privilégios e estado do trigger capturados antes
da aplicação; **não** apagar `auth.users` nem perfis existentes.

**Pendências anteriores à homologação:** realizar backup do schema e comparar
as seis migrations com a versão real; confirmar a integração do cadastro Auth,
a sincronização de equipe/usuários e os contratos das RPCs de inscrição; rodar
as suítes JS e os testes SQL descartáveis após importar esta correção.
Não aplicar em produção ou publicar antes da homologação autorizada.
