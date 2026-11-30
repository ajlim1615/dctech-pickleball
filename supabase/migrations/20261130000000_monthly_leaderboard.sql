-- ==============================================================================
-- 20261130000000_monthly_leaderboard.sql
-- Additive-only database support for Monthly Rankings:
--   1. Partial index on public.matches(ended_at desc) for completed matches.
--   2. Shared security_invoker view public.ranked_completed_matches so all
--      leaderboard queries share one definition of a counted ranked game.
--   3. public.leaderboard_stats_range(p_since, p_until) for half-open date
--      windows [p_since, p_until) without modifying the live 1-arg RPC.
--   4. public.leaderboard_months() listing YYYY-MM months (Asia/Manila) that
--      have completed ranked matches.
-- ==============================================================================

-- 1. Partial index for completed match date-range & month scans ----------------
create index if not exists idx_matches_completed_ended_at
  on public.matches (ended_at desc)
  where status = 'completed' and ended_at is not null;

-- 2. Single source of truth for counted ranked matches -------------------------
create or replace view public.ranked_completed_matches
with (security_invoker = true)
as
  select
    m.id,
    m.session_id,
    m.ended_at,
    m.team_a_score,
    m.team_b_score,
    m.winning_team
  from public.matches m
  join public.sessions s on s.id = m.session_id
  where m.status = 'completed'
    and s.status in ('active', 'completed')
    and strpos(coalesce(s.description, ''), '[ranked:false]') = 0;

revoke all on public.ranked_completed_matches from public, anon;
grant select on public.ranked_completed_matches to authenticated;

-- 3. Date-bounded per-player leaderboard totals [p_since, p_until) -------------
create or replace function public.leaderboard_stats_range(
  p_since timestamptz default null,
  p_until timestamptz default null
)
returns table (
  player_id uuid,
  games integer,
  wins integer,
  losses integer,
  points_for integer,
  points_against integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    mp.player_id,
    count(*)::integer as games,
    count(*) filter (where m.winning_team::text = mp.team::text)::integer as wins,
    count(*) filter (
      where m.winning_team is not null
        and m.winning_team::text <> 'tie'
        and m.winning_team::text <> mp.team::text
    )::integer as losses,
    coalesce(sum(case when mp.team::text = 'team_a' then m.team_a_score else m.team_b_score end), 0)::integer as points_for,
    coalesce(sum(case when mp.team::text = 'team_a' then m.team_b_score else m.team_a_score end), 0)::integer as points_against
  from public.match_players mp
  join public.ranked_completed_matches m on m.id = mp.match_id
  where (p_since is null or m.ended_at >= p_since)
    and (p_until is null or m.ended_at < p_until)
  group by mp.player_id;
$$;

revoke execute on function public.leaderboard_stats_range(timestamptz, timestamptz) from public, anon;
grant execute on function public.leaderboard_stats_range(timestamptz, timestamptz) to authenticated;

-- 4. Distinct PHT months (YYYY-MM) with completed ranked matches ---------------
create or replace function public.leaderboard_months()
returns table (
  month text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct
    to_char(timezone('Asia/Manila', m.ended_at), 'YYYY-MM') as month
  from public.ranked_completed_matches m
  where m.ended_at is not null
  order by month desc;
$$;

revoke execute on function public.leaderboard_months() from public, anon;
grant execute on function public.leaderboard_months() to authenticated;

-- Prompt PostgREST to pick up the new RPCs immediately.
notify pgrst, 'reload schema';
