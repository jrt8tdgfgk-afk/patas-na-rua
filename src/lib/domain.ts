import { z } from 'zod';
export const DEFAULT_PROJECT_ID='d10a60e4-672f-4d29-8a61-0907aa0e47ba';
export const defaultProject={id:DEFAULT_PROJECT_ID,slug:'patas-na-rua',name:'Projeto Patas na Rua',description:'Aprenda como ajudar cães em situação de rua, mesmo sem poder adotá-los.',banner_path:'/assets/banner_desktop.webp',mobile_banner_path:'/assets/banner_mobile.webp',pdf_path:'/downloads/Patas_na_Rua_Completo.pdf',active:true,suggested_amounts:[990,1990,2990,4990,6990,9990]};
export type Project=typeof defaultProject;
export type Status='CREATING'|'CREATION_UNKNOWN'|'PENDING'|'PAID'|'EXPIRED'|'FAILED'|'REFUNDED'|'DISPUTED'|'LOST';
export type Contribution={id:string;project_id:string;idempotency_key:string;token_hash:string;external_id:string;provider_id:string|null;amount:number;fee:number|null;net:number|null;status:Status;dev_mode:boolean;br_code:string|null;qr_code:string|null;expires_at:string|null;created_at:string;confirmed_at:string|null;source:string|null;campaign:string|null;marketing_consent:boolean;tracking:Record<string,string>;};
export const money=(c:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100);
export function parseAmount(input:string):number|null {
  const s=input.trim().replace(/^R\$\s*/, '');
  if(!/^\d{1,7}([,.]\d{1,2})?$/.test(s))return null;
  const [whole,decimal='']=s.replace(',','.').split('.');
  const amount=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  return Number.isSafeInteger(amount)?amount:null;
}
export function amountSchema(max=100000){return z.number().int().min(100,'O mínimo é R$ 1,00.').max(max,'Valor acima do limite desta página.');}
const label=z.string().max(120).regex(/^[\p{L}\p{N}_ .:/-]*$/u).optional();
export const createSchema=(max:number)=>z.object({projectId:z.uuid(),amount:amountSchema(max),idempotencyKey:z.uuid(),token:z.string().regex(/^[a-f0-9]{64}$/),consent:z.boolean().default(false),utm:z.object({source:label,campaign:label,medium:label,content:label,term:label}).default({}),fbp:z.string().regex(/^fb\.\d+\.\d+\.[\w.-]+$/).max(250).optional(),fbc:z.string().regex(/^fb\.\d+\.\d+\.[\w.-]+$/).max(500).optional()});
export const projectSchema=z.object({id:z.uuid(),slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(60),name:z.string().min(3).max(100),description:z.string().min(10).max(600),active:z.boolean(),suggested_amounts:z.array(z.number().int().min(100).max(1000000)).min(1).max(8)});
export class AppError extends Error {constructor(public status:number,public code:string,message:string){super(message);}}
export function effectiveStatus(c:Pick<Contribution,'status'|'expires_at'>,now=Date.now()):Status {return c.status==='PENDING'&&c.expires_at&&Date.parse(c.expires_at)<=now?'EXPIRED':c.status;}
export function publicContribution(c:Contribution){return {id:c.id,amount:c.amount,status:effectiveStatus(c),brCode:c.br_code,qrCode:c.qr_code,expiresAt:c.expires_at,devMode:c.dev_mode,eventId:`purchase-${c.id}`};}
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
