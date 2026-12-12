-- GR BioSport — schema Supabase
-- Rode este arquivo inteiro no SQL Editor do Supabase (projeto aglrfinfcizdqzclgovv).
-- Pode rodar mais de uma vez: ele não apaga dados existentes.

create extension if not exists pgcrypto;

create table if not exists public.academias (
  id uuid primary key default gen_random_uuid(),
  created_date timestamptz not null default now(),
  nome text not null,
  slug text not null unique,
  bairro text,
  endereco text,
  responsavel_tecnico text,
  protocolo_utilizado text default 'Quaternário 5ª Geração e Vapor 100°C Kärcher',
  status_selo text not null default 'Ativo' check (status_selo in ('Ativo', 'Inativo')),
  ultima_higienizacao timestamptz,
  frequencia_dias integer not null default 30
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_date timestamptz not null default now(),
  nome text,
  email text not null,
  telefone text,
  whatsapp text,
  academia text,
  mensagem text,
  origem text
);

alter table public.academias enable row level security;
alter table public.leads enable row level security;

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
