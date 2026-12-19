do $$
declare a uuid; p uuid[]; s uuid; c1 uuid; c2 uuid; m uuid; m2 uuid; r json; t1 timestamptz;
begin
  a := pg_temp.itest_user('admin');
  select array_agg(pg_temp.itest_user()) into p from generate_series(1, 12);
  perform pg_temp.itest_as(a);
  s := pg_temp.itest_session(a);
  c1 := pg_temp.itest_court('itest A', 901);
  c2 := pg_temp.itest_court('itest B', 902);
  perform pg_temp.itest_line(s, p);
  m := (public.start_match(s, c1, array[p[1], p[2]], array[p[3], p[4]], true)->>'match_id')::uuid;
  m2 := (public.start_match(s, c2, array[p[5], p[6]], array[p[7], p[8]], true)->>'match_id')::uuid;

  -- call_bumps_roster
  update public.queue_entries set called_at = now() - interval '10 minutes'
  where session_id = s and status = 'playing';
  r := public.call_court_players(m);
  if r->>'error' is not null then raise exception 'FAIL call_bumps_roster: %', r; end if;
  if json_array_length(r->'players') <> 4 then raise exception 'FAIL call_bumps_roster players: %', r; end if;
  if json_array_length(r->'team_a') <> 2 or json_array_length(r->'team_b') <> 2 then raise exception 'FAIL call_bumps_roster teams: %', r; end if;
  if (r->>'court_id')::uuid is distinct from c1 then raise exception 'FAIL call_bumps_roster court: %', r; end if;
  if (select count(*) from public.queue_entries
      where session_id = s and status = 'playing' and player_id = any(p[1:4])
        and called_at > now() - interval '1 minute') <> 4
    then raise exception 'FAIL call_bumps_roster called_at'; end if;

  -- call_other_court_untouched
  if exists (select 1 from public.queue_entries
             where session_id = s and status = 'playing' and player_id = any(p[5:8])
               and called_at > now() - interval '1 minute')
    then raise exception 'FAIL call_other_court_untouched'; end if;

  -- call_twice_changes_again
  select called_at into t1 from public.queue_entries where session_id = s and player_id = p[1] and status = 'playing';
  perform public.call_court_players(m);
  if (select called_at from public.queue_entries where session_id = s and player_id = p[1] and status = 'playing') <= t1
    then raise exception 'FAIL call_twice_changes_again'; end if;

  -- call_skips_swapped_out
  r := public.replace_match_player(m, p[1], p[9]);
  if r->>'error' is not null then raise exception 'FAIL replace setup: %', r; end if;
  update public.queue_entries set called_at = null where session_id = s and player_id = p[1] and status <> 'left';
  update public.queue_entries set called_at = null where session_id = s and player_id = p[9] and status <> 'left';
  perform public.call_court_players(m);
  if (select called_at from public.queue_entries where session_id = s and player_id = p[1] and status <> 'left') is not null
    then raise exception 'FAIL call_skips_swapped_out out'; end if;
  if (select called_at from public.queue_entries where session_id = s and player_id = p[9] and status <> 'left') is null
    then raise exception 'FAIL call_skips_swapped_out in'; end if;

  -- call_not_live
  r := public.cancel_match(m2);
  if r->>'error' is not null then raise exception 'FAIL cancel setup: %', r; end if;
  r := public.call_court_players(m2);
  if r->>'error' is distinct from 'game_not_live' then raise exception 'FAIL call_not_live: %', r; end if;

  -- call_not_found
  r := public.call_court_players(gen_random_uuid());
  if r->>'error' is distinct from 'not_found' then raise exception 'FAIL call_not_found: %', r; end if;

  -- call_not_admin
  perform pg_temp.itest_as(p[10]);
  r := public.call_court_players(m);
  if r->>'error' is distinct from 'not_admin' then raise exception 'FAIL call_not_admin: %', r; end if;

  raise exception 'ALL TESTS PASSED';
end $$;
