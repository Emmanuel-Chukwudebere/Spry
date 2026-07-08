-- =============================================================================
-- 0009_harden_rls_auto_enable.sql
-- R14 pre-deploy hardening. Clears the two advisor WARNs
-- (0028/0029 anon|authenticated_security_definer_function_executable) for
-- public.rls_auto_enable by revoking EXECUTE from the exposed API roles.
--
-- WHY THIS IS SAFE: rls_auto_enable is an EVENT TRIGGER function
-- (RETURNS event_trigger). It is fired by Postgres's DDL event-trigger
-- machinery, NOT by a role's EXECUTE privilege, and it CANNOT be invoked via
-- PostgREST /rpc (event-trigger functions aren't callable as normal functions —
-- pg_event_trigger_ddl_commands() only works inside a trigger context). So the
-- anon/authenticated EXECUTE grant was meaningless, and revoking it does NOT
-- affect the auto-enable-RLS behaviour on new tables. It only removes the grant
-- the advisor (correctly, as a blanket rule) flags on SECURITY DEFINER funcs.
-- Apply AFTER 0008_jobs.sql. Fully transactional.
-- =============================================================================

revoke execute on function public.rls_auto_enable() from anon;
revoke execute on function public.rls_auto_enable() from authenticated;
revoke execute on function public.rls_auto_enable() from public;
