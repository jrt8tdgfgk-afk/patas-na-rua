-- Aditiva: não altera nem remove os registros do checkout anterior.
create table public.guide_leads (
 id uuid primary key, project_id uuid not null references public.projects(id), name text not null,
 channel text not null check(channel in ('email','whatsapp')), contact text not null,
 consent_version text not null, consent_at timestamptz not null default now(), updates_consent boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.marketing_visitors (
 id uuid primary key, token_hash text not null, consent boolean not null, consent_version text not null,
 updated_at timestamptz not null default now(), tracking jsonb not null default '{}'
);
create table public.support_sessions (
 id uuid primary key, token_hash text not null, project_id uuid not null references public.projects(id),
 offer_id text not null, amount integer not null check(amount between 100 and 1000000),
 provider text not null check(provider='perfectpay'), billing text not null check(billing in ('single','monthly')),
 visitor_id uuid references public.marketing_visitors(id), created_at timestamptz not null default now()
);
create table public.support_receipts (
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id),
 provider text not null check(provider='perfectpay'), reference text not null,
 amount integer not null check(amount between 100 and 1000000), status text not null check(status in ('PAID','REFUNDED')),
 paid_at timestamptz not null, session_id uuid references public.support_sessions(id),
 verified_by uuid not null references auth.users(id), evidence text not null, created_at timestamptz not null default now(),
 unique(provider,reference)
);
create table public.support_receipt_audit (
 id bigint generated always as identity primary key, receipt_id uuid not null references public.support_receipts(id),
 actor uuid not null references auth.users(id), status text not null, evidence text not null, created_at timestamptz not null default now()
);
create table public.marketing_events (
 id text primary key, visitor_id uuid not null references public.marketing_visitors(id),
 event_name text not null check(event_name in ('PageView','InitiateCheckout','Purchase')),
 event_time timestamptz not null default now(), amount integer, source_path text not null default '/',
 receipt_id uuid references public.support_receipts(id), status text not null default 'pending' check(status in ('pending','sending','sent','cancelled')),
 attempts integer not null default 0, next_attempt_at timestamptz not null default now(),
 check((event_name='Purchase')=(receipt_id is not null))
);
create table public.transparency_entries (
 id uuid primary key, project_id uuid not null references public.projects(id), month text not null check(month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 income integer not null check(income>=0), expenses integer not null check(expenses>=0), description text not null,
 proofs jsonb not null default '[]', published boolean not null default false, updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(), unique(project_id,month)
);
alter table public.guide_leads enable row level security;
alter table public.marketing_visitors enable row level security;
alter table public.support_sessions enable row level security;
alter table public.support_receipts enable row level security;
alter table public.support_receipt_audit enable row level security;
alter table public.marketing_events enable row level security;
alter table public.transparency_entries enable row level security;
-- Nenhuma leitura ou escrita pública. APIs autenticam o admin; páginas só selecionam campos publicados.
revoke all on public.guide_leads,public.marketing_visitors,public.support_sessions,public.support_receipts,public.support_receipt_audit,public.marketing_events,public.transparency_entries from anon,authenticated;
grant all on public.guide_leads,public.marketing_visitors,public.support_sessions,public.support_receipts,public.support_receipt_audit,public.marketing_events,public.transparency_entries to service_role;
grant usage,select on sequence public.support_receipt_audit_id_seq to service_role;

create function public.record_support_receipt(p_project uuid,p_provider text,p_reference text,p_amount integer,p_paid timestamptz,p_session uuid,p_actor uuid,p_evidence text,p_status text) returns uuid
language plpgsql security definer set search_path=public as $$
declare r support_receipts; s support_sessions; receipt uuid; visitor uuid;
begin
 if not exists(select 1 from administrators where user_id=p_actor) then raise exception 'ADMIN_REQUIRED'; end if;
 if length(trim(p_evidence))<10 or p_paid>now()+interval '1 minute' then raise exception 'INVALID_EVIDENCE'; end if;
 if p_session is not null then
  select * into s from support_sessions where id=p_session;
  if not found or s.project_id<>p_project or s.amount<>p_amount or s.provider<>p_provider then raise exception 'SESSION_MISMATCH'; end if;
  visitor=s.visitor_id;
 end if;
 -- Serializa a mesma referência: duplicatas não criam outro recibo/Purchase.
 perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_reference,0));
 select * into r from support_receipts where provider=p_provider and reference=p_reference for update;
 if found then
  if r.project_id<>p_project or r.amount<>p_amount or r.session_id is distinct from p_session then raise exception 'RECEIPT_CONFLICT'; end if;
  if r.status=p_status then return r.id; end if;
  if r.status='REFUNDED' or p_status<>'REFUNDED' then raise exception 'INVALID_TRANSITION'; end if;
  update support_receipts set status='REFUNDED',verified_by=p_actor,evidence=p_evidence where id=r.id;
  update marketing_events set status='cancelled' where receipt_id=r.id and status<>'sent';
  receipt=r.id;
 else
  insert into support_receipts(project_id,provider,reference,amount,paid_at,session_id,verified_by,evidence,status)
   values(p_project,p_provider,p_reference,p_amount,p_paid,p_session,p_actor,p_evidence,p_status) returning id into receipt;
  if p_status='PAID' and visitor is not null and exists(select 1 from marketing_visitors where id=visitor and consent) then
   insert into marketing_events(id,visitor_id,event_name,event_time,amount,receipt_id)
    values('purchase-'||receipt,visitor,'Purchase',p_paid,p_amount,receipt) on conflict do nothing;
  end if;
 end if;
 insert into support_receipt_audit(receipt_id,actor,status,evidence) values(receipt,p_actor,p_status,p_evidence);
 return receipt;
end; $$;
revoke all on function public.record_support_receipt(uuid,text,text,integer,timestamptz,uuid,uuid,text,text) from public;
grant execute on function public.record_support_receipt(uuid,text,text,integer,timestamptz,uuid,uuid,text,text) to service_role;

create function public.claim_support_meta() returns setof public.marketing_events language sql security definer set search_path=public as $$
 update marketing_events set status='sending',attempts=attempts+1,next_attempt_at=now()+interval '5 minutes'
 where id in(select id from marketing_events where status in ('pending','sending') and next_attempt_at<=now() and attempts<10 order by event_time for update skip locked limit 20) returning *;
$$;
revoke all on function public.claim_support_meta() from public;
grant execute on function public.claim_support_meta() to service_role;

create function public.cleanup_support_data() returns void language plpgsql security definer set search_path=public as $$
begin
 delete from guide_leads where created_at < now()-interval '180 days';
 update marketing_visitors set tracking='{}',consent=false where updated_at < now()-interval '90 days';
 update marketing_events set status='cancelled' where status<>'sent' and visitor_id in(select id from marketing_visitors where not consent);
 delete from marketing_events where event_name<>'Purchase' and event_time<now()-interval '90 days';
end; $$;
revoke all on function public.cleanup_support_data() from public;
grant execute on function public.cleanup_support_data() to service_role;
