# Calculadora

Leia antes de mexer em `pages/Calculator.tsx` ou `pages/calculator/`.

- Formas de pagamento data-driven em `pages/calculator/calculatorProfiles.ts`: STD (Visa/Master), PREM (Elo/Hiper), AMEX, LINK, DEBIT.
- As taxas da calculadora são do APARELHO (localStorage `calc_rates_std|prem|amex|link|debit`), independentes de `card_fee_settings`.
- Amex começa com a tabela de "outras" porque o dono não informou taxas de Amex (ele ajusta em Configurar taxas).
- Débito = taxa única (1,87% padrão), mostrado como "Débito", não "1x".
