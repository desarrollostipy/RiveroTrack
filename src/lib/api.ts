import { supabase } from './supabase'

type Resultado<T> = { datos: T; error: null } | { datos: null; error: string }

// Tiempo máximo de espera. Las operaciones largas tienen más margen.
const ESPERA_MS = 15_000
const ESPERAS_LARGAS: Record<string, number> = { 'datos-prueba': 70_000, 'gestionar-acceso': 30_000, 'solicitar-alta': 30_000 }
const TARDO = 'El servidor tardó demasiado en responder. Fijate si el cambio se hizo antes de intentar de nuevo.'

// Llama a una función de Netlify (/api/...) con la sesión actual.
export async function llamarFuncion<T>(ruta: string, pedido: object): Promise<Resultado<T>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const limite = AbortSignal.timeout(ESPERAS_LARGAS[ruta] ?? ESPERA_MS)
  try {
    const res = await fetch(`/api/${ruta}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(pedido),
      signal: limite,
    })
    const cuerpo = await res.json().catch(() => null)
    if (limite.aborted) return { datos: null, error: TARDO }
    if (res.status === 429 && !cuerpo?.error) return { datos: null, error: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.' }
    if (!res.ok) return { datos: null, error: cuerpo?.error ?? 'No se pudo completar la operación.' }
    // Si la función no existe, el sitio responde la página de inicio con 200: no es un éxito.
    if (!cuerpo) return { datos: null, error: 'El servidor respondió algo inesperado. Actualizá la app y probá de nuevo.' }
    return { datos: cuerpo as T, error: null }
  } catch {
    return { datos: null, error: limite.aborted ? TARDO : 'Sin conexión con el servidor.' }
  }
}

type AccionAcceso =
  | { accion: 'crear-entrenador'; codigo: string; ci: string; nombre: string; pin: string }
  | { accion: 'crear-acceso'; alumno_id: string; ci: string }
  | { accion: 'resetear-pin'; alumno_id: string }
  | { accion: 'rechazar-solicitud'; solicitud_id: string }
  | {
      accion: 'solicitar-alta'
      ci: string
      pin: string
      nombre: string
      sexo: 'F' | 'M'
      fecha_nacimiento: string | null
      telefono: string | null
      objetivo: string | null
      nivel: string | null
      altura_cm: number | null
      peso_kg: number | null
      comentario: string | null
      acepta_privacidad: boolean
      sitio_web: string
    }

export const gestionarAcceso = <T = { ok: true; pin?: string }>(pedido: AccionAcceso) =>
  // El registro de alumnos tiene su propia función, con límite de intentos.
  llamarFuncion<T>(pedido.accion === 'solicitar-alta' ? 'solicitar-alta' : 'gestionar-acceso', pedido)
