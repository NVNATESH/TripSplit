-- TripSplit. All amounts are integer hundredths. Clients have no direct write access.
create schema if not exists private;
create table profiles(id uuid primary key references auth.users, name text not null check(length(trim(name)) between 1 and 80), avatar text, upi text check(upi is null or upi ~ '^[A-Za-z0-9._-]{2,100}@[a-zA-Z0-9.-]{2,60}$'));
create table trips(id uuid primary key, organizer uuid not null references profiles, name text not null check(length(trim(name)) between 1 and 90), destination text not null check(length(trim(destination)) between 1 and 120), start date not null, "end" date not null, currency text not null check(currency in ('INR','USD','EUR','GBP','AUD','SGD','AED')), cover text, completed boolean not null default false, archived boolean not null default false, revision int not null default 0, check("end">=start));
create table trip_members(id uuid primary key, trip_id uuid not null references trips, user_id uuid references profiles, name text not null check(length(trim(name)) between 1 and 80), expected bigint not null default 0 check(expected between 0 and 999999999999), unique(trip_id,user_id));
create table trip_invitations(id uuid primary key default gen_random_uuid(),trip_id uuid not null references trips, member_id uuid references trip_members, email text, expires timestamptz not null default now()+interval '7 days',used_by uuid references profiles);
create table fund_accounts(id uuid primary key default gen_random_uuid(),trip_id uuid not null references trips, member_id uuid not null unique references trip_members, active boolean not null default true);
create table categories(id uuid primary key default gen_random_uuid(), name text not null unique);
insert into categories(name) select unnest(array['Train','Flight','Bus','Metro','Taxi / Auto','Accommodation','Food','Snacks','Shopping','Entry Tickets','Entertainment','Medical','Miscellaneous','Total']);
create table budgets(id uuid primary key default gen_random_uuid(),trip_id uuid not null references trips, category text not null references categories(name),amount bigint not null check(amount between 0 and 999999999999),unique(trip_id,category));
create table ledger_entries(
 id uuid primary key, -- also the client-generated idempotency key
 trip_id uuid not null references trips,author uuid not null references profiles,kind text not null check(kind in ('Expense','Refund','Contribution','Advance','Loan','Repayment','Settlement','Reimbursement','Fund transfer','Contribution refund','Fund payout')),
 title text not null check(length(trim(title)) between 1 and 150),amount bigint not null check(amount between 1 and 999999999999),
 at timestamptz not null, method text, note text, location text,
 status text not null check(status in ('confirmed','pending','rejected','reversed')),replaces uuid unique references ledger_entries);
create table expenses(id uuid primary key references ledger_entries,category text not null references categories(name) check(category<>'Total'));
create table expense_payments(id uuid primary key default gen_random_uuid(),entry_id uuid not null references expenses,member_id uuid not null references trip_members, fund boolean not null,amount bigint not null check(amount>=0),unique(entry_id,member_id,fund));
create table expense_splits(id uuid primary key default gen_random_uuid(),entry_id uuid not null references expenses,member_id uuid not null references trip_members,amount bigint not null check(amount>=0),unique(entry_id,member_id));
create table financial_transactions(id uuid primary key references ledger_entries,sender uuid not null references trip_members,receiver uuid not null references trip_members);
create table contributions(id uuid primary key references financial_transactions);
create table settlements(id uuid primary key references financial_transactions);
create table refunds(id uuid primary key references expenses,original uuid not null references expenses);
create index refund_parent on refunds(original);
create table receipts(id uuid primary key default gen_random_uuid(),entry_id uuid not null unique references ledger_entries,path text not null);
create table notifications(id uuid primary key default gen_random_uuid(),trip_id uuid not null references trips, message text not null);
create table audit_logs(id uuid primary key default gen_random_uuid(),trip_id uuid not null references trips, actor uuid not null references profiles, action text not null, target uuid, details jsonb);
create function private.touch() returns trigger language plpgsql set search_path=public,pg_temp as $$begin new.updated_at=clock_timestamp(); return new; end$$;
do $$declare t text;
begin
 foreach t in array array['profiles','trips','trip_members','trip_invitations','fund_accounts','categories','budgets','ledger_entries','expenses','expense_payments','expense_splits','financial_transactions','contributions','settlements','refunds','receipts','notifications','audit_logs'] loop
 execute format('alter table %I add created_at timestamptz not null default clock_timestamp(),add updated_at timestamptz not null default clock_timestamp(), enable row level security',t);
 execute format('create trigger stamp before update on %I for each row execute function private.touch()',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
 if t in ('trip_members','trip_invitations','fund_accounts','ledger_entries','notifications','audit_logs') then execute format('create index on %I(trip_id,created_at)',t); end if;
 end loop;
end$$;
create index on trip_members(user_id);
create function private.belongs(t uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from trip_members where trip_id=t and user_id=auth.uid())
$$;
grant usage on schema private to authenticated;
grant select on trips,profiles,notifications,audit_logs to authenticated;
create policy mine on profiles for select to authenticated using(id=auth.uid());
create policy mine on trips for select to authenticated using(private.belongs(id));
create policy mine on notifications for select to authenticated using(private.belongs(trip_id));
create policy review on audit_logs for select to authenticated using(exists(select from trips where id=trip_id and organizer=auth.uid()));
-- Each posting contributes to a member's credit or debits their physical cash holding.
create view private.postings as
 select l.trip_id,l.id,l.kind,l.status,p.member_id,p.fund,true payer,p.amount,case when kind='Refund' then -p.amount else p.amount end delta
 from ledger_entries l join expense_payments p on p.entry_id=l.id
 union all select l.trip_id,l.id,l.kind,l.status,s.member_id,false,false,s.amount,case when kind='Refund' then s.amount else -s.amount end from ledger_entries l join expense_splits s on s.entry_id=l.id
 union all select l.trip_id,l.id,l.kind,l.status,f.sender,l.kind in ('Fund transfer','Contribution refund','Reimbursement','Fund payout'),true,l.amount,l.amount from ledger_entries l join financial_transactions f using(id)
 union all select l.trip_id,l.id,l.kind,l.status,f.receiver,l.kind in ('Contribution','Fund transfer'),false,l.amount,-l.amount from ledger_entries l join financial_transactions f using(id);
create view private.balances as select trip_id,member_id,fund,sum(delta) net from private.postings where status='confirmed' group by trip_id,member_id,fund;
create function private.validate(t uuid) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(select from private.balances where trip_id=t and fund and net>0) then raise exception 'Insufficient money with this custodian';end if;
 if exists(select from private.postings where trip_id=t and not fund and status='confirmed' and kind in ('Contribution','Contribution refund') group by member_id having sum(delta)<0) then raise exception 'Return exceeds contribution'; end if;
 if (select coalesce(sum(net),0) from private.balances where trip_id=t)<>0 or (select sum(amount) from ledger_entries where trip_id=t and status='confirmed')>9007199254740991 then raise exception 'Unbalanced ledger or limit exceeded';end if;
 if exists(select from refunds r join ledger_entries l on l.id=r.id join ledger_entries o on o.id=r.original where l.trip_id=t and l.status='confirmed' and o.status<>'confirmed') or
 exists(select from private.postings p left join refunds r on r.id=p.id where p.trip_id=t and p.status='confirmed' and p.kind in ('Expense','Refund') group by coalesce(r.original,p.id),p.payer,p.member_id,p.fund having sum(case when kind='Refund' then -amount else amount end)<0) then raise exception 'Refund exceeds original expense allocation';end if;
end$$;
create function private.check_payment(t uuid,e uuid) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 if exists(select from private.postings p left join private.balances b using(trip_id,member_id,fund) where p.id=e and p.trip_id=t and p.kind in ('Settlement','Fund payout') and p.amount>coalesce(case when p.payer then -b.net else b.net end,0)) then raise exception 'Payment exceeds outstanding balance';end if;
end$$;
create function public.snapshot(t uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select to_jsonb(a)||jsonb_build_object(
 'members',(select jsonb_agg(jsonb_build_object('id',m.id,'user_id',m.user_id,'name',coalesce(p.name,m.name),'avatar',p.avatar,'upi',p.upi,'expected',m.expected,'custodian',coalesce(f.active,false)) order by m.created_at,m.id) from trip_members m left join profiles p on p.id=m.user_id left join fund_accounts f on f.member_id=m.id where m.trip_id=t),
 'budgets',coalesce((select jsonb_object_agg(category,amount) from budgets where trip_id=t),'{}'),
 'entries',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('category',x.category,'proof',c.path,'original',r.original,'pay',b.pay,'share',b.share) order by l.created_at)
 from ledger_entries l left join expenses x using(id) left join refunds r using(id) left join receipts c on c.entry_id=l.id join
 (select id,jsonb_object_agg(case when fund then '@' else '' end||member_id::text,amount) filter(where payer) pay,jsonb_object_agg(case when fund then '@' else '' end||member_id::text,amount) filter(where not payer) share from private.postings where trip_id=t group by id)b on b.id=l.id
 where l.trip_id=t),'[]')) from trips a where a.id=t and private.belongs(t)
$$;

create function private.post(t uuid,d jsonb,admin boolean) returns void language plpgsql set search_path=public,pg_temp as $$
declare
 e uuid:=(d->>'id')::uuid;k text:=d->>'kind'; u uuid:=auth.uid(); old_id uuid:=(d->>'replaces')::uuid;
 n bigint:=(d->>'amount')::bigint; p jsonb:=d->'pay';s jsonb:=d->'share'; a text;b text; x record;
begin
 if exists(select from ledger_entries where id=e and trip_id=t and author=u) then return;end if;
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(s) is distinct from 'object' or p='{}' or s='{}' then raise exception 'Missing payments or participants';end if;
 if (select sum(value::bigint) from jsonb_each_text(p))<>n or (select sum(value::bigint) from jsonb_each_text(s))<>n then raise exception 'Payments and shares must match';end if;
 for x in select * from jsonb_each_text(p) union all select * from jsonb_each_text(s) loop
 if x.value is null or x.value::bigint<0 or not exists(select from trip_members m where m.trip_id=t and (m.id::text=x.key or ('@'||m.id::text=x.key and exists(select from fund_accounts f where f.member_id=m.id and (active or k='Refund'))))) then raise exception 'Invalid member, custodian or amount'; end if;
 end loop;
 if old_id is not null then
 update ledger_entries set status='reversed' where trip_id=t and id=old_id and (author=u or admin) and kind='Expense' and k='Expense' and status='confirmed';
 if not found then raise exception 'Cannot replace this expense'; end if;
 end if;
 insert into ledger_entries(id,trip_id,author,kind,title,amount,at,method,note,location,status,replaces) values(e,t,u,k,d->>'title',n,(d->>'at')::timestamptz,d->>'method',d->>'note',d->>'location',case when k in ('Expense','Refund') then 'confirmed' else 'pending' end,old_id);
 if k in ('Expense','Refund') then
 insert into expenses(id,category) values(e,d->>'category');
 insert into expense_payments(entry_id,member_id,fund,amount) select e,ltrim(key,'@')::uuid,left(key,1)='@',value::bigint from jsonb_each_text(p);
 insert into expense_splits(entry_id,member_id,amount) select e,key::uuid,value::bigint from jsonb_each_text(s);
 if k='Refund' then
 insert into refunds(id,original) select e,l.id from ledger_entries l join expenses ex using(id) where l.id=(d->>'original')::uuid and l.trip_id=t and l.kind='Expense' and ex.category=d->>'category' and (l.author=u or admin);
 if not found then raise exception 'Cannot refund this expense'; end if;
 end if;
 else
 select key into strict a from jsonb_each(p);select key into strict b from jsonb_each(s);
 if a=b or (left(a,1)='@')<>(k in ('Fund transfer','Contribution refund','Reimbursement','Fund payout')) or (left(b,1)='@')<>(k in ('Contribution','Fund transfer')) then raise exception 'Invalid transfer';end if;
 insert into financial_transactions(id,sender,receiver) values(e,ltrim(a,'@')::uuid,ltrim(b,'@')::uuid);
 if k='Contribution' then insert into contributions(id) values(e);end if;
 if k in ('Settlement','Fund payout') then insert into settlements(id) values(e); perform private.check_payment(t,e);end if;
 if exists(select from private.postings z join trip_members m on m.id=z.member_id where z.id=e and not z.payer and (m.user_id=u or (m.user_id is null and admin))) and d->>'status'='confirmed' then
 update ledger_entries set status='confirmed' where id=e;
 end if;
 end if;
 if nullif(d->>'proof','') is not null then
 if split_part(d->>'proof','/',1)<>t::text or not exists(select from storage.objects where bucket_id='proofs' and name=d->>'proof' and (owner_id=u::text or exists(select from receipts where entry_id=old_id and path=d->>'proof'))) then raise exception 'Invalid attachment';end if;
 insert into receipts(entry_id,path) values(e,d->>'proof');end if;
 perform private.validate(t);
end$$;
create function public.command(op text,t uuid,d jsonb default '{}') returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 u uuid:=auth.uid(); admin boolean; a trips%rowtype; inv trip_invitations%rowtype;
 m jsonb; x record; target_id uuid:=(d->>'id')::uuid; token uuid; person text;
begin
 if u is null then raise exception 'Sign in to continue';end if;
 if op='profile' then
 insert into profiles(id,name,avatar,upi) values(u,d->>'name',d->>'avatar',nullif(d->>'upi','')) on conflict(id) do update set name=excluded.name,avatar=excluded.avatar,upi=excluded.upi;
 update trips set revision=revision+1 where private.belongs(id);return u;
 end if;
 select name into person from profiles where id=u;
 if person is null then raise exception 'Create your profile first';end if;
 if op='join' then
 select * into inv from trip_invitations where id=t and used_by is null and expires>now() for update;
 if not found or (inv.email is not null and not exists(select from auth.users where id=u and lower(email)=lower(inv.email) and email_confirmed_at is not null)) then raise exception 'Invitation invalid, expired or intended for another account';end if;
 t=inv.trip_id;
 end if;
 if op='create' then
 insert into trips(id,organizer,name,destination,start,"end",currency,cover) values(t,u,d->>'name',d->>'destination',(d->>'start')::date,(d->>'end')::date,d->>'currency',d->>'cover');
 for m in select value from jsonb_array_elements(d->'members') loop
 insert into trip_members(id,trip_id,user_id,name,expected) values((m->>'id')::uuid,t,case when m->>'user_id'=u::text then u end,m->>'name',(m->>'expected')::bigint);
 if (m->>'custodian')::boolean then insert into fund_accounts(trip_id,member_id) values(t,(m->>'id')::uuid);end if;
 end loop;
 if not private.belongs(t) then raise exception 'Missing organizer';end if;
 end if;
 -- All writes on a trip serialize here, including receipt confirmations.
 select * into a from trips where id=t for update;
 if not found or (op<>'join' and not private.belongs(t)) then raise exception 'Trip unavailable';end if;
 admin=a.organizer=u;
 if op not in ('join','post','confirm','reject','reverse') and not admin then raise exception 'Organizer only';end if;
 if a.completed and op<>'archive' then raise exception 'This trip is complete';end if;
 if op='join' then
 if inv.member_id is null then insert into trip_members(id,trip_id,user_id,name) values(gen_random_uuid(),t,u,person);
 else update trip_members set user_id=u where id=inv.member_id and trip_id=t and user_id is null;
 if not found then raise exception 'Already claimed';end if;end if;
 update trip_invitations set used_by=u where id=inv.id;
 elsif op='invite' then
 if target_id is not null and not exists(select from trip_members where id=target_id and trip_id=t and user_id is null) then raise exception 'Choose an unregistered member';end if;
 insert into trip_invitations(trip_id,member_id,email) values(t,target_id,nullif(trim(d->>'email'),'')) returning id into token;
 elsif op='member' then
 insert into trip_members(id,trip_id,name,expected) values(target_id,t,d->>'name',(d->>'expected')::bigint)
 on conflict(id) do update set name=excluded.name,expected=excluded.expected where trip_members.trip_id=t;
 if not found then raise exception 'Unknown member';end if;
 if not (d->>'custodian')::boolean and exists(select from private.balances where trip_id=t and member_id=target_id and fund and net<>0) then raise exception 'Transfer remaining funds first';end if;
 insert into fund_accounts(trip_id,member_id,active) values(t,target_id,(d->>'custodian')::boolean) on conflict(member_id) do update set active=excluded.active;
 elsif op in ('budget','create') then
 for x in select * from jsonb_each_text(d->'budgets') loop
 insert into budgets(trip_id,category,amount) values(t,x.key,x.value::bigint) on conflict(trip_id,category) do update set amount=excluded.amount;
 end loop;
 elsif op='settings' then update trips set name=d->>'name',destination=d->>'destination',start=(d->>'start')::date,"end"=(d->>'end')::date,cover=d->>'cover' where id=t;
 elsif op='archive' then update trips set archived=not archived where id=t;
 elsif op='complete' then
 if exists(select from private.balances where trip_id=t and net<>0) or exists(select from ledger_entries where trip_id=t and status='pending') then raise exception 'Resolve all pending payments and balances first';end if;
 update trips set completed=true where id=t;
 elsif op='post' then
 if exists(select from ledger_entries where id=target_id and trip_id=t and author=u) then return t;end if;
 perform private.post(t,d,admin);
 elsif op in ('confirm','reject','reverse') then
 if op='confirm' then perform private.check_payment(t,target_id);end if;
 update ledger_entries l set status=case op when 'confirm' then 'confirmed' when 'reject' then 'rejected' else 'reversed' end
 where l.trip_id=t and l.id=target_id and
 ((op='reverse' and l.status='confirmed' and (admin or (l.author=u and l.kind in ('Expense','Refund')))) or
 (op in ('confirm','reject') and l.status='pending' and ((op='reject' and (admin or l.author=u)) or exists(select from financial_transactions f join trip_members r on r.id=f.receiver where f.id=l.id and (r.user_id=u or (r.user_id is null and admin))))));
 if not found then raise exception 'Only the recipient can confirm, or status already changed';end if;
 perform private.validate(t);
 else raise exception 'Unknown command';end if;
 insert into audit_logs(trip_id,actor,action,target,details) values(t,u,op,target_id,d-'email');
 insert into notifications(trip_id,message) values(t,person||' · '||case op when 'post' then d->>'title' when 'confirm' then 'Payment confirmed' when 'join' then 'Joined the trip' else initcap(op)||' · '||a.name end);
 update trips set revision=revision+1 where id=t;
 return coalesce(token,t);
end$$;
revoke execute on all functions in schema private from public;
grant execute on function private.belongs(uuid) to authenticated;
revoke all on function command(text,uuid,jsonb),snapshot(uuid) from public,anon;
grant execute on function command(text,uuid,jsonb),snapshot(uuid) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('proofs','proofs',false,5242880,array['image/png','image/jpeg','image/webp','application/pdf']),
 ('pictures','pictures',true,3145728,array['image/png','image/jpeg','image/webp']);
create policy upload_picture on storage.objects for insert to authenticated with check(bucket_id='pictures' and split_part(name,'/',1)=auth.uid()::text);
create policy attach on storage.objects for insert to authenticated with check(bucket_id='proofs' and private.belongs(split_part(name,'/',1)::uuid));
create policy view_proof on storage.objects for select to authenticated using(bucket_id='proofs' and private.belongs(split_part(name,'/',1)::uuid));
alter publication supabase_realtime add table trips;
