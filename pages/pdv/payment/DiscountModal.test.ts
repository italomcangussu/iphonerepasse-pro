import { describe, expect, it } from 'vitest';
import { previewDiscountAmount } from './DiscountModal';

describe('previewDiscountAmount', () => {
  it('applies the percentage over the negotiated subtotal, rounded to cents', () => {
    expect(previewDiscountAmount(3333.33, 'percent', '10')).toBe(333.33);
    expect(previewDiscountAmount(1000, 'percent', '2,5')).toBe(25);
  });

  it('uses the typed value as-is for an amount discount', () => {
    expect(previewDiscountAmount(1000, 'amount', '150,505')).toBe(150.51);
  });

  it('previews zero while the field is empty', () => {
    expect(previewDiscountAmount(1000, 'amount', '')).toBe(0);
    expect(previewDiscountAmount(1000, 'percent', '')).toBe(0);
  });
});
