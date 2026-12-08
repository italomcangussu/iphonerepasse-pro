import { describe, expect, it } from 'vitest';
import { formatCurrency } from './pdvFormat';

describe('formatCurrency', () => {
  it('formats with thousands separator and two decimals, without the R$ prefix', () => {
    expect(formatCurrency(1234.5)).toBe('1.234,50');
    expect(formatCurrency(0)).toBe('0,00');
    expect(formatCurrency(169.80999999999997)).toBe('169,81');
  });
});
