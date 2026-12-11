const BUSINESS_TIMEZONE = 'America/Fortaleza';
/** Fortaleza não tem horário de verão: o deslocamento é sempre -03:00. */
const BUSINESS_UTC_OFFSET = '-03:00';

/** "Hoje" (AAAA-MM-DD) no fuso do negócio, para valor inicial de campo `type="date"`. */
export const todayInFortaleza = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIMEZONE }).format(now);

/**
 * Momento a gravar a partir de um campo só de data.
 * Data de hoje → o momento real; outra data (lançamento atrasado) → meio-dia de Fortaleza nela.
 */
export const paidAtFromDateInput = (dateInput: string, now: Date): string | undefined => {
  if (!dateInput) return undefined;
  if (dateInput === todayInFortaleza(now)) return now.toISOString();
  return new Date(`${dateInput}T12:00:00${BUSINESS_UTC_OFFSET}`).toISOString();
};
