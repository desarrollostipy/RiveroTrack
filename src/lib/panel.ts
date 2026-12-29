// Datos del grupo para el Inicio y la lista de Alumnos del entrenador (una sola carga, las mismas reglas).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { cargarAlertas, type Alerta } from './alertas'
import { alertasAlumno, estadoDeuda, kmSemana } from './calculos'
import { cargarSemanas } from './consultas'
import { cargarCarrerasExtra, type ActividadExtra } from './extras'
import { hoyPY, lunesDe, sumarDias } from './fechas'
import type { Perfil } from './sesion'
import type { Alumno, Cuota, SemanaCompleta } from './tipos'

export type ProximaCarrera = { id: string; nombre: string; fecha: string }

export function usePanel() {
  const hoy = hoyPY()
  const lunes = lunesDe(hoy)
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null)
  const [perfiles, setPerfiles] = useState<Record<string, Perfil>>({})
  const [semanas, setSemanas] = useState<SemanaCompleta[]>([])
  const [cuotas, setCuotas] = useState<Cuota[]>([])
  const [extras, setExtras] = useState<ActividadExtra[]>([])
  const [error, setError] = useState('')
  const [solicitudes, setSolicitudes] = useState(0)
  const [carrerasPendientes, setCarrerasPendientes] = useState(0)
  const [comprobantes, setComprobantes] = useState(0)
  const [borradores, setBorradores] = useState<{ semana: string; cantidad: number } | null>(null)
  const [proxima, setProxima] = useState<ProximaCarrera | null>(null)
  const [alertasSalud, setAlertasSalud] = useState<Alerta[]>([])

  useEffect(() => {
    cargarAlertas()
      .then(({ alertas }) => setAlertasSalud(alertas))
      .catch(() => {})
  }, [])

  const cargar = useCallback(async () => {
    try {
      const [a, s, c, sol, comp, pr, pagos, bor, prox, ex] = await Promise.all([
        supabase.from('alumnos').select('*').eq('activo', true).order('nombre'),
        cargarSemanas({ desde: sumarDias(lunes, -14), hasta: lunes }),
        supabase.from('cuotas').select('*').eq('estado', 'pendiente').lt('vencimiento', hoy),
        supabase.from('solicitudes_alta').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabase.from('competencias').select('id', { count: 'exact', head: true }).eq('estado', 'propuesta').gte('fecha', hoy),
        supabase.from('profiles').select('*').eq('rol', 'alumno'),
        supabase.from('comprobantes_pago').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabase.from('planes_semanales').select('id, alumno_id, semana_inicio, sesiones_planificadas(id)').eq('estado', 'borrador').gte('semana_inicio', lunes).order('semana_inicio'),
        supabase.from('competencias').select('id, nombre, fecha').eq('estado', 'aprobada').gte('fecha', hoy).order('fecha').limit(1).maybeSingle(),
        cargarCarrerasExtra(lunes, sumarDias(lunes, 6)),
      ])
      if (a.error) throw a.error
      const activos = a.data as Alumno[]
      setAlumnos(activos)
      setSemanas(s)
      setCuotas((c.data ?? []) as Cuota[])
      setSolicitudes(sol.count ?? 0)
      setCarrerasPendientes(comp.count ?? 0)
      setComprobantes(pagos.count ?? 0)
      setPerfiles(Object.fromEntries(((pr.data ?? []) as Perfil[]).map((p) => [p.id, p])))
      setProxima((prox.data as ProximaCarrera | null) ?? null)
      setExtras(ex)
      // Borradores con sesiones, de la semana más cercana que tenga alguno.
      const listos = ((bor.data ?? []) as { alumno_id: string; semana_inicio: string; sesiones_planificadas: unknown[] }[]).filter(
        (p) => p.sesiones_planificadas?.length && activos.some((x) => x.id === p.alumno_id),
      )
      setBorradores(listos.length ? { semana: listos[0].semana_inicio, cantidad: listos.filter((p) => p.semana_inicio === listos[0].semana_inicio).length } : null)
      setError('')
    } catch {
      setError('No se pudieron cargar los datos del grupo. Revisá la conexión.')
    }
  }, [lunes, hoy])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Realtime: cuando un alumno registra una sesión, se actualiza sola.
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined
    const canal = supabase
      .channel('panel-alumnos')
      // Se espera un momento: guardar una sesión dispara varios cambios seguidos.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sesiones_registradas' }, () => {
        clearTimeout(espera)
        espera = setTimeout(() => cargar(), 1500)
      })
      .subscribe()
    return () => {
      clearTimeout(espera)
      supabase.removeChannel(canal)
    }
  }, [cargar])

  const filas = useMemo(
    () =>
      (alumnos ?? []).map((a) => {
        const propias = semanas.filter((s) => s.alumno_id === a.id)
        const actual = propias.find((s) => s.semana_inicio === lunes)
        const sesiones = actual?.sesiones ?? []
        const activas = sesiones.filter((s) => s.tipo !== 'descanso')
        const pendientes = propias.flatMap((p) => p.sesiones).filter((s) => s.registro && !s.evaluacion)
        const alertas = alertasAlumno(propias, hoy)
        if (!actual) alertas.unshift('Sin plan para esta semana')
        else if (actual.estado === 'borrador') alertas.unshift('Plan de esta semana en borrador (no lo ve)')
        // Mismas alertas que la pantalla Alertas (salud y carga), sin repetir 'sin registrar' ni cuotas.
        for (const x of alertasSalud) if (x.alumnoId === a.id && x.icono !== '⏳' && x.icono !== '💳') alertas.push(`${x.icono} ${x.titulo}`)
        const deuda = estadoDeuda(cuotas.filter((c) => c.alumno_id === a.id), hoy)
        const deHoy = activas.filter((s) => s.fecha === hoy)
        const estadoHoy: 'entreno' | 'falta' | 'descanso' | 'sin_plan' = !actual
          ? 'sin_plan'
          : !deHoy.length
            ? 'descanso'
            : deHoy.every((s) => s.registro)
              ? 'entreno'
              : 'falta'
        return {
          a,
          foto: a.profile_id ? perfiles[a.profile_id]?.avatar_url : null,
          perfil: a.profile_id ? perfiles[a.profile_id] : undefined,
          actual,
          sesiones,
          hechas: activas.filter((s) => s.registro).length,
          plan: activas.length,
          porEvaluar: pendientes.length,
          pendientes,
          alertas,
          deuda,
          estadoHoy,
        }
      }),
    [alumnos, perfiles, semanas, cuotas, alertasSalud, lunes, hoy],
  )

  // Tanda para evaluar en serie: de la más vieja a la más nueva.
  const tanda = useMemo(
    () =>
      filas
        .flatMap((f) => f.pendientes)
        .sort((x, y) => x.fecha.localeCompare(y.fecha))
        .map((s) => s.id),
    [filas],
  )

  // Km del grupo por día, con la misma regla que el resto de la app.
  const porDia = useMemo(() => {
    const sesiones = filas.flatMap((f) => f.sesiones)
    const activos = new Set(filas.map((f) => f.a.id))
    return Array.from({ length: 7 }, (_, i) => {
      const fecha = sumarDias(lunes, i)
      const { kmPlan, kmHecho } = kmSemana(
        sesiones.filter((s) => s.fecha === fecha),
        extras.filter((e) => e.fecha === fecha && activos.has(e.alumno_id)),
      )
      return { fecha, kmPlan, kmHecho }
    })
  }, [filas, extras, lunes])

  return { hoy, lunes, alumnos, filas, tanda, porDia, error, solicitudes, carrerasPendientes, comprobantes, borradores, proxima, cargar }
}

export type FilaPanel = ReturnType<typeof usePanel>['filas'][number]
export const rutaTanda = (tanda: string[]) => `/evaluar/${tanda[0]}?n=${tanda.length}&cola=${tanda.slice(1).join(',')}`
