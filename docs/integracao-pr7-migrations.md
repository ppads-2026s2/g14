# PR #7 — migrations de escrita e inscrições

| Arquivo | Efeito e dependências |
| --- | --- |
| 20261122_politicas_escrita.sql | Recria políticas permissivas de leitura e escrita em tabelas existentes, inclusive local e bloqueio_local. Inclui um DELETE de deduplicação em evento. Requer o esquema base e não redefine RPCs. |
| 20261122000001_proteger_rpcs_inscricao_auth.sql | Renomeia 20261122_proteger_rpcs_inscricao_auth.sql sem alterar seu conteúdo. Requer as assinaturas de inscrição e funções auxiliares pré-existentes e o vínculo usuario.auth_user_id. Revalida a identidade via auth.uid(), redefine auxiliares e as cinco RPCs de inscrição, restringe EXECUTE e valida sobrecargas e vínculos duplicados. |
| 20261123021000_bloquear_escritas_anon_locais.sql | Revoga concessões diretas de INSERT, UPDATE e DELETE para anon em local e bloqueio_local. Políticas restritivas para anon também impedem a escrita quando houver privilégios herdados, mantendo políticas de leitura e de authenticated. Exige RLS ativo e anon sem capacidade de ignorá-lo. |

Os identificadores ficaram únicos. Há prefixos de oito e de quatorze dígitos. Em 22/11, ordenar os nomes completos por bytes põe 20261122_politicas_escrita.sql depois dos nomes 20261122HHMMSS, porque o sublinhado vem depois dos dígitos. Ordenar as versões extraídas como texto põe 20261122 antes das extensões desse prefixo. A sequência de implantação deve ser validada no runner escolhido em homologação. A renumeração no Git não indica que algum script está pendente no banco. O Supabase alvo não tem supabase_migrations.schema_migrations e recebeu scripts manualmente. As políticas abertas observadas são compatíveis com o script permissivo, mas não comprovam que ele foi executado integralmente. Reexecutá-lo pode abrir permissões e remover eventos.

## Verificações antes de aplicar

- Inventariar em pg_policies as políticas SELECT, INSERT, UPDATE, DELETE e ALL das duas tabelas, incluindo condições, papéis e permissividade. Verificar RLS e proprietário em pg_class. Confirmar que authenticated não herda anon e identificar quaisquer privilégios de coluna, de PUBLIC ou de papéis herdados. A existência de um privilégio efetivo de tabela após a revogação direta pode refletir herança, e a política restritiva ainda deve negar a escrita direta sob RLS.
- Confirmar os fluxos autorizados no frontend e em homologação com professor e organizador, respeitando as permissões já existentes de cada perfil. Testar os três comandos com anon e o acesso de leitura esperado. Verificar se RPCs SECURITY DEFINER ou views expostas fornecem outros caminhos de escrita para essas tabelas.
- Conferir pg_get_functiondef, assinaturas/overloads e EXECUTE das cinco RPCs de inscrições contra o arquivo versionado. Usar a definição efetiva para reconciliar o histórico manual antes de estabelecer qualquer baseline da CLI. A proteção de locais pode ser avaliada separadamente, pois depende apenas das duas tabelas, RLS e anon.

## Falhas preexistentes na main (4c1fece)

A suíte de inscrições remotas reproduz seis falhas também presentes na integração: envio de p_ator, tentativa de inscrever outro aluno, tentativa sem sessão, aviso de fila, cancelamento de inscrição alheia e promoção da fila por aluno. São resultados do teste automatizado, não evidência do comportamento das RPCs implantadas.

## Publicação de código e execução de SQL

As migrations do PR seguem pendentes de homologação. A publicação de código não autoriza executar os scripts, inicializar o histórico da CLI ou reaplicar arquivos antigos no Supabase. O histórico da CLI ausente impede inferir o estado do banco pela ordem dos nomes.

A auditoria do candidato encontrou zero workflows registrados no GitHub Actions do G14 e nenhum workflow ou script versionado de build/deploy que execute SQL. Os hooks locais chamam apenas Git LFS. A configuração externa do projeto Vercel e do repositório de publicação ficou sem confirmação. O script histórico de políticas não deve entrar num lote automático de migrations sem reconciliação, pois recria políticas abertas e executa deduplicação destrutiva.

Se a configuração de deploy não puder ser verificada, uma alternativa é preparar um PR exclusivo de aplicação com a árvore de migrations igual à da base publicada. As alterações SQL ficam preservadas em branch e PR separados, com a ordem e o baseline revisados em homologação. Antes de publicar a aplicação separadamente, validar que o contrato de RPCs e as permissões já implantadas suportam o código integrado.
