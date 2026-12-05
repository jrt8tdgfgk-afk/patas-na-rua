import { z } from 'zod';
import content from '../content/support.json';

export const offerIds = ['single-1990', 'monthly-2990', 'support-4990'] as const;
export type OfferId = typeof offerIds[number];
export type SupportOffer = {id: OfferId; amount: number; billing: 'single'|'monthly'; impact: string; available: boolean; featured: boolean};
export const supportContent = z.object({
  costsVerified: z.boolean(), costEvidence: z.string(), appeals: z.record(z.string(), z.string()), impacts: z.record(z.string(), z.string()),
  thirdOfferBilling: z.enum(['single','monthly']), allocationVerified: z.boolean(), allocationEvidence: z.string(),
  allocation: z.array(z.object({label: z.string().min(1), percent: z.number().positive().max(100)})),
}).parse(content);

export function officialCheckout(value?: string): string | null {
  if (!value) return null;
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash &&
    ((u.hostname === 'go.perfectpay.com.br' && /^\/PPU[A-Z0-9]+$/.test(u.pathname)) ||
     (u.hostname === 'checkout.perfectpay.com.br' && /^\/pay\/PPU[A-Z0-9]+$/.test(u.pathname))) ? u.href : null;
  } catch { return null; }
}
export function checkoutFor(id: OfferId, env: Record<string,string|undefined> = process.env): string | null {
  if (env.PERFECTPAY_CHECKOUT_ENABLED !== 'true') return null;
  if (id === 'single-1990') return 'https://go.perfectpay.com.br/PPU38CQI84E';
  if (id === 'support-4990' && supportContent.thirdOfferBilling === 'single') return 'https://go.perfectpay.com.br/PPU38CQI84G';
  const suffix = id === 'monthly-2990' ? '2990' : '4990';
  if (env[`PERFECTPAY_MONTHLY_${suffix}_VERIFIED`] !== 'true' || !env[`PERFECTPAY_MONTHLY_${suffix}_PLAN_CODE`]) return null;
  const link = officialCheckout(env[`PERFECTPAY_MONTHLY_${suffix}_URL`]);
  // Os seis links existentes foram cadastrados como cobrança única.
  if (link && /PPU38CQI84[D-I]$/.test(link)) return null;
  return link;
}
export function supportOffers(): SupportOffer[] {
  return offerIds.map((id, i) => ({id, amount: [1990,2990,4990][i], billing: i === 0 ? 'single' : i === 1 ? 'monthly' : supportContent.thirdOfferBilling,
    featured: i === 1, available: !!checkoutFor(id), impact: supportContent.costsVerified && supportContent.costEvidence.trim() && supportContent.impacts[id]?.trim()
      ? supportContent.impacts[id] : supportContent.appeals[id]?.trim() || 'O impacto deste valor será informado após a validação dos custos reais.'}));
}
export function declaredAllocation() {
  const c = supportContent;
  return c.allocationVerified && c.allocationEvidence.trim() && c.allocation.length && Math.abs(c.allocation.reduce((n,r)=>n+r.percent,0)-100)<0.001 ? c.allocation : [];
}
