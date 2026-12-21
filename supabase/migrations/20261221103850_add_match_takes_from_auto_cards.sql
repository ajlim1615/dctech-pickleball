-- Add match / Choose players may take players off automatic Up Next cards.
-- Before: any player already on any card was rejected (in_other_card), so with the
-- auto cards holding most of the line, an admin could rarely build a match by hand.
-- Now only players on another hand-made card are rejected. An automatic card that
-- loses a player is deleted; the app rebuilds the automatic cards right after
-- (refreshUpNextLater), from whoever is next in line.
create or replace function public.save_up_next_card(p_session_id uuid, p_card_id uuid, p_team_a uuid[], p_team_b uuid[], p_per_side smallint, p_target_court_id uuid default null::uuid)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_players uuid[];
  v_card uuid := p_card_id;
  v_unpaired uuid[];
begin
  if not public.is_admin() then return json_build_object('error', 'not_admin'); end if;
  v_players := coalesce(p_team_a, '{}') || coalesce(p_team_b, '{}');
  if p_per_side not in (1, 2)
     or coalesce(array_length(p_team_a, 1), 0) > p_per_side
     or coalesce(array_length(p_team_b, 1), 0) > p_per_side
     or (select count(distinct x) from unnest(v_players) x where x is not null) <> coalesce(array_length(v_players, 1), 0) then
    return json_build_object('error', 'bad_teams');
  end if;
  perform 1 from public.sessions where id = p_session_id for update;
  if not found then return json_build_object('error', 'not_found'); end if;
  if v_card is not null and not exists (select 1 from public.up_next_matches where id = v_card and session_id = p_session_id) then
    return json_build_object('error', 'not_found');
  end if;
  if exists (
    select 1 from unnest(v_players) x
    where not exists (select 1 from public.queue_entries q where q.session_id = p_session_id and q.player_id = x and q.status = 'waiting')
  ) then return json_build_object('error', 'not_waiting'); end if;
  -- Only another hand-made card keeps its players.
  if exists (
    select 1 from public.up_next_players u join public.up_next_matches m on m.id = u.card_id
    where u.session_id = p_session_id and u.player_id = any (v_players) and u.card_id is distinct from v_card and not m.is_auto
  ) then return json_build_object('error', 'in_other_card'); end if;
  -- Automatic cards that lose a player go; they are rebuilt from the line.
  delete from public.up_next_matches m
  where m.session_id = p_session_id and m.is_auto and m.id is distinct from v_card
    and exists (select 1 from public.up_next_players u where u.card_id = m.id and u.player_id = any (v_players));
  if found then
    update public.up_next_matches c set position = r.rn
    from (select id, row_number() over (order by position, created_at) as rn from public.up_next_matches where session_id = p_session_id) r
    where c.id = r.id and c.position <> r.rn;
  end if;
  if v_card is null then
    insert into public.up_next_matches (session_id, position, per_side, target_court_id, is_auto, updated_at)
    values (p_session_id, coalesce((select max(position) from public.up_next_matches where session_id = p_session_id), 0) + 1,
            p_per_side, p_target_court_id, false, clock_timestamp())
    returning id into v_card;
  else
    update public.up_next_matches set per_side = p_per_side, target_court_id = p_target_court_id, is_auto = false, updated_at = clock_timestamp()
    where id = v_card;
    delete from public.up_next_players where card_id = v_card;
  end if;
  insert into public.up_next_players (card_id, session_id, player_id, team, slot)
  select v_card, p_session_id, x, 'team_a'::public.match_team, i from unnest(p_team_a) with ordinality a(x, i)
  union all
  select v_card, p_session_id, x, 'team_b'::public.match_team, i from unnest(p_team_b) with ordinality b(x, i);
  -- A pair split by hand (one partner in this card, the other not) is no longer a pair.
  select array_agg(q.player_id) into v_unpaired
  from public.queue_entries q
  where q.session_id = p_session_id and q.status <> 'left' and q.group_id in (
    select q2.group_id from public.queue_entries q2
    where q2.session_id = p_session_id and q2.status <> 'left' and q2.group_id is not null and q2.player_id = any (v_players)
      and exists (select 1 from public.queue_entries q3
                  where q3.session_id = p_session_id and q3.status <> 'left' and q3.group_id = q2.group_id and not (q3.player_id = any (v_players)))
  );
  if v_unpaired is not null then
    update public.queue_entries set group_id = null where session_id = p_session_id and status <> 'left' and player_id = any (v_unpaired);
  end if;
  return json_build_object('card_id', v_card, 'unpaired', coalesce(to_json(v_unpaired), '[]'::json));
end;
$function$;
