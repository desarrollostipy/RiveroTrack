// Fartlek: cambios de ritmo por tiempo. Ej: 60′ alternando 3′ @4:30 y 1′ @5:30.
// El plan guarda lo que pide el entrenador; el registro, lo que hizo el alumno
// (con su ritmo promedio en los tramos rápidos y en los suaves).
import { formatoKm, formatoRitmo } from './formato'

export type Fartlek = {
  total_min: number
  rapido_seg: number
  rapido_ritmo: number | null // seg/km
  suave_seg: number
  suave_ritmo: number | null
}

/** Lee el jsonb guardado (null si no hay o está mal). */
export function leerFartlek(x: unknown): Fartlek | null {
  if (!x || typeof x !== 'object') return null
  const f = x as Partial<Fartlek>
  const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null)
  if (!n(f.total_min) || !n(f.rapido_seg) || !n(f.suave_seg)) return null
  return { total_min: f.total_min!, rapido_seg: f.rapido_seg!, rapido_ritmo: n(f.rapido_ritmo), suave_seg: f.suave_seg!, suave_ritmo: n(f.suave_ritmo) }
}

/** 180 → 3′ · 90 → 1′30″ · 45 → 45″ */
export function textoTramo(seg: number) {
  const m = Math.floor(seg / 60)
  const s = Math.round(seg % 60)
  return m && s ? `${m}′${s}″` : m ? `${m}′` : `${s}″`
}

/** Cuántos ciclos (rápido + suave) entran en el total, y los segundos que sobran. */
export function ciclosFartlek(f: Fartlek) {
  const ciclo = f.rapido_seg + f.suave_seg
  const total = f.total_min * 60
  return { ciclos: Math.floor(total / ciclo), resto: total % ciclo }
}

/** Segundos de rápido y de suave en todo el fartlek (el resto arranca por el rápido). */
function segundosPorTramo(f: Fartlek) {
  const { ciclos, resto } = ciclosFartlek(f)
  const rap = ciclos * f.rapido_seg + Math.min(resto, f.rapido_seg)
  return { rap, sua: f.total_min * 60 - rap }
}

/** Km estimados con los ritmos de cada tramo (null si falta alguno). */
export function kmFartlek(f: Fartlek) {
  if (!f.rapido_ritmo || !f.suave_ritmo) return null
  const { rap, sua } = segundosPorTramo(f)
  return Math.round((rap / f.rapido_ritmo + sua / f.suave_ritmo) * 100) / 100
}

/** "Fartlek 60′: 15 × (3′ @4:30 + 1′ @5:30)" */
export function textoFartlek(f: Fartlek) {
  const { ciclos, resto } = ciclosFartlek(f)
  const tramo = (seg: number, r: number | null) => `${textoTramo(seg)}${r ? ` @${formatoRitmo(r)}` : ''}`
  return `Fartlek ${f.total_min}′: ${ciclos} × (${tramo(f.rapido_seg, f.rapido_ritmo)} + ${tramo(f.suave_seg, f.suave_ritmo)})${resto ? ` + ${textoTramo(resto)}` : ''}`
}

/** Lo que hizo el alumno, corto: "rápidos 4:32 · suaves 5:28 · ≈12,4 km" */
export function textoFartlekReal(f: Fartlek) {
  const km = kmFartlek(f)
  return [f.rapido_ritmo ? `rápidos ${formatoRitmo(f.rapido_ritmo)}` : null, f.suave_ritmo ? `suaves ${formatoRitmo(f.suave_ritmo)}` : null, km ? `≈${formatoKm(km)} km` : null]
    .filter(Boolean)
    .join(' · ')
}

/** Lo que hizo el alumno en cada repetición: tramo de carrera y su recuperación (tiempo y ritmo). */
export type CicloFk = { c_seg: number; c_ritmo: number | null; r_seg: number; r_ritmo: number | null }

export function leerCiclos(x: unknown): CicloFk[] {
  const cs = (x as { ciclos?: unknown } | null)?.ciclos
  if (!Array.isArray(cs)) return []
  const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null)
  return cs
    .map((c) => c as Partial<CicloFk>)
    .filter((c) => n(c.c_seg))
    .map((c) => ({ c_seg: c.c_seg!, c_ritmo: n(c.c_ritmo), r_seg: n(c.r_seg) ?? 0, r_ritmo: n(c.r_ritmo) }))
}

/** Totales de las repeticiones: tiempo, km y ritmo promedio en carrera y en recuperación. */
export function resumenCiclos(cs: CicloFk[]) {
  let segC = 0, segR = 0, kmC = 0, kmR = 0, segCconRitmo = 0, segRconRitmo = 0
  for (const c of cs) {
    segC += c.c_seg
    segR += c.r_seg
    if (c.c_ritmo) (kmC += c.c_seg / c.c_ritmo), (segCconRitmo += c.c_seg)
    if (c.r_ritmo && c.r_seg) (kmR += c.r_seg / c.r_ritmo), (segRconRitmo += c.r_seg)
  }
  return {
    segC,
    segR,
    segTotal: segC + segR,
    kmC: Math.round(kmC * 100) / 100,
    kmR: Math.round(kmR * 100) / 100,
    km: Math.round((kmC + kmR) * 100) / 100,
    ritmoC: kmC ? Math.round(segCconRitmo / kmC) : null,
    ritmoR: kmR ? Math.round(segRconRitmo / kmR) : null,
  }
}

/** Compara un ritmo real con el objetivo (±5 s/km es "en el objetivo"). */
export function compararTramo(real: number | null, objetivo: number | null) {
  if (!real || !objetivo) return null
  const d = real - objetivo
  return Math.abs(d) <= 5 ? 'en_rango' : d < 0 ? 'rapido' : 'lento'
}
