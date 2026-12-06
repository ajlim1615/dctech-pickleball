-- Run inside a transaction that is rolled back.
begin;
do $$
declare
  a record;
  b record;
begin
  select id, email into a from public.profiles where lower(email) <> 'admin@dctechmicro.com' order by email limit 1;
  select id, email into b from public.profiles where id <> a.id and lower(email) <> 'admin@dctechmicro.com' order by email limit 1;

  update auth.users set email = 'sync.test@dctechmicro.com' where id = a.id;
  if (select email from public.profiles where id = a.id) <> 'sync.test@dctechmicro.com' then
    raise exception 'profile email did not follow the login email';
  end if;

  begin
    update auth.users set email = b.email where id = a.id;
    raise exception 'taking another account''s email was allowed';
  exception when unique_violation then null;
  end;

  if (select email from public.profiles where id = a.id) <> 'sync.test@dctechmicro.com'
     or (select email from auth.users where id = a.id) <> 'sync.test@dctechmicro.com'
     or (select email from public.profiles where id = b.id) <> b.email then
    raise exception 'a refused change left something altered';
  end if;
end $$;
rollback;
