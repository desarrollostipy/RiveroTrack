# Rivero Track & Field

App web (PWA) para el grupo de running Rivero Track & Field: planes semanales, sesiones, feedback del entrenador y cuotas.

- **Frontend:** React + Vite + TypeScript + Tailwind CSS (carpeta `src/`)
- **Base de datos y login:** Supabase (carpeta `supabase/migrations/`)
- **Hosting y funciones de servidor:** Netlify (carpeta `netlify/functions/`)
- **Datos de prueba:** `scripts/seed.ts`

---

## Instalar o actualizar

La única guía es [INSTALAR.md](INSTALAR.md): primero el SQL (`supabase/instalar-o-actualizar.sql`), después el código.

---

## Uso diario para desarrollar

Necesitás Node.js 22 o más nuevo. La primera vez: `npm install` y copiá `.env.example` como `.env` (nunca se sube a GitHub).

```bash
npm run dev
```
Abre la app en `http://localhost:5173`, conectada al mismo Supabase.

> Las funciones de Netlify (primer uso, registro, alta de accesos, reseteo de PIN, notificaciones) no corren con `npm run dev`. Esas pantallas se prueban en la dirección de Netlify.

## Estructura

```
public/                 logo e íconos de la PWA
src/lib/                conexión a Supabase, formatos (Gs., dd/mm, ritmos), fechas, sesión
src/components/         piezas de interfaz reutilizables
src/pages/              pantallas (entrenador/ y alumno/)
netlify/functions/      accesos, registro de alumnos, Garmin, notificaciones y datos de prueba
supabase/migrations/    esquema de la base de datos, versionado
scripts/seed.ts         datos de prueba
```

## Seguridad en pocas palabras

- La **secret key** de Supabase solo vive en `.env` (tu PC) y en Netlify. El navegador nunca la ve.
- Qué puede ver y cambiar cada rol lo decide **la base de datos (RLS)**, no las pantallas. Un alumno no puede leer planes en borrador, notas privadas ni datos de otros alumnos, aunque consulte la API directamente.
- El ciclo menstrual solo lo ve el entrenador si la alumna activa "Compartir con mi entrenador".
