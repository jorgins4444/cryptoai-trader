create table if not exists public.app_secrets (
  key text primary key,
  encrypted_value text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on table public.app_secrets from anon, authenticated;
grant all on table public.app_secrets to service_role;
