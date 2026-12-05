import {existsSync} from 'node:fs';
if(existsSync('.env.local'))process.loadEnvFile('.env.local');
const required=['APP_URL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','ABACATEPAY_API_KEY','ABACATEPAY_WEBHOOK_SECRET','APP_TOKEN_SECRET','CRON_SECRET','BUSINESS_NAME','BUSINESS_TAX_ID','CONTACT_EMAIL','BUSINESS_ADDRESS'];
const failures=required.filter(k=>!process.env[k]).map(k=>`${k}: pendente`);
for(const k of ['ABACATEPAY_WEBHOOK_SECRET','APP_TOKEN_SECRET','CRON_SECRET'])if((process.env[k]?.length||0)<32)failures.push(`${k}: exige pelo menos 32 caracteres aleatórios`);
if(!process.env.APP_URL?.startsWith('https://'))failures.push('APP_URL: HTTPS obrigatório');
if(!/^\d{14}$/.test((process.env.BUSINESS_TAX_ID||'').replace(/\D/g,'')))failures.push('BUSINESS_TAX_ID: esta implementação exige CNPJ, nunca CPF público');
for(const k of ['ENABLE_LIVE_PAYMENTS','BUSINESS_IDENTITY_CONFIRMED'])if(process.env[k]!=='true')failures.push(`${k}: não habilitado`);
if(process.env.PAYMENTS_MODE!=='production')failures.push('PAYMENTS_MODE: continua em teste');
if(process.env.ABACATEPAY_API_KEY?.startsWith('abc_dev_'))failures.push('ABACATEPAY_API_KEY: chave de teste');
if(failures.length){console.log('Produção bloqueada:\n'+failures.map(x=>'• '+x).join('\n'));process.exitCode=1;}else console.log('Configuração preenchida. Isso não substitui aprovação da conta, revisão legal, testes integrados e autorização expressa para recebimentos reais.');

