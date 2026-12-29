import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { mensajeError } from '../../lib/consultas'
import { notificar } from '../../lib/push'
import { esCarrera } from '../../lib/planCarrera'
import { copiarSemana, FALTA_BASE } from './CopiarAOtros'
import { kmPlanificados } from '../../lib/calculos'
import { diaSemana, hoyPY, lunesDe, rangoSemana, sumarDias } from '../../lib/fechas'
import { formatoKm } from '../../lib/formato'
import type { Alumno, Plan, SesionPlan } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { Icono } from '../../components/Iconos'
import { Boton, Cargando, Indicador, MensajeError, MensajeOk, Opciones, SelectorPeriodo, Tarjeta, Vacio } from '../../components/ui'
import { CiclosSemana } from '../../components/ciclo/CicloEntrenador'

type PlanResumen = Plan & { sesiones_planificadas: SesionPlan[] }
type Filtro = 'todos' | 'sin_plan' | 'borrador' | 'publicado'

const ETIQUETA = {
  publicado: { texto: 'Publicado', clase: 'bg-ok/12 text-ok' },
  borrador: { texto: 'Borrador', clase: 'bg-parcial/20 text-parcial-tinta' },
  sin_plan: { texto: 'Sin plan', clase: 'bg-mal/12 text-mal' },
} as const

// Columnas de la lista en tablet y computadora: alumno, sesiones, km, estado.
const COLUMNAS = 'md:grid-cols-[minmax(0,1fr)_6rem_6rem_7rem_1.25rem]'

// Vista para armar los planes de todos: el domingo se planifica la semana siguiente.
export default function Planes() {
  const hoy = hoyPY()
  const [params, setParams] = useSearchParams()
  const porDefecto = diaSemana(hoy) >= 4 ? sumarDias(lunesDe(hoy), 7) : lunesDe(hoy) // de viernes en adelante, la próxima
  const lunes = lunesDe(params.get('semana') || porDefecto)
  const [alumnos, setAlumnos] = useState<Pick<Alumno, 'id' | 'nombre' | 'nivel' | 'sexo' | 'comparte_ciclo'>[] | null>(null)
  const [planes, setPlanes] = useState<PlanResumen[]>([])
  const [filtro, setFiltro] = useState<Filtro>('todos')

  const [errorCarga, setErrorCarga] = useState('')
  const [ocupado, setOcupado] = useState('')
  const [ok, setOk] = useState('')
  const [error, setError] = useState('')
  const semanaVisible = useRef(lunes)
  semanaVisible.current = lunes
  const enCurso = useRef(false)

  // No borra lo que se ve mientras actualiza; una respuesta de otra semana se descarta.
  const cargar = useCallback(async () => {
    const [a, p] = await Promise.all([
      supabase.from('alumnos').select('id, nombre, nivel, sexo, comparte_ciclo').eq('activo', true).order('nombre'),
      supabase.from('planes_semanales').select('*, sesiones_planificadas(*)').eq('semana_inicio', lunes),
    ])
    if (semanaVisible.current !== lunes) return
    setErrorCarga(a.error || p.error ? 'No se pudieron cargar los planes. Revisá la conexión.' : '')
    setAlumnos((a.data ?? []) as Alumno[])
    setPlanes((p.data ?? []) as PlanResumen[])
  }, [lunes])

  useEffect(() => {
    setAlumnos(null)
    setOk('')
    setError('')
    cargar().catch(() => {
      setErrorCarga('No se pudieron cargar los planes. Revisá la conexión.')
      setAlumnos([])
    })
  }, [cargar])

  const filas = (alumnos ?? []).map((a) => {
    const plan = planes.find((p) => p.alumno_id === a.id)
    const estado: Exclude<Filtro, 'todos'> = !plan ? 'sin_plan' : plan.estado
    const km = plan?.sesiones_planificadas.reduce((t, s) => t + kmPlanificados(s).km, 0) ?? 0
    const sesiones = plan?.sesiones_planificadas.filter((s) => s.tipo !== 'descanso').length ?? 0
    return { a, plan, estado, km, sesiones }
  })
  const cuenta = (e: Filtro) => filas.filter((f) => f.estado === e).length
  const visibles = filtro === 'todos' ? filas : filas.filter((f) => f.estado === filtro)
  const listos = filas.filter((f) => f.estado === 'borrador' && (f.plan?.sesiones_planificadas.length ?? 0) > 0)
  const sinPlan = filas.filter((f) => f.estado === 'sin_plan')

  // Una acción a la vez; al terminar se actualizan las filas sin recargar la pantalla.
  async function accion(texto: string, hacer: () => Promise<void>) {
    if (enCurso.current) return
    enCurso.current = true
    setOk('')
    setError('')
    setOcupado(texto)
    try {
      await hacer()
    } catch (e) {
      setError(mensajeError(e, 'No se pudo completar.'))
    } finally {
      enCurso.current = false
      setOcupado('')
      cargar().catch(() => {})
    }
  }

  const publicarBorradores = () =>
    accion('Publicando…', async () => {
      const n = listos.length
      if (!confirm(`¿Publicar ${n} plan${n === 1 ? '' : 'es'} de la semana ${rangoSemana(lunes)}? Cada alumno recibe el aviso.`)) return
      // Solo los que siguen en borrador: así nadie recibe el aviso dos veces.
      const { data, error } = await supabase
        .from('planes_semanales')
        .update({ estado: 'publicado', publicado_at: new Date().toISOString() })
        .in('id', listos.map((f) => f.plan!.id))
        .eq('estado', 'borrador')
        .select('alumno_id')
      if (error) throw error
      const ids = [...new Set(((data ?? []) as { alumno_id: string }[]).map((p) => p.alumno_id))]
      if (ids.length) notificar({ tipo: 'plan_publicado', alumno_ids: ids, semana: lunes })
      setOk(ids.length ? `${ids.length} plan${ids.length === 1 ? ' publicado' : 'es publicados'}.` : 'No quedaba ningún borrador por publicar.')
    })

  const repetirSemana = () =>
    accion('Revisando la semana pasada…', async () => {
      const anteriorLunes = sumarDias(lunes, -7)
      const [antes, ahora] = await Promise.all([
        supabase.from('planes_semanales').select('*, sesiones_planificadas(*)').eq('semana_inicio', anteriorLunes),
        supabase.from('planes_semanales').select('alumno_id').eq('semana_inicio', lunes),
      ])
      if (antes.error) throw antes.error
      if (ahora.error) throw ahora.error
      const yaTienen = new Set((ahora.data as { alumno_id: string }[]).map((p) => p.alumno_id))
      const tareas = sinPlan.flatMap(({ a }) => {
        const p = (antes.data as PlanResumen[]).find((x) => x.alumno_id === a.id)
        if (!p || yaTienen.has(a.id)) return []
        const sesiones = p.sesiones_planificadas
          .filter((x) => !esCarrera(x))
          .map((x) => ({ ...x, fecha: sumarDias(x.fecha, 7), ...(x.competencia_id !== undefined ? { competencia_id: null } : {}) }))
        if (!sesiones.length) return []
        // La nota de una semana de carrera no sirve para la que sigue.
        const huboCarrera = p.sesiones_planificadas.some(esCarrera) || !!p.nota_semana?.startsWith('🏁')
        return [{ a, nota: huboCarrera ? '' : (p.nota_semana ?? ''), sesiones }]
      })
      if (!tareas.length) return setError('Ninguno de los que no tienen plan tiene entrenamientos la semana pasada.')
      const n = tareas.length
      const resto = sinPlan.length - n
      if (!confirm(`¿Repetir la semana pasada a ${n} alumno${n === 1 ? '' : 's'} como borrador?${resto ? ` ${resto} sin plan no tiene${resto === 1 ? '' : 'n'} para repetir.` : ''}`)) return

      let copiados = 0
      const omitidos: string[] = []
      const fallidos: string[] = []
      for (const t of tareas) {
        setOcupado(`Copiando a ${t.a.nombre}…`)
        const r = await copiarSemana(t.a.id, lunes, t.nota, t.sesiones, false)
        if (r.resultado === 'falta') return setError(FALTA_BASE)
        if (r.resultado === 'copiado') copiados++
        else if (r.resultado === 'omitido') omitidos.push(t.a.nombre)
        else fallidos.push(`${t.a.nombre} (${r.mensaje})`)
      }
      setOk(copiados ? `${copiados} plan${copiados === 1 ? '' : 'es'} en borrador para la semana ${rangoSemana(lunes)}. Revisalos y publicalos.` : '')
      const problemas = [omitidos.length ? `No se tocó a ${omitidos.join(', ')}: ya registraron sesiones.` : '', fallidos.length ? `Falló con ${fallidos.join(', ')}.` : ''].filter(Boolean)
      if (problemas.length) setError(problemas.join(' '))
    })

  return (
    <Pantalla ancho="ancho" titulo="Planes" subtitulo="Armá y publicá el plan de cada alumno">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="lg:w-96 lg:shrink-0">
          <SelectorPeriodo
            texto={rangoSemana(lunes)}
            detalle={lunes === lunesDe(hoy) ? 'Semana actual' : lunes > lunesDe(hoy) ? 'Próxima' : 'Anterior'}
            onAnterior={() => setParams({ semana: sumarDias(lunes, -7) }, { replace: true })}
            onSiguiente={() => setParams({ semana: sumarDias(lunes, 7) }, { replace: true })}
          />
        </div>
        {alumnos !== null && !errorCarga && (listos.length > 0 || sinPlan.length > 0) && (
          <div className="flex flex-wrap gap-2 lg:ml-auto">
            {listos.length > 0 && (
              <Boton className="flex-1 lg:flex-none" onClick={publicarBorradores} disabled={!!ocupado}>
                <Icono n="enviar" tam={18} className="mr-2 inline align-text-bottom" />
                {listos.length === 1 ? 'Publicar el borrador' : `Publicar los ${listos.length} borradores`}
              </Boton>
            )}
            {sinPlan.length > 0 && (
              <Boton variante="borde" className="flex-1 lg:flex-none" onClick={repetirSemana} disabled={!!ocupado}>
                <Icono n="repetir" tam={18} className="mr-2 inline align-text-bottom" />
                Repetir la semana pasada
              </Boton>
            )}
          </div>
        )}
      </div>
      {alumnos === null ? (
        <Cargando />
      ) : (
        <>
          <MensajeError>{errorCarga || error}</MensajeError>
          <MensajeOk>{ok}</MensajeOk>
          {ocupado && <p role="status" className="font-semibold text-azul">{ocupado}</p>}
          <div className="grid grid-cols-3 gap-2 md:gap-3">
            <Indicador valor={cuenta('publicado')} texto="publicados" tono="ok" />
            <Indicador valor={cuenta('borrador')} texto="en borrador" tono="azul" />
            <Indicador valor={cuenta('sin_plan')} texto="sin plan" tono="mal" />
          </div>
          <Opciones
            label="Mostrar"
            valor={filtro}
            onChange={setFiltro}
            opciones={[
              { valor: 'todos', texto: 'Todos' },
              { valor: 'sin_plan', texto: 'Sin plan' },
              { valor: 'borrador', texto: 'Borrador' },
              { valor: 'publicado', texto: 'Publicados' },
            ]}
          />
          {alumnos.length === 0 && <Vacio>Primero da de alta a tus alumnos en la pestaña Alumnos.</Vacio>}
          {alumnos.length > 0 && visibles.length === 0 && <Vacio>Ningún alumno está en este estado. Tocá "Todos" para verlos.</Vacio>}
          <div className={`flex flex-col gap-3 md:gap-4 ${alumnos.some((a) => a.sexo === 'F') ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start' : ''}`}>
            <div className="min-w-0 xl:order-2">
              <CiclosSemana lunes={lunes} alumnas={alumnos.filter((a) => a.sexo === 'F')} />
            </div>
            {visibles.length > 0 && (
              <Tarjeta className="min-w-0 overflow-hidden !p-0">
                <div className={`hidden gap-3 border-b border-borde px-5 py-2.5 text-sm text-texto-2 md:grid ${COLUMNAS}`} aria-hidden="true">
                  <span>Alumno</span>
                  <span className="text-right">Sesiones</span>
                  <span className="text-right">Km</span>
                  <span>Estado</span>
                </div>
                <ul className="divide-y divide-borde">
                  {visibles.map((f) => (
                    <li key={f.a.id}>
                      <Link
                        to={`/alumnos/${f.a.id}/plan?semana=${lunes}`}
                        className={`grid min-h-16 grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-3 px-4 py-2.5 hover:bg-suave focus-visible:-outline-offset-2 md:px-5 ${COLUMNAS}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{f.a.nombre}</span>
                          <span className={`text-sm text-texto-2 ${f.plan ? 'md:hidden' : ''}`}>
                            {f.plan ? `${f.sesiones} sesiones · ${formatoKm(f.km)} km` : 'Tocá para armar el plan'}
                          </span>
                        </span>
                        <span className="hidden text-right font-semibold md:block">
                          {f.plan ? f.sesiones : '–'}
                          <span className="sr-only"> sesiones</span>
                        </span>
                        <span className="hidden text-right font-semibold md:block">
                          {f.plan ? formatoKm(f.km) : '–'}
                          <span className="sr-only"> km</span>
                        </span>
                        <span className={`justify-self-start whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold ${ETIQUETA[f.estado].clase}`}>
                          {ETIQUETA[f.estado].texto}
                        </span>
                        <Icono n="derecha" tam={18} className="text-texto-2" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Tarjeta>
            )}
          </div>
        </>
      )}
    </Pantalla>
  )
}
