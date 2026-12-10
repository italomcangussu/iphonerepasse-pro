# Pendências

- Deploy manual da main no Easypanel (`stc-iphonerepasse`): produção ainda serve `index-DAgTRnPG.js`, sem a busca por GB nem a tarefa de reservar pela simulação, filtro de armazenamento e trocas da reserva no PDV.
- Conferir no aparelho: PWA instalado no iPhone.
- Teste PGlite: `stock_item_videos.sql` e `transactions_payee.sql` falham por causa preexistente (`base.sql` só tem schema).
- Total inferior do PDV truncado no Android.
- `config.toml` tem `[inbucket]`, que o CLI atual recusa no `supabase db push`: usar `--workdir` temporário com `[local_smtp]`.
- 2026-12-10 · banco · aplicar `20261210120000_payment_link_rates.sql` no remoto (entrega barrada pelo classificador); até lá não fazer push nem deploy do front · dono autoriza
- 2026-12-10 · pagamento · link de pagamento ainda não existe no simulador (estoque e CRM), no compartilhar estoque nem na Bia · dono decide se quer
- 2026-12-10 · calculadora · taxas da Amex começam iguais às de "outras bandeiras" · dono informa as taxas reais ou ajusta em Configurar taxas
- 2026-12-10 · estoque · editar/excluir vale só para modelos e cores cadastrados pela loja; os de linha da Apple (constants.ts) seguem fixos · dono decide se quer poder ocultar
- 2026-12-10 · visual · telas novas conferidas só em harness com dados simulados (390 px e 1280 px), sem login no app real · conferir no aparelho após o deploy
