# Rivero Track & Field — Instalar o actualizar

Orden obligatorio: **primero el SQL, después el código.**

## Actualizar (lo habitual)

### 1. Base de datos (Supabase)
1. Supabase → tu proyecto → **SQL Editor** → **New query**.
2. Abrí `supabase/instalar-o-actualizar.sql` de **esta** versión, copiá **todo**, pegalo y tocá **Run**. Tiene que decir **Success**. Si da error, no sigas con el código.

Ese es el **único** archivo que se corre. No vuelvas a correr archivos `.sql` sueltos viejos: pueden deshacer arreglos más nuevos.

### 2. Código (GitHub, desde la web)
1. En la página principal del repositorio → **Add file → Upload files**.
2. GitHub acepta **menos de 100 archivos por vez** y la carpeta `src` tiene más, así que va en 2 tandas. En el repositorio entrá a `src` y ahí **Add file → Upload files**:
   - **Tanda 1:** arrastrá las carpetas `components` y `lib` y los archivos sueltos de `src` → **Commit changes**.
   - **Tanda 2:** arrastrá la carpeta `pages` → **Commit changes**.
3. Arrastrá siempre las **carpetas** enteras (no los archivos de adentro sueltos), para que cada archivo quede en su lugar.
4. Si la versión cambió otras cosas, subilas igual, desde la página principal: las carpetas `netlify`, `scripts`, `supabase`, `public` y los archivos sueltos (`package.json`, `package-lock.json`, `netlify.toml`, etc.). Ante la duda, subilas: lo igual no cambia.

No subas `.env`, archivos de claves, `node_modules`, `dist` ni archivos `.zip`. No uses zips de versiones anteriores.

### 3. Publicación (Netlify)
1. **Deploys**: esperá a que el **último** deploy diga **Published**. Si subiste por partes, los intermedios pueden fallar; importa el último.
2. Si dice **Failed**, la app sigue con la versión anterior: revisá el registro, casi siempre faltó subir un archivo.
3. En el deploy publicado tienen que figurar 6 funciones: `datos-prueba`, `gestionar-acceso`, `leer-garmin`, `notificar`, `recordatorio-diario` (programada) y `solicitar-alta`.
4. Cerrá la app en el celular y volvé a abrirla para tomar la versión nueva.

## Variables de entorno (Netlify)

**Project configuration → Environment variables**. Después de cambiarlas: **Deploys → Trigger deploy → Deploy project**.

| Variable | Valor | Secreta |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → Data API → Project URL | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys → Publishable | No |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys → Secret | **Sí** |
| `CODIGO_INSTALACION` | Un código largo inventado; solo para crear el acceso del entrenador | **Sí** |
| `VITE_VAPID_PUBLIC_KEY` | Notificaciones: clave pública | No |
| `VAPID_PRIVATE_KEY` | Notificaciones: clave privada | **Sí** |
| `VAPID_CONTACTO` | `mailto:` + tu correo | No |

Si ya tenés claves de notificaciones, conservalas: al cambiarlas, cada celular debe activarlas de nuevo. Para generar unas nuevas: `npx web-push generate-vapid-keys`.

`PERMITIR_DATOS_PRUEBA=si` habilita cargar alumnos de ejemplo (con PIN conocido). **No la pongas en la app real.**

## Primera instalación (solo una vez)

1. **Supabase**: creá el proyecto (región *South America (São Paulo)*). En **Authentication → Sign In / Providers**: desactivá **Allow new users to sign up** y, en **Email**, desactivá **Confirm email**.
2. **Base nueva**: en el SQL Editor corré, en orden, las migraciones `01` a `06` de `supabase/migrations/` (los 6 archivos que empiezan con `20260925`) y después `supabase/instalar-o-actualizar.sql`.
3. **GitHub**: repositorio **privado**; subí el proyecto como en el paso 2 de arriba.
4. **Netlify**: **Add new site → Import an existing project → GitHub**. La configuración sale de `netlify.toml`; **Base directory** vacío. Cargá las variables y publicá.
5. **Entrenador**: abrí la app → **Primer uso: crear el acceso del entrenador** (pide el `CODIGO_INSTALACION`).
6. **Celulares**: Android, menú ⋮ → **Agregar a la pantalla principal**; iPhone (Safari), **Compartir → Agregar a inicio**. Notificaciones: **Mi perfil → Activar notificaciones** (en iPhone, desde el ícono instalado, iOS 16.4 o más nuevo).

## Datos de prueba

**Alumnos → Datos de prueba**. Crea 8 alumnos (CI 9000001 a 9000007, PIN 123456; uno sin acceso). **Borrar datos de prueba** muestra antes qué va a borrar. Las fichas que se parecen pero no se pueden identificar con seguridad (por ejemplo, un alumno de prueba sin acceso cargado con una versión anterior) no se borran: aparecen en una lista para revisarlas a mano.
