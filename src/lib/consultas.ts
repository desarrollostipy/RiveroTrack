import { supabase } from './supabase'
import type { Alumno, SemanaCompleta, SesionCompleta, TipoSesion } from './tipos'

// Supabase devuelve las relaciones 1 a 1 como objeto o como lista según la versión.
const uno = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

const ordenSesion = (a: SesionCompleta, b: SesionCompleta) => a.fecha.localeCompare(b.fecha) || a.turno - b.turno

/**
 * Planes con sus sesiones, lo registrado y las evaluaciones.
 * Para el alumno, RLS deja pasar solo los planes publicados.
 */
// Última respuesta de cada consulta, para mostrar algo al instante
// mientras se actualiza de fondo.
const memoria = new Map<string, SemanaCompleta[]>()
export const semanasEnMemoria = (o: { alumnoId?: string; desde: string; hasta: string }) =>
  memoria.get(`${o.alumnoId ?? '*'}|${o.desde}|${o.hasta}`)

export async function cargarSemanas(opciones: {
  alumnoId?: string
  desde: string // lunes
  hasta: string // lunes
}): Promise<SemanaCompleta[]> {
  const clave = `${opciones.alumnoId ?? '*'}|${opciones.desde}|${opciones.hasta}`
  const r = await consultarSemanas(opciones)
  memoria.set(clave, r)
  return r
}

let sinFuncionRapida = false

const COLUMNAS_REGISTRO_LIVIANO = [
  'id', 'alumno_id', 'sesion_planificada_id', 'fecha', 'origen', 'garmin_url', 'distancia_km', 'duracion_seg', 'ritmo_prom_seg',
  'fc_prom', 'fc_max', 'calzado_id', 'calentamiento_km', 'calentamiento_min', 'afloje_km', 'afloje_min', 'recuperacion_km',
  'pista_bloques', 'fartlek', 'reps_hechas', 'rep_prom_seg', 'calorias', 'sensacion', 'comentario_alumno', 'created_at',
].join(', ')
let sinColumnasLivianas = false

async function consultarSemanas(opciones: { alumnoId?: string; desde: string; hasta: string }): Promise<SemanaCompleta[]> {
  // De un alumno: una sola consulta en la base (más rápida).
  if (opciones.alumnoId && !sinFuncionRapida) {
    const { data, error } = await supabase.rpc('semanas_completas', {
      p_alumno_id: opciones.alumnoId,
      p_desde: opciones.desde,
      p_hasta: opciones.hasta,
    })
    if (!error) {
      return ((data ?? []) as SemanaCompleta[]).map((p) => ({ ...p, sesiones: p.sesiones ?? [] }))
    }
    // Si todavía no se corrió el SQL de la función, se usa la consulta de siempre.
    if (error.code === 'PGRST202' || error.message?.includes('semanas_completas')) sinFuncionRapida = true
    else throw error
  }

  // De todo el grupo: sin los datos crudos del reloj ni los splits (pesan mucho y
  // las pantallas del grupo no los usan). La sesión de un alumno se abre completa.
  const pedir = (registro: string) => {
    let q = supabase
      .from('planes_semanales')
      .select(`*, sesiones_planificadas(*, sesiones_registradas(${registro}), evaluaciones(*))`)
      .gte('semana_inicio', opciones.desde)
      .lte('semana_inicio', opciones.hasta)
      .order('semana_inicio')
    if (opciones.alumnoId) q = q.eq('alumno_id', opciones.alumnoId)
    return q
  }
  let { data, error } = await pedir(opciones.alumnoId || sinColumnasLivianas ? '*' : COLUMNAS_REGISTRO_LIVIANO)
  // Si a la base le falta alguna columna (un SQL viejo sin correr), se pide todo como antes.
  if (error && !opciones.alumnoId && !sinColumnasLivianas && (error.code === '42703' || error.code === 'PGRST204' || /column/i.test(error.message ?? ''))) {
    sinColumnasLivianas = true
    ;({ data, error } = await pedir('*'))
  }
  if (error) throw error

  return (data ?? []).map(({ sesiones_planificadas, ...plan }: any) => ({
    ...plan,
    sesiones: (sesiones_planificadas ?? [])
      .map(({ sesiones_registradas, evaluaciones, ...s }: any) => ({
        ...s,
        registro: uno(sesiones_registradas),
        evaluacion: uno(evaluaciones),
      }))
      .sort(ordenSesion),
  }))
}

// Colores nuevos por tipo, para reconocer el día de un vistazo:
// pista naranja, fondo azul, rodaje (regenerativo) verde, competencia dorado.
// Solo reemplazan los colores de fábrica: si el entrenador eligió otro color, se respeta.
const COLORES_NUEVOS: Record<string, { de: string; a: string }> = {
  pista: { de: '#1446B8', a: '#F26B1D' },
  series: { de: '#0B1B3A', a: '#E2366B' },
  fondo: { de: '#0F6E78', a: '#2F6BFF' },
  rodaje: { de: '#56617A', a: '#1FA463' },
  especifico: { de: '#6B4E8C', a: '#8B5CF6' },
}
const COLORES_EXTRA: Record<string, string> = { competencia: '#D99A0B', regenerativo: '#1FA463', carrera: '#D99A0B' }

export function colorTipo(t: TipoSesion): string {
  const n = COLORES_NUEVOS[t.codigo]
  if (n && t.color.toUpperCase() === n.de) return n.a
  return COLORES_EXTRA[t.codigo] && /^#76819A$/i.test(t.color) ? COLORES_EXTRA[t.codigo] : t.color
}

/** Los únicos tipos que se ofrecen al planificar (los demás siguen viéndose en sesiones viejas). */
export const TIPOS_ELEGIBLES = ['pista', 'rodaje', 'especifico', 'competencia', 'descanso']
/** Día de carrera: queda vinculado a una competencia del alumno. */
export const esCompeticion = (codigo: string) => /compet|carrera/i.test(codigo)

let tiposCache: TipoSesion[] | null = null
export async function cargarTipos(): Promise<TipoSesion[]> {
  if (tiposCache) return tiposCache
  const { data, error } = await supabase.from('tipos_sesion').select('*').order('orden')
  // Si falló la conexión no se guarda la lista vacía: la próxima pantalla lo vuelve a intentar.
  if (error || !data) return []
  tiposCache = ((data ?? []) as TipoSesion[]).map((t) => ({ ...t, color: colorTipo(t) }))
  return tiposCache
}

export async function cargarAlumno(id: string): Promise<Alumno | null> {
  const { data } = await supabase.from('alumnos').select('*').eq('id', id).maybeSingle()
  return data as Alumno | null
}

// Mensaje entendible para errores de Supabase.
export function mensajeError(e: unknown, porDefecto = 'No se pudo guardar. Intentá de nuevo.'): string {
  const m = (e as { message?: string; code?: string })?.message ?? ''
  const code = (e as { code?: string })?.code
  if (code === '23505' && m.includes('alumnos_ci')) return 'Ya hay otro alumno con esa CI.'
  if (code === '23505' && m.includes('solicitudes_alta_ci')) return 'Ya hay una solicitud pendiente con esa CI.'
  if (code === '23505') return 'Ya existe un registro igual.'
  if (code === '23503') return 'No se puede borrar: tiene datos asociados (por ejemplo, sesiones registradas o pagos).'
  if (code === '42501') return 'No tenés permiso para hacer esto.'
  if (m.includes('Failed to fetch')) return 'Sin conexión. Revisá internet e intentá de nuevo.'
  if (m && !m.includes('violates') && m.length < 160) return m
  return porDefecto
}

/** Para cambios rápidos (borrar, marcar…): si falló, avisa en vez de no hacer nada. */
export function avisarSiFalla(r: { error: unknown }) {
  if (r.error) alert('No se pudo guardar el cambio. Revisá tu conexión y probá de nuevo.')
  return r
}
