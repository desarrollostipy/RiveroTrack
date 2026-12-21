// Asistente del entrenador (sin costo): arma el informe de la semana con reglas fijas,
// sin inteligencia artificial ni servicios pagos. Todo se calcula en el celular.
import { supabase } from './supabase'
import { cargarSemanas } from './consultas'
import { cargarAlertas, type Alerta } from './alertas'
import { cargarEvalSemanas, numerosSemana, type Resumen } from './evaluacionSemana'
import { diaSemana, hoyPY, lunesDe, rangoSemana, sumarDias } from './fechas'
import { cargarCarrerasExtra } from './extras'
import { formatoDuracion, formatoKm } from './formato'
import type { Alumno, SemanaCompleta } from './tipos'

export type Item = {
  alumnoId: string
  nombre: string
  telefono: string | null
  icono: string
  texto: string
  /** Mensaje sugerido para mandarle por WhatsApp. */
  whatsapp: string
  enGrupo?: boolean // aparece en el ranking: se lo puede nombrar en el mensaje al grupo
}
export type Tarea = { icono: string; texto: string; a: string }

export type Informe = {
  lunes: string
  grupo: { km: number; kmAntes: number; sesiones: number; sesionesPlan: number; activos: number; conPlan: number }
  felicitar: Item[]
  mirar: Item[]
  ahora: Alerta[]
  tareas: Tarea[]
  mensajeGrupo: string
}

type AlumnoInf = Alumno & { en_ranking?: boolean }
const primerNombre = (n: string) => n.split(' ')[0]
const prom = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Ritmo de los rodajes (sin pista ni carreras, que son más rápidos por naturaleza). Null si hay menos de 2. */
function ritmoRodajes(sem: SemanaCompleta | undefined): number | null {
  const ses = (sem?.sesiones ?? []).filter(
    (s) => s.registro && ['rodaje', 'fondo', 'regenerativo'].includes(s.tipo) && s.registro.duracion_seg && Number(s.registro.distancia_km) > 0,
  )
  if (ses.length < 2) return null
  const km = ses.reduce((t, s) => t + Number(s.registro!.distancia_km), 0)
  return Math.round(ses.reduce((t, s) => t + s.registro!.duracion_seg!, 0) / km)
}

export async function armarInforme(lunes: string): Promise<Informe> {
  const hoy = hoyPY()
  const lunesHoy = lunesDe(hoy)
  const desde = sumarDias(lunes, -28)
  // Siempre hasta la semana que viene, para saber quién ya tiene plan.
  const proxima = sumarDias(lunesHoy, 7)
  const hasta = lunes > proxima ? lunes : proxima
  const [al, semanas, evals, comp, alertas, extras] = await Promise.all([
    supabase.from('alumnos').select('*').eq('activo', true).order('nombre'),
    cargarSemanas({ desde, hasta }),
    cargarEvalSemanas(lunes),
    supabase
      .from('competencias')
      .select('alumno_id, nombre, fecha, resultado_tiempo_seg, resultado_posicion')
      .gte('fecha', lunes)
      .lte('fecha', sumarDias(lunes, 6))
      .not('resultado_tiempo_seg', 'is', null),
    cargarAlertas(true).then((d) => d.alertas),
    cargarCarrerasExtra(desde, sumarDias(lunes, 6)),
  ])
  if (al.error) throw al.error
  const alumnos = (al.data ?? []) as AlumnoInf[]
  const corte = sumarDias(lunes, 7) <= hoy ? sumarDias(lunes, 7) : hoy
  const semDe = (id: string, l: string): SemanaCompleta | undefined => semanas.find((s) => s.alumno_id === id && s.semana_inicio === l)

  const felicitar: Item[] = []
  const mirar: Item[] = []
  let km = 0
  let kmAntes = 0
  let sesiones = 0
  let sesionesPlan = 0
  let conPlan = 0
  let sinEvaluar = 0
  let semanasSinEvaluar = 0

  for (const a of alumnos) {
    const n = primerNombre(a.nombre)
    const base = { alumnoId: a.id, nombre: a.nombre, telefono: a.telefono ?? null, enGrupo: a.en_ranking !== false }
    const extrasDe = (l: string) => extras.filter((e) => e.alumno_id === a.id && e.fecha >= l && e.fecha <= sumarDias(l, 6))
    const r = numerosSemana(semDe(a.id, lunes), corte, extrasDe(lunes))
    const antes: Resumen[] = [1, 2, 3, 4].map((i) => {
      const l = sumarDias(lunes, -7 * i)
      return numerosSemana(semDe(a.id, l), sumarDias(l, 7), extrasDe(l))
    })
    km += r.kmHecho
    kmAntes += antes[0].kmHecho
    sesiones += r.sesHechas
    sesionesPlan += r.sesPlan
    sinEvaluar += r.sinEvaluar
    if (r.sesPlan > 0) {
      conPlan++
      if (evals && !evals.some((e) => e.alumno_id === a.id)) semanasSinEvaluar++
    }

    // ---- Para felicitar ----
    const motivos: string[] = []
    if (r.sesPlan >= 2 && r.sesHechas >= r.sesPlan) motivos.push(`cumplió todas sus sesiones (${r.sesHechas}/${r.sesPlan})`)
    const maxAntes = Math.max(...antes.map((x) => x.kmHecho))
    if (r.kmHecho >= 10 && maxAntes > 0 && r.kmHecho > maxAntes * 1.05) motivos.push(`su semana con más km del último mes (${formatoKm(r.kmHecho)} km)`)
    const ritmo = ritmoRodajes(semDe(a.id, lunes))
    const ritmoAntes = prom([1, 2, 3, 4].map((i) => ritmoRodajes(semDe(a.id, sumarDias(lunes, -7 * i)))).filter((x): x is number => !!x))
    if (ritmo && ritmoAntes && ritmo <= ritmoAntes - 8) motivos.push(`rodajes ${Math.round(ritmoAntes - ritmo)} s/km más rápidos que su promedio`)
    for (const c of (comp.data ?? []).filter((x) => x.alumno_id === a.id))
      motivos.push(`corrió ${c.nombre} en ${formatoDuracion(c.resultado_tiempo_seg)}${c.resultado_posicion ? ` (${c.resultado_posicion})` : ''}`)
    if (motivos.length)
      felicitar.push({
        ...base,
        icono: motivos.some((m) => m.startsWith('corrió')) ? '🏁' : motivos.some((m) => m.startsWith('rodajes')) ? '⚡' : '🎉',
        texto: motivos.join(' · '),
        whatsapp: `¡Hola ${n}! 🙌 Vi tu semana: ${motivos.join(', ')}. ¡Excelente trabajo, seguí así! 💪`,
      })

    // ---- Para mirar ----
    if (r.sesPlan >= 2 && r.sesHechas === 0)
      mirar.push({ ...base, icono: '💤', texto: `No registró ninguna de sus ${r.sesPlan} sesiones`, whatsapp: `Hola ${n}, ¿cómo estás? Vi que esta semana no cargaste entrenamientos. ¿Todo bien? Avisame si necesitás que ajustemos el plan 🙂` })
    else if (r.sesPlan >= 3 && r.pct < 0.5)
      mirar.push({ ...base, icono: '📉', texto: `Hizo ${r.sesHechas} de ${r.sesPlan} sesiones`, whatsapp: `Hola ${n}, ¿cómo venís? Vi que esta semana hiciste ${r.sesHechas} de ${r.sesPlan} sesiones. ¿Te cuesta el horario o la carga? Lo vemos juntos 🙂` })
    if (ritmo && ritmoAntes && ritmo >= ritmoAntes + 15 && (r.sensacion ?? 3) <= 2)
      mirar.push({ ...base, icono: '😮‍💨', texto: `Rodajes más lentos que su promedio (+${Math.round(ritmo - ritmoAntes)} s/km) y con sensación baja: ¿cansancio?`, whatsapp: `Hola ${n}, ¿cómo te sentiste esta semana? Te vi un poco cansado/a en los ritmos. ¿Dormiste bien? Si hace falta aflojamos un poco 🙂` })
    const kmProm = prom(antes.map((x) => x.kmHecho).filter((x) => x > 0))
    if (kmProm && r.kmHecho > kmProm * 1.4 && r.kmHecho - kmProm >= 8)
      mirar.push({ ...base, icono: '🚦', texto: `Subió mucho los km: ${formatoKm(r.kmHecho)} contra ${formatoKm(kmProm)} de promedio`, whatsapp: `Hola ${n}! Vi que esta semana metiste bastantes más km que de costumbre 💪 Ojo con la recuperación: estirá, dormí bien y avisame cualquier molestia.` })
  }

  // ---- Tareas del entrenador ----
  const tareas: Tarea[] = []
  if (sinEvaluar) tareas.push({ icono: '📝', texto: `${sinEvaluar} ${sinEvaluar === 1 ? 'sesión' : 'sesiones'} de esa semana sin evaluar`, a: `/resumen-semanal?semana=${lunes}` })
  if (semanasSinEvaluar) tareas.push({ icono: '📋', texto: `${semanasSinEvaluar} ${semanasSinEvaluar === 1 ? 'semana' : 'semanas'} sin la evaluación semanal`, a: `/resumen-semanal?semana=${lunes}` })
  const sinPlan = (l: string) => alumnos.filter((a) => semDe(a.id, l)?.estado !== 'publicado').length
  if (lunes <= lunesHoy) {
    const s = sinPlan(lunesHoy)
    if (s) tareas.push({ icono: '🗓️', texto: `${s} ${s === 1 ? 'alumno' : 'alumnos'} sin plan publicado esta semana`, a: '/planes' })
    const dia = diaSemana(hoy)
    const s2 = sinPlan(sumarDias(lunesHoy, 7))
    if (dia >= 4 && s2) tareas.push({ icono: '⏭️', texto: `${s2} sin plan para la semana que viene`, a: '/planes' })
  }

  // ---- Mensaje para el grupo (solo nombra a los que aparecen en el ranking) ----
  const nombrables = felicitar.filter((f) => f.enGrupo)
  const carreras = nombrables.filter((f) => f.icono === '🏁')
  const lineas = [
    `🏃 *Resumen de la semana* (${rangoSemana(lunes)})`,
    `👟 Entre todos: ${formatoKm(km)} km y ${sesiones} sesiones${sesionesPlan ? ` (${Math.round((100 * sesiones) / sesionesPlan)}% de lo planificado)` : ''}.`,
  ]
  if (nombrables.length) lineas.push(`🎉 Felicitaciones a ${listaNombres(nombrables.map((f) => primerNombre(f.nombre)))}.`)
  for (const c of carreras) lineas.push(`🏁 ${primerNombre(c.nombre)} ${c.texto.slice(c.texto.indexOf('corrió'))}.`)
  lineas.push('¡A seguir así esta semana! 💪')

  return {
    lunes,
    grupo: { km, kmAntes, sesiones, sesionesPlan, activos: alumnos.length, conPlan },
    felicitar,
    mirar,
    // Lo urgente de salud y carga (las cuotas tienen su propia pantalla), sin repetidos.
    ahora: alertas.filter((x, i, xs) => x.nivel === 'rojo' && x.tab !== 'pagos' && xs.findIndex((y) => y.alumnoId === x.alumnoId && y.titulo === x.titulo) === i),
    tareas,
    mensajeGrupo: lineas.join('\n'),
  }
}

function listaNombres(ns: string[]) {
  if (ns.length <= 1) return ns.join('')
  return `${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1]}`
}
