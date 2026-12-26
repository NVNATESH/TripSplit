-- Preserve the authenticated RPC signatures while keeping privileged implementations
-- outside the exposed API schema. Their membership and role checks still apply.
alter function public.command(text,uuid,jsonb) set schema private;
alter function public.snapshot(uuid) set schema private;

create function public.command(op text, t uuid, d jsonb default '{}'::jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select private.command(op,t,d) $$;

create function public.snapshot(t uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.snapshot(t) $$;

revoke all on function public.command(text,uuid,jsonb), public.snapshot(uuid),
  private.command(text,uuid,jsonb), private.snapshot(uuid) from public,anon;
grant execute on function public.command(text,uuid,jsonb), public.snapshot(uuid),
  private.command(text,uuid,jsonb), private.snapshot(uuid) to authenticated;

-- Evaluate the user ID once per query and preserve the existing ownership rules.
alter policy mine on public.profiles using (id = (select auth.uid()));
alter policy review on public.audit_logs using (
  exists (select 1 from public.trips t
          where t.id = audit_logs.trip_id and t.organizer = (select auth.uid()))
);
notify pgrst, 'reload schema';
