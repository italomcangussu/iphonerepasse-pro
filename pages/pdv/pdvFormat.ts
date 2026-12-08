/** Valor em reais com duas casas, sem o prefixo "R$" (a tela põe o prefixo). */
export const formatCurrency = (value: number): string =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
