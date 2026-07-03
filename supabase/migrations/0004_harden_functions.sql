-- =============================================================================
-- 0004_harden_functions.sql
-- Security hardening from advisor findings (applied 2026-07-03).
-- handle_new_user() is a SECURITY DEFINER trigger function; it must fire only
-- from the auth.users trigger, never be callable via the REST /rpc endpoint.
-- =============================================================================
revoke execute on function public.handle_new_user() from anon, authenticated, public;
