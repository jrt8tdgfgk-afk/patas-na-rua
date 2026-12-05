import { z } from 'zod';
import { AppError } from './domain';
const BASE='https://api.abacatepay.com/v2';
const status=z.enum(['PENDING','PAID','EXPIRED','CANCELLED','REFUNDED','DISPUTED','LOST']);
export const pixSchema=z.object({id:z.string().startsWith('pix_char_'),amount:z.number().int(),status,devMode:z.boolean(),brCode:z.string().min(20).max(2000),brCodeBase64:z.string().max(1000000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=\r\n]+$/),expiresAt:z.iso.datetime(),platformFee:z.number().int().nonnegative().nullish()});
export type Pix=z.infer<typeof pixSchema>;
export interface Gateway{create(amount:number,externalId:string):Promise<Pix>;findAttempt?(externalId:string):Promise<Pix|null>;check(id:string):Promise<{id:string;status:string;expiresAt?:string}>;}
export function gateway(key:string):Gateway&{simulate(id:string):Promise<void>}{
 async function request(path:string,method='GET',body?:unknown){
  let res:Response;
  try{res=await fetch(BASE+path,{method,headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000),cache:'no-store'});}catch{throw new AppError(502,'GATEWAY_UNCERTAIN','Não foi possível confirmar a geração. Sua tentativa foi preservada para evitar duplicidade.');}
  if(!res.ok)throw new AppError(502,res.status>=500?'GATEWAY_UNCERTAIN':'GATEWAY_REJECTED','Não foi possível gerar ou consultar o Pix. Tente novamente mais tarde.');
  let value;try{value=await res.json();}catch{throw new AppError(502,'GATEWAY_UNCERTAIN','Resposta inválida do gateway.');}
  if(value.error||!value.data)throw new AppError(502,'GATEWAY_UNCERTAIN','O gateway não confirmou a operação.');
  return value.data;
 }
 return {
  async findAttempt(externalId){const rows=z.array(pixSchema).parse(await request('/transparents/list?externalId='+encodeURIComponent(externalId)+'&limit=2'));if(rows.length>1)throw new AppError(502,'GATEWAY_UNCERTAIN','Não foi possível recuperar o Pix agora. Tente novamente.');return rows[0]??null;},
  async create(amount,externalId){const data=await request('/transparents/create','POST',{method:'PIX',data:{amount,description:'Contribuicao voluntaria - Projeto Patas na Rua',expiresIn:900,externalId}});const p=pixSchema.safeParse(data);if(!p.success)throw new AppError(502,'GATEWAY_UNCERTAIN','Resposta de Pix inválida.');return p.data;},
  async check(id){return z.object({id:z.string(),status,expiresAt:z.iso.datetime().optional()}).parse(await request('/transparents/check?id='+encodeURIComponent(id)));},
  async simulate(id){await request('/transparents/simulate-payment?id='+encodeURIComponent(id),'POST');}
 };
}
