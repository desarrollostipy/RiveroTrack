// Aplausos entre compañeros: muro del equipo con las sesiones de los últimos días.
// Solo aparecen los que eligieron "Aparecer" en el ranking (el entrenador ve a todos).
import { supabase } from './supabase'

export const EMOJIS_APLAUSO = ['👏', '🔥', '💪', '🚀', '❤️'] as const
export type EmojiAplauso = (typeof EMOJIS_APLAUSO)[number]

export const MENSAJES_RAPIDOS = ['¡Crack! 🙌', '¡Vamos que se puede!', '¡Qué ritmo!', '¡Bien ahí!', '¡Imparable!', '¡Esa constancia!']

export type Aplauso = { nombre: string; avatar_url: string | null; emoji: EmojiAplauso; mensaje: string | null; soy_yo: boolean; entrenador: boolean; created_at: string }
export type PublicacionMuro = {
  sesion_id: string
  alumno_id: string
  nombre: string
  avatar_url: string | null
  fecha: string
  tipo: string | null
  resumen: string | null
  km: number
  duracion_seg: number | null
  ritmo_seg: number | null
  es_mio: boolean
  aplausos: Aplauso[]
  created_at: string
}

/** null = todavía no se corrió el SQL de aplausos. */
export async function cargarMuro(dias = 7): Promise<PublicacionMuro[] | null> {
  const { data, error } = await supabase.rpc('muro_equipo', { p_dias: dias })
  if (error) {
    if (error.code === 'PGRST202' || error.message?.includes('muro_equipo')) return null
    throw error
  }
  return ((data ?? []) as PublicacionMuro[]).map((p) => ({ ...p, km: Number(p.km), aplausos: p.aplausos ?? [] }))
}

export async function aplaudir(sesionId: string, emoji: EmojiAplauso, mensaje: string) {
  const { error } = await supabase.rpc('aplaudir', { p_sesion_id: sesionId, p_emoji: emoji, p_mensaje: mensaje.trim() || null })
  return error
}

export async function quitarAplauso(sesionId: string) {
  const { error } = await supabase.rpc('quitar_aplauso', { p_sesion_id: sesionId })
  return error
}

/** Lo destacado de una sesión, para que el muro no sea solo números. */
export function destacado(p: Pick<PublicacionMuro, 'tipo' | 'km'>): string | null {
  if (p.tipo && /compet|carrera/i.test(p.tipo)) return '🏁 Competencia'
  if (p.km >= 21) return '🦾 Fondo de +21 km'
  if (p.km >= 15) return '🔥 Fondo largo'
  if (p.tipo === 'pista' || p.tipo === 'series') return '⚡ Pista'
  return null
}

// ---------- Aplausos recibidos que todavía no vio ----------
const CLAVE_VISTO = 'rivero-aplausos-visto-hasta'

/** Aplausos que recibió desde la última vez que abrió el muro. */
export function aplausosNuevos(muro: PublicacionMuro[]): Aplauso[] {
  let visto = 0
  try {
    visto = Date.parse(localStorage.getItem(CLAVE_VISTO) ?? '') || 0
  } catch {
    /* sin almacenamiento */
  }
  return muro.filter((p) => p.es_mio).flatMap((p) => p.aplausos.filter((a) => Date.parse(a.created_at) > visto))
}
export function marcarAplausosVistos() {
  try {
    localStorage.setItem(CLAVE_VISTO, new Date().toISOString())
  } catch {
    /* sin almacenamiento */
  }
}
