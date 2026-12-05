import { supportApi } from '@/lib/support-api';
import { dispatchSupportMeta } from '@/lib/support-meta';
import { after } from 'next/server';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db, rate, paymentStore, projectBySlug } from '@/lib/database';
import { AppError, createSchema, publicContribution, projectSchema, csvCell } from '@/lib/domain';
import { hasDatabase, maxAmount, paymentConfig } from '@/lib/config';
import { actorKey, jsonBody, readBody, sameOrigin, same, sha, tokenHash, verifyWebhook } from '@/lib/security';
import { createContribution, processWebhook } from '@/lib/payments';
import { gateway } from '@/lib/gateway';
import { requireAdmin, authClient } from '@/lib/auth';
import { dispatchMeta } from '@/lib/meta';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function checked<T extends {error:unknown;data:unknown}>(r:T){if(r.error)throw new AppError(503,'DATABASE','Não foi possível concluir a operação.');return r.data as any;}
async function owned(req:Request,id:string){
 z.uuid().parse(id);const token=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!/^[a-f0-9]{64}$/.test(token))throw new AppError(401,'TOKEN','Acesso inválido.');
 const c=checked(await db().from('contributions').select('*').eq('id',id).maybeSingle());
 if(!c||!same(c.token_hash,tokenHash(token)))throw new AppError(404,'NOT_FOUND','Contribuição não encontrada.');return c;
}
function period(url:URL){
 const project=z.uuid().parse(url.searchParams.get('project'));
 const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
 const start=new Date(day.parse(url.searchParams.get('start'))+'T00:00:00-03:00');
 const end=new Date(day.parse(url.searchParams.get('end'))+'T00:00:00-03:00');end.setUTCDate(end.getUTCDate()+1);
 if(!Number.isFinite(+start)||!Number.isFinite(+end)||+end<=+start||+end-+start>367*86400000)throw new AppError(400,'PERIOD','Escolha um período de até 366 dias.');
 return {p_project:project,p_start:start.toISOString(),p_end:end.toISOString()};
}
async function handle(req:Request){
 try{
 const url=new URL(req.url),p=url.pathname.slice(5).split('/'),method=req.method;
 if(p[0]==='support'||(p[0]==='admin'&&p[1]==='support')||p.join('/')==='webhooks/perfectpay')return supportApi(req,p);
 if(p[0]==='downloads'&&method==='GET'){
  const project=await projectBySlug(p[1]);if(!project)throw new AppError(404,'PROJECT','Projeto indisponível.');
  let bytes:Uint8Array;
  if(project.pdf_path==='/downloads/Patas_na_Rua_Completo.pdf')bytes=await readFile(join(process.cwd(),'public',project.pdf_path));
  else if(project.pdf_path.startsWith('storage:')){const file=checked(await db().storage.from('project-assets').download(project.pdf_path.slice(8)));bytes=new Uint8Array(await file.arrayBuffer());}
  else throw new AppError(404,'PDF','Guia indisponível.');
  if(hasDatabase())try{await rate('download:'+actorKey(req),10,3600);checked(await db().from('downloads').insert({project_id:project.id}));}catch{/* Métricas nunca bloqueiam o guia gratuito. */}
  return new Response(bytes as BodyInit,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="Guia-Patas-na-Rua.pdf"','Cache-Control':'no-store'}});
 }
 if(p.join('/')==='webhooks/abacatepay'&&method==='POST'){
  const raw=await readBody(req,65536);
  if(!verifyWebhook(raw,req.headers.get('x-webhook-secret')||url.searchParams.get('webhookSecret'),req.headers.get('x-webhook-signature')))throw new AppError(401,'SIGNATURE','Autenticação inválida.');
  const config=paymentConfig();let body;try{body=JSON.parse(raw.toString('utf8'));}catch{throw new AppError(400,'JSON','Evento inválido.');}
  const result=await processWebhook(body,sha(raw.toString('utf8')),{store:paymentStore,gateway:gateway(config.key),test:config.test});
  after(async()=>{try{await dispatchMeta();}catch{console.error('META_DISPATCH_FAILED');}});return reply({received:true,result});
 }
 if(p.join('/')==='jobs/maintenance'&&method==='GET'){
  const secret=process.env.CRON_SECRET;if(!secret||secret.length<32||!same(req.headers.get('authorization')||'','Bearer '+secret))throw new AppError(401,'AUTH','Acesso inválido.');
  checked(await db().rpc('maintenance'));checked(await db().rpc('cleanup_support_data'));return reply({legacy:await dispatchMeta(),support:await dispatchSupportMeta()});
 }
 if(method!=='GET')sameOrigin(req);
 if(p[0]==='contributions'&&p.length===1&&method==='POST'){
  const config=paymentConfig(),input=createSchema(maxAmount()).parse(await jsonBody(req));
  await rate('create:'+actorKey(req),6,60);await rate('create:global',200,60);
  const project=checked(await db().from('projects').select('id').eq('id',input.projectId).eq('active',true).maybeSingle());if(!project)throw new AppError(404,'PROJECT','Projeto indisponível.');
  const result=await createContribution(input,{store:paymentStore,gateway:gateway(config.key),test:config.test,max:maxAmount(),userAgent:req.headers.get('user-agent')||''});
  if(input.consent)checked(await db().from('traffic_events').upsert({id:result.id,project_id:input.projectId,event_name:'PixCreated',source:input.utm.source,campaign:input.utm.campaign},{onConflict:'id',ignoreDuplicates:true}));
  return reply(result);
 }
 if(p[0]==='contributions'&&p.length===3){
  await rate('status:'+actorKey(req),100,60);const c=await owned(req,p[1]);
  if(p[2]==='status'&&method==='GET')return reply(publicContribution(c));
  if(p[2]==='consent'&&method==='POST'){
   checked(await db().from('contributions').update({marketing_consent:false,tracking:{},source:null,campaign:null}).eq('id',c.id));
   checked(await db().from('meta_outbox').update({status:'cancelled'}).eq('contribution_id',c.id).neq('status','sent'));return reply({ok:true});
  }
 }
 if(p[0]==='traffic'&&method==='POST'){
  const input=z.object({id:z.uuid(),projectId:z.uuid(),event:z.enum(['PageView','InitiateCheckout']),consent:z.literal(true),source:z.string().max(120).optional(),campaign:z.string().max(120).optional()}).parse(await jsonBody(req));
  if(!hasDatabase())return reply({recorded:false});await rate('traffic:'+actorKey(req),30,60);
  checked(await db().from('traffic_events').upsert({id:input.id,project_id:input.projectId,event_name:input.event,source:input.source,campaign:input.campaign},{onConflict:'id',ignoreDuplicates:true}));return reply({recorded:true});
 }
 if(p.join('/')==='auth/login'&&method==='POST'){
  const input=z.object({email:z.email().max(200),password:z.string().min(1).max(200)}).parse(await jsonBody(req));
  await rate('login:'+actorKey(req),5,300);const auth=await authClient();const {error}=await auth.auth.signInWithPassword(input);
  if(error)throw new AppError(401,'LOGIN','E-mail ou senha inválidos.');
  try{await requireAdmin();}catch(e){await auth.auth.signOut();throw e;}return reply({ok:true});
 }
 if(p.join('/')==='auth/logout'&&method==='POST'){await(await authClient()).auth.signOut();return reply({ok:true});}
 if(p[0]==='admin'){
  await requireAdmin();await rate('admin:'+actorKey(req),100,60);
  if(p[1]==='projects'&&method==='GET')return reply(checked(await db().from('projects').select('*').order('created_at')));
  if(p[1]==='projects'&&method==='POST'){const data=projectSchema.parse(await jsonBody(req));checked(await db().from('projects').upsert(data));return reply({ok:true});}
  if(p[1]==='dashboard'&&method==='GET')return reply(checked(await db().rpc('dashboard',period(url))));
  if(p[1]==='csv'&&method==='GET'){
   const q=period(url);const rows:any[]=[];
   for(let offset=0;offset<100000;offset+=1000){const page=checked(await db().from('contributions').select('id,provider_id,amount,fee,net,status,dev_mode,created_at,confirmed_at,source,campaign').eq('project_id',q.p_project).gte('created_at',q.p_start).lt('created_at',q.p_end).order('created_at').order('id').range(offset,offset+999));rows.push(...page);if(page.length<1000)break;if(offset===99000)throw new AppError(400,'CSV_SIZE','Reduza o período para exportar menos de 100 mil registros.');}
   const columns=['id','provider_id','amount','fee','net','status','dev_mode','created_at','confirmed_at','source','campaign'];
   return new Response('\uFEFF'+[columns.map(csvCell).join(';'),...rows.map(row=>columns.map(k=>csvCell(row[k])).join(';'))].join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="contribuicoes-centavos.csv"','Cache-Control':'no-store'}});
  }
  if(p[1]==='uploads'&&method==='POST'){
   const input=z.object({projectId:z.uuid(),kind:z.enum(['banner','pdf']),contentType:z.enum(['application/pdf','image/png','image/jpeg','image/webp'])}).parse(await jsonBody(req));
   if((input.kind==='pdf')!==(input.contentType==='application/pdf'))throw new AppError(400,'FILE_TYPE','Formato incompatível.');
   const ext={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[input.contentType],path=`${input.projectId}/${randomUUID()}.${ext}`;
   const row=checked(await db().from('upload_requests').insert({project_id:input.projectId,kind:input.kind,content_type:input.contentType,path}).select('id').single());
   const signed=checked(await db().storage.from('project-assets').createSignedUploadUrl(path));return reply({id:row.id,...signed});
  }
  if(p[1]==='uploads'&&p[2]==='complete'&&method==='POST'){
   const {id}=z.object({id:z.uuid()}).parse(await jsonBody(req));const row=checked(await db().from('upload_requests').select('*').eq('id',id).single());
   if(Date.parse(row.created_at)<Date.now()-7200000)throw new AppError(400,'UPLOAD_EXPIRED','Envio expirado.');
   const file=checked(await db().storage.from('project-assets').download(row.path));const bytes=new Uint8Array(await file.arrayBuffer());
   const valid=bytes.length>8&&bytes.length<=20*1024*1024&&({
    'application/pdf':Buffer.from(bytes.slice(0,5)).toString()==='%PDF-',
    'image/png':Buffer.from(bytes.slice(0,8)).toString('hex')==='89504e470d0a1a0a',
    'image/jpeg':bytes[0]===255&&bytes[1]===216&&bytes[2]===255,
    'image/webp':Buffer.from(bytes.slice(0,4)).toString()==='RIFF'&&Buffer.from(bytes.slice(8,12)).toString()==='WEBP'
   } as Record<string,boolean>)[row.content_type];
   if(!valid){await db().storage.from('project-assets').remove([row.path]);throw new AppError(400,'FILE_INVALID','Arquivo inválido ou maior que 20 MB.');}
   const value=row.kind==='pdf'?'storage:'+row.path:db().storage.from('project-assets').getPublicUrl(row.path).data.publicUrl;
   checked(await db().from('projects').update(row.kind==='pdf'?{pdf_path:value}:{banner_path:value,mobile_banner_path:value}).eq('id',row.project_id));
   checked(await db().from('upload_requests').update({completed:true}).eq('id',id));return reply({ok:true});
  }
 }
 throw new AppError(404,'NOT_FOUND','Recurso não encontrado.');
 }catch(error){
  if(error instanceof z.ZodError)return reply({error:'Verifique os dados informados.',code:'VALIDATION'},400);
  if(error instanceof AppError)return reply({error:error.message,code:error.code},error.status);
  console.error('REQUEST_FAILED');return reply({error:'Serviço temporariamente indisponível. Tente novamente mais tarde.',code:'INTERNAL'},503);
 }
}
export const GET=handle;export const POST=handle;
