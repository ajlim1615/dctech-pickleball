-- Per-session player payment tracking (Paid / Unpaid) for paid open-play sessions.
create table if not exists public.session_payments (
  session_id uuid not null references public.sessions(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  paid_at timestamptz not null default now(),
  marked_by uuid references public.profiles(id) on delete set null,
  primary key (session_id, player_id)
);

create index if not exists session_payments_session_id_idx
  on public.session_payments (session_id);

alter table public.session_payments enable row level security;

drop policy if exists "Authenticated users can view session payments" on public.session_payments;
create policy "Authenticated users can view session payments"
  on public.session_payments for select to authenticated
  using (true);

drop policy if exists "Admins can insert session payments" on public.session_payments;
create policy "Admins can insert session payments"
  on public.session_payments for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Admins can delete session payments" on public.session_payments;
create policy "Admins can delete session payments"
  on public.session_payments for delete to authenticated
  using ((select public.is_admin()));
