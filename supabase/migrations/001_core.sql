create table public.projects (
 id uuid primary key default gen_random_uuid(), slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null, description text not null, banner_path text not null default '/assets/banner_desktop.webp',
 mobile_banner_path text not null default '/assets/banner_mobile.webp', pdf_path text not null default '/downloads/Patas_na_Rua_Completo.pdf',
 active boolean not null default false, suggested_amounts integer[] not null default '{990,1990,2990,4990,6990,9990}', created_at timestamptz not null default now()
);
create table public.administrators(user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.administrators where user_id=auth.uid());$$;
revoke all on function public.is_admin() from public; grant execute on function public.is_admin() to authenticated, service_role;
create table public.contributions (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id), idempotency_key uuid not null,
 token_hash text not null, external_id uuid unique not null, provider_id text unique, amount integer not null check(amount between 100 and 1000000),
 fee integer check(fee>=0), net integer, method text not null default 'PIX' check(method='PIX'),
 status text not null default 'CREATING' check(status in ('CREATING','CREATION_UNKNOWN','PENDING','PAID','EXPIRED','FAILED','REFUNDED','DISPUTED','LOST')),
 dev_mode boolean not null, br_code text, qr_code text, expires_at timestamptz,
 created_at timestamptz not null default now(), confirmed_at timestamptz, source text, campaign text,
 marketing_consent boolean not null default false, tracking jsonb not null default '{}',
 unique(project_id,idempotency_key)
);
create index contributions_project_date on public.contributions(project_id,created_at desc);
create index contributions_project_paid on public.contributions(project_id,confirmed_at) where confirmed_at is not null;
create table public.payment_events (
 event_id text primary key, provider_id text not null, contribution_id uuid references public.contributions(id), event_type text not null,
 received_at timestamptz not null default now(), result text not null, body_hash text not null
);
create table public.downloads (id bigint generated always as identity primary key, project_id uuid not null references public.projects(id), created_at timestamptz not null default now());
create index downloads_project_date on public.downloads(project_id,created_at);
create table public.traffic_events(id uuid primary key,project_id uuid not null references public.projects(id),event_name text not null check(event_name in ('PageView','InitiateCheckout','PixCreated')),source text,campaign text,created_at timestamptz not null default now());
create table public.rate_limits(key text primary key, count integer not null, expires_at timestamptz not null);
create table public.meta_outbox(id text primary key, contribution_id uuid not null unique references public.contributions(id),status text not null default 'pending',attempts integer not null default 0,next_attempt_at timestamptz not null default now(),last_error text,created_at timestamptz not null default now());
create table public.upload_requests(id uuid primary key default gen_random_uuid(),project_id uuid not null references public.projects(id),path text not null unique,kind text not null check(kind in ('banner','pdf')),content_type text not null,completed boolean not null default false,created_at timestamptz not null default now());

alter table public.projects enable row level security;
alter table public.administrators enable row level security;
alter table public.contributions enable row level security;
alter table public.payment_events enable row level security;
alter table public.downloads enable row level security;
alter table public.traffic_events enable row level security;
alter table public.rate_limits enable row level security;
alter table public.meta_outbox enable row level security;
alter table public.upload_requests enable row level security;
create policy projects_public on public.projects for select to anon,authenticated using(active);
create policy projects_admin on public.projects for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy admin_self on public.administrators for select to authenticated using(user_id=auth.uid());
create policy contributions_admin on public.contributions for select to authenticated using(public.is_admin());
create policy events_admin on public.payment_events for select to authenticated using(public.is_admin());
create policy downloads_admin on public.downloads for select to authenticated using(public.is_admin());
create policy traffic_admin on public.traffic_events for select to authenticated using(public.is_admin());
-- Nenhuma política pública de escrita; as mutações financeiras são exclusivas do servidor.
grant select on public.projects to anon;
grant select on public.projects,public.administrators,public.contributions,public.payment_events,public.downloads,public.traffic_events to authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;

create function public.consume_rate(p_key text,p_limit integer,p_seconds integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 insert into rate_limits(key,count,expires_at) values(p_key,1,now()+make_interval(secs=>p_seconds))
 on conflict(key) do update set count=case when rate_limits.expires_at<=now() then 1 else rate_limits.count+1 end,
 expires_at=case when rate_limits.expires_at<=now() then now()+make_interval(secs=>p_seconds) else rate_limits.expires_at end returning count into n;
 return n<=p_limit;
end;$$;

create function public.apply_payment_event(p_event text,p_provider text,p_type text,p_amount integer,p_dev boolean,p_hash text) returns text language plpgsql security definer set search_path=public as $$
declare c contributions; target text; result text;
begin
 -- A transação trava a cobrança; IDs diferentes não duplicam a confirmação nem a outbox.
 select * into c from contributions where provider_id=p_provider for update;
 if not found then return 'deferred';end if;
 if exists(select 1 from payment_events where event_id=p_event) then return 'duplicate';end if;
 if c.amount<>p_amount or c.dev_mode<>p_dev then
  insert into payment_events values(p_event,p_provider,c.id,p_type,now(),'rejected',p_hash);return 'rejected';
 end if;
 target=case p_type when 'transparent.completed' then 'PAID' when 'transparent.refunded' then 'REFUNDED' when 'transparent.disputed' then 'DISPUTED' when 'transparent.lost' then 'LOST' else null end;
 if target is null then result='ignored';
 elsif target='PAID' and c.status in ('PAID','REFUNDED','DISPUTED','LOST') then result='ignored';
 elsif target='DISPUTED' and c.status in ('REFUNDED','LOST') then result='ignored';
 elsif target=c.status then result='ignored';
 else
  update contributions set status=target,confirmed_at=case when target='PAID' then coalesce(confirmed_at,now()) else confirmed_at end where id=c.id;
  if target='PAID' and c.marketing_consent then insert into meta_outbox(id,contribution_id) values('purchase-'||c.id,c.id) on conflict do nothing;end if;
  if target in ('REFUNDED','DISPUTED','LOST') then update meta_outbox set status='cancelled' where contribution_id=c.id and status<>'sent';end if;
  result='processed';
 end if;
 insert into payment_events values(p_event,p_provider,c.id,p_type,now(),result,p_hash);
 return result;
end;$$;

create function public.claim_meta_batch() returns setof public.meta_outbox language sql security definer set search_path=public as $$
 update meta_outbox set status='sending',attempts=attempts+1,next_attempt_at=now()+interval '5 minutes'
 where id in(select id from meta_outbox where status in ('pending','sending') and next_attempt_at<=now() and attempts<10 order by created_at for update skip locked limit 10) returning *;
$$;

create function public.dashboard(p_project uuid,p_start timestamptz,p_end timestamptz) returns jsonb language plpgsql security definer set search_path=public as $$
declare stats jsonb;begin
 if p_end<=p_start or p_end-p_start>interval '367 days' then raise exception 'Invalid period';end if;
 select jsonb_build_object(
 'total',coalesce(sum(amount) filter(where status='PAID'),0),
 'today',coalesce(sum(amount) filter(where status='PAID' and (confirmed_at at time zone 'America/Fortaleza')::date=(now() at time zone 'America/Fortaleza')::date),0),
 'last7',coalesce(sum(amount) filter(where status='PAID' and confirmed_at>=now()-interval '7 days'),0),
 'last30',coalesce(sum(amount) filter(where status='PAID' and confirmed_at>=now()-interval '30 days'),0),
 'periodTotal',coalesce(sum(amount) filter(where status='PAID' and confirmed_at>=p_start and confirmed_at<p_end),0),
 'confirmed',count(*) filter(where status='PAID' and confirmed_at>=p_start and confirmed_at<p_end),
 'average',coalesce(round(avg(amount) filter(where status='PAID' and confirmed_at>=p_start and confirmed_at<p_end)),0),
 'pending',count(*) filter(where status='PENDING' and expires_at>now()),
 'created',count(*) filter(where provider_id is not null and created_at>=p_start and created_at<p_end),
 'cohortPaid',count(*) filter(where status='PAID' and created_at>=p_start and created_at<p_end)
 ) into stats from contributions where project_id=p_project and not dev_mode;
 return stats||jsonb_build_object(
 'downloads',(select count(*) from downloads where project_id=p_project and created_at>=p_start and created_at<p_end),
 'testContributions',(select count(*) from contributions where project_id=p_project and dev_mode and created_at>=p_start and created_at<p_end),
 'daily',coalesce((select jsonb_agg(t order by t.day) from (select (confirmed_at at time zone 'America/Fortaleza')::date as day,sum(amount) as amount from contributions where project_id=p_project and not dev_mode and status='PAID' and confirmed_at>=p_start and confirmed_at<p_end group by 1)t),'[]'::jsonb),
 'campaigns',coalesce((select jsonb_agg(t) from (select coalesce(campaign,'Não informada') as label,sum(amount) as amount,count(*) as count from contributions where project_id=p_project and not dev_mode and status='PAID' and confirmed_at>=p_start and confirmed_at<p_end group by 1 order by 2 desc)t),'[]'::jsonb),
 'sources',coalesce((select jsonb_agg(t) from (select coalesce(source,'Não informada') as label,sum(amount) as amount,count(*) as count from contributions where project_id=p_project and not dev_mode and status='PAID' and confirmed_at>=p_start and confirmed_at<p_end group by 1 order by 2 desc)t),'[]'::jsonb));
end;$$;

create function public.maintenance() returns void language plpgsql security definer set search_path=public as $$begin
 update contributions set status='EXPIRED',br_code=null,qr_code=null where status='PENDING' and expires_at<now();
 update contributions set tracking='{}',br_code=null,qr_code=null where created_at<now()-interval '30 days';
 delete from rate_limits where expires_at<now();
 delete from traffic_events where created_at<now()-interval '90 days';
end;$$;
revoke all on function public.consume_rate(text,integer,integer),public.apply_payment_event(text,text,text,integer,boolean,text),public.claim_meta_batch(),public.dashboard(uuid,timestamptz,timestamptz),public.maintenance() from public,anon,authenticated;
grant execute on function public.consume_rate(text,integer,integer),public.apply_payment_event(text,text,text,integer,boolean,text),public.claim_meta_batch(),public.dashboard(uuid,timestamptz,timestamptz),public.maintenance() to service_role;

insert into public.projects(id,slug,name,description,active) values('d10a60e4-672f-4d29-8a61-0907aa0e47ba','patas-na-rua','Projeto Patas na Rua','Aprenda como ajudar cães em situação de rua, mesmo sem poder adotá-los.',true);
