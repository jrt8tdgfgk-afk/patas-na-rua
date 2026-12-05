import { spawn } from 'node:child_process';
// Ambiente de teste sem credenciais reais; NEXT_PUBLIC_* precisa ser definido no build.
Object.assign(process.env, { APP_URL:'http://127.0.0.1:3000', NEXT_PUBLIC_SUPABASE_URL:'', NEXT_PUBLIC_SUPABASE_ANON_KEY:'',
  SUPABASE_SERVICE_ROLE_KEY:'', PERFECTPAY_CHECKOUT_ENABLED:'false', NEXT_PUBLIC_META_PIXEL_ID:'123456789012345', META_ACCESS_TOKEN:'' });
function run(args){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,['node_modules/next/dist/bin/next',...args],{stdio:'inherit',env:process.env});const stop=()=>child.kill();process.once('SIGTERM',stop);process.once('SIGINT',stop);child.once('error',reject);child.once('exit',code=>{process.off('SIGTERM',stop);process.off('SIGINT',stop);code===0?resolve():reject(new Error('Next exited '+code));});});}
try{await run(['build','--webpack']);await run(['start','--hostname','127.0.0.1']);}catch{process.exitCode=1;}
