do $$
declare a uuid; p uuid[]; s uuid; r json; v text; c1 uuid; c2 uuid; c3 uuid; man uuid;
begin
  a := pg_temp.itest_user('admin');
  select array_agg(pg_temp.itest_user()) into p from generate_series(1, 16);
  perform pg_temp.itest_as(a);
  s := pg_temp.itest_session(a);
  perform pg_temp.itest_line(s, p);

  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[1], p[2]), 'team_b', jsonb_build_array(p[3], p[4]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[9], p[10]), 'team_b', jsonb_build_array(p[11], p[12]), 'per_side', 2)), v);
  if r->>'error' is not null then raise exception 'FAIL first build: %', r; end if;
  select id into c1 from public.up_next_matches where session_id = s and position = 1;
  select id into c2 from public.up_next_matches where session_id = s and position = 2;
  select id into c3 from public.up_next_matches where session_id = s and position = 3;

  -- unchanged_cards_keep_ids: only card 3 changes
  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[1], p[2]), 'team_b', jsonb_build_array(p[3], p[4]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[9], p[13]), 'team_b', jsonb_build_array(p[11], p[12]), 'per_side', 2)), v);
  if r->>'error' is not null then raise exception 'FAIL rebuild: %', r; end if;
  if (select position from public.up_next_matches where id = c1) is distinct from 1
     or (select position from public.up_next_matches where id = c2) is distinct from 2 then
    raise exception 'FAIL unchanged_cards_keep_ids';
  end if;
  if exists (select 1 from public.up_next_matches where id = c3) then raise exception 'FAIL changed_card_replaced'; end if;
  if (select count(*) from public.up_next_matches where session_id = s) <> 3 then raise exception 'FAIL count'; end if;
  if not exists (select 1 from public.up_next_matches m join public.up_next_players u on u.card_id = m.id
                 where m.session_id = s and m.position = 3 and u.player_id = p[13]) then
    raise exception 'FAIL new card 3';
  end if;

  -- same_players_other_slots_is_a_change: a team split differently is a new card
  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[1], p[3]), 'team_b', jsonb_build_array(p[2], p[4]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]), 'per_side', 2)), v);
  if r->>'error' is not null then raise exception 'FAIL resplit: %', r; end if;
  if exists (select 1 from public.up_next_matches where id = c1) then raise exception 'FAIL same_players_other_slots_is_a_change'; end if;
  if (select position from public.up_next_matches where id = c2) is distinct from 2 then raise exception 'FAIL card 2 kept'; end if;

  -- kept_card_moves_up: card 1 goes on court; the old card 2 becomes card 1 with the same id
  select id into c1 from public.up_next_matches where session_id = s and position = 1;
  r := public.start_match(s, (select pg_temp.itest_court('itest c1', 9001)), null, null, true, c1);
  if r->>'match_id' is null then raise exception 'FAIL start: %', r; end if;
  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[9], p[10]), 'team_b', jsonb_build_array(p[11], p[12]), 'per_side', 2)), v);
  if r->>'error' is not null then raise exception 'FAIL after start: %', r; end if;
  if (select position from public.up_next_matches where id = c2) is distinct from 1 then
    raise exception 'FAIL kept_card_moves_up: %', (select array_agg(id || ':' || position) from public.up_next_matches where session_id = s);
  end if;

  -- manual_card_untouched_and_positions_kept
  r := public.save_up_next_card(s, null, array[p[13], p[14]], array[p[15], p[16]], 2::smallint);
  man := (r->>'card_id')::uuid;
  update public.up_next_matches set position = 1 where id = man;
  update public.up_next_matches set position = position + 1 where session_id = s and is_auto;
  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]), 'per_side', 2),
    jsonb_build_object('team_a', jsonb_build_array(p[9], p[10]), 'team_b', jsonb_build_array(p[11], p[12]), 'per_side', 2)), v);
  if r->>'error' is not null then raise exception 'FAIL with manual: %', r; end if;
  if (select position from public.up_next_matches where id = man) <> 1
     or (select position from public.up_next_matches where id = c2) <> 2 then
    raise exception 'FAIL manual_card_untouched: %', (select array_agg(position || ':' || is_auto order by position) from public.up_next_matches where session_id = s);
  end if;
  if (select array_agg(position order by position) from public.up_next_matches where session_id = s) <> array[1, 2, 3] then
    raise exception 'FAIL positions';
  end if;

  -- stale version still refused
  v := public.up_next_line_version(s);
  update public.queue_entries set joined_at = now() where session_id = s and player_id = p[12];
  r := public.replace_auto_up_next(s, '[]'::jsonb, v);
  if r->>'error' is distinct from 'line_changed' then raise exception 'FAIL stale: %', r; end if;

  -- empty list clears autos, keeps manual
  v := public.up_next_line_version(s);
  r := public.replace_auto_up_next(s, '[]'::jsonb, v);
  if (select count(*) from public.up_next_matches where session_id = s) <> 1 or not exists (select 1 from public.up_next_matches where id = man) then
    raise exception 'FAIL empty';
  end if;

  raise exception 'ALL TESTS PASSED';
end $$;
