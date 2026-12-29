import { textoReps, textoTiempo } from '../lib/intervalos'
import type { ActividadExtra } from '../lib/extras'
import { ChipExtra } from './ActividadesExtra'
import { kmCorridos } from '../lib/extras'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useSesion } from '../lib/sesion'
import { cargarTipos } from '../lib/consultas'
import { leerFartlek } from '../lib/fartlek'
import { estadoDia, TEXTO_ESTADO, type EstadoDia } from '../lib/calculos'
import { DIAS, DIAS_CORTOS, diasDeSemana } from '../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoPpm, formatoRango, formatoRitmo } from '../lib/formato'
import type { SesionCompleta, SesionPlan, TipoSesion } from '../lib/tipos'
import { EtiquetaTipo, Semaforo } from './ui'
import { Icono, type NombreIcono } from './Iconos'

export function useTipos() {
  const [tipos, setTipos] = useState<TipoSesion[]>([])
  useEffect(() => {
    cargarTipos().then(setTipos)
  }, [])
  const porCodigo = Object.fromEntries(tipos.map((t) => [t.codigo, t]))
  const tipo = (codigo: string) => porCodigo[codigo] ?? { codigo, nombre: codigo, color: '#76819A', orden: 99 }
  return { tipos, tipo }
}

const ESTILO_CUADRO: Record<EstadoDia, string> = {
  cumplio: 'bg-ok text-sobre-ok border-ok',
  parcial: 'bg-parcial/25 text-parcial-tinta border-parcial',
  no_cumplio: 'bg-mal text-sobre-mal border-mal',
  por_evaluar: 'bg-superficie text-azul border-azul border-2',
  sin_registro: 'bg-mal/12 text-mal border-mal/40',
  hoy: 'bg-suave text-tinta border-tinta border-2',
  futuro: 'bg-suave text-texto-2 border-suave',
  descanso: 'bg-superficie text-texto-2 border-dashed border-borde',
  sin_plan: 'bg-superficie text-texto-2 border-dashed border-borde',
}

/** Marca de cada estado: la forma lo distingue aunque no se vea el color. */
export function MarcaEstado({ estado }: { estado: EstadoDia }) {
  const caja = 'flex h-3 w-3 shrink-0 items-center justify-center'
  if (estado === 'cumplio') return <Icono n="ok" tam={12} strokeWidth={3.5} />
  if (estado === 'no_cumplio') return <Icono n="cerrar" tam={12} strokeWidth={3.5} />
  return (
    <span className={caja} aria-hidden="true">
      {estado === 'parcial' && <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-current bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]" />}
      {estado === 'por_evaluar' && <span className="h-2 w-2 rounded-full bg-current" />}
      {estado === 'sin_registro' && <span className="h-0.5 w-2.5 bg-current" />}
    </span>
  )
}

/** Fila de 7 cuadritos, uno por día, con su estado. */
export function CuadritosSemana({ sesiones, lunes, hoy, hayPlan }: { sesiones: SesionCompleta[]; lunes: string; hoy: string; hayPlan: boolean }) {
  return (
    <ol className="flex gap-1" aria-label="Estado de la semana">
      {diasDeSemana(lunes).map((fecha, i) => {
        const estado = estadoDia(sesiones, fecha, hoy, hayPlan)
        return (
          <li
            key={fecha}
            title={`${DIAS[i]}: ${TEXTO_ESTADO[estado]}`}
            className={`flex h-10 min-w-0 flex-1 flex-col items-center justify-center rounded-sm border text-xs font-bold leading-none ${ESTILO_CUADRO[estado]}`}
          >
            <span aria-hidden="true">{DIAS_CORTOS[i]}</span>
            <span aria-hidden="true" className="mt-0.5 flex h-3 items-center">
              <MarcaEstado estado={estado} />
            </span>
            <span className="sr-only">
              {DIAS[i]}: {TEXTO_ESTADO[estado]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function LeyendaCuadritos() {
  const items: EstadoDia[] = ['cumplio', 'parcial', 'no_cumplio', 'por_evaluar', 'sin_registro', 'hoy', 'futuro', 'descanso']
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-texto-2" aria-label="Referencias de los cuadritos">
      {items.map((e) => (
        <li key={e} className="flex items-center gap-1.5">
          <span className={`flex h-4.5 w-4.5 items-center justify-center rounded-sm border ${ESTILO_CUADRO[e]}`} aria-hidden="true">
            <MarcaEstado estado={e} />
          </span>
          {TEXTO_ESTADO[e]}
        </li>
      ))}
    </ul>
  )
}

/**
 * Resumen completo de lo que indicó el entrenador:
 * 📏 10 km · ⏱ 60 min · ⚡ 5:50–6:05 /km · ❤ 125–135 ppm, más estructura y notas.
 */
export function ObjetivosSesion({ s, grande = false, sinNotas = false }: { s: SesionPlan; grande?: boolean; sinNotas?: boolean }) {
  if (s.tipo === 'descanso') return s.notas && !sinNotas ? <p className="text-sm text-texto-2"><Icono n="nota" tam={16} className="mr-1.5 inline align-text-bottom" />{s.notas}</p> : null
  const items: { icono: NombreIcono; texto: string; etiqueta: string; clase?: string }[] = []
  const reps = textoReps(s)
  if (reps) items.push({ icono: 'repetir', texto: reps, etiqueta: 'Repeticiones' })
  if (s.distancia_km) items.push({ icono: 'distancia', texto: `${formatoKm(s.distancia_km)} km`, etiqueta: 'Distancia' })
  // Los rodajes nuevos solo traen km; los viejos pueden traer duración y pulso, que también se muestran.
  if (s.duracion_min) items.push({ icono: 'cronometro', texto: `${s.duracion_min} min`, etiqueta: 'Duración' })
  if (s.ritmo_min_seg || s.ritmo_max_seg) items.push({ icono: 'rayo', texto: `${formatoRango(s.ritmo_min_seg, s.ritmo_max_seg)} /km`, etiqueta: 'Ritmo' })
  if (s.fc_obj_min || s.fc_obj_max) {
    const rango = s.fc_obj_min && s.fc_obj_max && s.fc_obj_min !== s.fc_obj_max
    items.push({ icono: 'corazon', texto: `${rango ? '' : 'hasta '}${formatoPpm(s.fc_obj_min, s.fc_obj_max)}`, etiqueta: 'Pulso', clase: 'text-mal' })
  }
  return (
    <div className="flex flex-col gap-1.5">
      {items.length > 0 && (
        <ul className={`flex flex-wrap gap-1.5 ${grande ? 'text-base' : 'text-sm'}`}>
          {items.map((it) => (
            <li key={it.etiqueta} className={`flex items-center gap-1.5 rounded-lg bg-fondo px-2 py-1 font-mono ${it.clase ?? ''}`} title={it.etiqueta}>
              <Icono n={it.icono} tam={15} /> <span className="sr-only">{it.etiqueta}:</span>
              {it.texto}
            </li>
          ))}
        </ul>
      )}
      {s.tipo === 'especifico' && !s.estructura && (
        <p className="flex gap-2 rounded-xl bg-suave px-3 py-2 text-sm font-semibold">
          <Icono n="objetivo" tam={18} className="mt-0.5 text-azul" /> Entrenamiento específico: consultá con tu entrenador qué vas a hacer.
        </p>
      )}
      {s.estructura && s.estructura !== reps && <p className={`${grande ? 'text-base' : 'text-sm'} text-tinta`}>{s.estructura}</p>}
      {s.notas && !sinNotas && <p className="flex gap-2 rounded-xl bg-suave px-3 py-2 text-sm">
          <Icono n="nota" tam={18} className="mt-0.5 text-azul" /> {s.notas}
        </p>}
    </div>
  )
}

/** Lo que hizo el alumno, en una línea: ✓ 12,1 km · 5:24/km */
export function TextoRegistro({ s }: { s: SesionCompleta }) {
  const r = s.registro
  if (!r) return null
  const partes = [
    r.reps_hechas && s.reps ? `${r.reps_hechas}/${s.reps} rep.` : null,
    r.rep_prom_seg ? `vuelta ${textoTiempo(r.rep_prom_seg)}` : null,
    r.distancia_km ? `${formatoKm(r.distancia_km)} km` : null,
    r.ritmo_prom_seg ? `${formatoRitmo(r.ritmo_prom_seg)}/km` : null,
    leerFartlek(r.fartlek)?.rapido_ritmo ? `rápidos ${formatoRitmo(leerFartlek(r.fartlek)!.rapido_ritmo!)}` : null,
    !r.distancia_km && r.duracion_seg ? formatoDuracion(r.duracion_seg) : null,
    kmCorridos(r) > Number(r.distancia_km ?? 0) ? `total ${formatoKm(kmCorridos(r))} km` : null,
  ].filter(Boolean)
  return <span className="font-mono text-sm text-ok">
      <Icono n="ok" tam={16} className="mr-1 inline align-text-bottom" />
      {partes.join(' · ') || 'Registrada'}
    </span>
}

/**
 * Lista de días de una semana con sus sesiones y las actividades extra.
 * Con `onAgregarExtra` (alumno) aparece "+ Actividad extra" en los días hasta hoy.
 */
export function ListaDias({
  lunes,
  sesiones,
  hoy,
  accion,
  extra,
  extras = [],
  onAgregarExtra,
  onBorrarExtra,
}: {
  lunes: string
  sesiones: SesionCompleta[]
  hoy: string
  accion?: (s: SesionCompleta) => React.ReactNode
  extra?: (s: SesionCompleta) => React.ReactNode
  extras?: ActividadExtra[]
  onAgregarExtra?: (fecha: string) => void
  onBorrarExtra?: (a: ActividadExtra) => void
}) {
  const { tipo } = useTipos()
  // El modo carrera es del alumno; el entrenador va al plan de esa carrera.
  const esEntrenador = useSesion().perfil?.rol === 'entrenador'
  return (
    <ul className="flex flex-col gap-2">
      {diasDeSemana(lunes).map((fecha, i) => {
        const delDia = sesiones.filter((s) => s.fecha === fecha)
        const extrasDia = extras.filter((x) => x.fecha === fecha)
        const esHoy = fecha === hoy
        return (
          <li key={fecha} className={`rounded-3xl border bg-superficie p-3 ${esHoy ? 'border-azul ring-2 ring-azul/20' : 'border-borde'}`}>
            <p className="mb-1 text-sm font-semibold">
              {DIAS[i]} <span className="font-normal text-texto-2">{formatoFecha(fecha)}</span>
              {esHoy && <span className="ml-2 rounded-md bg-azul px-2 py-0.5 text-xs text-sobre-azul">Hoy</span>}
            </p>
            {delDia.length === 0 && extrasDia.length === 0 && <p className="text-sm text-texto-2">Descanso</p>}
            <div className="flex flex-col divide-y divide-borde">
              {delDia.map((s) => {
                const t = tipo(s.tipo)
                return (
                  <div key={s.id} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {delDia.length > 1 && <span className="text-xs text-texto-2">{s.turno === 1 ? 'Mañana' : 'Tarde'}</span>}
                      <EtiquetaTipo nombre={t.nombre} color={t.color} />
                      <span className="font-semibold">{s.resumen || t.nombre}</span>
                    </div>
                    <ObjetivosSesion s={s} />
                    {s.competencia_id && (
                      <Link to={esEntrenador ? `/plan-carrera/${s.competencia_id}` : `/carrera/${s.competencia_id}`} className="flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-azul">
                        <Icono n="bandera" tam={18} /> {esEntrenador ? 'Ver el plan de la carrera' : 'Ver la carrera (modo carrera)'} <Icono n="derecha" tam={16} />
                      </Link>
                    )}
                    {s.tipo !== 'descanso' && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {s.registro ? <TextoRegistro s={s} /> : fecha < hoy ? <span className="rounded-md bg-mal/12 px-2 py-0.5 text-sm font-semibold text-mal">Sin registro</span> : null}
                          {s.evaluacion && <Semaforo resultado={s.evaluacion.resultado} />}
                        </div>
                        {accion?.(s)}
                      </div>
                    )}
                    {extra?.(s)}
                  </div>
                )
              })}
            </div>
            {extrasDia.length > 0 && (
              <div className="mt-2 flex flex-col gap-1.5">
                {extrasDia.map((x) => (
                  <ChipExtra key={x.id} a={x} onBorrar={onBorrarExtra ? () => onBorrarExtra(x) : undefined} />
                ))}
              </div>
            )}
            {onAgregarExtra && fecha <= hoy && (
              <button type="button" onClick={() => onAgregarExtra(fecha)} className="mt-2 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-pista">
                <Icono n="sumar" tam={18} />
                {delDia.some((s) => s.tipo !== 'descanso') ? 'Actividad extra' : 'Cargar carrera o actividad (día de descanso)'}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
