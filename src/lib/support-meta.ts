import { db } from './database';
import { appUrl } from './config';
import { sha } from './security';

export function metaPayload(event: any, visitor: any) {
 if(!visitor?.consent) return null;
 if(event.event_name==='Purchase' && !event.receipt_id) return null;
 const t=visitor.tracking||{};
 return {event_name:event.event_name,event_id:event.id,event_time:Math.floor(Date.parse(event.event_time)/1000),action_source:'website',
  event_source_url:new URL(event.source_path||'/',appUrl()).href,
  user_data:{external_id:[sha(visitor.id)],...(t.userAgent?{client_user_agent:t.userAgent}:{}),...(t.fbp?{fbp:t.fbp}:{}),...(t.fbc?{fbc:t.fbc}:{})},
  ...(event.amount?{custom_data:{currency:'BRL',value:event.amount/100}}:{})};
}
export async function dispatchSupportMeta() {
 const pixel=process.env.NEXT_PUBLIC_META_PIXEL_ID,token=process.env.META_ACCESS_TOKEN,version=process.env.META_API_VERSION;
 if(!pixel||!/^\d+$/.test(pixel)||!token||!/^v\d+\.0$/.test(version||''))return {sent:0,configured:false};
 const {data:batch,error}=await db().rpc('claim_support_meta');if(error)throw new Error('SUPPORT_META_DATABASE');let sent=0;
 for(const job of batch||[]) {
  const {data:visitor,error:ve}=await db().from('marketing_visitors').select('*').eq('id',job.visitor_id).maybeSingle();
  if(ve)throw new Error('SUPPORT_META_VISITOR');
  const payload=metaPayload(job,visitor);
  let paid=true;
  if(job.receipt_id){const {data:r,error:e}=await db().from('support_receipts').select('status').eq('id',job.receipt_id).maybeSingle();if(e)throw new Error('SUPPORT_META_RECEIPT');paid=r?.status==='PAID';}
  if(!payload||!paid||Date.parse(job.event_time)<Date.now()-7*86400000){await db().from('marketing_events').update({status:'cancelled'}).eq('id',job.id);continue;}
  try {
   const response=await fetch(`https://graph.facebook.com/${version}/${pixel}/events`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000),
    body:JSON.stringify({data:[payload],...(process.env.META_TEST_EVENT_CODE?{test_event_code:process.env.META_TEST_EVENT_CODE}:{})})});
   if(!response.ok||(await response.json()).events_received!==1)throw new Error('META_SEND');
   const saved=await db().from('marketing_events').update({status:'sent'}).eq('id',job.id);if(saved.error)throw new Error('META_ACK');sent++;
  } catch {await db().from('marketing_events').update({status:'pending',next_attempt_at:new Date(Date.now()+Math.min(3600000,60000*2**job.attempts)).toISOString()}).eq('id',job.id);}
 }
 return {sent,configured:true};
}
