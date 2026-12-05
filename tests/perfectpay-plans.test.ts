import { describe, expect, it } from 'vitest';
import { perfectPayLink } from '../src/lib/perfectpay-plans';

describe('checkout hospedado Perfect Pay', () => {
  it('bloqueia o encaminhamento enquanto a oferta não estiver liberada', () => {
    expect(perfectPayLink(2990, false)).toBeNull();
  });
  it('não converte valores arbitrários em cobranças de outro valor', () => {
    expect(perfectPayLink(100, true)).toBeNull();
    expect(perfectPayLink(3000, true)).toBeNull();
    expect(perfectPayLink(Number.NaN, true)).toBeNull();
    expect(perfectPayLink(2990, true)).toBe('https://go.perfectpay.com.br/PPU38CQI84F');
  });
});
