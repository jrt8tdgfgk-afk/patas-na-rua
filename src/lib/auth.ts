import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { AppError } from './domain';
import { db } from './database';
export async function authClient(){
 const jar=await cookies(),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)throw new AppError(503,'AUTH_CONFIG','Autenticação ainda não configurada.');
 return createServerClient(url,key,{cookieOptions:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/'},cookies:{getAll:()=>jar.getAll(),setAll:items=>items.forEach(({name,value,options})=>jar.set(name,value,options))}});
}
export async function requireAdmin(){
 const auth=await authClient();const {data,error}=await auth.auth.getUser();
 if(error||!data.user)throw new AppError(401,'AUTH_REQUIRED','Entre com sua conta administrativa.');
 const member=await db().from('administrators').select('user_id').eq('user_id',data.user.id).maybeSingle();
 if(member.error)throw new AppError(503,'AUTH_DATABASE','Não foi possível verificar o acesso.');
 if(!member.data)throw new AppError(403,'ADMIN_REQUIRED','Esta conta não possui acesso administrativo.');
 return data.user;
}
