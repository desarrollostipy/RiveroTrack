import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { cargarSemanas } from '../../lib/consultas'
import { diaSemana, hoyPY, lunesDe, rangoSemana, sumarDias } from '../../lib/fechas'
import { cargarCarrerasExtra, type ActividadExtra } from '../../lib/extras'
import { formatoKm, formatoRitmo } from '../../lib/formato'
import { cargarEvalSemanas, RESULTADO_SEMANA, numerosSemana, SENSACION, type EvalSemana, type Resumen } from '../../lib/evaluacionSemana'
import type { Alumno, SemanaCompleta } from '../../lib/tipos'
import type { Perfil } from '../../lib/sesion'
import { Pantalla } from '../../components/Pantalla'
import { CuadritosSemana, MarcaEstado } from '../../components/Semana'
import { Icono } from '../../components/Iconos'
import { FormEvalSemana } from '../../components/EvalSemana'
import { Avatar, Cargando, Indicador, MensajeError, Pestanas, SelectorPeriodo } from '../../components/ui'

type Fila = { a: Alumno; sem: SemanaCompleta | undefined; r: Resumen; ev: EvalSemana | null }

const CLASE_CHIP = { cumplio: 'bg-ok/12 text-ok', parcial: 'bg-parcial/20 text-parcial-tinta', no_cumplio: 'bg-mal/12 text-mal' } as const
const COLOR_MARCA = { cumplio: 'text-ok', parcial: 'text-parcial-tinta', no_cumplio: 'text-mal' } as const

/** Resumen de la semana de cada alumno y su evaluación semanal (cumplió / parcial / no cumplió). */
export default function ResumenSemanal() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const hoy = hoyPY()
  // Por defecto, la semana pasada si hoy es lunes o martes (la que se evalúa); si no, la actual.
  const porDefecto = diaSemana(hoy) <= 1 ? sumarDias(lunesDe(hoy), -7) : lunesDe(hoy)
  const lunes = lunesDe(params.get('semana') || porDefecto)
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null)
  const [semanas, setSemanas] = useState<SemanaCompleta[]>([])
  const [evals, setEvals] = useState<EvalSemana[] | null>([])
  const [perfiles, setPerfiles] = useState<Record<string, Perfil>>({})
  const [extras, setExtras] = useState<ActividadExtra[]>([])
  const [filtro, setFiltro] = useState<'pendientes' | 'todos'>('pendientes')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [error, setError] = useState('')

  const recargarEvals = useCallback(() => cargarEvalSemanas(lunes).then(setEvals), [lunes])

  useEffect(() => {
    let vigente = true
    setAlumnos(null)
    ;(async () => {
      try {
        const [a, s, e, pr, ex] = await Promise.all([
          supabase.from('alumnos').select('*').eq('activo', true).order('nombre'),
          cargarSemanas({ desde: lunes, hasta: lunes }),
          cargarEvalSemanas(lunes),
          supabase.from('profiles').select('*').eq('rol', 'alumno'),
          cargarCarrerasExtra(lunes, sumarDias(lunes, 6)),
        ])
        if (a.error) throw a.error
        if (!vigente) return
        setExtras(ex)
        setSemanas(s)
        setEvals(e)
        setPerfiles(Object.fromEntries(((pr.data ?? []) as Perfil[]).map((p) => [p.id, p])))
        setAlumnos(a.data as Alumno[])
      } catch {
        setError('No se pudo cargar el resumen.')
      }
    })()
    return () => {
      vigente = false
    }
  }, [lunes])

  const filas: Fila[] = useMemo(
    () =>
      (alumnos ?? []).map((a) => {
        const sem = semanas.find((s) => s.alumno_id === a.id)
        return { a, sem, r: numerosSemana(sem, hoy, extras.filter((x) => x.alumno_id === a.id)), ev: evals?.find((x) => x.alumno_id === a.id) ?? null }
      }),
    [alumnos, semanas, evals, extras, hoy],
  )

  const conPlan = filas.filter((f) => f.r.sesPlan > 0)
  const evaluadas = conPlan.filter((f) => f.ev).length
  const visibles = (filtro === 'pendientes' ? conPlan.filter((f) => !f.ev) : filas).sort(
    (x, y) => Number(y.r.sesPlan > 0) - Number(x.r.sesPlan > 0) || x.a.nombre.localeCompare(y.a.nombre),
  )
  const totalKm = conPlan.reduce((t, f) => t + f.r.kmHecho, 0)
  const totalPlan = conPlan.reduce((t, f) => t + f.r.kmPlan, 0)
  const sesH = conPlan.reduce((t, f) => t + f.r.sesHechas, 0)
  const sesP = conPlan.reduce((t, f) => t + f.r.sesPlan, 0)

  return (
    <Pantalla ancho="ancho" titulo="Resumen semanal" subtitulo="Cómo le fue a cada alumno y su evaluación de la semana" volver="/tablero">
      <div className="lg:max-w-96">
        <SelectorPeriodo
          texto={rangoSemana(lunes)}
          detalle={lunes === lunesDe(hoy) ? <span className="text-sm text-texto-2">Semana en curso</span> : undefined}
          onAnterior={() => navigate(`/resumen-semanal?semana=${sumarDias(lunes, -7)}`, { replace: true })}
          onSiguiente={() => navigate(`/resumen-semanal?semana=${sumarDias(lunes, 7)}`, { replace: true })}
        />
      </div>
      <MensajeError>{error}</MensajeError>
      {!alumnos && !error && <Cargando />}
      {alumnos && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
            <Indicador valor={`${evaluadas}/${conPlan.length}`} texto="semanas evaluadas" tono="azul" />
            <Indicador valor={`${sesH}/${sesP}`} texto="sesiones hechas" tono="ok" />
            <Indicador valor={`${formatoKm(totalKm)}`} texto={`km del grupo (de ${formatoKm(totalPlan)})`} tono="ok" />
            <Indicador valor={conPlan.reduce((t, f) => t + f.r.sinEvaluar, 0)} texto="sesiones sin evaluar" tono="mal" />
          </div>

          {evals === null && (
            <p className="rounded-2xl border border-dashed border-borde p-3 text-sm text-texto-2">
              Para guardar la evaluación de la semana falta activar la función en Supabase (SQL de evaluación semanal). El resumen ya se puede ver.
            </p>
          )}

          <div className="md:max-w-md">
          <Pestanas
            valor={filtro}
            onChange={setFiltro}
            opciones={[
              { valor: 'pendientes', texto: `Sin evaluar (${conPlan.length - evaluadas})` },
              { valor: 'todos', texto: `Todos (${filas.length})` },
            ]}
          />
          </div>

          {visibles.length === 0 && (
            <p className="flex items-center justify-center gap-2 rounded-2xl bg-ok/10 p-4 text-center font-semibold text-ok">
              <Icono n="ok" /> Todas las semanas con plan ya están evaluadas.</p>
          )}

          <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibles.map((f) => (
              <TarjetaAlumno
                key={f.a.id}
                f={f}
                lunes={lunes}
                hoy={hoy}
                avatar={f.a.profile_id ? perfiles[f.a.profile_id]?.avatar_url : null}
                abierto={abierto === f.a.id}
                onAbrir={() => setAbierto(abierto === f.a.id ? null : f.a.id)}
                puedeEvaluar={evals !== null}
                onGuardado={async () => {
                  await recargarEvals()
                  // Pasa al siguiente sin evaluar.
                  const sig = visibles.find((x) => x.a.id !== f.a.id && !x.ev && x.r.sesPlan > 0)
                  setAbierto(filtro === 'pendientes' ? (sig?.a.id ?? null) : f.a.id)
                }}
              />
            ))}
          </ul>
        </>
      )}
    </Pantalla>
  )
}

function TarjetaAlumno({
  f,
  lunes,
  hoy,
  avatar,
  abierto,
  onAbrir,
  puedeEvaluar,
  onGuardado,
}: {
  f: Fila
  lunes: string
  hoy: string
  avatar: string | null | undefined
  abierto: boolean
  onAbrir: () => void
  puedeEvaluar: boolean
  onGuardado: () => void
}) {
  const { a, r, ev, sem } = f
  const chip = ev ? RESULTADO_SEMANA[ev.resultado] : null
  return (
    <li className={`min-w-0 rounded-3xl border bg-superficie ${abierto ? 'border-azul ring-2 ring-azul/20' : 'border-borde'}`}>
      <button type="button" onClick={onAbrir} aria-expanded={abierto} className="flex w-full flex-col gap-2 rounded-3xl p-4 text-left">
        <span className="flex items-center gap-2">
          <Avatar url={avatar} nombre={a.nombre} tam={36} />
          <span className="min-w-0 flex-1 truncate font-semibold">{a.nombre}</span>
          {chip ? (
            <span className={`shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold ${CLASE_CHIP[ev!.resultado]}`}>{chip.texto}</span>
          ) : r.sesPlan ? (
            <span className="shrink-0 rounded-md bg-suave px-2 py-0.5 text-sm font-semibold text-azul">Sin evaluar</span>
          ) : (
            <span className="shrink-0 rounded-md bg-suave px-2 py-0.5 text-sm font-semibold text-texto-2">{r.hayPlan ? 'Sin sesiones' : 'Sin plan'}</span>
          )}
          <Icono n="abajo" tam={20} className={`text-azul ${abierto ? 'rotate-180' : ''}`} />
        </span>
        {r.sesPlan > 0 && (
          <>
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
              <span>
                <b className="font-mono">{r.sesHechas}/{r.sesPlan}</b> sesiones
              </span>
              <span>
                <b className="font-mono">{formatoKm(r.kmHecho)}</b>/{formatoKm(r.kmPlan)} km
              </span>
              {(r.evals.cumplio > 0 || r.evals.parcial > 0 || r.evals.no_cumplio > 0) && (
                <span className="flex items-center gap-2" title="Evaluaciones de cada sesión">
                  {(['cumplio', 'parcial', 'no_cumplio'] as const).map((v) => (
                    <span key={v} className={`flex items-center gap-1 font-semibold ${COLOR_MARCA[v]}`}>
                      <MarcaEstado estado={v} />
                      <span className="sr-only">{RESULTADO_SEMANA[v].texto}:</span>
                      {r.evals[v]}
                    </span>
                  ))}
                </span>
              )}
              {r.sinEvaluar > 0 && <span className="font-semibold text-azul">{r.sinEvaluar} sin evaluar</span>}
            </span>
            <span className="corte-avance block h-2 bg-borde">
              <span className="corte-avance block h-full bg-hecho" style={{ width: `${Math.min(100, r.kmPlan ? (100 * r.kmHecho) / r.kmPlan : 0)}%` }} />
            </span>
          </>
        )}
      </button>
      {abierto && (
        <div className="flex flex-col gap-3 border-t border-borde p-3">
          {sem && <CuadritosSemana sesiones={sem.sesiones} lunes={lunes} hoy={hoy} hayPlan />}
          {r.sesPlan > 0 && (
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <Dato titulo="Ritmo promedio" valor={r.ritmo ? `${formatoRitmo(r.ritmo)} /km` : '—'} />
              <Dato titulo="Pulso promedio" valor={r.fc ? `${r.fc} ppm` : '—'} />
              <Dato titulo="Sensación" valor={r.sensacion ? SENSACION[r.sensacion] : '—'} />
              <Dato titulo="Días sin registrar" valor={String(r.faltaron)} alerta={r.faltaron > 0} />
            </dl>
          )}
          {sem?.sesiones
            .filter((s) => s.tipo !== 'descanso')
            .sort((x, y) => x.fecha.localeCompare(y.fecha) || x.turno - y.turno)
            .map((s) => (
              <p key={s.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className={`flex w-4 shrink-0 justify-center ${s.evaluacion ? COLOR_MARCA[s.evaluacion.resultado] : s.registro ? 'text-azul' : s.fecha < hoy ? 'text-mal' : 'text-texto-2'}`}>
                    {s.evaluacion ? <MarcaEstado estado={s.evaluacion.resultado} /> : <Icono n={s.registro ? 'evaluar' : s.fecha < hoy ? 'cerrar' : 'reloj'} tam={16} />}
                    <span className="sr-only">
                      {s.evaluacion ? RESULTADO_SEMANA[s.evaluacion.resultado].texto : s.registro ? 'Por evaluar' : s.fecha < hoy ? 'Sin registro' : 'Próximo'}
                    </span>
                  </span>
                  <span className="truncate">
                  {new Date(`${s.fecha}T12:00:00`).toLocaleDateString('es-PY', { weekday: 'short' })} · {s.resumen || s.tipo}
                  </span>
                </span>
                {s.registro && !s.evaluacion && (
                  <Link to={`/evaluar/${s.id}`} className="shrink-0 font-semibold text-azul">
                    Evaluar
                  </Link>
                )}
              </p>
            ))}
          <div className="flex flex-wrap gap-x-4 text-sm font-semibold">
            <Link to={`/alumnos/${a.id}`} className="flex min-h-11 items-center text-azul">
              Ver ficha
            </Link>
            <Link to={`/alumnos/${a.id}/plan?semana=${lunes}`} className="flex min-h-11 items-center text-azul">
              Ver plan de la semana
            </Link>
          </div>
          {r.sesPlan > 0 &&
            (puedeEvaluar ? (
              <FormEvalSemana key={ev?.id ?? 'nueva'} alumnoId={a.id} nombre={a.nombre} lunes={lunes} ev={ev} sugerido={r.sugerido} onGuardado={onGuardado} />
            ) : null)}
        </div>
      )}
    </li>
  )
}

function Dato({ titulo, valor, alerta = false }: { titulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl bg-fondo px-3 py-2">
      <dt className="text-xs text-texto-2">{titulo}</dt>
      <dd className={`font-mono font-semibold ${alerta ? 'text-mal' : ''}`}>{valor}</dd>
    </div>
  )
}
