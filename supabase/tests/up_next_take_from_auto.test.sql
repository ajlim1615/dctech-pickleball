-- save_up_next_card may take players off automatic cards (they are deleted and
-- rebuilt later), but never off another hand-made card.
do $$
declare a uuid; p uuid[]; s uuid; r json; auto1 uuid; auto2 uuid; card uuid; card2 uuid;
begin
  a := pg_temp.itest_user('admin');
  select array_agg(pg_temp.itest_user()) into p from generate_series(1, 12);
  perform pg_temp.itest_as(a);
  s := pg_temp.itest_session(a);
  perform pg_temp.itest_line(s, p);

  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[1], p[2]), 'team_b', jsonb_build_array(p[3], p[4])),
    jsonb_build_object('team_a', jsonb_build_array(p[5], p[6]), 'team_b', jsonb_build_array(p[7], p[8]))
  ), public.up_next_line_version(s));
  if (r->>'ok') is null then raise exception 'FAIL setup auto: %', r; end if;
  select id into auto1 from public.up_next_matches where session_id = s and position = 1;
  select id into auto2 from public.up_next_matches where session_id = s and position = 2;

  -- A new card using players from auto card 2 only: card 2 goes, card 1 stays at 1.
  r := public.save_up_next_card(s, null, array[p[5], p[9]], array[p[10], p[11]], 2::smallint);
  card := (r->>'card_id')::uuid;
  if card is null then raise exception 'FAIL take_from_auto: %', r; end if;
  if exists (select 1 from public.up_next_matches where id = auto2) then raise exception 'FAIL auto2 kept'; end if;
  if (select position from public.up_next_matches where id = auto1) <> 1 then raise exception 'FAIL auto1 moved'; end if;
  if (select position from public.up_next_matches where id = card) <> 2 then raise exception 'FAIL new card position'; end if;
  if (select count(*) from public.up_next_matches where session_id = s) <> 2 then raise exception 'FAIL card count'; end if;

  -- Hand-made cards still keep their players.
  r := public.save_up_next_card(s, null, array[p[5]], array[p[12]], 2::smallint);
  if r->>'error' is distinct from 'in_other_card' then raise exception 'FAIL manual protected: %', r; end if;

  -- Editing an auto card itself (swap p1 for p12): the card stays and becomes manual.
  r := public.save_up_next_card(s, auto1, array[p[12], p[2]], array[p[3], p[4]], 2::smallint);
  if (r->>'card_id')::uuid is distinct from auto1 then raise exception 'FAIL edit auto: %', r; end if;
  if (select is_auto from public.up_next_matches where id = auto1) then raise exception 'FAIL edit auto still auto'; end if;

  -- Taking from an auto card in front of hand-made ones renumbers with no gaps.
  r := public.replace_auto_up_next(s, jsonb_build_array(
    jsonb_build_object('team_a', jsonb_build_array(p[1], p[6]), 'team_b', jsonb_build_array(p[7], p[8]))
  ), public.up_next_line_version(s));
  if (r->>'ok') is null then raise exception 'FAIL setup auto 2: %', r; end if;
  r := public.save_up_next_card(s, null, array[p[1]], array[]::uuid[], 2::smallint);
  card2 := (r->>'card_id')::uuid;
  if card2 is null then raise exception 'FAIL take 2: %', r; end if;
  if exists (select 1 from public.up_next_matches where session_id = s and is_auto) then raise exception 'FAIL auto left'; end if;
  if (select array_agg(position order by position) from public.up_next_matches where session_id = s) <> array[1, 2, 3]
    then raise exception 'FAIL positions: %', (select array_agg(position order by position) from public.up_next_matches where session_id = s); end if;

  raise exception 'ALL TESTS PASSED';
end $$;
