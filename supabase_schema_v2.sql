-- ============================================================================
-- NÓMADE v2.0.0 — Arquitectura Comercial Multiusuario (PostgreSQL + RLS)
-- Sincronización registro por registro · Aislamiento total por user_id
-- Monetización preparada (subscriptions solo lectura en cliente) · Ley 1581
-- ============================================================================
-- Ejecuta este archivo una sola vez en: Supabase -> SQL Editor -> New Query -> Run

-- 1. PERFIL DE USUARIO Y CONSENTIMIENTO DE PROTECCIÓN DE DATOS
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  currency text not null default 'COP',
  theme text not null default 'dark',
  privacy_accepted_at timestamptz,
  privacy_version text not null default '2026-12-05',
  terms_version text not null default '2026-12-05',
  auto_capture_prefs jsonb not null default '{"enabled":true,"googleWallet":true,"banks":true,"dedup120s":true}'::jsonb,
  read_notification_ids jsonb not null default '[]'::jsonb,
  next_id integer not null default 500,
  updated_at timestamptz not null default now()
);

-- 2. SUSCRIPCIONES / MONETIZACIÓN (SOLO LECTURA PARA EL CLIENTE; ESCRITURA SOLO SERVIDOR)
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'lifetime')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled')),
  billing_provider text not null default 'none' check (billing_provider in ('none', 'wompi', 'mercadopago', 'stripe')),
  provider_customer_id text,
  provider_subscription_id text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

-- 3. CATEGORÍAS (SINCRONIZACIÓN POR REGISTRO)
create table if not exists public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  color text not null default '#a1a1aa',
  icon text not null default 'tag',
  parent_id integer,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 4. TARJETAS DE CRÉDITO
create table if not exists public.credit_cards (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  bank text not null default 'Otro',
  cutoff_day integer not null default 15,
  payment_day integer not null default 2,
  color text not null default '#6366f1',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 5. GASTOS / MOVIMIENTOS
create table if not exists public.expenses (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  amount numeric(18, 2) not null default 0,
  personal_amount numeric(18, 2),
  description text not null default 'Gasto',
  category_id integer not null default 1,
  expense_date text not null,
  payment_method text not null default 'cash',
  credit_card_id integer,
  bank text,
  source_tag text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 6. PRESUPUESTOS MENSUALES
create table if not exists public.budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  month text not null,
  category_id integer not null,
  amount numeric(18, 2) not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 7. DEUDAS / PRÉSTAMOS
create table if not exists public.debts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  principal numeric(18, 2) not null default 0,
  monthly_rate numeric(10, 4) not null default 0,
  term_months integer not null default 12,
  start_date text not null,
  description text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 8. ABONOS A DEUDAS
create table if not exists public.debt_payments (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  debt_id integer not null,
  amount numeric(18, 2) not null default 0,
  payment_date text not null,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 9. CUENTAS DE AHORRO
create table if not exists public.savings_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  institution text not null default '',
  annual_rate numeric(10, 4) not null default 0,
  balance numeric(18, 2) not null default 0,
  color text not null default '#a1a1aa',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 10. METAS DE AHORRO
create table if not exists public.savings_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  account_id integer,
  target_amount numeric(18, 2) not null default 0,
  current_amount numeric(18, 2) not null default 0,
  deadline text,
  color text not null default '#a1a1aa',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 11. MOVIMIENTOS DE AHORRO
create table if not exists public.savings_transactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  account_id integer not null,
  goal_id integer,
  tx_type text not null default 'deposit',
  amount numeric(18, 2) not null default 0,
  tx_date text not null,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 12. FUENTES DE INGRESO
create table if not exists public.income_sources (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  name text not null,
  category text not null default 'salary',
  expected_amount numeric(18, 2) not null default 0,
  frequency text not null default 'monthly',
  day_of_month integer,
  color text not null default '#a1a1aa',
  is_active boolean not null default true,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 13. REGISTROS DE INGRESOS
create table if not exists public.income_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  source_id integer not null,
  amount numeric(18, 2) not null default 0,
  entry_date text not null,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- 14. HISTORIAL DE SEGUIMIENTO INTELIGENTE (GOOGLE WALLET Y BANCOS)
create table if not exists public.auto_capture_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  id integer not null,
  timestamp_ms bigint not null default 0,
  timestamp_iso text not null default '',
  source_package text not null default '',
  source_label text not null default '',
  amount numeric(18, 2) not null default 0,
  merchant text not null default '',
  card_last4 text,
  matched_card_name text,
  category_name text not null default '',
  payment_method text not null default 'cash',
  status text not null default 'recorded',
  expense_id integer,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- ============================================================================
-- ÍNDICES PARA SINCRONIZACIÓN INCREMENTAL (DELTA POR updated_at)
-- ============================================================================
create index if not exists idx_categories_sync on public.categories (user_id, updated_at);
create index if not exists idx_credit_cards_sync on public.credit_cards (user_id, updated_at);
create index if not exists idx_expenses_sync on public.expenses (user_id, updated_at);
create index if not exists idx_budgets_sync on public.budgets (user_id, updated_at);
create index if not exists idx_debts_sync on public.debts (user_id, updated_at);
create index if not exists idx_debt_payments_sync on public.debt_payments (user_id, updated_at);
create index if not exists idx_savings_accounts_sync on public.savings_accounts (user_id, updated_at);
create index if not exists idx_savings_goals_sync on public.savings_goals (user_id, updated_at);
create index if not exists idx_savings_transactions_sync on public.savings_transactions (user_id, updated_at);
create index if not exists idx_income_sources_sync on public.income_sources (user_id, updated_at);
create index if not exists idx_income_entries_sync on public.income_entries (user_id, updated_at);
create index if not exists idx_auto_capture_log_sync on public.auto_capture_log (user_id, updated_at);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) — AISLAMIENTO ABSOLUTO POR USUARIO
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.categories enable row level security;
alter table public.credit_cards enable row level security;
alter table public.expenses enable row level security;
alter table public.budgets enable row level security;
alter table public.debts enable row level security;
alter table public.debt_payments enable row level security;
alter table public.savings_accounts enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_transactions enable row level security;
alter table public.income_sources enable row level security;
alter table public.income_entries enable row level security;
alter table public.auto_capture_log enable row level security;

-- Perfiles: el usuario solo puede leer/editar su propio perfil
drop policy if exists "profiles_owner_all" on public.profiles;
create policy "profiles_owner_all" on public.profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Suscripciones: SOLO LECTURA para el usuario (evita auto-activación de Plan Pro desde el cliente)
drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select" on public.subscriptions
  for select using (auth.uid() = user_id);

-- Políticas de aislamiento total en todas las tablas financieras
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'categories', 'credit_cards', 'expenses', 'budgets',
    'debts', 'debt_payments', 'savings_accounts', 'savings_goals',
    'savings_transactions', 'income_sources', 'income_entries', 'auto_capture_log'
  ]
  loop
    execute format('drop policy if exists "%s_owner_all" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_owner_all" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      tbl, tbl
    );
  end loop;
end $$;

-- ============================================================================
-- TRIGGER AUTOMÁTICO AL REGISTRARSE UN NUEVO USUARIO (CORREO O GMAIL OAUTH)
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, full_name, privacy_accepted_at, privacy_version, terms_version)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    coalesce((new.raw_user_meta_data->>'privacy_accepted_at')::timestamptz, now()),
    coalesce(new.raw_user_meta_data->>'privacy_version', '2026-12-05'),
    coalesce(new.raw_user_meta_data->>'terms_version', '2026-12-05')
  )
  on conflict (user_id) do nothing;

  insert into public.subscriptions (user_id, plan, status, billing_provider)
  values (new.id, 'free', 'active', 'none')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- DERECHO DE SUPRESIÓN (LEY 1581 / HABEAS DATA / GDPR): ELIMINAR CUENTA PROPIA
-- ============================================================================
create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para eliminar tu cuenta.';
  end if;
  -- Al borrar auth.users, ON DELETE CASCADE elimina automáticamente las 14 tablas del usuario
  delete from auth.users where id = v_uid;
  return true;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;

-- Permisos explícitos para usuarios autenticados (manteniendo anon bloqueado)
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.categories,
  public.credit_cards,
  public.expenses,
  public.budgets,
  public.debts,
  public.debt_payments,
  public.savings_accounts,
  public.savings_goals,
  public.savings_transactions,
  public.income_sources,
  public.income_entries,
  public.auto_capture_log
to authenticated;
grant select on public.subscriptions to authenticated;

