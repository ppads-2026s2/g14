## Tabelas criadas no Supabase

#### evento_organizador
CREATE TABLE public.evento_organizador (
    evento_id UUID NOT NULL,
    usuario_id UUID NOT NULL,

    PRIMARY KEY (evento_id, usuario_id),

    CONSTRAINT fk_evento_organizador_evento
        FOREIGN KEY (evento_id)
        REFERENCES public.evento(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_evento_organizador_usuario
        FOREIGN KEY (usuario_id)
        REFERENCES public.usuario(id)
        ON DELETE CASCADE
);

#### atividade
CREATE TABLE public.atividade (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    evento_id UUID NOT NULL,

    local_id UUID NOT NULL,

    titulo TEXT NOT NULL,

    descricao TEXT,

    data_inicio TIMESTAMPTZ NOT NULL,

    data_fim TIMESTAMPTZ NOT NULL,

    CONSTRAINT fk_atividade_evento
        FOREIGN KEY (evento_id)
        REFERENCES public.evento(id),

    CONSTRAINT fk_atividade_local
        FOREIGN KEY (local_id)
        REFERENCES public.local(id),

    CONSTRAINT chk_atividade_periodo
        CHECK (data_fim > data_inicio)
);

#### evento
CREATE TABLE public.evento (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    titulo TEXT NOT NULL,

    descricao TEXT,

    data_inicio TIMESTAMPTZ NOT NULL,

    data_fim TIMESTAMPTZ NOT NULL,

    responsavel_id UUID NOT NULL,

    CONSTRAINT fk_evento_responsavel
        FOREIGN KEY (responsavel_id)
        REFERENCES public.usuario(id),

    CONSTRAINT chk_evento_periodo
        CHECK (data_fim > data_inicio)
);

#### local
CREATE TABLE public.local (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    nome TEXT NOT NULL,

    capacidade INTEGER NOT NULL
        CHECK (capacidade > 0),

    recursos TEXT,

    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

#### bloqueio_local
CREATE TABLE public.bloqueio_local (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    local_id UUID NOT NULL,

    data_inicio TIMESTAMPTZ NOT NULL,

    data_fim TIMESTAMPTZ NOT NULL,

    motivo TEXT,

    CONSTRAINT fk_bloqueio_local
        FOREIGN KEY (local_id)
        REFERENCES public.local(id),

    CONSTRAINT chk_bloqueio_periodo
        CHECK (data_fim > data_inicio)
);

#### usuario
CREATE TABLE public.usuario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    identificacao_institucional TEXT UNIQUE,

    nome TEXT NOT NULL,

    email TEXT NOT NULL UNIQUE,

    perfil TEXT NOT NULL
        CHECK (
            perfil IN (
                'ADMINISTRADOR',
                'ORGANIZADOR',
                'PARTICIPANTE',
                'VALIDADOR'
            )
        )
);

#### inscricao
create table public.inscricao (
  id uuid not null default gen_random_uuid (),
  legacy_id text null,
  atividade_id uuid not null,
  usuario_id uuid not null,
  status text not null,
  posicao integer null,
  codigo_checkin text not null,
  criada_em timestamp with time zone not null default now(),
  cancelada_em timestamp with time zone null,
  promovida_em timestamp with time zone null,
  reconfirmacao_pendente boolean not null default false,
  reconfirmada_em timestamp with time zone null,
  remarcada_em timestamp with time zone null,
  constraint inscricao_pkey primary key (id),
  constraint inscricao_atividade_id_fkey foreign KEY (atividade_id) references atividade (id) on delete CASCADE,
  constraint inscricao_usuario_id_fkey foreign KEY (usuario_id) references usuario (id) on delete CASCADE,
  constraint chk_inscricao_posicao check (
    ((status = 'espera'::text) = (posicao is not null))
  ),
  constraint inscricao_posicao_check check (
    (
      (posicao is null)
      or (posicao > 0)
    )
  ),
  constraint inscricao_status_check check (
    (
      status = any (
        array[
          'confirmada'::text,
          'espera'::text,
          'cancelada'::text,
          'concluida'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create unique INDEX IF not exists inscricao_ativa_uidx on public.inscricao using btree (atividade_id, usuario_id) TABLESPACE pg_default
where
  (
    status = any (
      array[
        'confirmada'::text,
        'espera'::text,
        'concluida'::text
      ]
    )
  );

create unique INDEX IF not exists inscricao_legacy_id_uidx on public.inscricao using btree (legacy_id) TABLESPACE pg_default
where
  (legacy_id is not null);

create unique INDEX IF not exists inscricao_codigo_checkin_uidx on public.inscricao using btree (codigo_checkin) TABLESPACE pg_default;

create index IF not exists inscricao_atividade_status_idx on public.inscricao using btree (atividade_id, status) TABLESPACE pg_default;

create index IF not exists inscricao_usuario_idx on public.inscricao using btree (usuario_id) TABLESPACE pg_default;

## Permissões de escrita (RLS)

As seis tabelas gerenciadas pelo app precisam de políticas de **SELECT, INSERT,
UPDATE e DELETE** para a chave publishable usada pelo front-end. Sem as políticas
de UPDATE/DELETE, criar um registro funciona, mas editar um já existente falha com:

> new row violates row-level security policy (USING expression) for table "local"

O app grava com `upsert`; quando a linha já existe, o Postgres executa o caminho de
UPDATE — que era o que faltava.

Rode `supabase/migrations/20261122_politicas_escrita.sql` no **SQL Editor** do
Supabase. O script é idempotente e também remove eventos duplicados sem `legacy_id`
criados por versões anteriores do app.

> O protótipo não usa Supabase Auth, então as políticas liberam a chave publishable.
> Num sistema em produção, elas devem usar `auth.uid()` para restringir cada linha
> ao usuário autenticado.
