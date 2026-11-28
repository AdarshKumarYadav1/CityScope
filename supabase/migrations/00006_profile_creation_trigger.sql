-- Automatically create a profiles row when a new user is inserted into auth.users.
-- Fails the transaction if profile insertion fails so no user is ever created without a profile.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_lang_raw text;
  v_lang public.language_code;
begin
  v_full_name := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');
  v_lang_raw := new.raw_user_meta_data ->> 'language';

  if v_lang_raw in ('en', 'hi') then
    v_lang := v_lang_raw::public.language_code;
  else
    v_lang := 'en'::public.language_code;
  end if;

  insert into public.profiles (id, full_name, role, language)
  values (new.id, v_full_name, 'citizen'::public.user_role, v_lang);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
