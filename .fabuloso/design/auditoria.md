# Auditoria de design — iphonerepasse-pro

> 2026-12-02 20:24 · 7 arquivos · tipo pwa-standalone (web). Heurístico: confira cada item antes de corrigir. P1–P3 é a sugestão do script; P0 (tarefa bloqueada) é julgamento seu. Exceção: `design-ok <id>: motivo`.

| P | Lei / lente | Onde | Problema | Correção | Regra |
|---|---|---|---|---|---|
| P1 | iOS | components/StockSimulatorModal.tsx:766 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | legibilidade | pages/PDV.tsx:1325 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1326 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1329 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1339 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1346 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1347 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1349 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1352 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1365 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1374 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1384 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1422 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1431 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1447 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1485 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P2 | Tesler | components/StockDetailsModal.tsx:704 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | clareza | components/StockSimulatorModal.tsx:104 | campo só com placeholder | rótulo persistente (`<label htmlFor>`): o placeholder some ao digitar e a pessoa esquece o que era (Miller) | `so-placeholder` |
| P2 | Tesler | components/StockSimulatorModal.tsx:598 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | Tesler | components/reservation/ReservationPaymentFields.tsx:190 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | Fitts | components/reservation/ReservationPaymentFields.tsx:300 | alvo de toque de 36 px em <button> | mínimo 44×44 (iOS e web) / 48×48 dp (Android): `min-h-11 min-w-11`, ou área de toque maior que o desenho (`p-2.5` ou pseudo-elemento) | `alvo-pequeno` |
| P2 | escala | pages/Inventory.tsx:350 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:359 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:367 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:376 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:479 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:598 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:637 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:830 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | cor | pages/Inventory.tsx:1296 | cor fora do cardápio | use o token do papel (`bg-primary`, `text-muted-foreground`, `var(--…)`): cor solta não acompanha o modo escuro nem a troca de tema | `cor-solta` |
| P2 | escala | pages/Inventory.tsx:1392 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1404 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1416 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1428 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Tesler | pages/PDV.tsx:1394 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:1659 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | escala | pages/PDV.tsx:1859 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:1859 | valor fora da escala (min-h-[2.875rem]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:2189 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:2233 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | acessibilidade | pages/PDV.tsx:2233 | foco removido sem substituto | `focus-visible:ring-2 focus-visible:ring-offset-2` | `foco-removido` |
| P2 | Tesler | pages/PDV.tsx:2349 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2537 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2543 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2665 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | escala | pages/PDV.tsx:2726 | valor fora da escala (min-h-[50px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Tesler | pages/PDV.tsx:3086 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:3146 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P3 | reflexo | pages/Inventory.tsx:1106 | brilho colorido (halo sem deslocamento) | profundidade é sombra com deslocamento para baixo, em preto transparente; o halo colorido é enfeite | `brilho-colorido` |
| P3 | escala | pages/PDV.tsx:1324 | tamanho de texto fora da escala (text-[14px]) | use um degrau da escala de texto do projeto | `texto-fora-escala` |
| P3 | escala | pages/PDV.tsx:1408 | tamanho de texto fora da escala (text-[13px]) | use um degrau da escala de texto do projeto | `texto-fora-escala` |
| P3 | clareza | pages/PDV.tsx:2271 | plural à mão | `Intl.PluralRules` ou a função de plural da i18n do projeto ("1 item", "2 itens": o "(s)" faz pensar) | `plural-a-mao` |
