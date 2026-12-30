# Bivon

Comercio conversacional con WhatsApp primero y Telegram en la misma tienda. Bivon le da a cada tienda un número de WhatsApp en la API oficial de Meta como canal principal y un bot de Telegram opcional: un catálogo con foto, carrito, checkout con envío o retiro, ficha del pedido con avisos de estado, respuestas restringidas a la base de la tienda y bandeja única con sello de canal, informe por canal y atención humana.

![Landing](docs/assets/landing-1440.png)
![Landing 390](docs/assets/landing-390.png)
![Conversación en vivo con ficha del pedido](docs/assets/conversas-1440.png)
![Pedidos](docs/assets/pedidos-1440.png)
![Catálogo](docs/assets/catalogo-1440.png)
![Conversación en el celular](docs/assets/conversas-390.png)

English: [README.md](README.md) · Português: [README.pt-BR.md](README.pt-BR.md)

## Stack

Svelte 5 + Vite + TypeScript, Hono en Node 24, grammY, `node:sqlite`.
Interfaz en portugués, inglés y español.
Facturación y salir están en el menú de la cuenta. Iconos: [Iconoir](public/licenses/iconoir-MIT.txt) (MIT).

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

## Lista de producción

- `NODE_ENV=production` (definido en el `Dockerfile`): al iniciar, el servidor avisa si `APP_URL` no usa HTTPS
  (la cookie de sesión pierde `Secure`), si `APP_ENCRYPTION_KEY` tiene menos de 32 caracteres, si falta `SMTP_HOST` y
  si `TELEGRAM_API_BASE`, `OPENROUTER_BASE_URL`, `STRIPE_API_BASE` o `MERCADO_PAGO_API_BASE` apuntan fuera del proveedor real.
- El token de Telegram se pega en el panel y se guarda cifrado; nunca va a un archivo de env, log ni copia.
- Los dobles de proveedor existen solo en `scripts/` y en las pruebas. La app no tiene seed, cuenta de demostración ni pago falso.
- Por tienda: pausar/reanudar pedidos (Tienda), CSV de pedidos (Pedidos) y copia JSON completa con fotos (Tienda).
  El cliente cancela su propio pedido desde el bot mientras esté `recibido`.

## Deploy

`Dockerfile` y `docker-compose.yml` incluidos. Define `APP_URL` pública
(HTTPS), `APP_ENCRYPTION_KEY` fuerte y las variables de los proveedores que
uses; apunta los webhooks de pago a `/api/webhooks/stripe` o
`/api/webhooks/mercadopago`. Respalda el volumen SQLite.

## Licencia

MIT. Ver [LICENSE](LICENSE), [CONTRIBUTING.md](CONTRIBUTING.md),
[SECURITY.md](SECURITY.md) y [docs/decisions.md](docs/decisions.md).
