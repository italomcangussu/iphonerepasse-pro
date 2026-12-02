# Reservas de estoque

Leia antes de mexer em `components/StockReservationModal.tsx`, `components/reservation/ReservationPaymentFields.tsx`, `lib/reservationDeposits.ts`, `lib/reservationMessage.ts`, nas RPCs `reserve_stock_item`/`release_stock_reservation` ou em `stock_reservations`.

- Reserva com vários sinais: cada sinal vira um lançamento IN 'Adiantamento de reserva' na conta de `reservation_deposit_account(forma)` (Dinheiro vai para o Cofre, o resto para a Conta Bancária).
- `stock_reservations.deposit_amount` continua sendo o TOTAL e `deposit_transaction_id` o lançamento do 1º sinal, para o PDV e `pdv_apply_reservation_deposit_payments` não mudarem (o PDV pula pagamentos `source='reservation_deposit'`, então não duplica).
- Os lançamentos dos demais sinais ficam em `deposit_parts[i].transactionId`. Estorno é por sinal, na conta do lançamento de cada um (`refundTransactionId` por parte; o 1º também em `deposit_refund_transaction_id`). Liberar com devolução gera um OUT 'Estorno de reserva' por sinal.
- `reserve_stock_item` aceita `depositParts` (novo) ou `depositAmount`/`depositPaymentMethod` (legado), reaproveita ids de lançamento por posição e apaga o lançamento de sinal removido.
- Troca (`trade_in` jsonb `{description,value}`) é só informativa: entra na mensagem (`{{troca}}`, `{{valor_troca}}`, `{{sinais}}`) e no "Falta pagar", não gera lançamento; o aparelho entra no estoque na venda pelo PDV. Modelo de mensagem salvo por loja não ganha a linha da troca sozinho.
- Reservar a partir do simulador: `StockSimulatorModal` (prop `onReserve`) mostra "Reservar com esta simulação" e leva as trocas a `StockReservationModal` (`initialTradeIn`), editáveis. A simulação preenche os `items`; reserva à mão também aceita um ou vários aparelhos (até 10). Entradas simuladas não viram sinal, porque sinal gera lançamento.
- O botão não aparece em simulação livre, com aparelho não disponível ou sem permissão; `pages/Inventory.tsx` reconfere o estoque ao vivo antes de abrir a reserva.
- PDV: "Vender reservado" leva as trocas da reserva ao carrinho por `pages/pdv/reservationTradeIns.ts` (marca "Da reserva"; abatidas uma vez, junto do sinal). A venda não conclui com troca incompleta: "Completar dados" abre `StockFormModal` com `prefill`. Tirar o aparelho do carrinho tira as trocas. Pré-trade-in não é estoque nem lançamento.
- Filtro de armazenamento no estoque: estado só da tela; opções vêm das facetas (situação, condição, loja) antes da busca; só capacidades de verdade (45mm e "8GB/256GB" ficam fora); entra nos chips e em "Limpar filtros". Lógica em `pages/inventory/inventoryViewModel.ts`.
- Helpers em `lib/reservationDeposits.ts`; UI em `components/reservation/ReservationPaymentFields.tsx`.
- Para achar sinal extra no front use `.contains('deposit_parts', [{transactionId}])`, nunca JSON dentro de `.or()` (PostgREST trata aspas como delimitador).
- `updateStockReservation` (update direto, não usado pela UI) não trata partes.
- Teste PGlite: `supabase/tests/pglite/reservation_deposit_parts.sql`.
- Pendência conhecida: o `cancel_transaction` mais recente (`20260911113452`) perdeu os bloqueios para lançamentos de venda e de sinal de reserva.
- Formato de `stock_reservations.trade_in`: `{description, value, items?[{model,capacity,color,value,adjustments[{label,amount}]}]}`. `description`/`value` são o resumo (soma); reservas antigas sem `items` seguem válidas. Até 10 aparelhos. Helpers em `lib/reservationTradeIn.ts` (`describeTradeInAdjustments` formata os ajustes); migration `20261202120000_reservation_trade_in_items` (função `private.reservation_trade_in_item`); teste PGlite `reservation_trade_in_items.sql`.
- Botão Simulador em `pages/Inventory.tsx` abre `StockSimulatorModal` (escolha do aparelho).

## Fluxos
- Reserva de estoque: tela (`/inventory`) → `StockReservationModal` (`components/reservation/ReservationPaymentFields`, vários sinais + troca) → `useData().reserveStockItem` → RPC `reserve_stock_item` → `stock_reservations` + `transactions` (um IN por sinal) → edge `send-reservation-whatsapp` → mensagem ao cliente
- Liberar reserva com devolução: tela (`/inventory`) → RPC `release_stock_reservation` → um OUT 'Estorno de reserva' por sinal em `transactions`
- Reserva pela simulação: `/inventory` → `StockSimulatorModal` "Reservar com esta simulação" → `StockReservationModal` (trocas em `trade_in.items`) → reserva → "Vender reservado" → `/pdv/nova-venda` (`reservationTradeIns.ts`: trocas "Da reserva" no carrinho)
