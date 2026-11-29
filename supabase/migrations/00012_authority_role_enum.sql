-- Phase 5/Portals: Add municipal 'authority' role to public.user_role enum.
-- Kept in its own migration so PostgreSQL commits the enum value before 00013 references it.
alter type public.user_role add value if not exists 'authority';
