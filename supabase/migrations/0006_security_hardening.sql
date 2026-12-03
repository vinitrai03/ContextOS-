-- ============================================================
-- ContextOS 0006: Harden function search_path and RPC execute grants
-- ============================================================

alter function public.my_email() set search_path = public;

revoke execute on function public.is_meeting_host(uuid) from anon, public;
revoke execute on function public.is_meeting_member(uuid) from anon, public;
revoke execute on function public.rls_auto_enable() from anon, public, authenticated;
