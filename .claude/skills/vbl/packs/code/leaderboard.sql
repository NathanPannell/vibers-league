create table if not exists scores (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 3),
  score integer not null,
  mode text not null default 'solo',
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists scores_mode_score on scores (mode, score desc);
create index if not exists scores_ip_time on scores (ip, created_at);
