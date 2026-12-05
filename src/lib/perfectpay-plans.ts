// Links oficiais retornados pela API do produto PPPBFR59.
// O plano determina o valor; nunca acrescentar um preço arbitrário à URL.
export const perfectPayPlans = [
  { amount: 990, url: 'https://go.perfectpay.com.br/PPU38CQI84D' },
  { amount: 1990, url: 'https://go.perfectpay.com.br/PPU38CQI84E' },
  { amount: 2990, url: 'https://go.perfectpay.com.br/PPU38CQI84F' },
  { amount: 4990, url: 'https://go.perfectpay.com.br/PPU38CQI84G' },
  { amount: 6990, url: 'https://go.perfectpay.com.br/PPU38CQI84H' },
  { amount: 9990, url: 'https://go.perfectpay.com.br/PPU38CQI84I' },
] as const;

export function perfectPayLink(amount: number, enabled: boolean): string | null {
  if (!enabled) return null;
  return perfectPayPlans.find(plan => plan.amount === amount)?.url ?? null;
}
