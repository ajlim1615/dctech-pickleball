-- ==============================================================================
-- Admins can pick an on-break player.
--
-- Choose Players (start_match), Replace (replace_match_player) and Fill slot
-- (fill_match_slot) take a new last parameter p_from_break (default false). With
-- it, a player whose entry is on_break counts as eligible exactly like a waiting
-- one: the break ends and they go straight in, in one step. The app sends it only
-- after the admin confirms "{name} is on a break. Put them in anyway?".
--
-- Still refused: a player in another live game (player_busy) and a player not in
-- the line (not_waiting / line_changed). Without the flag nothing changes, and the
-- old call shapes keep working. Undo needs nothing new: the court_changes snapshot
-- already records the incoming entry's status, so an undo puts them back on their
-- break. Up Next cards still hold waiting players only (unchanged).
--
-- The signatures change, so each function is dropped and re-created (from its live
-- definition) with the same grants. swap_match_player (no-show) calls
-- _incoming_entry with two arguments; the default keeps it as it was.
-- ==============================================================================

drop function public._incoming_entry(uuid, uuid);

create function public._incoming_entry(p_session_id uuid, p_player uuid, p_from_break boolean default false, out o_entry uuid, out o_error text)
 returns record
 language plpgsql
 set search_path to ''
as $function$
begin
  select q.id into o_entry from public.queue_entries q
  where q.session_id = p_session_id and q.player_id = p_player
    and (q.status = 'waiting' or (p_from_break and q.status = 'on_break'))
  for update;
  if not found or public.is_house_account(p_player) then
    o_error := 'not_waiting';
    return;
  end if;
  if exists (select 1 from public.match_players mp join public.matches m on m.id = mp.match_id
             where m.status = 'in_progress' and mp.player_id = p_player) then
    o_entry := null;
    o_error := 'player_busy';
  end if;
end;
$function$;

revoke execute on function public._incoming_entry(uuid, uuid, boolean) from public, anon, authenticated;

-- ------------------------------------------------------------------------------

drop function public.start_match(uuid, uuid, uuid[], uuid[], boolean, uuid);

create function public.start_match(p_session_id uuid, p_court_id uuid, p_team_a uuid[], p_team_b uuid[], p_from_queue boolean, p_up_next_id uuid default null::uuid, p_from_break boolean default false)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_team_a uuid[] := p_team_a; v_team_b uuid[] := p_team_b; v_players uuid[]; v_count integer;
  v_session_status public.session_status; v_court_status public.court_status; v_match_id uuid;
  v_card public.up_next_matches%rowtype;
begin
  if not public.is_admin() then return json_build_object('error', 'not_admin'); end if;
  select status into v_session_status from public.sessions where id = p_session_id for update;
  if not found then return json_build_object('error', 'not_found'); end if;
  if p_up_next_id is not null then
    select * into v_card from public.up_next_matches where id = p_up_next_id and session_id = p_session_id;
    if not found then return json_build_object('error', 'not_found'); end if;
    if v_card.target_court_id is not null and v_card.target_court_id <> p_court_id then
      return json_build_object('error', 'wrong_court');
    end if;
    select coalesce(array_agg(player_id order by slot) filter (where team = 'team_a'), '{}'),
           coalesce(array_agg(player_id order by slot) filter (where team = 'team_b'), '{}')
      into v_team_a, v_team_b
    from public.up_next_players where card_id = p_up_next_id;
    if coalesce(array_length(v_team_a, 1), 0) <> v_card.per_side or coalesce(array_length(v_team_b, 1), 0) <> v_card.per_side then
      return json_build_object('error', 'teams_incomplete');
    end if;
  end if;
  v_players := coalesce(v_team_a, '{}') || coalesce(v_team_b, '{}');
  if coalesce(array_length(v_team_a, 1), 0) not in (1, 2)
     or coalesce(array_length(v_team_a, 1), 0) <> coalesce(array_length(v_team_b, 1), 0)
     or (select count(distinct x) from unnest(v_players) x where x is not null) <> array_length(v_players, 1) then
    return json_build_object('error', 'bad_teams');
  end if;
  if v_session_status <> 'active' then return json_build_object('error', 'session_not_active'); end if;
  select status into v_court_status from public.courts where id = p_court_id for update;
  if not found then return json_build_object('error', 'not_found'); end if;
  if v_court_status in ('maintenance', 'reserved') then return json_build_object('error', 'court_closed'); end if;
  if exists (select 1 from public.matches where court_id = p_court_id and status = 'in_progress') then
    return json_build_object('error', 'court_busy');
  end if;
  perform 1 from public.queue_entries where session_id = p_session_id and player_id = any (v_players) and status <> 'left' for update;
  if exists (select 1 from public.match_players mp join public.matches m on m.id = mp.match_id
             where m.status = 'in_progress' and mp.player_id = any (v_players)) then
    return json_build_object('error', 'player_busy');
  end if;
  if p_from_queue then
    select count(*) into v_count from public.queue_entries
    where session_id = p_session_id and player_id = any (v_players)
      and (status = 'waiting' or (p_from_break and status = 'on_break'));
    if v_count < array_length(v_players, 1) then return json_build_object('error', 'line_changed'); end if;
  end if;
  update public.queue_entries set status = 'playing', called_at = now(), target_court_id = p_court_id
  where session_id = p_session_id and player_id = any (v_players) and status in ('waiting', 'called', 'on_break', 'playing');
  if not p_from_queue then
    insert into public.queue_entries (session_id, player_id, status, called_at, target_court_id)
    select p_session_id, x, 'playing', now(), p_court_id from unnest(v_players) x
    where not exists (select 1 from public.queue_entries q where q.session_id = p_session_id and q.player_id = x and q.status <> 'left')
    on conflict (session_id, player_id) where status <> 'left' do nothing;
  end if;
  insert into public.matches (session_id, court_id, format, status, team_a_score, team_b_score, started_at)
  values (p_session_id, p_court_id,
    case when array_length(v_team_a, 1) = 2 then 'doubles'::public.match_format else 'singles'::public.match_format end,
    'in_progress', 0, 0, now())
  returning id into v_match_id;
  insert into public.match_players (match_id, player_id, team, created_at)
  select v_match_id, t.x, t.team, clock_timestamp()
  from (select x, 'team_a'::public.match_team as team, i from unnest(v_team_a) with ordinality a(x, i)
        union all
        select x, 'team_b'::public.match_team, 10 + i from unnest(v_team_b) with ordinality b(x, i)) t
  order by t.i;
  update public.courts set status = 'occupied', current_match_id = v_match_id, updated_at = now() where id = p_court_id;
  if p_up_next_id is not null then delete from public.up_next_matches where id = p_up_next_id; end if;
  return json_build_object('match_id', v_match_id);
end;
$function$;

revoke execute on function public.start_match(uuid, uuid, uuid[], uuid[], boolean, uuid, boolean) from public, anon;
grant execute on function public.start_match(uuid, uuid, uuid[], uuid[], boolean, uuid, boolean) to authenticated;

-- ------------------------------------------------------------------------------

drop function public.replace_match_player(uuid, uuid, uuid);

create function public.replace_match_player(p_match_id uuid, p_out uuid, p_in uuid, p_from_break boolean default false)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_session uuid; v_court uuid; v_status public.match_status;
  v_in_entry uuid; v_err text; v_ids uuid[]; v_before jsonb; v_unpaired uuid[]; v_change uuid;
begin
  if not public.is_admin() then return json_build_object('error', 'not_admin'); end if;
  select session_id into v_session from public.matches where id = p_match_id;
  if not found then return json_build_object('error', 'not_found'); end if;
  perform 1 from public.sessions where id = v_session for update;
  select status, court_id into v_status, v_court from public.matches where id = p_match_id for update;
  if v_status <> 'in_progress' then return json_build_object('error', 'game_not_live'); end if;
  if not exists (select 1 from public.match_players where match_id = p_match_id and player_id = p_out) then
    return json_build_object('error', 'not_in_game');
  end if;
  select o_entry, o_error into v_in_entry, v_err from public._incoming_entry(v_session, p_in, p_from_break);
  if v_err is not null then return json_build_object('error', v_err); end if;
  v_ids := public._entries_with_partners(v_session, array[p_out, p_in]);
  v_before := public._court_snapshot(p_match_id, v_ids);
  update public.match_players set player_id = p_in where match_id = p_match_id and player_id = p_out;
  update public.queue_entries set status = 'playing', called_at = now(), target_court_id = v_court where id = v_in_entry;
  update public.queue_entries set status = 'waiting', joined_at = clock_timestamp(), called_at = null, target_court_id = null
  where session_id = v_session and player_id = p_out and status <> 'left';
  v_unpaired := public._unpair_split(v_session, p_match_id, array[p_out, p_in]);
  insert into public.court_changes (session_id, match_id, court_id, actor_id, kind, before, after)
  values (v_session, p_match_id, v_court, auth.uid(), 'replace', v_before, public._court_snapshot(p_match_id, v_ids))
  returning id into v_change;
  return json_build_object('change_id', v_change, 'unpaired', to_json(v_unpaired));
end;
$function$;

revoke execute on function public.replace_match_player(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.replace_match_player(uuid, uuid, uuid, boolean) to authenticated;

-- ------------------------------------------------------------------------------

drop function public.fill_match_slot(uuid, public.match_team, uuid);

create function public.fill_match_slot(p_match_id uuid, p_team public.match_team, p_player uuid, p_from_break boolean default false)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_session uuid; v_court uuid; v_status public.match_status; v_format public.match_format;
  v_entry uuid; v_err text; v_ids uuid[]; v_before jsonb; v_unpaired uuid[]; v_change uuid;
begin
  if not public.is_admin() then return json_build_object('error', 'not_admin'); end if;
  select session_id into v_session from public.matches where id = p_match_id;
  if not found then return json_build_object('error', 'not_found'); end if;
  perform 1 from public.sessions where id = v_session for update;
  select status, court_id, format into v_status, v_court, v_format from public.matches where id = p_match_id for update;
  if v_status <> 'in_progress' then return json_build_object('error', 'game_not_live'); end if;
  if (select count(*) from public.match_players where match_id = p_match_id and team = p_team)
     >= (case when v_format = 'doubles' then 2 else 1 end) then
    return json_build_object('error', 'slot_full');
  end if;
  select o_entry, o_error into v_entry, v_err from public._incoming_entry(v_session, p_player, p_from_break);
  if v_err is not null then return json_build_object('error', v_err); end if;
  v_ids := public._entries_with_partners(v_session, array[p_player]);
  v_before := public._court_snapshot(p_match_id, v_ids);
  insert into public.match_players (match_id, player_id, team, created_at) values (p_match_id, p_player, p_team, clock_timestamp());
  update public.queue_entries set status = 'playing', called_at = now(), target_court_id = v_court where id = v_entry;
  v_unpaired := public._unpair_split(v_session, p_match_id, array[p_player]);
  insert into public.court_changes (session_id, match_id, court_id, actor_id, kind, before, after)
  values (v_session, p_match_id, v_court, auth.uid(), 'fill', v_before, public._court_snapshot(p_match_id, v_ids))
  returning id into v_change;
  return json_build_object('change_id', v_change, 'unpaired', to_json(v_unpaired));
end;
$function$;

revoke execute on function public.fill_match_slot(uuid, public.match_team, uuid, boolean) from public, anon;
grant execute on function public.fill_match_slot(uuid, public.match_team, uuid, boolean) to authenticated;
