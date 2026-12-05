import { db } from './database';
import { appUrl } from './config';
export async function dispatchMeta(){
 const pixel=process.env.NEXT_PUBLIC_META_PIXEL_ID,token=process.env.META_ACCESS_TOKEN,version=process.env.META_API_VERSION;
 if(!pixel||!/^\d+$/.test(pixel)||!token||!/^v\d+\.0$/.test(version||''))return {sent:0,configured:false};
 const {data:batch,error}=await db().rpc('claim_meta_batch');if(error)throw new Error('OUTBOX_DATABASE');let sent=0;
 for(const job of batch||[]){
  const {data:c,error:e}=await db().from('contributions').select('*,projects(slug)').eq('id',job.contribution_id).single();
  if(e)throw new Error('OUTBOX_CONTRIBUTION');
  if(!c.marketing_consent||c.status!=='PAID'||(c.dev_mode&&!process.env.META_TEST_EVENT_CODE)){await db().from('meta_outbox').update({status:'cancelled'}).eq('id',job.id);continue;}
  const t=c.tracking;
  try{
   const res=await fetch(`https://graph.facebook.com/${version}/${pixel}/events`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000),body:JSON.stringify({data:[{event_name:'Purchase',event_time:Math.floor(Date.parse(c.confirmed_at)/1000),event_id:job.id,action_source:'website',event_source_url:new URL('/p/'+c.projects.slug,appUrl()).href,user_data:{client_user_agent:t.userAgent,external_id:[t.externalId],...(t.fbp?{fbp:t.fbp}:{}),...(t.fbc?{fbc:t.fbc}:{})},custom_data:{currency:'BRL',value:c.amount/100,content_name:'Contribuição voluntária'}}],...(process.env.META_TEST_EVENT_CODE?{test_event_code:process.env.META_TEST_EVENT_CODE}:{})})});
   if(!res.ok)throw new Error('META_HTTP');
   const result=await res.json();if(result.events_received!==1)throw new Error('META_REJECTED');
   const saved=await db().from('meta_outbox').update({status:'sent',last_error:null}).eq('id',job.id);if(saved.error)throw new Error('META_ACK');sent++;
  }catch{await db().from('meta_outbox').update({status:'pending',last_error:'DELIVERY_FAILED',next_attempt_at:new Date(Date.now()+Math.min(3600000,60000*2**job.attempts)).toISOString()}).eq('id',job.id);}
 }
 return {sent,configured:true};
}
