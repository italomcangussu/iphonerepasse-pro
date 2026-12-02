# Pendências

- Deploy manual da main no Easypanel (`stc-iphonerepasse`): produção ainda serve `index-DAgTRnPG.js`, sem a busca por GB nem a tarefa de reservar pela simulação, filtro de armazenamento e trocas da reserva no PDV.
- Modelo de mensagem de reserva salvo em produção (2 empresas) não tem a linha "Seu {{troca}} na troca: {{valor_troca}}". Trocar para o texto padrão do app aguarda confirmação do usuário; não alterar sem o sim.
- Conferir no aparelho: PWA instalado no iPhone.
- Teste PGlite: `stock_item_videos.sql` e `transactions_payee.sql` falham por causa preexistente (`base.sql` só tem schema).
- Total inferior do PDV truncado no Android.
- `config.toml` tem `[inbucket]`, que o CLI atual recusa no `supabase db push`: usar `--workdir` temporário com `[local_smtp]`.
