# JoyaPlus+ — CRM PWA de Venta de Joyas

**JoyaPlus+** es una Progressive Web App (PWA) diseñada para gestionar ventas de joyería a crédito, seguimiento de abonos, bitácora histórica de precios, recordatorios directos por WhatsApp y notificaciones Web Push (VAPID).

---

## Arquitectura del Monorepo

```text
JoyaPlus+/
├── backend/                  # API REST con FastAPI + SQLAlchemy 2.0 + Alembic
│   ├── alembic/              # Migraciones de base de datos PostgreSQL
│   ├── app/
│   │   ├── models/           # Modelos ORM (7 tablas)
│   │   ├── routers/          # Endpoints de clientes, productos, compras, pagos, dashboard y push
│   │   ├── schemas/          # Esquemas Pydantic v2 (montos Decimal)
│   │   ├── services/         # Lógica de negocio, cálculo de saldos y Web Push VAPID
│   │   ├── config.py         # Configuración vía variables de entorno
│   │   ├── database.py       # Sesión SQLAlchemy 2.0
│   │   └── main.py           # Aplicación FastAPI + CORS + /api/health
│   ├── .env.example
│   ├── Procfile
│   ├── railway.json
│   └── requirements.txt
└── frontend/                 # React + TypeScript + Vite + Tailwind CSS v4 + Workbox PWA
    ├── public/
    │   ├── icons/            # Íconos PNG PWA (192, 512, maskable, apple-touch-icon)
    │   ├── manifest.webmanifest
    │   └── _redirects        # SPA routing para Cloudflare Pages
    ├── src/
    │   ├── assets/           # Logotipos SVG (horizontal, isotipo, monocromo)
    │   ├── components/       # UI editorial y componentes compuestos
    │   ├── hooks/            # Hooks de datos, estado offline y Web Push
    │   ├── lib/              # Cliente API, formateadores y generador de mensajes WhatsApp
    │   ├── pages/            # Dashboard, Clientes, Detalle de Cliente, Catálogo y Ajustes
    │   ├── sw.ts             # Service Worker Workbox (CacheFirst, NetworkFirst, push)
    │   └── styles/           # Tokens semánticos en Tailwind CSS v4
    ├── .env.example
    └── vercel.json           # SPA routing para Vercel
```

---

## Esquema de Base de Datos (PostgreSQL — 7 Tablas)

Todos los importes monetarios utilizan `NUMERIC(12,2)` / `Decimal` y las bajas de clientes y productos aplican borrado lógico (`activo = FALSE`) para preservar el historial contable.

| # | Tabla | Propósito |
|---|---|---|
| 1 | `clientes` | Datos del cliente, teléfono normalizado (`52` + 10 dígitos), frecuencia (`quincenal` \| `mensual`), próxima fecha de pago y monto de abono pactado. |
| 2 | `productos` | Catálogo de joyas con precio actual, URL externa de imagen y stock opcional (`NULL` permite vender sin restricción). |
| 3 | `historial_precios_producto` | Bitácora automática creada en la misma transacción cada vez que cambia `precio_actual`. |
| 4 | `compras_cliente` | Compras realizadas con `precio_unitario_snapshot` congelado al momento de la venta, cantidad, total y plazo en meses opcional. |
| 5 | `pagos_cliente` | Historial de abonos a la cuenta general del cliente con método (`efectivo`, `transferencia`, `tarjeta`, `otro`). |
| 6 | `recordatorios_log` | Registro de envíos por `push` (con restricción única por cliente y fecha de cobro objetivo para evitar duplicados) y `whatsapp`. |
| 7 | `push_subscriptions` | Suscripciones Web Push activas (`endpoint`, `p256dh`, `auth`) con limpieza automática ante respuestas `404`/`410`. |

---

## Variables de Entorno

> **Seguridad:** Nunca subas archivos `.env` con credenciales reales al repositorio.

### Backend (`backend/.env` / Railway)

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DATABASE_URL` | Cadena de conexión PostgreSQL | `postgresql://usuario:password@host:puerto/railway` |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma | `http://localhost:5173,https://joyaplus.pages.dev` |
| `VAPID_PUBLIC_KEY` | Llave pública VAPID (Base64 URL-safe) | `BEl62i...` |
| `VAPID_PRIVATE_KEY` | Llave privada VAPID (Base64 URL-safe o PEM) | `...` |
| `VAPID_SUBJECT` | Contacto administrativo VAPID | `mailto:soporte@joyaplus.com` |
| `S3_ENDPOINT_URL` | Endpoint S3 del Railway Bucket | `https://t3.storageapi.dev` |
| `S3_REGION` | Región S3 (`auto` en Railway) | `auto` |
| `S3_BUCKET_NAME` | Nombre del bucket de imágenes | `mi-bucket` |
| `S3_ACCESS_KEY_ID` | Access Key ID del bucket | `tid_...` |
| `S3_SECRET_ACCESS_KEY` | Secret Access Key del bucket | `tsec_...` |
| `S3_PUBLIC_BASE_URL` | *(Opcional)* Solo si el bucket es público; si se deja vacío, FastAPI sirve las fotos mediante `/api/media/productos/{filename}` | `` |
| `CRON_SECRET` | Llave secreta para autorizar `POST /api/push/check-due-payments` mediante el header `X-Cron-Secret` (generar con `python -c "import secrets; print(secrets.token_urlsafe(32))"`) | `tu_llave_aleatoria_segura` |

#### Cómo generar llaves VAPID propias para producción

```bash
cd backend
python -c "from py_vapid import Vapid; v = Vapid(); v.generate_keys(); print('PUBLIC:', v.public_key_urlsafe); print('PRIVATE:', v.private_key_urlsafe)"
```

*(Alternativamente, el script incluido `python scripts/generate_vapid.py` imprime el par listo para copiar a Railway.)*

### Frontend (`frontend/.env` / Cloudflare Pages / Vercel)

| Variable | Descripción | Ejemplo |
|---|---|---|
| `VITE_API_URL` | URL base del backend FastAPI (sin barra final) | `https://tu-backend.up.railway.app` |

---

## Ejecución en Local

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env   # Completa DATABASE_URL y llaves VAPID
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Verifica la salud de la API y la conexión a PostgreSQL en: `http://localhost:8000/api/health`.

### 2. Frontend (React + Vite PWA)

```bash
cd frontend
npm install
copy .env.example .env   # Configura VITE_API_URL=http://localhost:8000
npm run dev
```

Abre `http://localhost:5173`.

---

## Despliegue en Producción

### Backend en Railway
1. Crea un servicio desde este repositorio con **Root Directory** = `backend`.
2. Configura las variables de entorno `DATABASE_URL`, `CORS_ORIGINS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `S3_*` y **`CRON_SECRET`**.
3. Railway detectará `railway.json` / `Procfile` y ejecutará `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

### Automatización diaria de Push con GitHub Actions
El workflow `.github/workflows/daily-push-cron.yml` ejecuta `POST /api/push/check-due-payments` todos los días a las **9:00 AM hora de Aguascalientes (`0 15 * * *` UTC)** y permite disparo manual desde la pestaña **Actions**.

Para habilitarlo:
1. En **Railway → Variables** del backend, asegúrate de tener cargada `CRON_SECRET` (sin comillas ni espacios).
2. En tu repositorio de **GitHub → Settings → Secrets and variables → Actions → New repository secret**, crea dos secretos:
   - `BACKEND_URL`: URL pública de tu backend en Railway sin barra final (ej. `https://tu-backend.up.railway.app`).
   - `CRON_SECRET`: exactamente el mismo valor que cargaste en Railway.
3. Prueba el flujo manualmente desde **GitHub → Actions → Daily Push Due Payments Reminder → Run workflow** y confirma en los logs el conteo JSON devuelto (sin datos personales).

### Frontend en Cloudflare Pages o Vercel
- **Root Directory:** `frontend`
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Variable de entorno:** `VITE_API_URL=https://<tu-servicio>.up.railway.app`
- El enrutamiento SPA ya viene configurado mediante `frontend/public/_redirects` (Cloudflare Pages) y `frontend/vercel.json` (Vercel).
