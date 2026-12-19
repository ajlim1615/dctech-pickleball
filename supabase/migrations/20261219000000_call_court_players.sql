-- ==============================================================================
-- Call the players on a live court again:
--   * Sets called_at on the current roster's 'playing' queue entries. That UPDATE
--     reaches each player's live queue listener, which shows the "You're up" alert.
--   * Uses clock_timestamp() so every call changes called_at, even twice in a row.
--   * Adds 'players_called' to session_events_type_check for the admin audit.
-- Locks the session row first. Call with the signed-in admin's client.
-- ==============================================================================

alter table public.session_events drop constraint session_events_type_check;
alter table public.session_events add constraint session_events_type_check check (type in (
  'session_started', 'session_ended', 'checked_in', 'checked_out',
  'joined_queue', 'left_queue', 'players_added', 'break_started', 'break_ended',
  'moved_in_queue', 'removed_from_queue', 'players_swapped',
  'game_started', 'game_result', 'result_corrected', 'no_show_swapped',
  'court_closed', 'court_reopened',
  'court_player_replaced', 'court_player_removed', 'court_teams_switched',
  'court_slot_filled', 'court_change_undone', 'up_next_edited',
  'game_start_failed', 'game_cancelled', 'players_called'
));

create or replace function public.call_court_players(p_match_id uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session uuid;
  v_court uuid;
  v_status public.match_status;
  v_players uuid[];
  v_team_a uuid[];
  v_team_b uuid[];
begin
  if not public.is_admin() then
    return json_build_object('error', 'not_admin');
  end if;

  select session_id into v_session from public.matches where id = p_match_id;
  if not found then
    return json_build_object('error', 'not_found');
  end if;

  -- Serialize with every other game-state change in the session.
  perform 1 from public.sessions where id = v_session for update;

  select status, court_id into v_status, v_court from public.matches where id = p_match_id;
  if v_status <> 'in_progress' then
    return json_build_object('error', 'game_not_live');
  end if;

  select coalesce(array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 'team_a'), '{}'),
         coalesce(array_agg(mp.player_id order by mp.player_id) filter (where mp.team = 'team_b'), '{}')
    into v_team_a, v_team_b
  from public.match_players mp
  where mp.match_id = p_match_id;
  v_players := v_team_a || v_team_b;

  update public.queue_entries
  set called_at = clock_timestamp()
  where session_id = v_session
    and status = 'playing'
    and player_id = any(v_players);

  return json_build_object(
    'players', to_json(v_players),
    'team_a', to_json(v_team_a),
    'team_b', to_json(v_team_b),
    'court_id', v_court
  );
end;
$$;

revoke execute on function public.call_court_players(uuid) from public, anon;
grant execute on function public.call_court_players(uuid) to authenticated;
