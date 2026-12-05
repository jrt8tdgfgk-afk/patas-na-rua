import { after } from 'next/server';
import { z } from 'zod';
import { db, rate } from './database';
import { AppError } from './domain';
import { actorKey, jsonBody, same, sameOrigin, tokenHash } from './security';
import { requireAdmin } from './auth';
import { checkoutFor, offerIds, supportOffers } from './support-offers';
import { leadSchema, receiptSchema, transparencySchema } from './support-schemas';
import { dispatchSupportMeta } from './support-meta';
const result=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function checked(r:any){if(r.error)throw new AppError(503,'SUPPORT_DATABASE','Serviço em preparação. Tente novamente mais tarde.');return r.data;}
const tokenSchema=z.string().regex(/^[a-f0-9]{64}$/);
const identity=z.object({id:z.uuid(),token:tokenSchema});
const trackSchema=z.object({fbp:z.string().max(200).regex(/^fb\.\d+\.\d+\.[\w.-]+$/).optional(),fbc:z.string().max(300).regex(/^fb\.\d+\.\d+\.[\w.-]+$/).optional()});
async function visitor(raw:unknown){const v=identity.parse(raw);const row=checked(await db().from('marketing_visitors').select('*').eq('id',v.id).maybeSingle());if(!row||!same(row.token_hash,tokenHash(v.token)))throw new AppError(401,'CONSENT_TOKEN','Consentimento não identificado.');return row;}
async function activeProject(id:string){const p=checked(await db().from('projects').select('id,slug').eq('id',id).eq('active',true).maybeSingle());if(!p)throw new AppError(404,'PROJECT','Projeto indisponível.');return p;}
function dispatch(){after(async()=>{try{await dispatchSupportMeta();}catch{console.error('SUPPORT_META_DISPATCH_FAILED');}});}

export async function supportApi(req:Request, path:string[]) {
 try {
  const route=path.join('/'),method=req.method;
  if(route==='webhooks/perfectpay')return result({code:'SIGNING_NOT_CONFIGURED',error:'Webhook indisponível. A confirmação é manual e autenticada.'},503);
  if(method!=='GET')sameOrigin(req);
  if(route==='support/leads'&&method==='POST') {
   const v=leadSchema.parse(await jsonBody(req));await activeProject(v.projectId);await rate('leads:'+actorKey(req),5,3600);
   checked(await db().from('guide_leads').upsert({id:v.id,project_id:v.projectId,name:v.name,channel:v.channel,contact:v.contact,consent_version:'guide-2026-12-05',updates_consent:v.updatesConsent},{onConflict:'id',ignoreDuplicates:true}));
   return result({ok:true});
  }
  if(route==='support/consent'&&method==='POST') {
   const v=identity.extend({consent:z.boolean(),tracking:trackSchema.optional()}).parse(await jsonBody(req));await rate('consent:'+actorKey(req),30,60);
   const existing=checked(await db().from('marketing_visitors').select('token_hash').eq('id',v.id).maybeSingle());
   if(existing&&!same(existing.token_hash,tokenHash(v.token)))throw new AppError(401,'CONSENT_TOKEN','Consentimento não identificado.');
   const row={id:v.id,token_hash:tokenHash(v.token),consent:v.consent,consent_version:'marketing-2026-12-05',updated_at:new Date().toISOString(),tracking:v.consent?{...v.tracking,userAgent:req.headers.get('user-agent')?.slice(0,500)}:{}};
   checked(existing?await db().from('marketing_visitors').update(row).eq('id',v.id):await db().from('marketing_visitors').insert(row));
   if(!v.consent){checked(await db().from('marketing_events').update({status:'cancelled'}).eq('visitor_id',v.id).neq('status','sent'));checked(await db().from('support_sessions').update({visitor_id:null}).eq('visitor_id',v.id));}
   return result({ok:true});
  }
  if(route==='support/events'&&method==='POST') {
   // Purchase e InitiateCheckout não podem ser criados arbitrariamente pelo navegador.
   const v=z.object({visitor:identity,eventId:z.uuid(),event:z.literal('PageView'),path:z.enum(['/','/obrigado','/transparencia'])}).parse(await jsonBody(req));
   const person=await visitor(v.visitor);if(!person.consent)return result({recorded:false});await rate('events:'+actorKey(req),30,60);
   checked(await db().from('marketing_events').upsert({id:v.eventId,visitor_id:person.id,event_name:'PageView',source_path:v.path},{onConflict:'id',ignoreDuplicates:true}));dispatch();return result({recorded:true});
  }
  if(route==='support/checkout'&&method==='POST') {
   const v=z.object({id:z.uuid(),token:tokenSchema,projectId:z.uuid(),offerId:z.enum(offerIds),visitor:identity.optional(),eventId:z.uuid()}).strict().parse(await jsonBody(req));
   await activeProject(v.projectId);await rate('support-checkout:'+actorKey(req),15,60);
   const offer=supportOffers().find(o=>o.id===v.offerId)!;
   const url=checkoutFor(v.offerId);if(!url)throw new AppError(503,'CHECKOUT_PENDING','Esta oferta ainda não está disponível.');
   const person=v.visitor?await visitor(v.visitor):null,amount=offer.amount;
   const row={id:v.id,token_hash:tokenHash(v.token),project_id:v.projectId,offer_id:v.offerId,amount,provider:'perfectpay',billing:offer.billing,visitor_id:person?.consent?person.id:null};
   const old=checked(await db().from('support_sessions').select('*').eq('id',v.id).maybeSingle());
   if(old&&(!same(old.token_hash,row.token_hash)||old.amount!==amount||old.offer_id!==row.offer_id||old.project_id!==row.project_id))throw new AppError(409,'SESSION_CONFLICT','Tente novamente.');
   if(!old)checked(await db().from('support_sessions').insert(row));
   if(person?.consent){checked(await db().from('marketing_events').upsert({id:v.eventId,visitor_id:person.id,event_name:'InitiateCheckout',amount},{onConflict:'id',ignoreDuplicates:true}));dispatch();}
   const target=new URL(url!);if(person?.consent)target.searchParams.set('sck',v.id);
   return result({url:target.href,amount,marketing:!!person?.consent});
  }
  if(path[0]==='support'&&path[1]==='status'&&method==='GET') {
   const id=z.uuid().parse(path[2]),token=tokenSchema.parse(req.headers.get('authorization')?.replace(/^Bearer /,''));await rate('support-status:'+actorKey(req),30,60);
   const s=checked(await db().from('support_sessions').select('*').eq('id',id).maybeSingle());if(!s||!same(s.token_hash,tokenHash(token)))throw new AppError(404,'SESSION','Tentativa não encontrada.');
   const receipts=checked(await db().from('support_receipts').select('id,amount,status,paid_at').eq('session_id',id).eq('status','PAID').gte('paid_at',new Date(Date.now()-48*3600000).toISOString()).limit(20));
   const person=s.visitor_id?checked(await db().from('marketing_visitors').select('consent').eq('id',s.visitor_id).maybeSingle()):null;
   return result({purchases:person?.consent?receipts.map((r:any)=>({eventId:'purchase-'+r.id,amount:r.amount})):[]});
  }
  if(path[0]==='admin'&&path[1]==='support') {
   const admin=await requireAdmin();await rate('support-admin:'+actorKey(req),60,60);
   if(path[2]==='receipts'&&method==='POST') {
    const input=await jsonBody(req);const r=receiptSchema.parse(input);const provider='perfectpay';
    const id=checked(await db().rpc('record_support_receipt',{p_project:r.projectId,p_provider:provider,p_reference:r.reference,p_amount:r.amount,p_paid:r.paidAt,p_session:r.sessionId||null,p_actor:admin.id,p_evidence:r.evidence,p_status:r.status}));dispatch();return result({id});
   }
   if(path[2]==='receipts'&&method==='GET'){const project=z.uuid().parse(new URL(req.url).searchParams.get('project'));return result(checked(await db().from('support_receipts').select('id,provider,reference,amount,status,paid_at,session_id').eq('project_id',project).order('paid_at',{ascending:false}).limit(100)));}
   if(path[2]==='transparency'&&method==='POST'){const v=transparencySchema.parse(await jsonBody(req));checked(await db().from('transparency_entries').upsert({id:v.id,project_id:v.projectId,month:v.month,income:v.income,expenses:v.expenses,description:v.description,proofs:v.proofs,published:v.published,updated_by:admin.id,updated_at:new Date().toISOString()},{onConflict:'project_id,month'}));return result({ok:true});}
   if(path[2]==='transparency'&&method==='GET'){const project=z.uuid().parse(new URL(req.url).searchParams.get('project'));return result(checked(await db().from('transparency_entries').select('id,month,income,expenses,description,proofs,published').eq('project_id',project).order('month',{ascending:false}).limit(120)));}
  }
  throw new AppError(404,'NOT_FOUND','Recurso não encontrado.');
 } catch(e) {
  if(e instanceof z.ZodError)return result({error:'Confira os campos e o consentimento.',code:'VALIDATION'},400);
  if(e instanceof AppError)return result({error:e.message,code:e.code},e.status);
  console.error('SUPPORT_REQUEST_FAILED');return result({error:'Serviço temporariamente indisponível.',code:'INTERNAL'},503);
 }
}
