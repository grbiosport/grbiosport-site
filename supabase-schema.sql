-- GR BioSport — schema Supabase (substituindo o Base44)
-- Rode este arquivo inteiro no SQL Editor do Supabase (projeto aglrfinfcizdqzclgovv).
-- Pode rodar mais de uma vez: ele não apaga dados existentes.

create extension if not exists pgcrypto;

create table if not exists public.academias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text not null unique,
  bairro text,
  endereco text,
  ultima_higienizacao timestamptz,
  responsavel_tecnico text,
  protocolo_utilizado text default 'Quaternário 5ª Geração e Vapor 100°C Kärcher',
  frequencia_dias integer not null default 30,
  status_selo text not null default 'Ativo' check (status_selo in ('Ativo', 'Inativo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text not null,
  interest text default 'teaser',
  created_at timestamptz not null default now()
);

alter table public.academias enable row level security;
alter table public.leads enable row level security;

-- Quem pode administrar (cadastrar/editar/excluir academias e ver leads).
-- Para adicionar outro e-mail administrador, inclua-o nas listas abaixo e rode de novo.

drop policy if exists "academias leitura publica" on public.academias;
create policy "academias leitura publica"
  on public.academias for select
  to anon, authenticated
  using (true);

drop policy if exists "academias escrita admin" on public.academias;
create policy "academias escrita admin"
  on public.academias for all
  to authenticated
  using (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'))
  with check (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'));

drop policy if exists "leads cadastro publico" on public.leads;
create policy "leads cadastro publico"
  on public.leads for insert
  to anon, authenticated
  with check (true);

drop policy if exists "leads leitura admin" on public.leads;
create policy "leads leitura admin"
  on public.leads for select
  to authenticated
  using (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'));

drop policy if exists "leads gestao admin" on public.leads;
create policy "leads gestao admin"
  on public.leads for update
  to authenticated
  using (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'))
  with check (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'));

drop policy if exists "leads exclusao admin" on public.leads;
create policy "leads exclusao admin"
  on public.leads for delete
  to authenticated
  using (lower(auth.jwt() ->> 'email') in ('grbiosport@gmail.com', 'raphaelzalfa@gmail.com'));
