-- Contas, sessões e os dados financeiros de cada pessoa.
-- Dinheiro sempre em centavos inteiros; mês em 'YYYY-MM'; dia como date (sem hora).
-- updated_at é gravado pelo servidor; deleted_at marca a exclusão lógica. Os dois em
-- milissegundos (timestamptz(3)), a mesma precisão do JavaScript, para o `since` ser exato.

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  created_at timestamptz not null default now(),
  password_changed_at timestamptz not null default now(),
  constraint users_email_format check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254)
);
create unique index users_email_key on users (email);

create table sessions (
  -- sha-256 do token do cookie: o token em si nunca é gravado.
  token_hash bytea primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user_idx on sessions (user_id);

create table login_attempts (
  key text not null,
  attempted_at timestamptz not null default now()
);
create index login_attempts_key_idx on login_attempts (key, attempted_at);

create domain month_key as text check (value ~ '^\d{4}-(0[1-9]|1[0-2])$');
create domain day_of_month as smallint check (value between 1 and 31);
create domain cents as bigint check (value >= 0 and value <= 100000000000);

create table cards (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  name text not null check (length(name) between 1 and 80),
  color text check (length(color) <= 32),
  due_day day_of_month,
  closing_day day_of_month,
  created_on date,
  sort_order integer not null default 0,
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table fixed_expenses (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  name text not null check (length(name) <= 120),
  amount_cents cents not null,
  due_day day_of_month,
  category text not null check (length(category) between 1 and 40),
  payment_method text not null check (length(payment_method) between 1 and 40),
  card_id text check (length(card_id) between 1 and 64),
  active boolean not null default true,
  start_month month_key not null,
  end_month month_key,
  notes text not null default '' check (length(notes) <= 1000),
  recurring boolean,
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table variable_expenses (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  name text not null check (length(name) <= 120),
  amount_cents cents not null,
  date date not null,
  month_key month_key not null,
  category text not null check (length(category) between 1 and 40),
  payment_method text not null check (length(payment_method) between 1 and 40),
  card_id text check (length(card_id) between 1 and 64),
  paid boolean not null,
  notes text not null default '' check (length(notes) <= 1000),
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table installments (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  name text not null check (length(name) <= 120),
  total_installments smallint not null check (total_installments between 1 and 420),
  current_installment smallint not null check (current_installment between 1 and 420),
  installment_value_cents cents not null,
  card_id text not null check (length(card_id) between 1 and 64),
  category text not null check (length(category) between 1 and 40),
  start_month month_key not null,
  active boolean not null default true,
  closed_at month_key,
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table revenues (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  name text not null check (length(name) <= 120),
  base_amount_cents cents not null,
  active boolean not null default true,
  start_month month_key not null,
  payment_day day_of_month,
  recurring boolean not null default true,
  end_month month_key,
  notes text not null default '' check (length(notes) <= 1000),
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table month_overrides (
  user_id uuid not null references users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  type text not null check (type in ('fixedExpense', 'fixedExpensePayment', 'revenue',
    'revenueAmount', 'revenuePayment', 'installmentPayment', 'cardBillAmount', 'cardBillPayment')),
  -- Aponta para tabelas diferentes conforme o tipo: sem chave estrangeira.
  item_id text not null check (length(item_id) between 1 and 64),
  month_key month_key not null,
  amount_cents cents,
  name text check (length(name) <= 120),
  hidden boolean,
  paid boolean,
  updated_at timestamptz(3) not null default now(),
  deleted_at timestamptz(3),
  primary key (user_id, id)
);

create table user_settings (
  user_id uuid primary key references users (id) on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  last_backup_at date,
  last_reset_at timestamptz,
  updated_at timestamptz not null default now()
);

-- "O que mudou desde": uma busca por pessoa e instante, em cada tabela.
create index cards_sync_idx on cards (user_id, updated_at);
create index fixed_expenses_sync_idx on fixed_expenses (user_id, updated_at);
create index variable_expenses_sync_idx on variable_expenses (user_id, updated_at);
create index installments_sync_idx on installments (user_id, updated_at);
create index revenues_sync_idx on revenues (user_id, updated_at);
create index month_overrides_sync_idx on month_overrides (user_id, updated_at);
