-- Revoke remaining direct write privileges from authenticated on profiles and issues_public
revoke insert, delete on public.profiles from authenticated;
revoke insert, update, delete on public.issues_public from authenticated;
