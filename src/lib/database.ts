import { createClient } from '@supabase/supabase-js';
import { AppError,defaultProject,type Contribution,type Project } from './domain';
import { hasDatabase } from './config';
export function db(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new AppError(503,'DATABASE_CONFIG','Serviço temporariamente indisponível.');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
export async function projectBySlug(slug:string):Promise<Project|null>{
 if(!hasDatabase())return slug===defaultProject.slug?defaultProject:null;
 const {data,error}=await db().from('projects').select('*').eq('slug',slug).eq('active',true).maybeSingle();
 if(error)throw new AppError(503,'DATABASE','Não foi possível carregar o projeto.');return data;
}
export async function rate(key:string,limit=5,seconds=60){
 const {data,error}=await db().rpc('consume_rate',{p_key:key,p_limit:limit,p_seconds:seconds});
 if(error)throw new AppError(503,'RATE_STORAGE','Serviço temporariamente indisponível.');
 if(!data)throw new AppError(429,'RATE_LIMIT','Muitas tentativas. Aguarde um minuto antes de tentar novamente.');
}
export interface PaymentStore {
 reserve(row:Record<string,unknown>):Promise<{created:boolean;contribution:Contribution}>;
 update(id:string,patch:Record<string,unknown>):Promise<Contribution>;
 findProvider(id:string):Promise<Contribution|null>;
 applyEvent(args:Record<string,unknown>):Promise<string>;
}
export const paymentStore:PaymentStore={
 async reserve(row){
  const r=await db().from('contributions').insert(row).select('*').single();
  if(!r.error)return {created:true,contribution:r.data};
  if(r.error.code!=='23505')throw new AppError(503,'DATABASE','Não foi possível registrar a tentativa.');
  const existing=await db().from('contributions').select('*').eq('project_id',row.project_id).eq('idempotency_key',row.idempotency_key).single();
  if(existing.error)throw new AppError(503,'DATABASE','Não foi possível recuperar a tentativa.');
  return {created:false,contribution:existing.data};
 },
 async update(id,patch){const r=await db().from('contributions').update(patch).eq('id',id).select('*').single();if(r.error)throw new AppError(503,'DATABASE','Não foi possível atualizar a cobrança.');return r.data;},
 async findProvider(id){const r=await db().from('contributions').select('*').eq('provider_id',id).maybeSingle();if(r.error)throw new AppError(503,'DATABASE','Banco temporariamente indisponível.');return r.data;},
 async applyEvent(args){const r=await db().rpc('apply_payment_event',args);if(r.error)throw new AppError(503,'DATABASE','Banco temporariamente indisponível.');return r.data;}
};
