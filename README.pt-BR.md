# Bivon

Comércio conversacional com WhatsApp primeiro e Telegram na mesma loja. O Bivon dá a cada loja um número de WhatsApp na API oficial da Meta como canal principal e um bot de Telegram opcional: um catálogo com foto, carrinho, checkout com entrega ou retirada, ficha do pedido com avisos de status, respostas restritas à base da loja e caixa única com selo de canal, relatório por canal e atendimento humano.

![Landing](docs/assets/landing-1440.png)
![Landing 390](docs/assets/landing-390.png)
![Conversa ao vivo com ficha do pedido](docs/assets/conversas-1440.png)
![Pedidos](docs/assets/pedidos-1440.png)
![Catálogo](docs/assets/catalogo-1440.png)
![Conversa no celular](docs/assets/conversas-390.png)

English: [README.md](README.md) · Español: [README.es.md](README.es.md)

## Stack

Svelte 5 + Vite + TypeScript, Hono no Node 24, grammY, `node:sqlite`.
Interface em português, inglês e espanhol.
Cobrança e sair ficam no menu da conta. Ícones: [Iconoir](public/licenses/iconoir-MIT.txt) (MIT).

## Rodar local

```bash
npm ci
cp .env.example .env   # preencha o que precisar, veja abaixo
npm run build
npm start              # http://localhost:8787
```

Desenvolvimento: `npm run dev` (Vite) mais `npm start` para a API.

## Configuração (ambiente)

| Variável | Para quê |
|---|---|
| `APP_URL` | URL pública desta instalação. Necessária para ativar o webhook do Telegram. |
| `APP_ENCRYPTION_KEY` | 32+ caracteres. Cifra os tokens do BotFather. Sem ela, salvar token falha com erro claro. |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | Resposta automática de dúvidas. Sem chave, o bot avisa que está indisponível e oferece atendente. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | E-mail de recuperação de senha. Sem SMTP, a recuperação falha visível. |
| `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET` | Pagamentos via Mercado Pago. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagamentos via Stripe. |
| `BIVON_DB` | Arquivo SQLite (padrão `data/bivon.db`). |
| `PORT` | Porta HTTP (padrão 8787). |

O pagamento cobre a assinatura da plataforma e o pagamento do pedido, com 1–12x
no cartão e valor parcial. Sem provedor configurado, o checkout devolve erro
claro — não existe modo de pagamento de demonstração.

## Conectar o bot da loja

1. Criar o bot no [@BotFather](https://t.me/BotFather) e copiar o token.
2. No Bivon, criar a loja e colar o token em **Loja**. O token é validado
   com `getMe`, guardado cifrado, e o `setWebhook` é chamado com segredo
   próprio da loja quando `APP_URL` está definida.
3. Montar o catálogo (categorias, itens com foto, preço, estoque) e a base de
   FAQ. O cliente usa `/start`, `/catalogo`, `/pedido`, `/ajuda` ou o menu;
   pergunta livre é respondida só da base da loja.

## Testes e capturas

Tudo roda de um clone limpo, sem segredo e sem rede externa; Telegram,
OpenRouter e provedores de pagamento são dublês locais.

```bash
npm run check
npm test
npm run test:e2e
npm run screenshots
```

## Checklist de produção

- `NODE_ENV=production` (definido no `Dockerfile`): na subida, o servidor avisa se `APP_URL` não usa HTTPS
  (cookie de sessão perde o `Secure`), se `APP_ENCRYPTION_KEY` tem menos de 32 caracteres, se falta `SMTP_HOST` e
  se `TELEGRAM_API_BASE`, `OPENROUTER_BASE_URL`, `STRIPE_API_BASE` ou `MERCADO_PAGO_API_BASE` apontam para fora do provedor real.
- O token do Telegram é colado no painel e guardado cifrado; nunca vai para arquivo de env, log ou backup.
- Dublês de provedor existem só em `scripts/` e nos testes. O app não tem seed, conta de demonstração nem pagamento de mentira.
- Por loja: pausar/retomar pedidos (Loja), CSV de pedidos (Pedidos) e backup JSON completo com fotos (Loja).
  O cliente cancela o próprio pedido pelo bot enquanto ele estiver `recebido`.

## Deploy

`Dockerfile` e `docker-compose.yml` inclusos. Defina `APP_URL` pública
(HTTPS), `APP_ENCRYPTION_KEY` forte e as variáveis dos provedores que usar;
aponte os webhooks de pagamento para `/api/webhooks/stripe` ou
`/api/webhooks/mercadopago`. Faça backup do volume SQLite.

## Licença

MIT. Veja [LICENSE](LICENSE), [CONTRIBUTING.md](CONTRIBUTING.md),
[SECURITY.md](SECURITY.md) e [docs/decisions.md](docs/decisions.md).
