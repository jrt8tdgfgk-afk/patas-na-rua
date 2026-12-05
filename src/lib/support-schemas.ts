import { z } from 'zod';
export const receiptSchema = z.object({
  projectId: z.uuid(), reference: z.string().trim().regex(/^[A-Za-z0-9_-]{5,100}$/),
  amount: z.number().int().min(100).max(1000000), paidAt: z.iso.datetime({offset:true}),
  evidence: z.string().trim().min(10).max(1000), sessionId: z.uuid().optional(),
  status: z.enum(['PAID','REFUNDED']), verified: z.literal(true),
}).refine(v => Date.parse(v.paidAt) <= Date.now()+60000, {message:'Data futura não permitida'});
export const leadSchema = z.object({projectId: z.uuid(), id: z.uuid(), name: z.string().trim().min(2).max(100),
  channel: z.enum(['email','whatsapp']), contact: z.string().trim().max(200), consent: z.literal(true), updatesConsent: z.boolean().default(false),
}).superRefine((v, ctx) => {
  if (v.channel === 'email' ? !z.email().safeParse(v.contact).success : !/^\+?[0-9 ()-]{10,22}$/.test(v.contact) || v.contact.replace(/\D/g,'').length < 10)
    ctx.addIssue({code:'custom',path:['contact'],message:'Contato inválido'});
});
export const transparencySchema = z.object({id: z.uuid(), projectId:z.uuid(), month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  income:z.number().int().nonnegative().max(100000000), expenses:z.number().int().nonnegative().max(100000000),
  description:z.string().trim().min(10).max(4000), published:z.boolean(), redacted:z.literal(true),
  proofs:z.array(z.object({label:z.string().trim().min(2).max(120),url:z.url().refine(v=>{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash;}),kind:z.enum(['receipt','photo'])})).max(20),
});
