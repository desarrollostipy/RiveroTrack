import { useState } from 'react'
import { Link } from 'react-router'
import { Icono } from '../../components/Iconos'
import { Pantalla } from '../../components/Pantalla'
import { Avatar, AvisoReintentar, Tarjeta, Titulo, Vacio } from '../../components/ui'
import { diasEntre, fechaLarga } from '../../lib/fechas'
import { formatoKm } from '../../lib/formato'
import { rutaTanda, usePanel, type FilaPanel } from '../../lib/panel'
import { useSesion } from '../../lib/sesion'
import { saludoSegunHora } from '../../lib/saludo'

type Panel = ReturnType<typeof usePanel>

/** Inicio del entrenador: cómo va la semana del grupo y qué hay para resolver. */
export default function Inicio() {
  const { perfil } = useSesion()
  const p = usePanel()
  const fecha = fechaLarga(p.hoy)
  const cargando = p.alumnos === null
  return (
    <Pantalla
      ancho="ancho"
      titulo={`${saludoSegunHora(new Date().getHours()).texto}, ${nombreCorto(perfil?.nombre)}`}
      subtitulo={fecha.charAt(0).toUpperCase() + fecha.slice(1)}
      derecha={
        <Link to="/perfil" aria-label="Mi perfil" className="rounded-full">
          <Avatar url={perfil?.avatar_url} nombre={perfil?.nombre ?? 'Yo'} tam={44} />
        </Link>
      }
    >
      {p.error && <AvisoReintentar onReintentar={p.cargar}>{p.error}</AvisoReintentar>}
      {cargando ? (
        !p.error && <Esqueleto />
      ) : (
        <>
          <div className="grid gap-3 md:gap-4 lg:grid-cols-[1.75fr_1fr]">
            {/* En el celular, primero lo que hay que hacer. */}
            <SemanaGrupo p={p} />
            <ParaResolver p={p} />
          </div>
          <Tira p={p} />
          <TablaAlumnos filas={p.filas} />
        </>
      )}
    </Pantalla>
  )
}

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

function SemanaGrupo({ p }: { p: Panel }) {
  const plan = p.porDia.reduce((t, d) => t + d.kmPlan, 0)
  const hecho = p.porDia.reduce((t, d) => t + d.kmHecho, 0)
  // Hasta ayer: lo de hoy todavía se puede correr.
  const faltan = p.porDia.filter((d) => d.fecha < p.hoy).reduce((t, d) => t + d.kmPlan - d.kmHecho, 0)
  const max = Math.max(1, ...p.porDia.map((d) => Math.max(d.kmPlan, d.kmHecho)))
  const barra = 'corte-barra absolute bottom-0 left-1/2 w-[min(3.25rem,78%)] -translate-x-1/2'
  return (
    <Tarjeta className="flex flex-col">
      <Titulo
        accion={
          <Link to="/resumen-semanal" className="flex min-h-11 items-center font-semibold text-azul">
            Ver resumen
          </Link>
        }
      >
        La semana del grupo
      </Titulo>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className="font-titulo text-[2.5rem] font-bold leading-none md:text-5xl">
          {formatoKm(Math.round(hecho))} <span className="font-sans text-base font-medium tracking-normal text-texto-2 [font-stretch:100%]">de {formatoKm(Math.round(plan))} km</span>
        </p>
        {plan > 0 && (
          <span className={`rounded-md px-2.5 py-0.5 text-sm font-semibold ${faltan >= 1 ? 'bg-parcial/20 text-parcial-tinta' : 'bg-ok/12 text-ok'}`}>
            {faltan >= 1 ? `${formatoKm(Math.round(faltan))} km menos que lo planificado hasta ayer` : 'Al día con lo planificado'}
          </span>
        )}
      </div>
      <ul className="mt-5 grid min-h-44 flex-1 grid-cols-7 gap-1 md:min-h-52 md:gap-2.5">
        {p.porDia.map((d, i) => {
          const esHoy = d.fecha === p.hoy
          const futuro = d.fecha > p.hoy
          const km = Math.round(futuro ? d.kmPlan : d.kmHecho)
          return (
            <li key={d.fecha} className="grid grid-rows-[1fr_auto] gap-2 text-center">
              <span className="relative border-b-2 border-borde" aria-hidden="true">
                {d.kmPlan > 0 && <span className={`${barra} bg-plan`} style={{ height: `${(d.kmPlan / max) * 100}%` }} />}
                {d.kmHecho > 0 && (
                  <span className="absolute inset-0">
                    <span className={`${barra} bg-hecho`} style={{ height: `${(d.kmHecho / max) * 100}%` }} />
                  </span>
                )}
              </span>
              <span className={`rounded-lg py-1 ${esHoy ? 'bg-azul text-sobre-azul' : ''}`}>
                <span aria-hidden="true">
                  <span className="block font-bold leading-tight">{km || '–'}</span>
                  <span className={`text-[0.8rem] ${esHoy ? '' : 'text-texto-2'}`}>{esHoy ? 'Hoy' : DIAS[i]}</span>
                </span>
                <span className="sr-only">
                  {DIAS[i]}: {formatoKm(Math.round(d.kmHecho))} km hechos de {formatoKm(Math.round(d.kmPlan))} planificados
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-texto-2" aria-hidden="true">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3.5 bg-hecho [clip-path:polygon(0_4px,100%_0,100%_100%,0_100%)]" /> Km hechos
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3.5 bg-plan [clip-path:polygon(0_4px,100%_0,100%_100%,0_100%)]" /> Km planificados
        </span>
      </p>
    </Tarjeta>
  )
}

function ParaResolver({ p }: { p: Panel }) {
  const n = p.tanda.length
  const cosas = [
    { n, texto: n === 1 ? 'sesión por evaluar' : 'sesiones por evaluar', a: n ? rutaTanda(p.tanda) : '' },
    { n: p.solicitudes, texto: p.solicitudes === 1 ? 'alumno nuevo se registró' : 'alumnos nuevos se registraron', a: '/solicitudes' },
    { n: p.comprobantes, texto: p.comprobantes === 1 ? 'pago para revisar' : 'pagos para revisar', a: '/finanzas' },
    { n: p.carrerasPendientes, texto: p.carrerasPendientes === 1 ? 'competencia para aprobar' : 'competencias para aprobar', a: '/competencias' },
  ].filter((c) => c.n > 0)
  return (
    <Tarjeta className="-order-1 flex flex-col lg:order-none">
      <Titulo>Para resolver</Titulo>
      {cosas.length ? (
        <ul className="mb-4 divide-y divide-borde">
          {cosas.map((c) => (
            <li key={c.a}>
              <Link to={c.a} className="flex min-h-14 items-center gap-3 hover:text-azul">
                <span className="min-w-8 text-right font-titulo text-xl font-bold">{c.n}</span>
                <span className="flex-1">{c.texto}</span>
                <Icono n="derecha" tam={20} className="text-texto-2" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 flex items-center gap-2 py-3 text-texto-2">
          <Icono n="ok" className="text-ok" /> Está todo al día.
        </p>
      )}
      <div className="mt-auto flex flex-col gap-2">
        {n > 1 && (
          <Link to={rutaTanda(p.tanda)} className="boton-accion flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold">
            <Icono n="evaluar" /> Evaluar las {n} seguidas
          </Link>
        )}
        {p.borradores && (
          <Link
            to={`/planes?semana=${p.borradores.semana}`}
            className="flex min-h-12 items-center justify-center rounded-xl border border-borde bg-superficie px-4 font-semibold hover:border-azul hover:text-azul"
          >
            {p.borradores.cantidad === 1 ? 'Revisar 1 borrador' : `Revisar ${p.borradores.cantidad} borradores`}
          </Link>
        )}
        {n <= 1 && !p.borradores && (
          <Link to="/planes" className="flex min-h-12 items-center justify-center rounded-xl border border-borde bg-superficie px-4 font-semibold hover:border-azul hover:text-azul">
            Armar planes
          </Link>
        )}
      </div>
    </Tarjeta>
  )
}

function Tira({ p }: { p: Panel }) {
  const conSesion = p.filas.filter((f) => f.estadoHoy === 'entreno' || f.estadoHoy === 'falta')
  const entrenaron = conSesion.filter((f) => f.estadoHoy === 'entreno').length
  const sinPlan = p.filas.filter((f) => f.estadoHoy === 'sin_plan').length
  const deben = p.filas.filter((f) => f.deuda.vencidas.length).length
  const dias = p.proxima ? diasEntre(p.hoy, p.proxima.fecha) : null
  const datos = [
    { valor: conSesion.length ? `${entrenaron} de ${conSesion.length}` : '–', texto: conSesion.length ? 'entrenaron hoy' : 'nadie tiene sesión hoy', a: '/agenda' },
    { valor: sinPlan, texto: 'sin plan esta semana', a: '/planes' },
    { valor: deben, texto: 'con cuota vencida', a: '/cuentas' },
    { valor: dias === null ? '–' : dias === 0 ? 'Hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`, texto: p.proxima ? `para ${p.proxima.nombre}` : 'sin carreras próximas', a: '/competencias' },
  ]
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-borde bg-borde lg:grid-cols-4">
      {datos.map((d) => (
        <li key={d.a} className="bg-superficie">
          <Link to={d.a} className="group block h-full px-4 py-3.5 focus-visible:-outline-offset-2 md:px-5">
            <span className="block font-titulo text-2xl font-bold group-hover:text-azul">{d.valor}</span>
            <span className="line-clamp-2 text-[0.93rem] text-texto-2">{d.texto}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

const ESTADO_HOY = {
  entreno: { texto: 'Entrenó hoy', clase: 'bg-ok/12 text-ok' },
  falta: { texto: 'Falta cargar', clase: 'bg-parcial/20 text-parcial-tinta' },
  descanso: { texto: 'Descanso', clase: 'bg-suave text-texto-2' },
  sin_plan: { texto: 'Sin plan', clase: 'bg-mal/12 text-mal' },
} as const

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function TablaAlumnos({ filas }: { filas: FilaPanel[] }) {
  const [filtro, setFiltro] = useState<'todos' | 'falta' | 'evaluar'>('todos')
  const [texto, setTexto] = useState('')
  const visibles = filas.filter(
    (f) => (filtro === 'todos' || (filtro === 'falta' ? f.estadoHoy === 'falta' : f.porEvaluar > 0)) && sinAcentos(f.a.nombre).includes(sinAcentos(texto.trim())),
  )
  const opciones = [
    { v: 'todos', t: 'Todos' },
    { v: 'falta', t: 'Falta cargar' },
    { v: 'evaluar', t: 'Por evaluar' },
  ] as const
  return (
    <Tarjeta>
      <Titulo
        accion={
          <Link to="/alumnos/nuevo" className="flex min-h-11 items-center font-semibold text-azul">
            Dar de alta
          </Link>
        }
      >
        Alumnos
      </Titulo>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {opciones.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={filtro === o.v}
            onClick={() => setFiltro(o.v)}
            className={`min-h-11 rounded-lg border px-3.5 text-[0.93rem] ${filtro === o.v ? 'border-azul bg-suave font-semibold text-azul' : 'border-borde hover:border-azul'}`}
          >
            {o.t}
          </button>
        ))}
        <label className="relative w-full md:ml-auto md:w-72">
          <span className="sr-only">Buscar alumno</span>
          <Icono n="buscar" tam={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-2" />
          <input
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar alumno"
            className="min-h-11 w-full rounded-xl border-[1.5px] border-borde bg-superficie pl-10 pr-3"
          />
        </label>
      </div>
      {visibles.length ? (
        <ul className="divide-y divide-borde">
          {visibles.map((f) => {
            const e = ESTADO_HOY[f.estadoHoy]
            return (
              <li key={f.a.id}>
                <Link
                  to={`/alumnos/${f.a.id}`}
                  className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 hover:bg-suave/60 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_1.5rem]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar url={f.foto} nombre={f.a.nombre} tam={40} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{f.a.nombre}</span>
                      <span className="block truncate text-sm text-texto-2">{f.a.objetivo || 'Sin objetivo cargado'}</span>
                    </span>
                  </span>
                  <span className="flex flex-wrap justify-end gap-1.5 md:justify-start">
                    <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold ${e.clase}`}>{e.texto}</span>
                    {f.deuda.vencidas.length > 0 && <span className="whitespace-nowrap rounded-md bg-mal/12 px-2 py-0.5 text-sm font-semibold text-mal">Cuota vencida</span>}
                  </span>
                  <span className="col-span-2 flex items-center gap-2.5 whitespace-nowrap text-sm md:col-span-1">
                    <span className="corte-avance block h-2.5 w-24 bg-plan" aria-hidden="true">
                      <span className="block h-full bg-hecho" style={{ width: `${f.plan ? Math.min(100, (f.hechas / f.plan) * 100) : 0}%` }} />
                    </span>
                    {f.plan ? `${f.hechas} de ${f.plan}` : 'Sin sesiones'}
                    {f.porEvaluar > 0 && <span className="text-texto-2">{f.porEvaluar} por evaluar</span>}
                  </span>
                  <Icono n="derecha" tam={20} className="hidden text-texto-2 md:block" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : filas.length ? (
        <Vacio>
          Ningún alumno coincide.{' '}
          <button
            type="button"
            className="min-h-11 font-semibold text-azul"
            onClick={() => {
              setTexto('')
              setFiltro('todos')
            }}
          >
            Ver todos
          </button>
        </Vacio>
      ) : (
        <Vacio>Todavía no hay alumnos. Tocá Dar de alta para agregar el primero.</Vacio>
      )}
    </Tarjeta>
  )
}

function Esqueleto() {
  return (
    <div role="status" aria-label="Cargando" className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-[1.75fr_1fr]">
        {[0, 1].map((i) => (
          <Tarjeta key={i} className="flex min-h-72 flex-col gap-4">
            <span className="esqueleto h-5 w-2/5" />
            <span className="esqueleto h-10 w-3/5" />
            <span className="esqueleto flex-1" />
          </Tarjeta>
        ))}
      </div>
      <Tarjeta className="flex flex-col gap-4">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="esqueleto h-9" />
        ))}
      </Tarjeta>
    </div>
  )
}

/** "Prof. Rivero" se saluda entero; "Carlos Rivero", solo Carlos. */
function nombreCorto(nombre?: string | null) {
  const n = nombre?.trim()
  if (!n) return 'profe'
  return /^prof/i.test(n) ? n : n.split(' ')[0]
}
