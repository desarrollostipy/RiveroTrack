// Registro de alumnos nuevos (sin sesión). Va separado de gestionar-acceso para
// limitar los intentos por IP sin frenar las acciones del entrenador.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { esCiValida, esPinValido, limpiarCi } from '../../src/lib/acceso.ts'
import { crearUsuario } from '../usuarios.ts'

// Hasta 10 pedidos cada 3 minutos por IP (varios alumnos pueden compartir red).
export const config = {
  path: '/api/solicitar-alta',
  rateLimit: {
    action: 'rate_limit',
    aggregateBy: ['ip', 'domain'],
    windowSize: 180,
    windowLimit: 10,
  },
}

const respuesta = (cuerpo: object, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const error = (mensaje: string, status = 400) => respuesta({ error: mensaje }, status)

const NO_SE_PUDO_CREAR =
  'No pudimos crear la cuenta con esos datos. Si ya tenés cuenta, ingresá con tu CI y PIN; si no, hablá con tu entrenador.'

export default async (req: Request) => {
  if (req.method !== 'POST') return error('Método no permitido', 405)
  const url = process.env.VITE_SUPABASE_URL
  const secreta = process.env.SUPABASE_SECRET_KEY
  if (!url || !secreta) return error('Falta configurar VITE_SUPABASE_URL o SUPABASE_SECRET_KEY en Netlify.', 500)
  const admin = createClient(url, secreta, { auth: { persistSession: false, autoRefreshToken: false } })

  let pedido: Record<string, unknown>
  try {
    pedido = await req.json()
  } catch {
    return error('Pedido inválido.')
  }
  return solicitarAlta(admin, pedido ?? {})
}

// ---------- Registro de alumnos nuevos ----------

const texto = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null
const numero = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))

// El alumno se registra solo. Queda pendiente hasta que el entrenador lo acepta.
async function solicitarAlta(admin: SupabaseClient, p: Record<string, unknown>) {
  // Robots: "sitio_web" es un campo oculto; una persona nunca lo completa.
  if (texto(p.sitio_web)) return respuesta({ ok: true })
  const ci = limpiarCi(String(p.ci ?? ''))
  const nombre = texto(p.nombre, 80)
  const pin = String(p.pin ?? '')
  const sexo = p.sexo === 'F' || p.sexo === 'M' ? p.sexo : null
  if (!esCiValida(ci)) return error('La CI tiene que ser solo números.')
  if (!nombre || nombre.length < 3) return error('Ingresá tu nombre y apellido.')
  if (!sexo) return error('Elegí tu sexo.')
  if (!esPinValido(pin)) return error('El PIN tiene que tener 6 números.')

  const nivel = ['principiante', 'intermedio', 'avanzado'].includes(String(p.nivel)) ? String(p.nivel) : null
  const altura = numero(p.altura_cm)
  const peso = numero(p.peso_kg)
  const nacimiento = /^\d{4}-\d{2}-\d{2}$/.test(String(p.fecha_nacimiento ?? '')) ? String(p.fecha_nacimiento) : null
  if (altura !== null && !(altura >= 100 && altura <= 230)) return error('La altura va de 100 a 230 cm.')
  if (peso !== null && !(peso >= 25 && peso <= 250)) return error('Revisá el peso.')
  if (p.acepta_privacidad !== true) return error('Para registrarte tenés que aceptar el aviso de privacidad.')

  // Freno contra registros en masa: un tope de solicitudes esperando revisión.
  const { count: enEspera } = await admin.from('solicitudes_alta').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente')
  if ((enEspera ?? 0) >= 40) return error('Hay muchas solicitudes esperando revisión. Avisale a tu entrenador o probá más tarde.', 429)

  // Una CI = una persona. La respuesta no confirma si esa CI ya es de alguien del equipo.
  const { data: existente } = await admin.from('profiles').select('id').eq('ci', ci).maybeSingle()
  if (existente) return error(NO_SE_PUDO_CREAR)
  const { data: pendiente } = await admin.from('solicitudes_alta').select('id').eq('ci', ci).eq('estado', 'pendiente').maybeSingle()
  if (pendiente) return error(NO_SE_PUDO_CREAR)
  // Si el entrenador ya cargó una ficha con esa CI, se permite: al aceptarla se vincula a esa ficha.

  const r = await crearUsuario(admin, { ci, pin, nombre, rol: 'alumno', debeCambiar: false, telefono: texto(p.telefono, 30) })
  if ('error' in r) return error(NO_SE_PUDO_CREAR)

  const { error: errSolicitud } = await admin.from('solicitudes_alta').insert({
    profile_id: r.id,
    ci,
    nombre,
    sexo,
    fecha_nacimiento: nacimiento,
    telefono: texto(p.telefono, 30),
    objetivo: texto(p.objetivo),
    nivel_declarado: nivel,
    altura_cm: altura,
    peso_kg: peso === null ? null : Math.round(peso * 10) / 10,
    comentario: texto(p.comentario, 500),
    acepta_privacidad_at: new Date().toISOString(),
  })
  if (errSolicitud) {
    await admin.auth.admin.deleteUser(r.id)
    return error('No se pudo enviar la solicitud. Intentá de nuevo.')
  }
  return respuesta({ ok: true })
}
