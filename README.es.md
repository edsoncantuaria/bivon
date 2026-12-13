# Bivon

Tienda en Telegram, sin perder el hilo de la conversación. Bivon le da a
cada tienda su propio bot de Telegram para pedidos y soporte: catálogo con
foto, carrito, checkout con envío o retiro, ficha del pedido con avisos de
estado, respuestas restringidas al catálogo y al FAQ de la propia tienda, y
caja de atención humana donde la respuesta sale desde el panel, por el bot.

![Landing](docs/assets/landing-1440.png)
![Conversación en vivo con ficha del pedido](docs/assets/conversas-1440.png)
![Pedidos](docs/assets/pedidos-1440.png)
![Conversación en el celular](docs/assets/conversas-390.png)

English: [README.md](README.md) · Português: [README.pt-BR.md](README.pt-BR.md)

## Stack

Svelte 5 + Vite + TypeScript, Hono en Node 24, grammY, `node:sqlite`.
Interfaz en portugués, inglés y español.

## Ejecutar local

```bash
npm ci
cp .env.example .env   # completa lo que necesites, ver abajo
npm run build
npm start              # http://localhost:8787
```

Desarrollo: `npm run dev` (Vite) más `npm start` para la API.

## Configuración (entorno)

| Variable | Para qué |
|---|---|
| `APP_URL` | URL pública de esta instalación. Necesaria para activar el webhook de Telegram. |
| `APP_ENCRYPTION_KEY` | 32+ caracteres. Cifra los tokens de BotFather. Sin ella, guardar el token falla con error claro. |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | Respuesta automática de dudas. Sin clave, el bot avisa que no está disponible y ofrece una persona. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Correo de recuperación de contraseña. Sin SMTP, la recuperación falla visible. |
| `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET` | Pagos vía Mercado Pago. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagos vía Stripe. |
| `BIVON_DB` | Archivo SQLite (por defecto `data/bivon.db`). |
| `PORT` | Puerto HTTP (por defecto 8787). |

El pago cubre la suscripción de la plataforma y el pago del pedido, con 1–12
cuotas con tarjeta y valor parcial. Sin proveedor configurado, el checkout
devuelve un error claro — no existe modo de pago de demostración.

## Conectar el bot de la tienda

1. Crear el bot en [@BotFather](https://t.me/BotFather) y copiar el token.
2. En Bivon, crear la tienda y pegar el token en **Tienda**. El token se
   valida con `getMe`, se guarda cifrado y se llama `setWebhook` con secreto
   propio de la tienda cuando `APP_URL` está definida.
3. Armar el catálogo (categorías, productos con foto, precio, stock) y la base
   de FAQ. El cliente usa `/start`, `/catalogo`, `/pedido`, `/ajuda` o el
   menú; la pregunta libre se responde solo desde la base de la tienda.

## Pruebas y capturas

Todo corre desde un clon limpio, sin secretos y sin red externa; Telegram,
OpenRouter y los proveedores de pago son dobles locales.

```bash
npm run check
npm test
npm run test:e2e
npm run screenshots
```

## Deploy

`Dockerfile` y `docker-compose.yml` incluidos. Define `APP_URL` pública
(HTTPS), `APP_ENCRYPTION_KEY` fuerte y las variables de los proveedores que
uses; apunta los webhooks de pago a `/api/webhooks/stripe` o
`/api/webhooks/mercadopago`. Respalda el volumen SQLite.

## Licencia

MIT. Ver [LICENSE](LICENSE), [CONTRIBUTING.md](CONTRIBUTING.md),
[SECURITY.md](SECURITY.md) y [docs/decisions.md](docs/decisions.md).
