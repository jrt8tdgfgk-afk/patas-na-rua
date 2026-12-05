export type Attempt={idempotencyKey:string;token:string;amount:number;id?:string};
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function saveAttempt(storage:Store,key:string,attempt:Attempt){
 storage.setItem(`${key}-${attempt.amount}`,JSON.stringify(attempt));
 storage.setItem(key,JSON.stringify(attempt));
}
export function selectAttempt(storage:Store,key:string,amount:number,current:Attempt|null,create:()=>Attempt):Attempt{
 if(current)saveAttempt(storage,key,current);
 const saved=storage.getItem(`${key}-${amount}`);
 const next=current?.amount===amount?current:saved?JSON.parse(saved) as Attempt:create();
 if(next.amount!==amount)throw new Error('Não foi possível recuperar a tentativa deste valor.');
 saveAttempt(storage,key,next);
 return next;
}
export function removeAttempt(storage:Store,key:string,attempt:Attempt|null){
 if(attempt)storage.removeItem(`${key}-${attempt.amount}`);
 storage.removeItem(key);
}
