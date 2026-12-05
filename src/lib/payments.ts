import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AppError,createSchema,publicContribution } from './domain';
import { same,sha,tokenHash } from './security';
import type { Gateway } from './gateway';
import type { PaymentStore } from './database';

export async function createContribution(input:unknown,{store,gateway,test,max,userAgent}:{store:PaymentStore;gateway:Gateway;test:boolean;max:number;userAgent:string}){
 const data=createSchema(max).parse(input),hash=tokenHash(data.token),id=randomUUID();
 const tracking:Record<string,string>=data.consent?{userAgent:userAgent.slice(0,500),externalId:sha(data.token+'meta')}:{};
 if(data.consent&&data.fbp)tracking.fbp=data.fbp;if(data.consent&&data.fbc)tracking.fbc=data.fbc;
 const reserved=await store.reserve({id,project_id:data.projectId,idempotency_key:data.idempotencyKey,external_id:id,token_hash:hash,amount:data.amount,status:'CREATING',dev_mode:test,marketing_consent:data.consent,source:data.consent?data.utm.source||null:null,campaign:data.consent?data.utm.campaign||null:null,tracking});
 const c=reserved.contribution;
 if(!same(c.token_hash,hash)||c.amount!==data.amount)throw new AppError(409,'ATTEMPT_CONFLICT','Esta tentativa pertence a outra seleção.');
 if(!reserved.created){
  // Nunca chamar /create novamente: externalId do gateway não é idempotente após PAID/EXPIRED.
  if(['CREATING','CREATION_UNKNOWN'].includes(c.status)){
   // A criação pode continuar no provedor após um timeout. Não repetir o POST.
   if(gateway.findAttempt&&Date.now()-Date.parse(c.created_at)>=60000){
    const recovered=await gateway.findAttempt(c.external_id);
    if(!recovered){
     await store.update(c.id,{status:'FAILED'});
     throw new AppError(409,'ATTEMPT_RETRY','O Pix não foi criado. Clique em Tentar novamente para gerar o código.');
    }
    if(recovered.amount!==c.amount||recovered.devMode!==test||(c.provider_id&&c.provider_id!==recovered.id))throw new AppError(502,'GATEWAY_MISMATCH','Não foi possível recuperar o Pix com segurança.');
    if(['PENDING','EXPIRED'].includes(recovered.status)){
     return publicContribution(await store.update(c.id,{provider_id:recovered.id,status:recovered.status,br_code:recovered.brCode,qr_code:recovered.brCodeBase64,expires_at:recovered.expiresAt,fee:recovered.platformFee??null,net:recovered.platformFee==null?null:c.amount-recovered.platformFee}));
    }
    throw new AppError(409,'ATTEMPT_UNCERTAIN','Encontramos a cobrança. Estamos aguardando a confirmação do pagamento.');
   }
   throw new AppError(409,'ATTEMPT_UNCERTAIN','A conexão demorou mais que o esperado. Aguarde um minuto e clique em Tentar novamente; vamos recuperar o mesmo Pix.');
  }
  if(c.status==='FAILED')throw new AppError(409,'ATTEMPT_RETRY','O Pix não foi criado. Clique em Tentar novamente para gerar o código.');
  return publicContribution(c);
 }
 let pix;
 try{pix=await gateway.create(c.amount,c.external_id);}catch(error){
  await store.update(c.id,{status:error instanceof AppError&&error.code==='GATEWAY_REJECTED'?'FAILED':'CREATION_UNKNOWN'});
  throw error;
 }
 if(pix.amount!==c.amount||pix.devMode!==test||pix.status!=='PENDING'){
  await store.update(c.id,{provider_id:pix.id,status:'CREATION_UNKNOWN'});
  throw new AppError(502,'GATEWAY_MISMATCH','O gateway retornou dados que precisam de verificação.');
 }
 const updated=await store.update(c.id,{provider_id:pix.id,status:'PENDING',br_code:pix.brCode,qr_code:pix.brCodeBase64,expires_at:pix.expiresAt,fee:pix.platformFee??null,net:pix.platformFee==null?null:c.amount-pix.platformFee});
 return publicContribution(updated);
}

export const webhookSchema=z.object({id:z.string().min(3).max(200),event:z.string().max(80),apiVersion:z.literal(2),devMode:z.boolean(),data:z.object({transparent:z.object({id:z.string().startsWith('pix_char_'),amount:z.number().int(),status:z.string(),devMode:z.boolean(),externalId:z.string().nullable().optional()})})});
export async function processWebhook(value:unknown,bodyHash:string,{store,gateway,test}:{store:PaymentStore;gateway:Gateway;test:boolean}){
 const e=webhookSchema.parse(value),p=e.data.transparent;
 if(e.devMode!==test||p.devMode!==test)throw new AppError(400,'ENVIRONMENT','Ambiente do evento incompatível.');
 const expected:Record<string,string>={'transparent.completed':'PAID','transparent.refunded':'REFUNDED','transparent.disputed':'DISPUTED','transparent.lost':'LOST'};
 if(!expected[e.event])return 'ignored';
 if(p.status!==expected[e.event])throw new AppError(400,'EVENT_STATUS','Status incompatível com o evento.');
 const c=await store.findProvider(p.id);
 if(!c)throw new AppError(503,'EVENT_EARLY','Cobrança ainda não associada. Reenvie o evento.');
 if(p.externalId&&p.externalId!==c.external_id)throw new AppError(400,'EXTERNAL_ID','Identificador incompatível.');
 // Webhook autentica valor; check oficial confirma ID/estado (não retorna valor).
 const current=await gateway.check(p.id);
 if(current.id!==p.id)throw new AppError(502,'CHECK_MISMATCH','Consulta inconsistente.');
 if(current.status!==p.status){
  // Evento atrasado não pode regredir estado financeiro terminal.
  if(e.event==='transparent.completed'&&['REFUNDED','DISPUTED','LOST'].includes(current.status)){
   return store.applyEvent({p_event:e.id,p_provider:p.id,p_type:'ignored.stale',p_amount:p.amount,p_dev:p.devMode,p_hash:bodyHash});
  }
  throw new AppError(503,'EVENT_UNCONFIRMED','Status ainda não corroborado pelo gateway.');
 }
 const result=await store.applyEvent({p_event:e.id,p_provider:p.id,p_type:e.event,p_amount:p.amount,p_dev:p.devMode,p_hash:bodyHash});
 if(result==='deferred')throw new AppError(503,'EVENT_EARLY','Cobrança ainda não associada.');
 if(result==='rejected')throw new AppError(400,'EVENT_AMOUNT','Valor ou ambiente incompatível.');
 return result;
}
