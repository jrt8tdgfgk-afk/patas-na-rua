import { createHash,createHmac,timingSafeEqual } from 'node:crypto';
import { AppError } from './domain';
import { appUrl } from './config';
export const WEBHOOK_PUBLIC_KEY='t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';
export const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
export function same(a:string,b:string){return timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());}
export function tokenHash(token:string){const secret=process.env.APP_TOKEN_SECRET;if(!secret||secret.length<32)throw new AppError(503,'TOKEN_CONFIG','Configuração de segurança pendente.');return createHmac('sha256',secret).update(token).digest('hex');}
export function verifyWebhook(raw:Buffer,secret:string|null,signature:string|null,expected=process.env.ABACATEPAY_WEBHOOK_SECRET){
 if(!expected||expected.length<32||!secret||!same(secret,expected)||!signature||!/^[A-Za-z0-9+/]{43}=$/.test(signature))return false;
 return same(createHmac('sha256',WEBHOOK_PUBLIC_KEY).update(raw).digest('base64'),signature);
}
export function sameOrigin(req:Request){if(req.headers.get('origin')!==appUrl().origin)throw new AppError(403,'ORIGIN','Origem da solicitação inválida.');}
export function actorKey(req:Request){
 // Só confiar no cabeçalho da infraestrutura Vercel; fora dela, limitar globalmente.
 const ip=process.env.VERCEL==='1'?req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim():'local-or-untrusted-proxy';
 return tokenHash(`${new Date().toISOString().slice(0,10)}:${ip||'unknown'}`);
}
export async function readBody(req:Request,max=8192){
 if(Number(req.headers.get('content-length'))>max)throw new AppError(413,'BODY_SIZE','Solicitação muito grande.');
 const reader=req.body?.getReader();if(!reader)return Buffer.alloc(0);const parts:Uint8Array[]=[];let total=0;
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw new AppError(413,'BODY_SIZE','Solicitação muito grande.');}parts.push(value);}
 return Buffer.concat(parts);
}
export async function jsonBody(req:Request,max=8192){try{return JSON.parse((await readBody(req,max)).toString('utf8'));}catch(e){if(e instanceof AppError)throw e;throw new AppError(400,'JSON','Dados inválidos.');}}
