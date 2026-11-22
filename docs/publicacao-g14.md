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
