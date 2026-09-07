Sistema de Gestão de Eventos e Auditórios (FCI) - Casos de Uso
Este documento especifica os fluxos passo a passo dos principais casos de uso (Casos de Uso) do sistema, detalhados a partir das User Stories fornecidas.

1. Identificação de Atores
Administrador/Gestor: Possui controle total para gerenciar locais, eventos, vagas, emissões e informações gerenciais.
Organizador/Equipe de apoio: Auxilia no processo operacional de um evento (inscrições, check-in, presença e evidências).
Participante: Realiza consultas no catálogo, gerencia suas inscrições, realiza check-in (via QR Code/NFC) e consulta certificados.
Validador/Operador de check-in: Atua exclusivamente validando as credenciais e acessos dos participantes nos locais do evento.

2. Especificação dos Casos de Uso (Fluxos)
UC01 - Autenticação e Definição de Perfil
Seção
Descrição
 
Ator Principal
Todos os usuários
Fluxo Principal
O usuário insere suas credenciais institucionais na tela de login.
O sistema valida as credenciais contra a base da universidade.
O sistema identifica o perfil associado ao usuário (Administrador, Organizador, Participante ou Validador).
O sistema carrega o menu e as rotas restritas apenas às permissões daquele perfil.
Fluxo Alternativo (Exceções)
Credenciais Inválidas: O sistema rejeita o acesso com uma mensagem genérica sem identificar se a falha foi no login ou na senha.
Usuário Sem Perfil: O sistema permite a autenticação, mas bloqueia o acesso a qualquer funcionalidade até que um perfil seja regularizado por um Administrador.


UC02 - Gerenciar Locais e Disponibilidades
Seção
Descrição
 
Ator Principal
Administrador/Gestor
Fluxo Principal (Cadastro)
O Administrador seleciona a opção de gerenciar locais.
Informa o nome/identificação, capacidade máxima, localização física e o tipo (físico ou digital).
O sistema valida se a capacidade foi informada para o tipo físico.
O sistema armazena e disponibiliza o local para o planejamento de eventos.
Fluxo Alternativo (Bloqueio)
O Administrador acessa um local cadastrado e seleciona "Bloquear Período".
Informa data/hora de início e fim da indisponibilidade.
O sistema verifica se há eventos agendados no período (alertando em caso positivo).
O sistema salva o bloqueio, impossibilitando novos agendamentos no intervalo.


UC03 - Cadastrar e Gerenciar Eventos/Atividades
Seção
Descrição
 
Ator Principal
Administrador/Gestor
Fluxo Principal
O Administrador escolhe criar um novo evento.
O Administrador informa os detalhes fundamentais: título, descrição, modalidade e período.
O sistema solicita as atividades vinculadas e o Gestor seleciona um local compatível utilizando a função de consulta de disponibilidade.
Para evento digital, o Gestor insere o link/plataforma.
O sistema valida choque de horários ou excesso de capacidade e salva o evento no status "aberto".


UC04 - Inscrição e Fila de Espera
Seção
Descrição
 
Ator Principal
Participante
Fluxo Principal
O Participante acessa o Catálogo e seleciona um evento em aberto.
Clica em "Inscrever-se".
O sistema verifica se o Participante já está inscrito e se existem vagas disponíveis.
O sistema confirma a inscrição e atualiza o estado para "Confirmado" na área pessoal.
Fluxo Alternativo (Fila de Espera)
Caso não haja vaga e a fila de espera esteja habilitada, o sistema questiona se o participante deseja entrar na fila.
Ao aceitar, o participante recebe uma posição na fila ordenada por tempo de solicitação.


UC05 - Execução de Check-in
Seção
Descrição
 
Ator Principal
Participante (como portador) e Operador (como validador)
Fluxo Principal
O Participante chega ao local físico e apresenta seu QR Code ou aproxima o crachá NFC/MIFARE do leitor.
O Operador escaneia/lê o artefato.
O sistema valida as informações consultando a base de dados em tempo real para verificar se o participante está inscrito.
Se inscrito e ainda sem presença, o sistema registra "Presença Confirmada" com o timestamp exato e sinaliza sucesso.
Fluxo Alternativo (Falhas de Validação)
Se a inscrição for inválida, o sistema bloqueia e alerta o Operador.
Se o check-in for duplicado, o sistema rejeita avisando que a presença já consta no registro.


UC06 - Emissão e Consulta de Certificados
Seção
Descrição
 
Ator Principal
Administrador (geração) e Participante (acesso)
Fluxo Principal
Após a conclusão da atividade, o sistema verifica a regra de emissão (ex: presença obrigatória).
O sistema gera PDFs contendo nome, evento, carga horária, data e código de autenticidade (QR).
O Participante acessa a aba "Meus Certificados" em sua área logada.
O Participante visualiza o arquivo e clica em Download.


