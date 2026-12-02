# Auditoria de design — iphonerepasse-pro

> 2026-12-02 20:50 · 7 arquivos · tipo pwa-standalone (web). Heurístico: confira cada item antes de corrigir. P1–P3 é a sugestão do script; P0 (tarefa bloqueada) é julgamento seu. Exceção: `design-ok <id>: motivo`.

| P | Lei / lente | Onde | Problema | Correção | Regra |
|---|---|---|---|---|---|
| P1 | iOS | components/StockFormModal.tsx:1660 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | iOS | components/StockFormModal.tsx:1667 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | iOS | components/StockFormModal.tsx:1691 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | iOS | components/StockFormModal.tsx:1705 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | iOS | components/StockSimulatorModal.tsx:766 | campo com fonte menor que 16 px | o iPhone dá zoom ao focar: `text-base` (16 px) no celular, `md:text-sm` se quiser menor no desktop | `campo-zoom-ios` |
| P1 | legibilidade | pages/PDV.tsx:1358 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1359 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1362 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1372 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1379 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1380 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1382 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1385 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1398 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1407 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1417 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1455 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1464 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1480 | texto de 11px (text-[11px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P1 | legibilidade | pages/PDV.tsx:1518 | texto de 10px (text-[10px]) | mínimo de 12 px; corpo 16 px no celular (`text-xs` é 12, `text-base` 16) | `texto-pequeno` |
| P2 | Tesler | components/StockDetailsModal.tsx:704 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:567 | mensagem de erro genérica | diga o que houve e o que fazer ("Sem conexão. Suas alterações ficam salvas aqui; tente de novo") e ofereça a saída (tentar de novo, editar, falar com alguém) | `erro-generico` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:567 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:847 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:869 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:911 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:1001 | mensagem de erro genérica | diga o que houve e o que fazer ("Sem conexão. Suas alterações ficam salvas aqui; tente de novo") e ofereça a saída (tentar de novo, editar, falar com alguém) | `erro-generico` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:1001 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | components/StockFormModal.tsx:1038 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | escala | components/StockFormModal.tsx:1057 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | components/StockFormModal.tsx:1068 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Fitts | components/StockFormModal.tsx:1170 | alvo de toque de 40 px em <button> | mínimo 44×44 (iOS e web) / 48×48 dp (Android): `min-h-11 min-w-11`, ou área de toque maior que o desenho (`p-2.5` ou pseudo-elemento) | `alvo-pequeno` |
| P2 | escala | components/StockFormModal.tsx:1403 | valor fora da escala (min-h-[96px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | clareza | components/StockFormModal.tsx:1660 | campo só com placeholder | rótulo persistente (`<label htmlFor>`): o placeholder some ao digitar e a pessoa esquece o que era (Miller) | `so-placeholder` |
| P2 | clareza | components/StockFormModal.tsx:1667 | campo só com placeholder | rótulo persistente (`<label htmlFor>`): o placeholder some ao digitar e a pessoa esquece o que era (Miller) | `so-placeholder` |
| P2 | clareza | components/StockFormModal.tsx:1705 | campo só com placeholder | rótulo persistente (`<label htmlFor>`): o placeholder some ao digitar e a pessoa esquece o que era (Miller) | `so-placeholder` |
| P2 | Tesler | components/StockFormModal.tsx:1785 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | Tesler | components/StockFormModal.tsx:1794 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | escala | components/StockFormModal.tsx:1885 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | clareza | components/StockSimulatorModal.tsx:104 | campo só com placeholder | rótulo persistente (`<label htmlFor>`): o placeholder some ao digitar e a pessoa esquece o que era (Miller) | `so-placeholder` |
| P2 | Tesler | components/StockSimulatorModal.tsx:598 | campo numérico sem teclado numérico | `inputMode="numeric"` (ou `tel`) e máscara que aceita qualquer formato (Postel) | `teclado-numerico` |
| P2 | Fitts | components/reservation/ReservationPaymentFields.tsx:448 | alvo de toque de 36 px em <button> | mínimo 44×44 (iOS e web) / 48×48 dp (Android): `min-h-11 min-w-11`, ou área de toque maior que o desenho (`p-2.5` ou pseudo-elemento) | `alvo-pequeno` |
| P2 | escala | pages/Inventory.tsx:351 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:360 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:368 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:377 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:480 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:599 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:638 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | Norman (recuperação) | pages/Inventory.tsx:832 | mensagem técnica crua na tela (error.message) | traduza por tipo de falha (rede, permissão, validação, servidor) para língua de gente; o detalhe técnico vai para o log | `erro-cru` |
| P2 | cor | pages/Inventory.tsx:1298 | cor fora do cardápio | use o token do papel (`bg-primary`, `text-muted-foreground`, `var(--…)`): cor solta não acompanha o modo escuro nem a troca de tema | `cor-solta` |
| P2 | escala | pages/Inventory.tsx:1394 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1406 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1418 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/Inventory.tsx:1430 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Tesler | pages/PDV.tsx:1427 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:1692 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | escala | pages/PDV.tsx:1892 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:1892 | valor fora da escala (min-h-[2.875rem]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:2222 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | escala | pages/PDV.tsx:2268 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | acessibilidade | pages/PDV.tsx:2268 | foco removido sem substituto | `focus-visible:ring-2 focus-visible:ring-offset-2` | `foco-removido` |
| P2 | escala | pages/PDV.tsx:2289 | valor fora da escala (min-h-[44px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Tesler | pages/PDV.tsx:2400 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2588 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2594 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:2716 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | escala | pages/PDV.tsx:2777 | valor fora da escala (min-h-[50px]) | troque pelo degrau mais próximo da escala de espaço (4 8 12 16 24 32 48 64…): `p-4`, `gap-6` | `espaco-fora-escala` |
| P2 | Tesler | pages/PDV.tsx:3138 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P2 | Tesler | pages/PDV.tsx:3198 | valor em R$ formatado à mão | `new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)` (ou o formatador do projeto): milhar, vírgula e negativo certos | `moeda-a-mao` |
| P3 | reflexo | pages/Inventory.tsx:1108 | brilho colorido (halo sem deslocamento) | profundidade é sombra com deslocamento para baixo, em preto transparente; o halo colorido é enfeite | `brilho-colorido` |
| P3 | escala | pages/PDV.tsx:1357 | tamanho de texto fora da escala (text-[14px]) | use um degrau da escala de texto do projeto | `texto-fora-escala` |
| P3 | escala | pages/PDV.tsx:1441 | tamanho de texto fora da escala (text-[13px]) | use um degrau da escala de texto do projeto | `texto-fora-escala` |
| P3 | clareza | pages/PDV.tsx:2322 | plural à mão | `Intl.PluralRules` ou a função de plural da i18n do projeto ("1 item", "2 itens": o "(s)" faz pensar) | `plural-a-mao` |
