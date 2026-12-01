This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Configuración

Copia `.env.example` a `.env.local` y ajusta los valores. Next.js solo expone al navegador las variables con prefijo `NEXT_PUBLIC_`.

| Variable | Valor por defecto | Descripción |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://192.168.1.59:8080` | URL del backend |
| `NEXT_PUBLIC_INITIAL_PATH` | `/` | Carpeta inicial al abrir la app |
| `NEXT_PUBLIC_APP_TITLE` | `Mini Control Terminal` | Título de la app |
| `NEXT_PUBLIC_APP_DESCRIPTION` | `Interfaz para explorar…` | Descripción de la app |
| `NEXT_PUBLIC_APP_VERSION` | `0.1` | Versión mostrada en la barra lateral |
| `NEXT_PUBLIC_LOCALE` | `es` | Idioma de fechas y del documento |
| `NEXT_PUBLIC_STORAGE_PREFIX` | `mini-control` | Prefijo de las claves de `localStorage` |
| `NEXT_PUBLIC_VIEWER_MAX_WIDTH` | `56rem` | Ancho máximo del visor |
| `NEXT_PUBLIC_VIEWER_MAX_HEIGHT` | `85vh` | Alto máximo del visor |
| `NEXT_PUBLIC_TERMINAL_OPEN` | `false` | Abrir el terminal al iniciar |
| `NEXT_PUBLIC_TERMINAL_PROMPT` | `user@mini-control:~$` | Prompt del terminal |
| `NEXT_PUBLIC_TERMINAL_HEIGHT` | `38vh` | Alto del panel del terminal |
| `NEXT_PUBLIC_TERMINAL_HISTORY_LIMIT` | `100` | Comandos guardados en el historial |
| `NEXT_PUBLIC_TERMINAL_LOG_LINES` | `200` | Líneas de log solicitadas |
| `NEXT_PUBLIC_TERMINAL_FINAL_LOG_LINES` | `500` | Líneas al finalizar un comando |
| `NEXT_PUBLIC_TERMINAL_MAX_RECONNECTS` | `3` | Reconexiones del stream SSE |
| `NEXT_PUBLIC_TERMINAL_RECONNECT_DELAY` | `300` | Espera base entre reconexiones (ms) |
| `NEXT_PUBLIC_AUTOCOMPLETE_DELAY` | `150` | Debounce del autocompletado (ms) |
| `NEXT_PUBLIC_MAX_SUGGESTIONS` | `8` | Sugerencias máximas |
| `NEXT_PUBLIC_HISTORY_SUGGESTIONS` | `4` | Sugerencias desde el historial |
| `NEXT_PUBLIC_SHOW_HIDDEN` | `false` | Mostrar archivos ocultos por defecto |
| `NEXT_PUBLIC_TYPE_FILTER` | `all` | Filtro de tipo inicial |


You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
