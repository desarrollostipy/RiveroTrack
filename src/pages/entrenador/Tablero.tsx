import { Icono } from '../../components/Iconos'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { cargarSemanas } from '../../lib/consultas'
import { alertasAlumno, estadoDeuda, kmSemana } from '../../lib/calculos'
import { cargarCiclosCompartidos, faseCompartida, type CicloCompartido } from '../../lib/ciclo'
import { cargarCarrerasExtra, type ActividadExtra } from '../../lib/extras'
import { cargarCargas, estadoCarga, recomendarDescarga, type Carga } from '../../lib/descargas'
import { fechaLarga, hoyPY, lunesDe, rangoSemana, sumarDias } from '../../lib/fechas'
import { formatoFecha, formatoKm } from '../../lib/formato'
import { FormUmbral } from '../../components/salud/Descargas'
import { cargarAlertas, type Alerta } from '../../lib/alertas'
import type { Alumno, Cuota, SemanaCompleta } from '../../lib/tipos'
import type { Perfil } from '../../lib/sesion'
import { Pantalla } from '../../components/Pantalla'
import { ChipFase } from '../../components/ciclo/CicloEntrenador'
import { Avatar, Campo, Cargando, Indicador, MensajeError, Pestanas, Tarjeta, Titulo } from '../../components/ui'

type EstadoHoy = 'hecho' | 'pendiente' | 'descanso' | 'sin_plan'
const ESTADO: Record<EstadoHoy, { texto: string; chip: string }> = {
  hecho: { texto: 'Entrenó hoy', chip: 'bg-ok/12 text-ok' },
  pendiente: { texto: 'Falta cargar', chip: 'bg-parcial/20 text-parcial-tinta' },
  descanso: { texto: 'Descanso', chip: 'bg-suave text-texto-2' },
  sin_plan: { texto: 'Sin plan', chip: 'bg-mal/12 text-mal' },
}
const ETIQUETA = 'inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold'
const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Todo el grupo en una pantalla: quién entrenó hoy, quién falta, alertas, ciclo, cuota y la carga de la semana. */
export default function Tablero() {
  const hoy = hoyPY()
  const lunes = lunesDe(hoy)
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null)
  const [semanas, setSemanas] = useState<SemanaCompleta[]>([])
  const [cuotas, setCuotas] = useState<Cuota[]>([])
  const [extras, setExtras] = useState<ActividadExtra[]>([])
  const [alertasSalud, setAlertasSalud] = useState<Alerta[]>([])
  useEffect(() => {
    cargarAlertas()
      .then(({ alertas }) => setAlertasSalud(alertas))
      .catch(() => {})
  }, [])
  const [perfiles, setPerfiles] = useState<Record<string, Perfil>>({})
  const [ciclos, setCiclos] = useState<Map<string, CicloCompartido>>(new Map())
  const [error, setError] = useState('')
  const [vista, setVista] = useState<'hoy' | 'carga' | 'descargas'>('hoy')
  // Solo filtra lo que se ve: los totales y "cambiar el límite para todos" siguen usando a todo el grupo.
  const [buscar, setBuscar] = useState('')
  const coincide: Coincide = (a) => sinAcentos(a.nombre).includes(sinAcentos(buscar.trim()))
  // Carga acumulada desde la última descarga (null si todavía no se corrió el SQL).
  const [cargas, setCargas] = useState<Carga[] | null>(null)
  const recargarCargas = () => cargarCargas().then(setCargas)

  useEffect(() => {
    recargarCargas()
  }, [])

  useEffect(() => {
    ;(async () => {
      try {
        const [a, s, c, pr, ex] = await Promise.all([
          supabase.from('alumnos').select('*').eq('activo', true).order('nombre'),
          cargarSemanas({ desde: sumarDias(lunes, -14), hasta: lunes }),
          supabase.from('cuotas').select('*').eq('estado', 'pendiente').lt('vencimiento', hoy),
          supabase.from('profiles').select('*').eq('rol', 'alumno'),
          cargarCarrerasExtra(lunes, sumarDias(lunes, 6)),
        ])
        setExtras(ex)
        if (a.error) throw a.error
        const lista = a.data as Alumno[]
        setAlumnos(lista)
        setSemanas(s)
        setCuotas((c.data ?? []) as Cuota[])
        setPerfiles(Object.fromEntries(((pr.data ?? []) as Perfil[]).map((p) => [p.id, p])))
        const comparten = lista.filter((x) => x.sexo === 'F' && x.comparte_ciclo).map((x) => x.id)
        cargarCiclosCompartidos(comparten)
          .then(setCiclos)
          .catch(() => {})
      } catch {
        setError('No se pudo cargar el tablero.')
      }
    })()
  }, [lunes, hoy])

  const filas = useMemo(
    () =>
      (alumnos ?? []).map((a) => {
        const propias = semanas.filter((s) => s.alumno_id === a.id)
        const sem = propias.find((s) => s.semana_inicio === lunes)
        const ses = sem?.sesiones ?? []
        const activas = ses.filter((s) => s.tipo !== 'descanso')
        const deHoy = activas.filter((s) => s.fecha === hoy)
        const estado: EstadoHoy = !sem ? 'sin_plan' : !deHoy.length ? 'descanso' : deHoy.every((s) => s.registro) ? 'hecho' : 'pendiente'
        const porEvaluar = ses.filter((s) => s.registro && !s.evaluacion).length
        const alertas = alertasAlumno(propias, hoy)
        // Mismas alertas que Alumnos y Alertas (salud y carga); cuotas tienen su propio chip.
        for (const x of alertasSalud) if (x.alumnoId === a.id && x.icono !== '⏳' && x.icono !== '💳') alertas.push(`${x.icono} ${x.titulo}`)
        const deuda = estadoDeuda(cuotas.filter((c) => c.alumno_id === a.id), hoy)
        const { kmPlan, kmHecho, kmPlanHasta: kmHastaHoy } = kmSemana(ses, extras.filter((e) => e.alumno_id === a.id), hoy)
        // Lo que debería llevar hasta hoy, para comparar justo a mitad de semana.
        const c = ciclos.get(a.id)
        const fase = c ? faseCompartida(c.registros, c.info, hoy) : null
        const carga = cargas?.find((x) => x.alumno_id === a.id) ?? null
        return { a, estado, porEvaluar, alertas, deuda, kmPlan, kmHecho, kmHastaHoy, fase, carga }
      }),
    [alumnos, semanas, cuotas, ciclos, cargas, extras, alertasSalud, hoy],
  )

  const cuenta = (e: EstadoHoy) => filas.filter((f) => f.estado === e).length
  const conSesionHoy = cuenta('hecho') + cuenta('pendiente')
  // Primero los que faltan, después los que entrenaron, al final descanso.
  const ordenEstado: Record<EstadoHoy, number> = { sin_plan: 0, pendiente: 1, hecho: 2, descanso: 3 }
  const ordenadas = [...filas].sort((x, y) => ordenEstado[x.estado] - ordenEstado[y.estado] || x.a.nombre.localeCompare(y.a.nombre))
  const fecha = fechaLarga(hoy)

  return (
    <Pantalla ancho="ancho" titulo="Tablero del grupo" subtitulo={fecha.charAt(0).toUpperCase() + fecha.slice(1)} volver="/inicio">
      <MensajeError>{error}</MensajeError>
      {!alumnos && !error && <Cargando />}
      {alumnos && (
        <>
          <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4">
            <Indicador valor={`${cuenta('hecho')}/${conSesionHoy}`} texto="entrenaron hoy" tono="ok" />
            <Indicador valor={filas.reduce((t, f) => t + f.porEvaluar, 0)} texto="sesiones sin evaluar" tono="azul" />
            <Indicador valor={filas.filter((f) => f.alertas.length || f.estado === 'sin_plan').length} texto="con alertas" tono="mal" />
            <Indicador valor={filas.filter((f) => f.deuda.vencidas.length).length} texto="con cuota vencida" tono="mal" />
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="w-full md:max-w-md">
              <Pestanas
                valor={vista}
                onChange={setVista}
                opciones={[
                  { valor: 'hoy', texto: 'Hoy' },
                  { valor: 'carga', texto: 'Semana' },
                  ...(cargas ? [{ valor: 'descargas' as const, texto: 'Descargas' }] : []),
                ]}
              />
            </div>
            <Campo id="buscar-tablero" className="md:w-72" label="Buscar alumno" type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </div>

          {vista === 'hoy' && (
            <Tarjeta className="!py-1">
              {ordenadas.length === 0 && <p className="py-4 text-texto-2">Todavía no hay alumnos. Dalos de alta desde Alumnos.</p>}
              {ordenadas.length > 0 && !ordenadas.some((f) => coincide(f.a)) && <p className="py-4 text-texto-2">Ningún alumno coincide con lo que buscás.</p>}
              <ul className="divide-y divide-borde">
                {ordenadas
                  .filter((f) => coincide(f.a))
                  .map((f) => {
                    const e = ESTADO[f.estado]
                    return (
                      <li key={f.a.id}>
                        <Link
                          to={`/alumnos/${f.a.id}`}
                          className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 hover:bg-suave/60 md:grid-cols-[minmax(0,1.4fr)_8rem_minmax(0,1.6fr)_minmax(0,1fr)]"
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <Avatar url={f.a.profile_id ? perfiles[f.a.profile_id]?.avatar_url : null} nombre={f.a.nombre} tam={40} />
                            <span className="min-w-0 truncate font-semibold">{f.a.nombre}</span>
                          </span>
                          <span className={`${ETIQUETA} justify-self-end md:justify-self-start ${e.chip}`}>{e.texto}</span>
                          <span className="col-span-2 flex flex-wrap gap-1.5 empty:hidden md:col-span-1 md:empty:flex">
                            {f.porEvaluar > 0 && <span className={`${ETIQUETA} bg-suave text-azul`}>{f.porEvaluar} por evaluar</span>}
                            {f.alertas.length > 0 && (
                              <span className={`${ETIQUETA} bg-mal/12 text-mal`} title={f.alertas.join(' · ')}>
                                <Icono n="alerta" tam={14} /> {f.alertas.length} {f.alertas.length === 1 ? 'alerta' : 'alertas'}
                              </span>
                            )}
                            {f.deuda.vencidas.length > 0 && <span className={`${ETIQUETA} bg-mal/12 text-mal`}>Cuota vencida</span>}
                            {f.fase && <ChipFase e={f.fase} corto />}
                            {f.carga && estadoCarga(f.carga).nivel === 'toca' && (
                              <span className={`${ETIQUETA} bg-parcial/20 text-parcial-tinta`} title={`${formatoKm(f.carga.km)} km desde la última descarga`}>
                                Descarga: {Math.round(f.carga.km)} km
                              </span>
                            )}
                          </span>
                          <span className="col-span-2 empty:hidden md:col-span-1 md:empty:block">
                            {f.kmPlan > 0 && (
                              <span className="flex items-center gap-2.5 whitespace-nowrap text-sm">
                                <span className="corte-avance block h-2.5 min-w-0 flex-1 bg-plan" aria-hidden="true">
                                  <span className="block h-full bg-hecho" style={{ width: `${Math.min(100, (100 * f.kmHecho) / f.kmPlan)}%` }} />
                                </span>
                                {formatoKm(f.kmHecho)} de {formatoKm(f.kmPlan)} km
                              </span>
                            )}
                          </span>
                        </Link>
                      </li>
                    )
                  })}
              </ul>
            </Tarjeta>
          )}

          {vista === 'carga' && <CargaSemana filas={filas} lunes={lunes} coincide={coincide} />}
          {vista === 'descargas' && <Descargas filas={filas} onCambio={recargarCargas} coincide={coincide} />}
        </>
      )}
    </Pantalla>
  )
}

type Coincide = (a: Alumno) => boolean

/** Carga acumulada de cada alumno desde su última descarga: a quién recomendarle fisio. */
function Descargas({ filas, onCambio, coincide }: { filas: { a: Alumno; carga: Carga | null }[]; onCambio: () => void; coincide: Coincide }) {
  const [enviando, setEnviando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [umbralTodos, setUmbralTodos] = useState(false)
  const con = filas.filter((f): f is { a: Alumno; carga: Carga } => !!f.carga)
  // Primero los que tienen registro (de más cargado a menos), al final los que todavía no registraron ninguna.
  const peso = (c: Carga) => (estadoCarga(c).nivel === 'sin_dato' ? -1 : estadoCarga(c).pct)
  const ordenadas = [...con].sort((x, y) => peso(y.carga) - peso(x.carga))
  const tocan = con.filter((f) => estadoCarga(f.carga).nivel === 'toca').length
  const sinDato = con.filter((f) => estadoCarga(f.carga).nivel === 'sin_dato').length

  async function recomendar(f: { a: Alumno; carga: Carga }) {
    setAviso('')
    setEnviando(f.a.id)
    const err = await recomendarDescarga(f.a.id, f.a.nombre, f.carga)
    setEnviando(null)
    setAviso(err ? 'No se pudo enviar. Revisá tu conexión.' : `Recomendación enviada a ${f.a.nombre.split(' ')[0]} por el chat.`)
    if (!err) onCambio()
  }

  return (
    <Tarjeta>
      <Titulo>Carga acumulada</Titulo>
      <p className="-mt-1 mb-3 text-sm text-texto-2">
        Km desde la última descarga muscular de cada uno. {tocan > 0 ? <b className="text-mal">{tocan} ya pasaron su límite.</b> : 'Nadie pasó su límite.'}
        {sinDato > 0 && ` ${sinDato} todavía no registraron ninguna descarga (en gris, con sus km de las últimas 4 semanas): pediles que carguen la última en Mi salud → Carga.`}
      </p>
      {aviso && <p className="mb-2 text-sm font-semibold text-ok">{aviso}</p>}
      <ul className="grid grid-cols-1 gap-4 md:gap-x-8 lg:grid-cols-2">
        {ordenadas.filter((f) => coincide(f.a)).map((f) => {
          const e = estadoCarga(f.carga)
          return (
            <li key={f.a.id} className="flex items-center gap-2">
              <Link to={`/alumnos/${f.a.id}?tab=salud`} className="min-w-0 flex-1">
                <span className="mb-0.5 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-semibold">{f.a.nombre.split(' ').slice(0, 2).join(' ')}</span>
                  <span className="shrink-0 font-mono text-xs">
                    {formatoKm(f.carga.km)}/{f.carga.umbral_km} km{' '}
                    <span className="rounded-md px-1.5 font-sans font-semibold text-tinta" style={{ background: `color-mix(in oklab, ${e.color} 15%, transparent)` }}>
                      {e.texto}
                    </span>
                  </span>
                </span>
                <span className="block h-2.5 overflow-hidden rounded-full bg-borde">
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(100, 100 * e.pct)}%`, background: e.nivel === 'sin_dato' ? 'var(--color-texto-2)' : e.color, opacity: e.nivel === 'sin_dato' ? 0.35 : 1 }} />
                </span>
                <span className="mt-0.5 block text-xs text-texto-2">
                  {f.carga.ultima_descarga ? `Última: ${formatoFecha(f.carga.ultima_descarga)}` : 'Sin descargas registradas (últimas 4 semanas)'}
                  {f.carga.recomendada_el && ` · recomendada el ${formatoFecha(f.carga.recomendada_el)}`}
                </span>
              </Link>
              {(e.nivel === 'cerca' || e.nivel === 'toca') && !f.carga.recomendada_el && (
                <button
                  type="button"
                  onClick={() => recomendar(f)}
                  disabled={enviando === f.a.id}
                  className="boton-accion min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold"
                  aria-label={`Recomendar descarga a ${f.a.nombre}`}
                >
                  {enviando === f.a.id ? '…' : 'Recomendar'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs text-texto-2">
        Verde: bien · amarillo: pasó el 75 % del límite · rojo: toca descarga. Tocá un nombre para ver su historial o cambiarle el límite.
      </p>
      <button type="button" className="mt-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-azul" onClick={() => setUmbralTodos(true)}>
        <Icono n="ajustes" tam={18} /> Cambiar el límite para todos
      </button>
      <FormUmbral
        abierta={umbralTodos}
        alumnoIds={con.map((f) => f.a.id)}
        actual={150}
        onCerrar={() => setUmbralTodos(false)}
        onGuardado={() => {
          setUmbralTodos(false)
          onCambio()
        }}
      />
    </Tarjeta>
  )
}

/** Km de cada alumno en la semana contra lo planificado: quién se pasó y quién quedó corto. */
function CargaSemana({ filas, lunes, coincide }: { filas: { a: Alumno; kmPlan: number; kmHecho: number; kmHastaHoy: number }[]; lunes: string; coincide: Coincide }) {
  const con = filas.filter((f) => f.kmPlan > 0)
  const max = Math.max(1, ...con.map((f) => Math.max(f.kmPlan, f.kmHecho)))
  const estado = (f: (typeof con)[number]) => {
    const ref = f.kmHastaHoy || f.kmPlan
    const pct = ref ? f.kmHecho / ref : 0
    if (pct > 1.15) return { t: 'Se pasó', c: 'var(--color-mal)', chip: 'bg-mal/12 text-mal' }
    return pct >= 0.8 ? { t: 'Bien', c: 'var(--color-ok)', chip: 'bg-ok/12 text-ok' } : { t: 'Corto', c: 'var(--color-parcial)', chip: 'bg-parcial/20 text-parcial-tinta' }
  }
  const ordenadas = [...con].sort((x, y) => y.kmHecho / (y.kmHastaHoy || y.kmPlan) - x.kmHecho / (x.kmHastaHoy || x.kmPlan))
  const total = con.reduce((t, f) => t + f.kmHecho, 0)
  const totalPlan = con.reduce((t, f) => t + f.kmPlan, 0)
  return (
    <Tarjeta>
      <Titulo>Carga de la semana</Titulo>
      <p className="-mt-1 mb-3 text-sm text-texto-2">
        Semana {rangoSemana(lunes)} · el grupo lleva <b className="font-mono text-tinta">{formatoKm(total)}</b> de {formatoKm(totalPlan)} km. Se compara con lo planificado hasta hoy.
      </p>
      {con.length === 0 && <p className="text-sm text-texto-2">Todavía no hay planes con km esta semana.</p>}
      <ul className="grid grid-cols-1 gap-3 md:gap-x-8 lg:grid-cols-2">
        {ordenadas.filter((f) => coincide(f.a)).map((f) => {
          const e = estado(f)
          return (
            <li key={f.a.id}>
              <Link to={`/alumnos/${f.a.id}`} className="block">
                <span className="mb-0.5 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-semibold">{f.a.nombre.split(' ').slice(0, 2).join(' ')}</span>
                  <span className="shrink-0 font-mono text-xs">
                    {formatoKm(f.kmHecho)}/{formatoKm(f.kmPlan)} km{' '}
                    <span className={`rounded-md px-1.5 font-sans font-semibold ${e.chip}`}>
                      {e.t}
                    </span>
                  </span>
                </span>
                <span className="relative block h-3 overflow-hidden rounded-full bg-borde">
                  {/* Lo planificado (franja suave) y lo hecho encima. */}
                  <span className="absolute inset-y-0 left-0 rounded-full bg-texto-2/25" style={{ width: `${(100 * f.kmPlan) / max}%` }} />
                  <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700" style={{ width: `${(100 * f.kmHecho) / max}%`, background: e.c }} />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs text-texto-2">Franja gris: lo planificado de la semana. Color: lo que lleva hecho (verde bien, amarillo corto, rojo se pasó).</p>
      <Link to="/resumen-semanal" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-borde px-3 text-center font-semibold hover:border-azul hover:text-azul md:mx-auto md:w-fit md:px-6">
        <Icono n="semana" tam={20} /> Resumen y evaluación de la semana por alumno
      </Link>
    </Tarjeta>
  )
}
