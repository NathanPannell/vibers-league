create table if not exists runs (
  id bigint generated always as identity primary key,
  name text not null,
  score integer not null,
  mode text not null default 'solo',
  path jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists runs_recent on runs (created_at desc);
create index if not exists runs_score on runs (score desc, created_at);
create unlogged table if not exists live (
  id text primary key,
  name text not null,
  x real not null, y real not null, s smallint not null default 0,
  score integer not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists live_fresh on live (updated_at)
;
alter table live add column if not exists room text not null default 'solo';
alter table live add column if not exists st text not null default 'play';
alter table live add column if not exists trail jsonb;
create index if not exists live_room on live (room, updated_at)
