import { describe, expect, it } from 'vitest';
import { paidAtFromDateInput, todayInFortaleza } from './fortalezaDate';
import { formatDateTimeBRL } from './inputMasks';

// 21:43 de 10/12/2026 em Fortaleza (-03:00) = 00:43 de 11/12 em UTC
const NIGHT_IN_FORTALEZA = new Date('2026-12-11T00:43:00Z');

describe('todayInFortaleza', () => {
  it('à noite em Fortaleza, devolve o dia de Fortaleza, não o de UTC', () => {
    expect(todayInFortaleza(NIGHT_IN_FORTALEZA)).toBe('2026-12-10');
  });

  it('de manhã, devolve o mesmo dia', () => {
    expect(todayInFortaleza(new Date('2026-12-11T11:00:00Z'))).toBe('2026-12-11');
  });
});

describe('paidAtFromDateInput', () => {
  it('data de hoje grava o momento real', () => {
    const paidAt = paidAtFromDateInput('2026-12-10', NIGHT_IN_FORTALEZA);
    expect(paidAt).toBe(NIGHT_IN_FORTALEZA.toISOString());
    expect(formatDateTimeBRL(paidAt)).toBe('10/12/2026 às 21:43');
  });

  it('data retroativa grava meio-dia de Fortaleza nessa data', () => {
    const paidAt = paidAtFromDateInput('2026-12-05', NIGHT_IN_FORTALEZA);
    expect(formatDateTimeBRL(paidAt)).toBe('05/12/2026 às 12:00');
  });

  it('sem data, não informa nada (o banco usa o momento da gravação)', () => {
    expect(paidAtFromDateInput('', NIGHT_IN_FORTALEZA)).toBeUndefined();
  });
});
