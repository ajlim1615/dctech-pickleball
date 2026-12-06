-- No-show keeps their place: swap_match_player used to reset joined_at on the
-- no-show's queue entry, sending them to the back of the line while their screen
-- said "Your place is saved". Only change: joined_at is left untouched.
-- (p_window_minutes stays; it is removed in a later release.)

create or replace function public.swap_match_player(p_match_id uuid, p_out uuid, p_window_minutes integer DEFAULT NULL::integer, p_in uuid DEFAULT NULL::uuid)
 returns json
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_session uuid; v_court uuid; v_status public.match_status;
  v_in uuid := p_in; v_entry uuid; v_err text; v_ids uuid[]; v_before jsonb; v_change uuid;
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
  if v_in is null then
    select q.player_id into v_in from public.queue_entries q
    where q.session_id = v_session and q.status = 'waiting' and not public.is_house_account(q.player_id)
      and not exists (select 1 from public.match_players mp2 join public.matches m2 on m2.id = mp2.match_id
                      where m2.status = 'in_progress' and mp2.player_id = q.player_id)
    order by q.joined_at, q.id limit 1;
    if v_in is null then return json_build_object('error', 'no_replacement'); end if;
  end if;
  select o_entry, o_error into v_entry, v_err from public._incoming_entry(v_session, v_in);
  if v_err is not null then return json_build_object('error', v_err); end if;
  v_ids := public._entries_with_partners(v_session, array[p_out, v_in]);
  v_before := public._court_snapshot(p_match_id, v_ids);
  update public.match_players set player_id = v_in where match_id = p_match_id and player_id = p_out;
  update public.queue_entries set status = 'playing', called_at = now(), target_court_id = v_court where id = v_entry;
  update public.queue_entries set status = 'on_break', called_at = null, target_court_id = null
  where session_id = v_session and player_id = p_out and status <> 'left';
  perform public._unpair_split(v_session, p_match_id, array[p_out, v_in]);
  insert into public.court_changes (session_id, match_id, court_id, actor_id, kind, before, after)
  values (v_session, p_match_id, v_court, auth.uid(), 'no_show', v_before, public._court_snapshot(p_match_id, v_ids))
  returning id into v_change;
  return json_build_object('replacement_id', v_in, 'change_id', v_change);
end;
$function$;

revoke execute on function public.swap_match_player(uuid, uuid, integer, uuid) from public, anon;
grant execute on function public.swap_match_player(uuid, uuid, integer, uuid) to authenticated;
