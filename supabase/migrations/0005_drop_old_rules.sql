-- ============================================================
-- ContextOS 0005: remove the old "allow everything" access rules.
-- Postgres lets a row through if ANY rule allows it, so these leftover rules
-- let every signed-in user see every meeting, task, note and broadcast.
-- Safe to run more than once.
-- ============================================================

-- Remove every rule on our tables that isn't one of ours (ours all start with "cx_")
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and left(policyname, 3) <> 'cx_'
             and tablename in ('profiles','meetings','meeting_participants','meeting_notes','tasks',
                               'decisions','broadcasts','transcript_lines','chat_messages','live_items','email_log') loop
    raise notice 'Removing old rule "%" on %', r.policyname, r.tablename;
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Result: every row should show other_rules = 0
select c.relname as table_name,
       c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and left(p.policyname, 3) = 'cx_') as our_rules,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and left(p.policyname, 3) <> 'cx_') as other_rules
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
