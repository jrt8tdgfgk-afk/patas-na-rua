import {expect,it} from 'vitest';
import {selectAttempt,removeAttempt,type Attempt} from '../src/lib/checkout-attempt';
it('permite valor personalizado e retoma cada cobrança sem duplicar ao trocar de valor',()=>{
 const values=new Map<string,string>();
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)},removeItem:(key:string)=>{values.delete(key)}};
 let created=0;
 const make=(amount:number):Attempt=>({amount,token:'token-'+ ++created,idempotencyKey:'attempt-'+created});
 const preset=selectAttempt(storage,'project',2990,null,()=>make(2990));
 const custom=selectAttempt(storage,'project',1537,preset,()=>make(1537));
 expect(custom.amount).toBe(1537);expect(custom.idempotencyKey).not.toBe(preset.idempotencyKey);
 expect(selectAttempt(storage,'project',1537,custom,()=>make(1537))).toEqual(custom);
 expect(selectAttempt(storage,'project',2990,custom,()=>make(2990))).toEqual(preset);
 expect(selectAttempt(storage,'project',1537,null,()=>make(1537))).toEqual(custom);
 expect(created).toBe(2);
 removeAttempt(storage,'project',custom);
 expect(selectAttempt(storage,'project',2990,null,()=>make(2990))).toEqual(preset);
});
