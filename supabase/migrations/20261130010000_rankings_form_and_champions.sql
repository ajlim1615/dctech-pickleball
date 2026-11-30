-- ==============================================================================
-- 20261130010000_rankings_form_and_champions.sql
-- Additive-only database RPCs for:
--   1. public.leaderboard_recent_form(p_since, p_until, p_limit) — each player's
--      most recent completed ranked match outcomes ('W' | 'L' | 'T'), newest first.
--   2. public.leaderboard_monthly_stats() — per-month (Asia/Manila YYYY-MM)
--      per-player totals from ranked_completed_matches for Past Champions.
-- ==============================================================================

-- 1. Recent match form per player (newest first) -------------------------------
create or replace function public.leaderboard_recent_form(
  p_since timestamptz default null,
  p_until timestamptz default null,
  p_limit integer default 5
)
returns table (
  player_id uuid,
  results text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ranked as (
    select
      mp.player_id,
      case
        when m.winning_team::text = mp.team::text then 'W'
        when m.winning_team is null or m.winning_team::text = 'tie' then 'T'
        else 'L'
      end as outcome,
      row_number() over (
        partition by mp.player_id
        order by m.ended_at desc nulls last, m.id desc
      ) as rn
    from public.match_players mp
    join public.ranked_completed_matches m on m.id = mp.match_id
    where (p_since is null or m.ended_at >= p_since)
      and (p_until is null or m.ended_at < p_until)
  )
  select
    r.player_id,
    array_agg(r.outcome order by r.rn asc) as results
  from ranked r
  where r.rn <= greatest(1, least(coalesce(p_limit, 5), 20))
  group by r.player_id;
$$;

revoke execute on function public.leaderboard_recent_form(timestamptz, timestamptz, integer) from public, anon;
grant execute on function public.leaderboard_recent_form(timestamptz, timestamptz, integer) to authenticated;

-- 2. Per-month per-player totals for Monthly Champions (Hall of Fame) ----------
create or replace function public.leaderboard_monthly_stats()
returns table (
  month text,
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
    to_char(timezone('Asia/Manila', m.ended_at), 'YYYY-MM') as month,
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
  where m.ended_at is not null
  group by 1, mp.player_id;
$$;

revoke execute on function public.leaderboard_monthly_stats() from public, anon;
grant execute on function public.leaderboard_monthly_stats() to authenticated;

notify pgrst, 'reload schema';
