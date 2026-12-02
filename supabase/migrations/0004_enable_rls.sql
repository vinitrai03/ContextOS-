-- ============================================================
-- ContextOS 0004: make sure row level security is ON for every table.
-- Without it the access rules from 0002 are ignored and every signed-in user sees every row.
-- Safe to run more than once.
-- ============================================================

alter table public.profiles             enable row level security;
alter table public.meetings             enable row level security;
alter table public.meeting_participants enable row level security;
alter table public.meeting_notes        enable row level security;
alter table public.tasks                enable row level security;
alter table public.decisions            enable row level security;
alter table public.broadcasts           enable row level security;
alter table public.transcript_lines     enable row level security;
alter table public.chat_messages        enable row level security;
alter table public.live_items           enable row level security;
alter table public.email_log            enable row level security;

-- Result: every row should say rls_on = true, and other_rules should be 0.
select c.relname as table_name,
       c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname like 'cx\_%') as our_rules,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname not like 'cx\_%') as other_rules
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
