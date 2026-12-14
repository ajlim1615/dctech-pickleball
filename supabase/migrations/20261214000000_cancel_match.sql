-- ==============================================================================
-- Cancel an in-progress match on a live court:
--   * Marks the match as abandoned and frees the court (available, current_match_id = null).
--   * Returns all players in the match to the FRONT of the waiting line in stable
--     order, preserving any pair group_id so partners stay paired.
--   * Adds 'game_cancelled' to session_events_type_check for activity & admin audit.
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
  'game_start_failed', 'game_cancelled'
));

create or replace function public.cancel_match(p_match_id uuid)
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
  v_front timestamptz;
  v_base timestamptz;
  v_idx integer := 0;
  v_player uuid;
begin
  if not public.is_admin() then
    return json_build_object('error', 'not_admin');
  end if;

  select session_id into v_session from public.matches where id = p_match_id;
  if not found then
    return json_build_object('error', 'not_found');
  end if;

  -- Serialize all game-state changes within the session.
  perform 1 from public.sessions where id = v_session for update;

  select status, court_id into v_status, v_court
  from public.matches
  where id = p_match_id
  for update;

  if v_status <> 'in_progress' then
    return json_build_object('error', 'game_not_live');
  end if;

  select coalesce(array_agg(mp.player_id order by mp.created_at, mp.id), '{}')
    into v_players
  from public.match_players mp
  where mp.match_id = p_match_id;

  select coalesce(array_agg(mp.player_id order by mp.created_at, mp.id), '{}')
    into v_team_a
  from public.match_players mp
  where mp.match_id = p_match_id and mp.team = 'team_a';

  select coalesce(array_agg(mp.player_id order by mp.created_at, mp.id), '{}')
    into v_team_b
  from public.match_players mp
  where mp.match_id = p_match_id and mp.team = 'team_b';

  select min(joined_at) - interval '10 milliseconds' into v_front
  from public.queue_entries
  where session_id = v_session and status = 'waiting';

  v_base := coalesce(v_front, clock_timestamp());

  -- Return all match players to the front of the waiting line in stable order.
  foreach v_player in array v_players loop
    update public.queue_entries
    set
      status = 'waiting',
      joined_at = v_base + (v_idx * interval '1 millisecond'),
      called_at = null,
      target_court_id = null
    where session_id = v_session
      and player_id = v_player
      and status <> 'left';
    v_idx := v_idx + 1;
  end loop;

  update public.matches
  set status = 'abandoned', ended_at = now(), updated_at = now()
  where id = p_match_id;

  update public.courts
  set status = 'available', current_match_id = null, updated_at = now()
  where id = v_court and current_match_id = p_match_id;

  return json_build_object(
    'success', true,
    'abandoned', true,
    'players', to_json(v_players),
    'team_a', to_json(v_team_a),
    'team_b', to_json(v_team_b)
  );
end;
$$;

revoke execute on function public.cancel_match(uuid) from public, anon;
grant execute on function public.cancel_match(uuid) to authenticated;
