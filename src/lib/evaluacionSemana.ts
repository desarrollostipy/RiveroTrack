// Resumen y evaluación de la semana de cada alumno: km, sesiones, cómo salieron
// las evaluaciones de cada día, ritmo, pulso y sensación, más la nota de la semana.
import { supabase } from './supabase'
import { kmPlanificados } from './calculos'
import { kmCorridos } from './extras'
import { notificar } from './push'
import type { Resultado, SemanaCompleta } from './tipos'

export type EvalSemana = {
  id: string
  alumno_id: string
  semana_inicio: string
  resultado: Resultado
  comentario: string | null
  leida_at: string | null
  updated_at: string
}

export const RESULTADO_SEMANA: Record<Resultado, { texto: string; emoji: string; clase: string; color: string }> = {
  cumplio: { texto: 'Cumplió', emoji: '🟢', clase: 'bg-ok text-white', color: 'var(--color-ok)' },
  parcial: { texto: 'Parcial', emoji: '🟡', clase: 'bg-parcial text-[#0B1B3A]', color: 'var(--color-parcial)' },
  no_cumplio: { texto: 'No cumplió', emoji: '🔴', clase: 'bg-mal text-white', color: 'var(--color-mal)' },
}

export const SENSACION = ['', '😣', '😕', '🙂', '😄', '🤩']

export type Resumen = ReturnType<typeof numerosSemana>

/** Números de la semana de un alumno (hasta `hoy` cuenta lo que ya debería haber hecho). */
export function numerosSemana(sem: SemanaCompleta | undefined, hoy: string) {
  const activas = (sem?.sesiones ?? []).filter((s) => s.tipo !== 'descanso')
  const pasadas = activas.filter((s) => s.fecha <= hoy)
  const hechas = activas.filter((s) => s.registro)
  const kmPlan = activas.reduce((t, s) => t + Number(kmPlanificados(s).km), 0)
  const kmHecho = hechas.reduce((t, s) => t + kmCorridos(s.registro!), 0)
  const evals = { cumplio: 0, parcial: 0, no_cumplio: 0 }
  activas.forEach((s) => s.evaluacion && evals[s.evaluacion.resultado]++)
  const sinEvaluar = hechas.filter((s) => !s.evaluacion).length
  const faltaron = pasadas.filter((s) => !s.registro && s.fecha < hoy).length
  const conRitmo = hechas.filter((s) => s.registro!.duracion_seg && Number(s.registro!.distancia_km) > 0)
  const distRitmo = conRitmo.reduce((t, s) => t + Number(s.registro!.distancia_km), 0)
  const ritmo = distRitmo ? Math.round(conRitmo.reduce((t, s) => t + s.registro!.duracion_seg!, 0) / distRitmo) : null
  const fcs = hechas.map((s) => s.registro!.fc_prom).filter((x): x is number => !!x)
  const sens = hechas.map((s) => s.registro!.sensacion).filter((x): x is number => !!x)
  const sensacion = sens.length ? Math.round(sens.reduce((a, b) => a + b, 0) / sens.length) : null
  const pct = activas.length ? hechas.length / activas.length : 0
  // Sugerencia para la evaluación: cuántas hizo y cómo le fue en las evaluadas.
  const malas = evals.no_cumplio + evals.parcial * 0.5
  const sugerido: Resultado | null = !activas.length
    ? null
    : pct >= 0.85 && malas <= 1
      ? 'cumplio'
      : pct >= 0.5
        ? 'parcial'
        : 'no_cumplio'
  return {
    hayPlan: !!sem,
    publicado: sem?.estado === 'publicado',
    sesPlan: activas.length,
    sesHechas: hechas.length,
    faltaron,
    kmPlan,
    kmHecho,
    evals,
    sinEvaluar,
    ritmo,
    fc: fcs.length ? Math.round(fcs.reduce((a, b) => a + b, 0) / fcs.length) : null,
    sensacion,
    pct,
    sugerido,
  }
}

/** Evaluaciones de una semana (de todos, o de un alumno). Null si todavía no se corrió el SQL. */
export async function cargarEvalSemanas(lunes: string, alumnoId?: string): Promise<EvalSemana[] | null> {
  let q = supabase.from('evaluaciones_semana').select('*').eq('semana_inicio', lunes)
  if (alumnoId) q = q.eq('alumno_id', alumnoId)
  const { data, error } = await q
  if (error) return null
  return (data ?? []) as EvalSemana[]
}

export async function guardarEvalSemana(alumnoId: string, lunes: string, resultado: Resultado, comentario: string, nombre: string) {
  const { error } = await supabase
    .from('evaluaciones_semana')
    .upsert({ alumno_id: alumnoId, semana_inicio: lunes, resultado, comentario: comentario.trim() || null, leida_at: null }, { onConflict: 'alumno_id,semana_inicio' })
  if (error) return error
  notificar({ tipo: 'masivo', alumno_ids: [alumnoId], texto: `📋 ${nombre.split(' ')[0]}, tu entrenador evaluó tu semana: ${RESULTADO_SEMANA[resultado].texto}. Miralo en Mi semana.` })
  return null
}

export async function borrarEvalSemana(id: string) {
  const { error } = await supabase.from('evaluaciones_semana').delete().eq('id', id)
  return error
}
