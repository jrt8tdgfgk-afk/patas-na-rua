import { AppError } from './domain';
export const maxAmount=()=>Math.min(Math.max(Number(process.env.CONTRIBUTION_MAX_CENTS)||100000,100),1000000);
export const hasDatabase=()=>Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY);
export function appUrl(){return new URL(process.env.APP_URL||(process.env.VERCEL_PROJECT_PRODUCTION_URL?`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`:'http://localhost:3000'));}
export function paymentConfig(){
 const key=process.env.ABACATEPAY_API_KEY;
 if(!hasDatabase()||!key||(process.env.APP_TOKEN_SECRET?.length||0)<32||(process.env.ABACATEPAY_WEBHOOK_SECRET?.length||0)<32)throw new AppError(503,'NOT_CONFIGURED','As contribuições estão temporariamente indisponíveis. O guia continua gratuito.');
 const test=process.env.PAYMENTS_MODE!=='production';
 if(test&&!key.startsWith('abc_dev_'))throw new AppError(503,'TEST_KEY_REQUIRED','A configuração de teste precisa de uma chave de teste.');
 if(!test&&(process.env.ENABLE_LIVE_PAYMENTS!=='true'||process.env.BUSINESS_IDENTITY_CONFIRMED!=='true'||appUrl().protocol!=='https:'||!process.env.BUSINESS_NAME||!process.env.CONTACT_EMAIL||!/^\d{14}$/.test((process.env.BUSINESS_TAX_ID||'').replace(/\D/g,''))||!process.env.BUSINESS_ADDRESS||key.startsWith('abc_dev_')))throw new AppError(503,'LIVE_DISABLED','Recebimentos reais ainda não foram habilitados.');
 return {key,test};
}

