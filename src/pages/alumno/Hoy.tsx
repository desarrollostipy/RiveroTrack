import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import { AvisoDescarga } from '../../components/salud/Descargas'
import { formatoKm } from '../../lib/formato'
import type { SesionCompleta, TipoSesion } from '../../lib/tipos'
import { Icono } from '../../components/Iconos'
import { Hoja, Numero } from '../../components/ui'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useSesion } from '../../lib/sesion'
import { useMiAlumno } from '../../lib/alumno'
import { cargarSemanas, semanasEnMemoria } from '../../lib/consultas'
import { estadoDeuda, kmSemana } from '../../lib/calculos'
import { kmDeCompetencias, useCompetenciasHechas } from '../../lib/competenciasSemana'
import { diasEntre, fechaLarga, hoyPY, lunesDe, nombreMes, sumarDias } from '../../lib/fechas'
import { formatoFecha, formatoGs } from '../../lib/formato'
import type { Competencia, Cuota, Evaluacion, Pago, SemanaCompleta } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { CuadritosSemana, ObjetivosSesion, TextoRegistro, useTipos } from '../../components/Semana'
import { Avatar, AvisoReintentar, Boton, Cargando, estadoVigente, GloboEstado, Semaforo, Tarjeta, Titulo } from '../../components/ui'
import { MiCiclo } from './MiCiclo'
import { AnunciosAlumno, InvitarNotificaciones } from '../../components/AnunciosAlumno'
import { BienestarHoy } from '../../components/salud/Bienestar'
import { AvisoZapatillas } from '../../components/salud/Zapatillas'
import { ChipExtra, FormExtra, useAlGuardarExtra } from '../../components/ActividadesExtra'
import { useExtras } from '../../lib/extras'
import { EnergiaHoy } from '../../components/Energia'
import { DISCIPLINAS, disciplinaDe } from '../../lib/disciplinas'
import { saludoSegunHora, type Momento } from '../../lib/saludo'
import { EquipoHoy } from '../../components/comunidad/EquipoHoy'

type Feedback = Evaluacion & { sesiones_planificadas: { fecha: string; resumen: string | null; tipo: string } | null }

export default function Hoy() {
  const { perfil } = useSesion()
  const { alumno } = useMiAlumno()
  const { tipo } = useTipos()
  const hoy = hoyPY()
  const lunes = lunesDe(hoy)
  // Lo último visto se muestra al instante mientras se actualiza.
  const [semana, setSemana] = useState<SemanaCompleta | null | undefined>(() => {
    const g = semanasEnMemoria({ alumnoId: alumno.id, desde: lunes, hasta: lunes })
    return g ? (g[0] ?? null) : undefined
  })
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [competencia, setCompetencia] = useState<Competencia | null>(null)
  const [cuotas, setCuotas] = useState<(Cuota & { pagos: Pago | null })[]>([])

  const [fallo, setFallo] = useState(false)

  const cargar = useCallback(async () => {
    const [s, f, c, q] = await Promise.all([
      // Sin conexión queda lo que ya se veía (undefined = no se sabe si hay plan).
      cargarSemanas({ alumnoId: alumno.id, desde: lunes, hasta: lunes }).catch(() => undefined),
      supabase.from('evaluaciones').select('*, sesiones_planificadas(fecha, resumen, tipo)').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('competencias').select('*').eq('alumno_id', alumno.id).eq('estado', 'aprobada').gte('fecha', hoy).order('fecha').limit(1).maybeSingle(),
      supabase.from('cuotas').select('*, pagos(*)').eq('alumno_id', alumno.id).order('periodo', { ascending: false }).limit(6),
    ])
    setFallo(!s)
    if (s) setSemana(s[0] ?? null)
    if (!f.error) setFeedback(f.data as Feedback | null)
    if (!c.error) setCompetencia(c.data as Competencia | null)
    if (!q.error) setCuotas((q.data ?? []) as (Cuota & { pagos: Pago | null })[])
  }, [alumno.id, lunes, hoy])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Al verlo, el último feedback queda marcado como leído.
  useEffect(() => {
    // .then() hace que la consulta se envíe de verdad.
    if (feedback && !feedback.leida_at) supabase.rpc('marcar_evaluacion_leida', { p_evaluacion_id: feedback.id }).then(() => {})
  }, [feedback])

  const fecha = fechaLarga(hoy)
  const deHoy = semana?.sesiones.filter((s) => s.fecha === hoy) ?? []
  const [orden, setOrden] = useState<BloqueInicio[]>(leerOrden)
  const [personalizar, setPersonalizar] = useState(false)
  const saludo = saludoSegunHora(new Date().getHours())
  const faltan = competencia ? diasEntre(hoy, competencia.fecha) : null
  const modoCarrera = competencia && faltan !== null && faltan <= 21

  // Km de la semana: lo corrido (con calentamiento y afloje) contra lo planificado.
  const activas = (semana?.sesiones ?? []).filter((s) => s.tipo !== 'descanso')
  const { extras: extrasSemana, recargarExtras } = useExtras(alumno.id, lunes, sumarDias(lunes, 6))
  const [extrasGuardadas, setExtrasGuardadas] = useState(0)
  useAlGuardarExtra(() => {
    recargarExtras()
    setExtrasGuardadas((n) => n + 1)
  })
  const compSemana = useCompetenciasHechas(alumno.id, lunes, sumarDias(lunes, 6))
  const { kmPlan, kmHecho: kmSesiones } = kmSemana(semana?.sesiones ?? [], extrasSemana)
  // Igual que Mi semana: las carreras con resultado también suman.
  const kmHecho =
    kmSesiones + kmDeCompetencias(compSemana, (semana?.sesiones ?? []).filter((s) => s.registro).map((s) => ({ fecha: s.fecha, distancia_km: s.registro!.distancia_km })))

  const bloques: Record<BloqueInicio['id'], ReactNode> = {
    hoy:
      semana === undefined ? (
        fallo ? null : <Cargando />
      ) : (
        <TarjetaHoy
          deHoy={deHoy}
          haySemana={!!semana}
          tipo={tipo}
          mensaje={mensajeDelDia(saludo.momento, deHoy, !!semana)}
          extras={<ExtrasDeHoy alumnoId={alumno.id} descanso={!!semana && !deHoy.some((s) => s.tipo !== 'descanso')} />}
        />
      ),
    semana:
      semana === undefined ? null : (
        <Link to="/semana" aria-label="Ver mi semana" className="block rounded-3xl">
          <Tarjeta className="hover:border-azul">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <h2 className="font-titulo text-[1.06rem] font-bold">Mi semana</h2>
              <p className="flex flex-wrap items-center gap-x-3 text-[0.93rem] text-texto-2">
                {kmPlan > 0 && (
                  <>
                    <span className="corte-avance hidden h-2.5 w-28 bg-plan sm:block" aria-hidden="true">
                      <span className="block h-full bg-hecho" style={{ width: `${Math.min(100, (kmHecho / kmPlan) * 100)}%` }} />
                    </span>
                    <span>
                      <strong className="text-tinta">
                        <Numero valor={kmHecho} decimales={kmHecho % 1 ? 1 : 0} />
                      </strong>{' '}
                      de {formatoKm(kmPlan)} km
                    </span>
                  </>
                )}
                {activas.length > 0 && (
                  <span>
                    {activas.filter((s) => s.registro).length} de {activas.length} sesiones
                  </span>
                )}
                <Icono n="derecha" tam={20} />
              </p>
            </div>
            <CuadritosSemana sesiones={semana?.sesiones ?? []} lunes={lunes} hoy={hoy} hayPlan={!!semana} />
          </Tarjeta>
        </Link>
      ),
    energia: <EnergiaHoy key={extrasGuardadas} alumnoId={alumno.id} />,
    equipo: <EquipoHoy />,
    feedback: feedback ? (
      <Tarjeta>
        <Titulo>Lo último de tu entrenador</Titulo>
        <div className="flex flex-wrap items-center gap-2">
          <Semaforo resultado={feedback.resultado} />
          {feedback.sesiones_planificadas && (
            <span className="text-sm text-texto-2">
              {formatoFecha(feedback.sesiones_planificadas.fecha)} · {feedback.sesiones_planificadas.resumen || tipo(feedback.sesiones_planificadas.tipo).nombre}
            </span>
          )}
        </div>
        {feedback.comentario && <p className="mt-2 leading-snug">“{feedback.comentario}”</p>}
      </Tarjeta>
    ) : null,
    carrera: competencia ? (
      <TarjetaCarrera competencia={competencia} faltan={faltan!} cerca={!!modoCarrera} hechas={activas.filter((s) => s.registro).length} plan={activas.length} kmPlan={kmPlan} />
    ) : (
      <Link to="/carreras" className="flex items-center gap-3 rounded-3xl border border-dashed border-borde bg-superficie p-4 hover:border-azul md:p-5">
        <Icono n="bandera" className="text-azul" />
        <span className="flex-1">
          <span className="block font-semibold">¿Tenés una carrera en mente?</span>
          <span className="text-sm text-texto-2">Proponésela a tu entrenador</span>
        </span>
        <Icono n="derecha" tam={20} className="text-texto-2" />
      </Link>
    ),
    ciclo: alumno.sexo === 'F' ? <MiCiclo /> : null,
  }

  // En las últimas tres semanas la carrera se ve siempre, al lado de lo que toca hoy.
  const visibles = orden.filter((b) => b.visible).map((b) => b.id)
  if (modoCarrera && !visibles.includes('carrera')) visibles.splice(visibles.indexOf('hoy') + 1, 0, 'carrera')

  const avisos = (
    <div className="grid content-start gap-3 empty:hidden md:gap-4 lg:col-span-6 lg:grid-cols-2 [&>:only-child]:lg:col-span-2">
      <BienestarHoy alumnoId={alumno.id} />
      <AnunciosAlumno />
      <AvisoZapatillas alumnoId={alumno.id} />
      <AvisoDescarga alumnoId={alumno.id} />
    </div>
  )

  return (
    <Pantalla
      ancho="ancho"
      titulo={`${saludo.texto}, ${alumno.nombre.split(' ')[0]}`}
      subtitulo={fecha.charAt(0).toUpperCase() + fecha.slice(1)}
      derecha={
        <div className="flex items-start gap-2">
          {/* Mi perfil: foto con el estado arriba (como las notas de Instagram) */}
          <Link to="/perfil" aria-label="Mi perfil" className="relative flex flex-col items-center">
            <Avatar url={perfil?.avatar_url} nombre={alumno.nombre} tam={46} className="ring-2 ring-azul ring-offset-2 ring-offset-fondo" />
            {perfil && estadoVigente(perfil) ? (
              <GloboEstado estado={estadoVigente(perfil)} className="mt-1 max-w-[7.5rem] whitespace-nowrap !px-2 !py-0.5" />
            ) : (
              <span className="mt-1 whitespace-nowrap rounded-full border border-dashed border-borde bg-superficie px-2 text-xs text-texto-2">Poner estado</span>
            )}
          </Link>
        </div>
      }
    >
      {fallo && (
        <AvisoReintentar onReintentar={cargar}>
          {semana === undefined ? 'Sin conexión: no pudimos traer tu plan.' : 'Sin conexión: estás viendo lo último que se cargó.'}
        </AvisoReintentar>
      )}
      <InvitarNotificaciones />
      <AvisoCuota cuotas={cuotas} cuotaMensual={alumno.cuota_mensual} dia={alumno.dia_vencimiento} />

      <div className="grid gap-3 md:gap-4 lg:grid-flow-dense lg:grid-cols-6">
        {visibles.map((id, i) => (
          <Fragment key={id}>
            {/* Lo de hoy va primero; enseguida, cómo se siente y los avisos. */}
            {i === (visibles[0] === 'hoy' ? 1 : 0) && avisos}
            <div className={`min-w-0 empty:hidden [&>*]:h-full ${id === 'hoy' ? 'lg:col-span-4' : id === 'carrera' ? 'lg:col-span-2' : id === 'semana' ? 'lg:col-span-6' : 'lg:col-span-3'}`}>
              {bloques[id]}
            </div>
          </Fragment>
        ))}
        {visibles.length < 2 && (visibles[0] === 'hoy' || !visibles.length) && avisos}
      </div>

      <button
        type="button"
        onClick={() => setPersonalizar(true)}
        className="mx-auto mt-1 flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-texto-2 hover:text-azul"
      >
        <Icono n="ajustes" tam={18} /> Personalizar mi inicio
      </button>
      <Hoja titulo="Mi inicio" abierta={personalizar} onCerrar={() => setPersonalizar(false)}>
        <PersonalizarInicio
          orden={orden}
          onCambio={(o) => {
            setOrden(o)
            guardarOrden(o)
          }}
          esMujer={alumno.sexo === 'F'}
        />
      </Hoja>
    </Pantalla>
  )
}

function AvisoCuota({ cuotas, cuotaMensual, dia }: { cuotas: (Cuota & { pagos: Pago | null })[]; cuotaMensual: number; dia: number }) {
  const hoy = hoyPY()
  const [abierto, setAbierto] = useState(false)
  const deuda = estadoDeuda(cuotas, hoy)
  if (!deuda.vencidas.length) return null
  const primera = deuda.vencidas[0]
  const pagadas = cuotas.filter((c) => c.estado === 'pagada').slice(0, 3)
  return (
    <div className="rounded-3xl border border-mal/40 bg-mal/10">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="min-h-11 w-full rounded-3xl px-4 py-3 text-left md:px-5">
        <p className="font-semibold text-mal">
          {deuda.vencidas.length === 1
            ? `Cuota de ${nombreMes(primera.periodo).toLowerCase()} vencida · ${formatoGs(primera.monto)}`
            : `${deuda.vencidas.length} cuotas vencidas · ${formatoGs(deuda.total)}`}
        </p>
        <p className="text-sm text-texto-2">
          Venció el {formatoFecha(primera.vencimiento)} · {abierto ? 'ocultar' : 'ver detalle'}
        </p>
      </button>
      {abierto && (
        <div className="rounded-b-3xl bg-superficie px-4 py-3 text-sm md:px-5">
          <p>
            Cuota mensual: <strong className="font-mono">{formatoGs(cuotaMensual)}</strong> · vence el día {dia}
          </p>
          {pagadas.length > 0 && (
            <ul className="mt-2">
              {pagadas.map((c) => (
                <li key={c.id} className="text-ok">
                  {nombreMes(c.periodo)} pagada{c.pagos ? ` el ${formatoFecha(c.pagos.fecha)}` : ''}
                </li>
              ))}
            </ul>
          )}
          <Link to="/pagos" className="boton-accion mt-3 flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold md:inline-flex">
            Informar pago por transferencia
          </Link>
          <p className="mt-2 text-texto-2">Si pagaste en efectivo, tu entrenador lo registra y se actualiza acá.</p>
        </div>
      )}
    </div>
  )
}

// ---------- Saludo según la hora ----------

function mensajeDelDia(momento: Momento, deHoy: SesionCompleta[], haySemana: boolean): string {
  if (!haySemana) return 'Tu entrenador todavía no publicó el plan de esta semana.'
  const activas = deHoy.filter((s) => s.tipo !== 'descanso')
  if (!activas.length) return 'Hoy toca descansar: recuperar también es entrenar.'
  if (activas.every((s) => s.registro)) return '¡Sesión de hoy cumplida!'
  if (momento === 'noche') return '¿Cómo te fue hoy? Cargá tu sesión antes de dormir.'
  if (momento === 'tarde') return '¿Ya entrenaste? Cuando termines, cargala acá.'
  return '¡A darle!'
}

// ---------- Inicio personalizable ----------

type IdBloque = 'hoy' | 'semana' | 'equipo' | 'energia' | 'feedback' | 'carrera' | 'ciclo'
type BloqueInicio = { id: IdBloque; visible: boolean }
const NOMBRES_BLOQUE: Record<IdBloque, string> = {
  hoy: 'Sesión de hoy',
  semana: 'Mi semana',
  equipo: 'Muro del equipo',
  energia: 'Energía de hoy',
  feedback: 'Último feedback',
  carrera: 'Próxima carrera',
  ciclo: 'Mi ciclo',
}
const ORDEN_INICIAL: BloqueInicio[] = (['hoy', 'semana', 'equipo', 'energia', 'feedback', 'carrera', 'ciclo'] as IdBloque[]).map((id) => ({ id, visible: true }))
const CLAVE_INICIO = 'rivero-inicio'

function leerOrden(): BloqueInicio[] {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_INICIO) ?? 'null') as BloqueInicio[] | null
    if (!Array.isArray(g)) return ORDEN_INICIAL
    const validos = g.filter((b) => b && b.id in NOMBRES_BLOQUE)
    // Si en una versión nueva aparece otro bloque, se suma al final.
    return [...validos, ...ORDEN_INICIAL.filter((b) => !validos.some((v) => v.id === b.id))]
  } catch {
    return ORDEN_INICIAL
  }
}
function guardarOrden(o: BloqueInicio[]) {
  try {
    localStorage.setItem(CLAVE_INICIO, JSON.stringify(o))
  } catch {
    /* sin almacenamiento: vale solo por ahora */
  }
}

function PersonalizarInicio({ orden, onCambio, esMujer }: { orden: BloqueInicio[]; onCambio: (o: BloqueInicio[]) => void; esMujer: boolean }) {
  const mover = (i: number, d: -1 | 1) => {
    const o = [...orden]
    const j = i + d
    if (j < 0 || j >= o.length) return
    ;[o[i], o[j]] = [o[j], o[i]]
    onCambio(o)
  }
  return (
    <>
      <p className="text-sm text-texto-2">Elegí qué ver primero y qué ocultar. Se guarda en este celular.</p>
      <ol className="flex flex-col gap-2">
        {orden
          .map((b, i) => ({ b, i }))
          .filter(({ b }) => b.id !== 'ciclo' || esMujer)
          .map(({ b, i }) => (
            <li key={b.id} className={`flex items-center gap-2 rounded-2xl border border-borde bg-superficie p-2 pl-3 ${b.visible ? '' : 'opacity-55'}`}>
              <span className="flex-1 font-semibold">{NOMBRES_BLOQUE[b.id]}</span>
              <button type="button" aria-label={`Subir ${NOMBRES_BLOQUE[b.id]}`} onClick={() => mover(i, -1)} disabled={i === 0} className="h-11 w-11 rounded-xl border border-borde disabled:opacity-30">
                <Icono n="abajo" tam={20} className="mx-auto rotate-180" />
              </button>
              <button
                type="button"
                aria-label={`Bajar ${NOMBRES_BLOQUE[b.id]}`}
                onClick={() => mover(i, 1)}
                disabled={i === orden.length - 1}
                className="h-11 w-11 rounded-xl border border-borde disabled:opacity-30"
              >
                <Icono n="abajo" tam={20} className="mx-auto" />
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={b.visible}
                aria-label={`Mostrar ${NOMBRES_BLOQUE[b.id]}`}
                onClick={() => onCambio(orden.map((x) => (x.id === b.id ? { ...x, visible: !x.visible } : x)))}
                className={`relative h-8 w-14 rounded-full transition-colors ${b.visible ? 'bg-azul' : 'bg-borde'}`}
              >
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${b.visible ? 'left-7' : 'left-1'}`} />
              </button>
            </li>
          ))}
      </ol>
      <Boton variante="borde" onClick={() => onCambio(ORDEN_INICIAL)}>
        Volver al orden original
      </Boton>
    </>
  )
}

// ---------- Tarjeta protagonista de hoy ----------

function TarjetaHoy({
  deHoy,
  haySemana,
  tipo,
  mensaje,
  extras,
}: {
  deHoy: SesionCompleta[]
  haySemana: boolean
  tipo: (c: string) => TipoSesion
  mensaje: string
  extras: ReactNode
}) {
  const principal = deHoy.find((s) => s.tipo !== 'descanso') ?? deHoy[0]
  return (
    <div className="flex flex-col gap-3">
      <section className="tarjeta-heroe flex flex-1 flex-col gap-5 rounded-3xl bg-cobalto p-5 text-white md:p-7">
        <div>
          <h2 className="font-titulo text-xl font-bold leading-tight">
            {!principal ? (haySemana ? 'Hoy descansás' : 'Hoy') : principal.tipo === 'descanso' ? 'Hoy descansás' : `Hoy toca ${tipo(principal.tipo).nombre.toLowerCase()}`}
          </h2>
          <p className="mt-1 text-[#D9E5FF]">{mensaje}</p>
        </div>
        {deHoy
          .filter((s) => s.tipo !== 'descanso' || s.resumen || s.notas || s.registro)
          .map((s) => {
            const t = tipo(s.tipo)
            return (
              <div key={s.id} className="flex flex-col gap-3">
                {deHoy.length > 1 && (
                  <span className="text-sm font-semibold text-[#D9E5FF]">
                    {s.turno === 1 ? 'Mañana' : 'Tarde'}, {t.nombre.toLowerCase()}
                  </span>
                )}
                {(s.tipo !== 'descanso' || s.resumen) && <p className="font-titulo text-4xl font-bold leading-[0.95] md:text-5xl">{s.resumen || t.nombre}</p>}
                <div className="[&_li]:!bg-[#071A3D]/35 [&_li]:!text-white [&_p]:!bg-[#071A3D]/35 [&_p]:!text-white [&_span]:!text-white [&_svg]:!text-white">
                  <ObjetivosSesion s={s} grande />
                </div>
                {s.competencia_id && (
                  <Link to={`/carrera/${s.competencia_id}`} className="flex min-h-11 items-center gap-2 rounded-xl bg-[#071A3D]/35 px-3 py-2 font-semibold hover:bg-[#071A3D]/50">
                    <Icono n="bandera" tam={20} />
                    <span className="flex-1">Ritmos, estrategia y clima de la carrera</span>
                    <Icono n="derecha" tam={20} />
                  </Link>
                )}
                {s.registro ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#071A3D]/35 px-3 py-2">
                    <span className="[&_span]:!text-white">
                      <TextoRegistro s={s} />
                    </span>
                    <Link to={`/registrar/${s.id}`} className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 font-semibold hover:bg-white/10">
                      <Icono n="editar" tam={18} /> Editar
                    </Link>
                  </div>
                ) : (
                  s.tipo !== 'descanso' && (
                    <Link to={`/registrar/${s.id}`} className="boton-accion flex min-h-13 items-center justify-center gap-2 rounded-xl px-6 font-semibold md:self-start">
                      <Icono n="sumar" /> Cargar entrenamiento
                    </Link>
                  )
                )}
              </div>
            )
          })}
      </section>
      {extras}
    </div>
  )
}

// ---------- Próxima carrera ----------

/** Cuenta regresiva. En las últimas tres semanas suma cómo viene la semana. */
function TarjetaCarrera({ competencia, faltan, cerca, hechas, plan, kmPlan }: { competencia: Competencia; faltan: number; cerca: boolean; hechas: number; plan: number; kmPlan: number }) {
  const d = disciplinaDe(competencia)
  const running = d === 'running'
  return (
    <Tarjeta className="flex flex-col justify-between gap-4">
      <div>
        <h2 className="font-titulo text-[1.06rem] font-bold leading-tight">
          {competencia.nombre} {!running && <span aria-hidden="true">{DISCIPLINAS[d].emoji}</span>}
        </h2>
        <p className="mt-1 text-texto-2">
          {formatoFecha(competencia.fecha)}
          {competencia.distancia_km ? `, ${formatoKm(Number(competencia.distancia_km))} km` : ''}
        </p>
      </div>
      <div>
        <p className="font-titulo text-4xl font-bold leading-none md:text-5xl">{faltan === 0 ? '¡Hoy!' : `${faltan} ${faltan === 1 ? 'día' : 'días'}`}</p>
        {cerca && plan > 0 && (
          <p className="mt-3 text-[0.93rem] text-texto-2">
            Esta semana: {hechas} de {plan} sesiones{kmPlan ? `, ${formatoKm(kmPlan)} km planificados` : ''}.{faltan <= 7 ? ' Es tu semana de puesta a punto.' : ''}
          </p>
        )}
      </div>
      <Link
        to={running ? `/carrera/${competencia.id}` : '/carreras'}
        className="flex min-h-12 items-center justify-center rounded-xl border border-borde px-4 font-semibold hover:border-azul hover:text-azul"
      >
        {running ? 'Ver ritmos y clima' : 'Ver en Carreras'}
      </Link>
    </Tarjeta>
  )
}

/** Actividades extra de hoy (natación, bici…) y el botón para sumar otra. */
function ExtrasDeHoy({ alumnoId, descanso }: { alumnoId: string; descanso: boolean }) {
  const hoy = hoyPY()
  const { extras, recargarExtras } = useExtras(alumnoId, hoy, hoy)
  const [abierta, setAbierta] = useState<false | 'carrera' | 'otra'>(false)
  useAlGuardarExtra(recargarExtras)
  const corrio = extras.some((x) => x.deporte === 'carrera')
  const boton = 'flex min-h-12 w-full items-center gap-3 rounded-xl border border-borde bg-superficie px-4 py-2 text-left font-semibold hover:border-azul hover:text-azul'
  return (
    <div className="flex flex-col gap-2">
      {extras.map((x) => (
        <ChipExtra key={x.id} a={x} />
      ))}
      {descanso && !corrio && (
        <button type="button" onClick={() => setAbierta('carrera')} className={boton}>
          <Icono n="zapatilla" className="text-azul" />
          <span>
            ¿Saliste a correr igual?
            <span className="block text-sm font-normal text-texto-2">Cargá tiempo, ritmo y pulsaciones</span>
          </span>
        </button>
      )}
      <button type="button" onClick={() => setAbierta('otra')} className={boton}>
        <Icono n="sumar" className="text-azul" />
        <span>
          Actividad extra
          <span className="block text-sm font-normal text-texto-2">Natación, bici, gimnasio…</span>
        </span>
      </button>
      <FormExtra
        alumnoId={alumnoId}
        fecha={hoy}
        abierta={!!abierta}
        deporteInicial={abierta === 'carrera' ? 'carrera' : null}
        onCerrar={() => setAbierta(false)}
        onListo={() => setAbierta(false)}
      />
    </div>
  )
}
