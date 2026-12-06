-- Admins can pick an on-break player (p_from_break), in Choose Players, Replace and Fill slot.
do $$
declare a uuid; p uuid[]; s uuid; c1 uuid; c2 uuid; c3 uuid; m uuid; m2 uuid; r json; ch uuid; outsider uuid;
begin
  a := pg_temp.itest_user('admin');
  select array_agg(pg_temp.itest_user()) into p from generate_series(1, 12);
  outsider := pg_temp.itest_user();
  perform pg_temp.itest_as(a);
  s := pg_temp.itest_session(a);
  c1 := pg_temp.itest_court('itest A', 901);
  c2 := pg_temp.itest_court('itest B', 902);
  c3 := pg_temp.itest_court('itest C', 903);
  perform pg_temp.itest_line(s, p);
  update public.queue_entries set status = 'on_break' where session_id = s and player_id in (p[9], p[10], p[11]);

  -- one procedure each (no overload left behind), same grants as before
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('start_match', 'replace_match_player', 'fill_match_slot', '_incoming_entry')) <> 4
     then raise exception 'FAIL one_overload_each'; end if;
  if not has_function_privilege('authenticated', 'public.start_match(uuid, uuid, uuid[], uuid[], boolean, uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.start_match(uuid, uuid, uuid[], uuid[], boolean, uuid, boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.replace_match_player(uuid, uuid, uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.replace_match_player(uuid, uuid, uuid, boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.fill_match_slot(uuid, public.match_team, uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public.fill_match_slot(uuid, public.match_team, uuid, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public._incoming_entry(uuid, uuid, boolean)', 'execute')
     or has_function_privilege('anon', 'public._incoming_entry(uuid, uuid, boolean)', 'execute')
     then raise exception 'FAIL grants'; end if;

  -- start_refused_without_flag (old 5-argument call shape)
  r := public.start_match(s, c1, array[p[1], p[2]], array[p[3], p[9]], true);
  if r->>'error' is distinct from 'line_changed' then raise exception 'FAIL start_refused_without_flag: %', r; end if;

  -- start_from_break
  r := public.start_match(s, c1, array[p[1], p[2]], array[p[3], p[9]], true, null, true);
  m := (r->>'match_id')::uuid;
  if m is null then raise exception 'FAIL start_from_break: %', r; end if;
  if (select status from public.queue_entries where session_id = s and player_id = p[9] and status <> 'left') <> 'playing'
     then raise exception 'FAIL start_from_break entry'; end if;

  -- old 5-argument call shape still starts waiting players
  m2 := (public.start_match(s, c2, array[p[4], p[5]], array[p[6], p[7]], true)->>'match_id')::uuid;
  if m2 is null then raise exception 'FAIL start_old_shape'; end if;

  -- start with the flag: a busy player and a player not in the line are still refused
  r := public.start_match(s, c3, array[p[1], p[10]], array[p[11], p[12]], true, null, true);
  if r->>'error' is distinct from 'player_busy' then raise exception 'FAIL start_flag_busy: %', r; end if;
  r := public.start_match(s, c3, array[outsider, p[10]], array[p[11], p[12]], true, null, true);
  if r->>'error' is distinct from 'line_changed' then raise exception 'FAIL start_flag_not_in_line: %', r; end if;

  -- replace_refused_without_flag (old 3-argument call shape)
  r := public.replace_match_player(m, p[1], p[10]);
  if r->>'error' is distinct from 'not_waiting' then raise exception 'FAIL replace_refused_without_flag: %', r; end if;

  -- replace_from_break, then undo puts them back on their break
  r := public.replace_match_player(m, p[1], p[10], true);
  ch := (r->>'change_id')::uuid;
  if ch is null then raise exception 'FAIL replace_from_break: %', r; end if;
  if not exists (select 1 from public.match_players where match_id = m and player_id = p[10])
     or (select status from public.queue_entries where session_id = s and player_id = p[10] and status <> 'left') <> 'playing'
     or (select status from public.queue_entries where session_id = s and player_id = p[1] and status <> 'left') <> 'waiting'
     then raise exception 'FAIL replace_from_break state'; end if;
  r := public.undo_court_change(ch);
  if r->>'change_id' is null then raise exception 'FAIL undo_replace_from_break: %', r; end if;
  if (select status from public.queue_entries where session_id = s and player_id = p[10] and status <> 'left') <> 'on_break'
     or (select status from public.queue_entries where session_id = s and player_id = p[1] and status <> 'left') <> 'playing'
     or exists (select 1 from public.match_players where match_id = m and player_id = p[10])
     then raise exception 'FAIL undo_replace_from_break state'; end if;

  -- with the flag: a player in another live game, and a player not in the line, are still refused
  update public.queue_entries set status = 'on_break' where session_id = s and player_id = p[5];
  r := public.replace_match_player(m, p[1], p[5], true);
  if r->>'error' is distinct from 'player_busy' then raise exception 'FAIL replace_flag_busy: %', r; end if;
  update public.queue_entries set status = 'playing' where session_id = s and player_id = p[5];
  r := public.replace_match_player(m, p[1], outsider, true);
  if r->>'error' is distinct from 'not_waiting' then raise exception 'FAIL replace_flag_not_in_line: %', r; end if;

  -- fill: open a slot, refused without the flag, accepted with it, undo restores the break
  perform public.remove_match_player(m, p[2]);
  r := public.fill_match_slot(m, 'team_a', p[11]);
  if r->>'error' is distinct from 'not_waiting' then raise exception 'FAIL fill_refused_without_flag: %', r; end if;
  r := public.fill_match_slot(m, 'team_a', outsider, true);
  if r->>'error' is distinct from 'not_waiting' then raise exception 'FAIL fill_flag_not_in_line: %', r; end if;
  r := public.fill_match_slot(m, 'team_a', p[11], true);
  ch := (r->>'change_id')::uuid;
  if ch is null or not exists (select 1 from public.match_players where match_id = m and player_id = p[11] and team = 'team_a')
     or (select status from public.queue_entries where session_id = s and player_id = p[11] and status <> 'left') <> 'playing'
     then raise exception 'FAIL fill_from_break: %', r; end if;
  r := public.undo_court_change(ch);
  if r->>'change_id' is null
     or (select status from public.queue_entries where session_id = s and player_id = p[11] and status <> 'left') <> 'on_break'
     or exists (select 1 from public.match_players where match_id = m and player_id = p[11])
     then raise exception 'FAIL undo_fill_from_break: %', r; end if;

  -- old call shapes still work with waiting players
  r := public.fill_match_slot(m, 'team_a', p[12]);
  if r->>'change_id' is null then raise exception 'FAIL fill_old_shape: %', r; end if;
  r := public.replace_match_player(m, p[12], p[2]);
  if r->>'change_id' is null then raise exception 'FAIL replace_old_shape: %', r; end if;
  -- no-show still works (it calls _incoming_entry without the flag) and still refuses on-break picks
  r := public.swap_match_player(m2, p[4], 5, p[10]);
  if r->>'error' is distinct from 'not_waiting' then raise exception 'FAIL noshow_refuses_break: %', r; end if;
  r := public.swap_match_player(m2, p[4], 5, p[8]);
  if (r->>'replacement_id')::uuid is distinct from p[8] then raise exception 'FAIL noshow_old_shape: %', r; end if;

  raise exception 'ALL TESTS PASSED';
end $$;
