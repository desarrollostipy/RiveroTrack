// Alta de accesos y reseteo de PIN. Corre en el servidor de Netlify porque
// usa la clave secreta de Supabase, que nunca debe llegar al navegador.
//
// Acciones:
//   crear-entrenador  → una sola vez, con el CODIGO_INSTALACION
//   crear-acceso      → el entrenador da acceso a un alumno (PIN aleatorio)
//   resetear-pin      → el entrenador genera un PIN aleatorio nuevo

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { esCiValida, esPinValido, limpiarCi } from '../../src/lib/acceso.ts'
import { crearUsuario } from '../usuarios.ts'

export const config = { path: '/api/gestionar-acceso' }

const respuesta = (cuerpo: object, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

const error = (mensaje: string, status = 400) => respuesta({ error: mensaje }, status)

const generarPin = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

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

  if (pedido.accion === 'crear-entrenador') return crearEntrenador(admin, pedido)
  // El registro de alumnos pasó a /api/solicitar-alta (con límite de intentos por IP).
  if (pedido.accion === 'solicitar-alta') return error('Hay una versión nueva de la app. Cerrala, volvé a abrirla y registrate de nuevo.', 410)

  // El resto de las acciones las puede hacer solo el entrenador.
  if (!(await esEntrenador(admin, req))) return error('Solo el entrenador puede hacer esto.', 403)

  if (pedido.accion === 'crear-acceso') return crearAcceso(admin, pedido)
  if (pedido.accion === 'resetear-pin') return resetearPin(admin, pedido)
  if (pedido.accion === 'rechazar-solicitud') return rechazarSolicitud(admin, pedido)
  return error('Acción desconocida.')
}

// Rechazar: borra el acceso creado al registrarse (la CI queda libre).
async function rechazarSolicitud(admin: SupabaseClient, p: Record<string, unknown>) {
  const { data: s } = await admin.from('solicitudes_alta').select('id, profile_id, estado').eq('id', String(p.solicitud_id ?? '')).maybeSingle()
  if (!s) return error('No se encontró la solicitud.', 404)
  if (s.estado !== 'pendiente') return error('Esta solicitud ya fue revisada.')
  // Primero el acceso: si falla, la solicitud sigue pendiente y se puede reintentar.
  if (s.profile_id) {
    const { error: errBorrar } = await admin.auth.admin.deleteUser(s.profile_id)
    if (errBorrar && errBorrar.status !== 404) return error('No se pudo borrar el acceso, así que la solicitud sigue pendiente. Intentá de nuevo.', 500)
  }
  const { error: errMarca } = await admin.from('solicitudes_alta').update({ estado: 'rechazada', profile_id: null, revisado_at: new Date().toISOString() }).eq('id', s.id)
  if (errMarca) return error('Se borró el acceso pero no se pudo marcar la solicitud. Tocá rechazar otra vez.', 500)
  return respuesta({ ok: true })
}

async function esEntrenador(admin: SupabaseClient, req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return false
  const { data } = await admin.auth.getUser(token)
  if (!data.user) return false
  const { data: perfil } = await admin.from('profiles').select('rol').eq('id', data.user.id).maybeSingle()
  return perfil?.rol === 'entrenador'
}

function codigoCorrecto(recibido: unknown) {
  const esperado = process.env.CODIGO_INSTALACION
  if (!esperado || typeof recibido !== 'string') return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function crearEntrenador(admin: SupabaseClient, p: Record<string, unknown>) {
  if (!process.env.CODIGO_INSTALACION) return error('Falta configurar CODIGO_INSTALACION en Netlify.', 500)
  if (!codigoCorrecto(p.codigo)) return error('El código de instalación no es correcto.', 403)

  const { data: yaHay } = await admin.from('profiles').select('id').eq('rol', 'entrenador').limit(1)
  if (yaHay?.length) return error('El acceso del entrenador ya fue creado.', 409)

  const ci = limpiarCi(String(p.ci ?? ''))
  const nombre = String(p.nombre ?? '').trim()
  const pin = String(p.pin ?? '')
  if (!esCiValida(ci) || !nombre || !esPinValido(pin)) return error('Revisá la CI, el nombre y el PIN.')

  const r = await crearUsuario(admin, { ci, pin, nombre, rol: 'entrenador' })
  return 'error' in r ? error(r.error) : respuesta({ ok: true })
}

async function crearAcceso(admin: SupabaseClient, p: Record<string, unknown>) {
  const ci = limpiarCi(String(p.ci ?? ''))
  if (!esCiValida(ci)) return error('La CI tiene que ser solo números.')

  const { data: alumno } = await admin
    .from('alumnos')
    .select('id, nombre, profile_id')
    .eq('id', String(p.alumno_id ?? ''))
    .maybeSingle()
  if (!alumno) return error('No se encontró el alumno.', 404)
  if (alumno.profile_id) return error('Este alumno ya tiene acceso. Si olvidó su PIN, reseteálo.')

  const { data: otraFicha } = await admin.from('alumnos').select('nombre').eq('ci', ci).neq('id', alumno.id).maybeSingle()
  if (otraFicha) return error(`Esa CI ya está cargada en la ficha de ${otraFicha.nombre}.`)
  const { data: pendiente } = await admin.from('solicitudes_alta').select('id').eq('ci', ci).eq('estado', 'pendiente').maybeSingle()
  if (pendiente) return error('Esa persona ya se registró sola: aceptá su solicitud desde "Solicitudes" en lugar de crearle otro acceso.')

  const pin = generarPin()
  const r = await crearUsuario(admin, { ci, pin, nombre: alumno.nombre, rol: 'alumno' })
  if ('error' in r) return error(r.error)

  const { error: errVinculo } = await admin.from('alumnos').update({ profile_id: r.id, ci }).eq('id', alumno.id)
  if (errVinculo) {
    await admin.auth.admin.deleteUser(r.id)
    return error('No se pudo vincular el acceso con la ficha.')
  }
  return respuesta({ ok: true, pin })
}

async function resetearPin(admin: SupabaseClient, p: Record<string, unknown>) {
  const { data: alumno } = await admin
    .from('alumnos')
    .select('profile_id')
    .eq('id', String(p.alumno_id ?? ''))
    .maybeSingle()
  if (!alumno?.profile_id) return error('Este alumno todavía no tiene acceso.', 404)

  const pin = generarPin()
  const { error: errAuth } = await admin.auth.admin.updateUserById(alumno.profile_id, { password: pin })
  if (errAuth) return error('No se pudo resetear el PIN.')

  await admin.from('profiles').update({ debe_cambiar_clave: true }).eq('id', alumno.profile_id)
  return respuesta({ ok: true, pin })
}
