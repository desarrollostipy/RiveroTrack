import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { cargarSemanas, esCompeticion, mensajeError, TIPOS_ELEGIBLES } from '../../lib/consultas'
import { kmPlanificados, textoWhatsApp } from '../../lib/calculos'
import { DIAS, diasDeSemana, hoyPY, lunesDe, rangoSemana, sumarDias } from '../../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoPpm, formatoRango, formatoRitmo, leerDuracion, leerNumero, leerRitmo } from '../../lib/formato'
import { esIntervalos, kmReps, REC_TIPOS, ritmoDeVuelta, textoReps, textoTiempo, type RecTipo } from '../../lib/intervalos'
import { estrategiaCarrera } from '../../lib/comunidad'
import { kmFartlek, leerFartlek, textoFartlek } from '../../lib/fartlek'
import { aTexto, deTexto, EditorFartlek, FARTLEK_VACIO, type FartlekTexto } from '../../components/Fartlek'
import type { Alumno, Competencia, Plan, Plantilla, SemanaCompleta, SesionPlan } from '../../lib/tipos'
import { notificar } from '../../lib/push'
import { useCicloAlumna } from '../../lib/ciclo'
import { ChipFase } from '../../components/ciclo/CicloEntrenador'
import { usePlantillas } from './Plantillas'
import { CopiarAOtros } from './CopiarAOtros'
import { Pantalla } from '../../components/Pantalla'
import { Icono } from '../../components/Iconos'
import { useTipos } from '../../components/Semana'
import { AreaTexto, Boton, Campo, Cargando, EtiquetaTipo, MensajeError, MensajeOk, Opciones, Selector, SelectorPeriodo, SinConexion } from '../../components/ui'

// Sesión en edición: los números como texto, tal como se tipean.
export type Borrador = {
  clave: string
  id?: string
  fecha: string
  turno: 1 | 2
  tipo: string
  resumen: string
  distancia: string
  duracion: string
  ritmoMin: string
  ritmoMax: string
  fcMin: string
  fcMax: string
  estructura: string
  notas: string
  reps: string
  repM: string
  repMin: string
  repMax: string
  recSeg: string
  recTipo: RecTipo | null
  /** Carrera vinculada (día de Competición). Undefined = la columna todavía no existe o no se tocó. */
  competenciaId?: string | null
  /** Fartlek (cambios de ritmo por tiempo). Null = no tiene. */
  fartlek?: FartlekTexto | null
  /** La columna fartlek ya existe en la base (vino en la sesión cargada). */
  fartlekCol?: boolean
  registrada?: boolean
  /** Rodaje cargado antes con más datos (ritmo, pulso, detalle…): se conservan hasta que el entrenador los quite. */
  conDetalle?: boolean
}

/** Al copiar o usar una plantilla de rodaje queda solo la distancia, salvo que tenga detalle, fartlek o no tenga km. */
const conservarDetalle = (b: Pick<Borrador, 'fartlek' | 'estructura' | 'distancia'>) => !!b.fartlek || !!b.estructura.trim() || !b.distancia.trim()

let contador = 0
const nuevaClave = () => `n${++contador}`

const aBorrador = (s: SesionPlan, registrada = false): Borrador => ({
  clave: s.id,
  id: s.id,
  fecha: s.fecha,
  turno: s.turno,
  tipo: s.tipo,
  resumen: s.resumen ?? '',
  distancia: s.distancia_km ? String(s.distancia_km).replace('.', ',') : '',
  duracion: s.duracion_min ? String(s.duracion_min) : '',
  ritmoMin: s.ritmo_min_seg ? formatoRitmo(s.ritmo_min_seg) : '',
  ritmoMax: s.ritmo_max_seg ? formatoRitmo(s.ritmo_max_seg) : '',
  fcMin: s.fc_obj_min ? String(s.fc_obj_min) : '',
  fcMax: s.fc_obj_max ? String(s.fc_obj_max) : '',
  estructura: s.estructura ?? '',
  notas: s.notas ?? '',
  ...repsABorrador(s),
  competenciaId: s.competencia_id,
  fartlek: leerFartlek(s.fartlek) ? aTexto(leerFartlek(s.fartlek)) : null,
  fartlekCol: s.fartlek !== undefined,
  registrada,
  conDetalle: s.tipo === 'rodaje',
})

/** Campos de repeticiones de una sesión o plantilla, para el formulario. */
function repsABorrador(s: { reps?: number | null; rep_m?: number | null; rep_seg_min?: number | null; rep_seg_max?: number | null; rec_seg?: number | null; rec_tipo?: RecTipo | null }) {
  return {
    reps: s.reps ? String(s.reps) : '',
    repM: s.rep_m ? String(s.rep_m) : '',
    repMin: s.rep_seg_min ? textoTiempo(s.rep_seg_min) : '',
    repMax: s.rep_seg_max ? textoTiempo(s.rep_seg_max) : '',
    recSeg: s.rec_seg ? textoTiempo(s.rec_seg) : '',
    recTipo: s.rec_tipo ?? null,
  }
}

const aFila = (b: Borrador, planId: string) => {
  let min = leerRitmo(b.ritmoMin)
  let max = leerRitmo(b.ritmoMax)
  if (min && max && min > max) [min, max] = [max, min]
  // Pulso: con un solo valor se guarda como tope (fc_obj_max).
  let fcMin = leerNumero(b.fcMin), fcMax = leerNumero(b.fcMax)
  if (fcMin && !fcMax) [fcMin, fcMax] = [null, fcMin]
  if (fcMin && fcMax && fcMin > fcMax) [fcMin, fcMax] = [fcMax, fcMin]
  const fcValida = (n: number | null) => (n && n >= 60 && n <= 230 ? Math.round(n) : null)
  const descanso = b.tipo === 'descanso'
  // Rodaje: el entrenador carga solo la distancia. Los rodajes viejos conservan lo que tenían.
  const rodaje = b.tipo === 'rodaje' && !b.conDetalle
  if (rodaje) min = max = null
  const kmRod = b.tipo === 'rodaje' ? leerNumero(b.distancia) : null
  const resumenRod = kmRod ? `${formatoKm(kmRod)} km` : null
  const conReps = !descanso && esIntervalos(b.tipo)
  const reps = conReps ? leerNumero(b.reps) : null
  const repM = conReps ? leerNumero(b.repM) : null
  let repMin = conReps ? leerDuracion(b.repMin) : null
  let repMax = conReps ? leerDuracion(b.repMax) : null
  if (repMin && repMax && repMin > repMax) [repMin, repMax] = [repMax, repMin]
  const recSeg = conReps ? leerDuracion(b.recSeg) : null
  const r = reps && repM ? { reps: Math.round(reps), rep_m: Math.round(repM), rep_seg_min: repMin, rep_seg_max: repMax, rec_seg: recSeg, rec_tipo: b.recTipo } : null
  if (r && !min && !max && (repMin || repMax)) {
    min = repMin ? ritmoDeVuelta(repMin, r.rep_m) : null
    max = repMax ? ritmoDeVuelta(repMax, r.rep_m) : null
  }
  // Fartlek: el resumen, la duración, la distancia y el detalle se completan solos si quedan vacíos.
  const fk = !descanso && !rodaje && b.fartlek ? deTexto(b.fartlek) : null
  return {
    ...(b.id ? { id: b.id } : {}),
    plan_id: planId,
    fecha: b.fecha,
    turno: b.turno,
    tipo: b.tipo,
    resumen: rodaje
      ? resumenRod
      : b.resumen.trim() || resumenRod || (r ? `${r.reps}×${r.rep_m}` : fk ? `Fartlek ${fk.total_min}′` : null),
    distancia_km: descanso ? null : (leerNumero(b.distancia) ?? (r ? kmReps(r.reps, r.rep_m) : fk ? kmFartlek(fk) : null)),
    duracion_min: descanso || rodaje ? null : (leerNumero(b.duracion) ?? fk?.total_min ?? null),
    ritmo_min_seg: descanso ? null : min,
    ritmo_max_seg: descanso ? null : max,
    fc_obj_min: descanso || rodaje ? null : fcValida(fcMin),
    fc_obj_max: descanso || rodaje ? null : fcValida(fcMax),
    estructura: descanso || rodaje ? null : b.estructura.trim() || (r ? textoReps(r) : fk ? textoFartlek(fk) : null),
    notas: b.notas.trim() || null,
    reps: r?.reps ?? null,
    rep_m: r?.rep_m ?? null,
    rep_seg_min: r?.rep_seg_min ?? null,
    rep_seg_max: r?.rep_seg_max ?? null,
    rec_seg: r?.rec_seg ?? null,
    rec_tipo: r?.rec_tipo ?? null,
    // Solo se manda si la columna existe (evita romper el guardado si falta el SQL).
    ...(b.competenciaId !== undefined ? { competencia_id: esCompeticion(b.tipo) ? b.competenciaId : null } : {}),
    ...(fk || b.fartlekCol ? { fartlek: fk } : {}),
  }
}

// Para cálculos y el texto de WhatsApp.
const aSesion = (b: Borrador): SesionPlan => ({ ...(aFila(b, '') as Omit<SesionPlan, 'id'>), id: b.id ?? b.clave } as SesionPlan)

// ---------- Guardado ----------
// Cada semana abierta tiene su propio documento: aunque se cambie de semana,
// lo que se está guardando sigue siendo de la semana correcta.
export type Doc = {
  alumnoId: string
  lunes: string
  plan: Plan | null
  sesiones: Borrador[] | null
  nota: string
  borrados: string[]
  /** Cómo quedó guardada cada sesión (por clave), para escribir solo lo que cambió. */
  base: Map<string, string>
  version: number
  guardada: number
  /** Sube con cada escritura: descarta recargas que quedaron viejas. */
  sello: number
  /** Sesiones que no se pudieron quitar porque el alumno ya las registró. */
  restauradas: number
  /** Cambios que quedaron en el celular de un guardado que falló. */
  oferta: Local | null
}
type Local = { nota: string | null; cambios: Borrador[]; borrados: string[] }

export const nuevoDoc = (alumnoId: string, lunes: string): Doc => ({ alumnoId, lunes, plan: null, sesiones: null, nota: '', borrados: [], base: new Map(), version: 0, guardada: 0, sello: 0, restauradas: 0, oferta: null })

const huella = (b: Borrador) => JSON.stringify(aFila({ ...b, id: undefined }, ''))

export function ponerSemana(d: Doc, s: SemanaCompleta | undefined) {
  const previas = new Map((d.sesiones ?? []).map((b) => [b.id, b]))
  const base = new Map<string, string>()
  d.plan = s ?? null
  d.nota = s?.nota_semana ?? ''
  d.sesiones = (s?.sesiones ?? []).map((x) => {
    const nueva = aBorrador(x, !!x.registro)
    const h = huella(nueva)
    const antes = previas.get(x.id)
    base.set(antes?.clave ?? x.id, h)
    if (!antes) return nueva
    // Si en la base no cambió, se conserva lo que está en pantalla (puede haber algo a medio escribir).
    return d.base.get(antes.clave) === h ? { ...antes, registrada: nueva.registrada } : { ...nueva, clave: antes.clave }
  })
  d.base = base
}

/** Vuelve a poner una sesión que no se pudo borrar, sin pisarla con lo nuevo de ese turno. */
function reponer(sesiones: Borrador[], r: Borrador) {
  let resto = sesiones.filter((x) => x.id !== r.id)
  const choque = resto.find((x) => x.fecha === r.fecha && x.turno === r.turno)
  let detalle = ''
  if (choque) {
    const otro = r.turno === 1 ? 2 : 1
    if (resto.some((x) => x.fecha === r.fecha && x.turno === otro)) {
      resto = resto.filter((x) => x !== choque)
      detalle = ' Lo que habías puesto en ese turno se quitó.'
    } else {
      resto = resto.map((x) => (x === choque ? { ...x, turno: otro as 1 | 2 } : x))
      detalle = ` Lo que habías puesto en ese turno quedó como turno ${otro}.`
    }
  }
  return { sesiones: [...resto, r], detalle }
}

// La base rechaza borrar una sesión registrada (23503; 23001 en Postgres 18).
const tieneRegistro = (e: { code?: string }) => e.code === '23503' || e.code === '23001'

/** Guarda lo que cambió. Devuelve avisos para el entrenador; si algo falla, tira el error. */
export async function guardarDoc(d: Doc): Promise<string[]> {
  const avisos: string[] = []
  const nota = d.nota.trim()
  if (!d.plan) {
    const { data, error } = await supabase
      .from('planes_semanales')
      .upsert({ alumno_id: d.alumnoId, semana_inicio: d.lunes, nota_semana: nota || null }, { onConflict: 'alumno_id,semana_inicio' })
      .select('*')
      .single()
    if (error) throw error
    d.plan = data as Plan
  } else if ((d.plan.nota_semana ?? '') !== nota) {
    const { error } = await supabase.from('planes_semanales').update({ nota_semana: nota || null }).eq('id', d.plan.id)
    if (error) throw error
    d.plan = { ...d.plan, nota_semana: nota || null }
  }
  const planId = d.plan.id

  const bs = [...d.borrados]
  if (bs.length) {
    const quitado = (ids: string[]) => (d.borrados = d.borrados.filter((x) => !ids.includes(x)))
    const { error } = await supabase.from('sesiones_planificadas').delete().in('id', bs)
    if (!error) quitado(bs)
    else if (!tieneRegistro(error)) throw error
    else {
      // Alguna ya fue registrada por el alumno: se borra de a una y esa se recupera.
      for (const id of bs) {
        const { error: e1 } = await supabase.from('sesiones_planificadas').delete().eq('id', id)
        if (!e1) {
          quitado([id])
          continue
        }
        if (!tieneRegistro(e1)) throw e1
        const { data, error: e2 } = await supabase.from('sesiones_planificadas').select('*').eq('id', id).maybeSingle()
        if (e2) throw e2
        quitado([id])
        if (!data) continue
        const b = aBorrador(data as SesionPlan, true)
        const r = reponer(d.sesiones!, b)
        d.sesiones = r.sesiones
        d.base.set(b.clave, huella(b))
        d.restauradas++
        avisos.push(`No se pudo quitar la sesión del ${formatoFecha(b.fecha)}: el alumno ya la registró. Volvió al plan.${r.detalle}`)
      }
    }
  }

  // Las que ya existen se actualizan por id (puede cambiar el turno); las nuevas se insertan.
  const foto = d.sesiones!.map((b) => ({ clave: b.clave, id: b.id, fila: aFila(b, planId), h: huella(b) }))
  const guardadas = (xs: typeof foto) => {
    for (const x of xs) d.base.set(x.clave, x.h)
    // Si se mandó el fartlek, la columna existe: así después también se puede quitar.
    const conFartlek = new Set(xs.filter((x) => 'fartlek' in x.fila).map((x) => x.clave))
    if (conFartlek.size) d.sesiones = d.sesiones!.map((b) => (conFartlek.has(b.clave) ? { ...b, fartlekCol: true } : b))
  }
  const cambiadas = foto.filter((x) => x.id && d.base.get(x.clave) !== x.h)
  if (cambiadas.length) {
    const { error } = await supabase.from('sesiones_planificadas').upsert(cambiadas.map((x) => x.fila), { onConflict: 'id' })
    if (error) throw error
    guardadas(cambiadas)
  }
  const nuevas = foto.filter((x) => !x.id)
  if (nuevas.length) {
    const { data, error } = await supabase
      .from('sesiones_planificadas')
      .upsert(nuevas.map((x) => x.fila), { onConflict: 'plan_id,fecha,turno' })
      .select('id, fecha, turno')
    if (error) throw error
    const ids = new Map((data ?? []).map((r: { id: string; fecha: string; turno: number }) => [`${r.fecha}-${r.turno}`, r.id]))
    for (const x of nuevas) {
      const id = ids.get(`${x.fila.fecha}-${x.fila.turno}`)
      if (!id) continue
      // Si se quitó mientras se estaba insertando, se borra en el guardado que sigue.
      if (!d.sesiones!.some((b) => b.clave === x.clave)) d.borrados = [...d.borrados, id]
      else d.sesiones = d.sesiones!.map((b) => (b.clave === x.clave ? { ...b, id } : b))
    }
    guardadas(nuevas)
  }
  return avisos
}

// ---------- Copia en el celular de lo que no se pudo guardar ----------
const claveLocal = (d: Doc) => `borrador-plan|${d.alumnoId}|${d.lunes}`

export function cambiosLocales(d: Doc): Local {
  return {
    nota: d.nota.trim() !== (d.plan?.nota_semana ?? '') ? d.nota : null,
    cambios: (d.sesiones ?? []).filter((b) => !b.id || d.base.get(b.clave) !== huella(b)),
    borrados: [...d.borrados],
  }
}

const mismaSesion = (a: Borrador, b: Borrador) => (a.id && b.id ? a.id === b.id : a.fecha === b.fecha && a.turno === b.turno)

function unirLocal(viejo: Local, nuevo: Local): Local {
  return {
    nota: nuevo.nota ?? viejo.nota,
    cambios: [...viejo.cambios.filter((v) => !(v.id && nuevo.borrados.includes(v.id)) && !nuevo.cambios.some((n) => mismaSesion(v, n))), ...nuevo.cambios],
    borrados: [...new Set([...viejo.borrados, ...nuevo.borrados])],
  }
}

/** Aplica los cambios guardados en el celular sobre lo que hay ahora en la base. */
export function aplicarLocal(sesiones: Borrador[], local: Local) {
  const borrados = local.borrados.filter((id) => sesiones.some((s) => s.id === id))
  const res = sesiones.filter((s) => !s.id || !borrados.includes(s.id))
  for (const c of local.cambios) {
    let i = c.id ? res.findIndex((s) => s.id === c.id) : -1
    if (i < 0) i = res.findIndex((s) => s.fecha === c.fecha && s.turno === c.turno)
    if (i < 0) res.push({ ...c, id: undefined, clave: nuevaClave(), registrada: false })
    else res[i] = { ...c, id: res[i].id, clave: res[i].clave, registrada: res[i].registrada }
  }
  return { sesiones: res, borrados }
}

function leerLocal(d: Doc): Local | null {
  try {
    const x = JSON.parse(localStorage.getItem(claveLocal(d)) ?? 'null') as Local | null
    return x && Array.isArray(x.cambios) && Array.isArray(x.borrados) ? x : null
  } catch {
    return null
  }
}

function escribirLocal(d: Doc) {
  let local = cambiosLocales(d)
  if (d.oferta) local = unirLocal(d.oferta, local)
  if (local.nota === null && !local.cambios.length && !local.borrados.length) return false
  try {
    localStorage.setItem(claveLocal(d), JSON.stringify(local))
    return true
  } catch {
    return false
  }
}

function borrarLocal(d: Doc) {
  try {
    localStorage.removeItem(claveLocal(d))
  } catch {
    /* sin almacenamiento no hay nada que limpiar */
  }
}

/** True si recuperar la copia cambiaría algo de lo que ya está en la base. */
function difiere(d: Doc, local: Local) {
  const r = aplicarLocal(d.sesiones!, local)
  const texto = (ss: Borrador[]) => JSON.stringify(ss.map(huella).sort())
  return r.borrados.length > 0 || (local.nota !== null && local.nota.trim() !== d.nota.trim()) || texto(r.sesiones) !== texto(d.sesiones!)
}

/** Al duplicar: la carrera de la semana anterior no se arrastra; si hay una ese día, se vincula. */
function sinCarreraAnterior(b: Borrador, s: SesionPlan, carreras: Competencia[]): Borrador {
  let n: Borrador = { ...b, competenciaId: b.competenciaId === undefined ? undefined : null }
  if (s.competencia_id || s.resumen?.startsWith('🏁')) {
    const notaAuto = /^Objetivo .*modo carrera/.test(n.notas)
    n = { ...n, resumen: '', distancia: '', ritmoMin: '', ritmoMax: '', estructura: '', notas: notaAuto ? '' : n.notas }
  }
  const c = esCompeticion(n.tipo) && b.competenciaId !== undefined ? carreras.find((x) => x.fecha === n.fecha) : undefined
  return c ? { ...n, ...camposCarrera(n, c) } : n
}

/** Entrenamiento específico: no quedan objetivos que no se ven en el formulario. */
const SIN_OBJETIVOS = { duracion: '', ritmoMin: '', ritmoMax: '', fcMin: '', fcMax: '', reps: '', repM: '', repMin: '', repMax: '', recSeg: '', fartlek: null }

export default function EditorPlan() {
  const { id: alumnoId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const hoy = hoyPY()
  const lunes = lunesDe(params.get('semana') || hoy)
  const { tipos, tipo } = useTipos()

  const [alumno, setAlumno] = useState<Alumno | null>(null)
  // Lo que se edita vive en el documento de la semana; pintar() vuelve a dibujar.
  const doc = useRef<Doc>(nuevoDoc('', ''))
  const [, setTic] = useState(0)
  const pintar = useCallback(() => setTic((t) => t + 1), [])
  const [fallo, setFallo] = useState<'' | 'red' | 'no_existe'>('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [estadoGuardado, setEstadoGuardado] = useState<'' | 'pendiente' | 'guardando' | 'guardado'>('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [alerta, setAlerta] = useState('')
  const [publicando, setPublicando] = useState(false)
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null)
  const enPublicacion = useRef(false)
  const [copiando, setCopiando] = useState(false)
  // Carreras del alumno (para vincular los días de Competición) y si ya corrió el SQL.
  const [carreras, setCarreras] = useState<Competencia[]>([])
  const [vinculoListo, setVinculoListo] = useState(false)
  const [fartlekListo, setFartlekListo] = useState(false)
  const { plantillas, recargar: recargarPlantillas } = usePlantillas()
  // Fase estimada de cada día (solo si la alumna comparte su ciclo).
  const ciclo = useCicloAlumna(alumnoId!, alumno?.sexo === 'F' && !!alumno.comparte_ciclo)

  // ---------- Guardado automático ----------
  const cola = useRef<Promise<unknown>>(Promise.resolve())
  const temporizador = useRef<number | undefined>(undefined)

  // Los guardados van de a uno, en orden.
  const guardarAhora = useCallback(
    (d: Doc = doc.current): Promise<Plan | null> => {
      window.clearTimeout(temporizador.current)
      const tarea = cola.current.then(async () => {
        if (!d.sesiones) return d.plan
        const version = d.version
        d.sello++
        if (d === doc.current) setEstadoGuardado('guardando')
        try {
          const avisos = await guardarDoc(d)
          d.guardada = version
          if (d.version === version && !d.oferta) borrarLocal(d)
          if (d === doc.current) {
            // Lo escrito mientras se guardaba queda pendiente (su temporizador lo guarda).
            setEstadoGuardado(d.version === version ? 'guardado' : 'pendiente')
            setError('')
            if (avisos.length) setAlerta(avisos.join(' '))
            pintar()
          }
          return d.plan
        } catch (e) {
          const copia = escribirLocal(d)
          if (d === doc.current) {
            setEstadoGuardado('pendiente')
            setError(mensajeError(e, 'No se pudo guardar el plan.') + (copia ? ' Quedó una copia en este celular.' : ''))
            pintar()
          }
          return null
        }
      })
      cola.current = tarea
      return tarea
    },
    [pintar],
  )

  // ---------- Carga ----------
  const cargar = useCallback(async () => {
    const d = nuevoDoc(alumnoId!, lunes)
    doc.current = d
    setFallo('')
    setEstadoGuardado('')
    setError('')
    setAviso('')
    setAlerta('')
    setResultado(null)
    pintar()
    try {
      await cola.current
      const [a, [s]] = await Promise.all([
        supabase.from('alumnos').select('*').eq('id', alumnoId!).maybeSingle(),
        cargarSemanas({ alumnoId: alumnoId!, desde: lunes, hasta: lunes }),
      ])
      if (doc.current !== d) return
      if (a.error) throw a.error
      if (!a.data) return setFallo('no_existe')
      setAlumno(a.data as Alumno)
      ponerSemana(d, s)
      const local = leerLocal(d)
      if (local && difiere(d, local)) d.oferta = local
      else if (local) borrarLocal(d)
      pintar()
    } catch {
      if (doc.current === d) setFallo('red')
    }
  }, [alumnoId, lunes, pintar])

  useEffect(() => {
    cargar()
    // Al salir de la pantalla o de la semana con cambios sin guardar, se guardan igual.
    return () => {
      const d = doc.current
      if (d.version !== d.guardada) void guardarAhora(d)
    }
  }, [cargar, guardarAhora])

  // Al volver a la app: si no hay nada pendiente se trae lo último; si lo hay, se reintenta guardar.
  useEffect(() => {
    const alVolver = async () => {
      const d = doc.current
      if (document.visibilityState !== 'visible' || !d.sesiones) return
      if (d.version !== d.guardada) return void guardarAhora(d)
      await cola.current
      const { sello, version } = d
      try {
        const [s] = await cargarSemanas({ alumnoId: d.alumnoId, desde: d.lunes, hasta: d.lunes })
        if (doc.current !== d || d.sello !== sello || d.version !== version) return
        ponerSemana(d, s)
        pintar()
      } catch {
        /* sin conexión: se sigue con lo que ya está en pantalla */
      }
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [guardarAhora, pintar])

  const recargarCarreras = useCallback(async () => {
    const { data } = await supabase.from('competencias').select('*').eq('alumno_id', alumnoId!).neq('estado', 'rechazada').order('fecha')
    setCarreras((data ?? []) as Competencia[])
    return (data ?? []) as Competencia[]
  }, [alumnoId])
  useEffect(() => {
    recargarCarreras()
    supabase
      .from('sesiones_planificadas')
      .select('competencia_id')
      .limit(1)
      .then(({ error }) => setVinculoListo(!error))
    supabase
      .from('sesiones_planificadas')
      .select('fartlek')
      .limit(1)
      .then(({ error }) => setFartlekListo(!error))
  }, [recargarCarreras])

  const d = doc.current
  const plan = d.plan
  const sesiones = d.alumnoId === alumnoId && d.lunes === lunes ? d.sesiones : null
  const nota = d.nota

  const marcarCambio = () => {
    const actual = doc.current
    actual.version++
    setEstadoGuardado('pendiente')
    setAviso('')
    setResultado(null)
    window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => guardarAhora(actual), 1200)
    pintar()
  }
  const ponerSesiones = (f: (prev: Borrador[]) => Borrador[]) => {
    doc.current.sesiones = f(doc.current.sesiones!)
    marcarCambio()
  }

  // ---------- Edición ----------
  function cambiar(clave: string, campos: Partial<Borrador>) {
    ponerSesiones((prev) => prev.map((b) => (b.clave === clave ? { ...b, ...campos } : b)))
  }

  // Al pasar a Competición, si el alumno tiene una carrera ese mismo día, se vincula sola.
  function conTipo(b: Borrador, codigo: string): Borrador {
    const n = { ...b, tipo: codigo, ...(codigo === 'especifico' && b.tipo !== codigo ? SIN_OBJETIVOS : {}) }
    if (!esCompeticion(codigo) || !vinculoListo || b.competenciaId) return n
    const c = carreras.find((x) => x.fecha === b.fecha)
    return c ? { ...n, ...camposCarrera(n, c) } : n
  }

  function elegirTipoDia(fecha: string, codigo: string) {
    ponerSesiones((prev) => {
      if (prev.some((b) => b.fecha === fecha)) return prev.map((b) => (b.fecha === fecha && b.turno === 1 ? conTipo(b, codigo) : b))
      return [...prev, conTipo(vacio(fecha, 1, codigo), codigo)]
    })
  }

  function cambiarTipo(clave: string, codigo: string) {
    ponerSesiones((prev) => prev.map((b) => (b.clave === clave ? conTipo(b, codigo) : b)))
  }

  function elegirCarrera(b: Borrador, c: Competencia | null) {
    cambiar(b.clave, c ? camposCarrera(b, c) : { competenciaId: null })
  }

  async function nuevaCarrera(b: Borrador, nombre: string, km: number | null) {
    const { data, error } = await supabase
      .from('competencias')
      .insert({ alumno_id: alumnoId, nombre, fecha: b.fecha, distancia_km: km })
      .select('*')
      .single()
    if (error) return mensajeError(error)
    await recargarCarreras()
    elegirCarrera(b, data as Competencia)
    setAviso(`Carrera "${nombre}" cargada y vinculada. El alumno la ve en Carreras.`)
    return ''
  }

  function agregarTurno(fecha: string) {
    ponerSesiones((prev) => [...prev, vacio(fecha, 2, 'rodaje')])
  }

  function quitar(b: Borrador) {
    if (b.registrada) return setError('Esta sesión ya fue registrada por el alumno: no se puede quitar.')
    // El id puede haber llegado de un guardado después de dibujar el botón.
    const id = doc.current.sesiones!.find((x) => x.clave === b.clave)?.id
    if (id) doc.current.borrados = [...doc.current.borrados, id]
    ponerSesiones((prev) => {
      const resto = prev.filter((x) => x.clave !== b.clave)
      // Si se quita el turno 1 y queda el 2, el 2 pasa a ser el único.
      return b.turno === 1 ? resto.map((x) => (x.fecha === b.fecha && x.turno === 2 && !x.registrada ? { ...x, turno: 1 as const } : x)) : resto
    })
  }

  async function duplicarAnterior() {
    setError('')
    const actual = doc.current
    let anterior: SemanaCompleta | undefined
    let susCarreras: Competencia[]
    try {
      ;[anterior] = await cargarSemanas({ alumnoId: alumnoId!, desde: sumarDias(lunes, -7), hasta: sumarDias(lunes, -7) })
      susCarreras = await recargarCarreras()
    } catch (e) {
      return setError(mensajeError(e, 'No se pudo leer la semana anterior.'))
    }
    if (doc.current !== actual) return
    if (!anterior?.sesiones.length) return setError('La semana anterior no tiene plan para copiar.')
    if (actual.sesiones!.some((b) => b.registrada)) return setError('Esta semana ya tiene sesiones registradas: no se puede reemplazar.')
    if (actual.sesiones!.length && !confirm('Se reemplaza lo cargado en esta semana por la semana anterior. ¿Seguir?')) return
    const copiadas = anterior.sesiones.map((s) => {
      const b = aBorrador({ ...s, fecha: sumarDias(s.fecha, 7) })
      return sinCarreraAnterior({ ...b, id: undefined, clave: nuevaClave(), conDetalle: b.tipo === 'rodaje' && conservarDetalle(b) }, s, susCarreras)
    })
    actual.borrados = [...actual.borrados, ...(actual.sesiones!.map((b) => b.id).filter(Boolean) as string[])]
    if (!actual.nota.trim() && anterior.nota_semana && !anterior.nota_semana.startsWith('🏁')) actual.nota = anterior.nota_semana
    ponerSesiones(() => copiadas)
    setAviso('Semana anterior copiada. Revisala y publicala.')
    const p = await guardarAhora(actual)
    if (p) await supabase.from('planes_semanales').update({ copiado_de: anterior.id }).eq('id', p.id)
  }

  async function publicar(estadoNuevo: 'publicado' | 'borrador') {
    if (enPublicacion.current) return
    enPublicacion.current = true
    setPublicando(true)
    setResultado(null)
    const actual = doc.current
    const informar = (ok: boolean, texto: string) => {
      if (doc.current === actual) setResultado({ ok, texto })
    }
    try {
      const p = await guardarAhora(actual)
      if (!p) return informar(false, `No se pudo guardar, así que ${estadoNuevo === 'publicado' ? 'no se publicó' : 'sigue publicado'}. Revisá la conexión y probá de nuevo.`)
      const { data, error } = await supabase
        .from('planes_semanales')
        .update({ estado: estadoNuevo, publicado_at: estadoNuevo === 'publicado' ? new Date().toISOString() : p.publicado_at })
        .eq('id', p.id)
        .select('*')
        .single()
      if (error) return informar(false, mensajeError(error))
      actual.plan = data as Plan
      actual.sello++
      pintar()
      if (estadoNuevo === 'publicado') notificar({ tipo: 'plan_publicado', alumno_ids: [actual.alumnoId], semana: actual.lunes })
      informar(true, estadoNuevo === 'publicado' ? 'Plan publicado: el alumno ya lo ve.' : 'El plan volvió a borrador: el alumno no lo ve.')
    } finally {
      enPublicacion.current = false
      setPublicando(false)
    }
  }

  function recuperarCopia() {
    const actual = doc.current
    const local = actual.oferta!
    const r = aplicarLocal(actual.sesiones!, local)
    actual.borrados = [...new Set([...actual.borrados, ...r.borrados])]
    if (local.nota !== null) actual.nota = local.nota
    actual.oferta = null
    ponerSesiones(() => r.sesiones)
    setAviso('Cambios recuperados. Se están guardando.')
  }

  function descartarCopia() {
    const actual = doc.current
    actual.oferta = null
    borrarLocal(actual)
    if (actual.version !== actual.guardada) escribirLocal(actual)
    pintar()
  }

  function usarPlantilla(clave: string, p: Plantilla) {
    cambiar(clave, {
      conDetalle: p.tipo === 'rodaje' && (!!leerFartlek(p.fartlek) || !!p.estructura || !p.distancia_km),
      tipo: p.tipo,
      resumen: p.resumen ?? '',
      distancia: p.distancia_km ? String(p.distancia_km).replace('.', ',') : '',
      duracion: p.duracion_min ? String(p.duracion_min) : '',
      ritmoMin: p.ritmo_min_seg ? formatoRitmo(p.ritmo_min_seg) : '',
      ritmoMax: p.ritmo_max_seg ? formatoRitmo(p.ritmo_max_seg) : '',
      fcMin: p.fc_obj_min ? String(p.fc_obj_min) : '',
      fcMax: p.fc_obj_max ? String(p.fc_obj_max) : '',
      estructura: p.estructura ?? '',
      notas: p.notas ?? '',
      ...repsABorrador(p),
      fartlek: leerFartlek(p.fartlek) ? aTexto(leerFartlek(p.fartlek)) : null,
      ...(p.tipo === 'especifico' ? SIN_OBJETIVOS : {}),
    })
    setAviso(`Plantilla "${p.nombre}" aplicada.`)
  }

  async function guardarPlantilla(b: Borrador) {
    const nombre = prompt('Nombre de la plantilla', b.resumen || tipo(b.tipo).nombre)?.trim()
    if (!nombre) return
    const { id: _id, plan_id: _p, fecha: _f, turno: _t, competencia_id: _c, fartlek, ...datos } = aFila(b, '') as ReturnType<typeof aFila> & { competencia_id?: string | null; fartlek?: unknown }
    const { error } = await supabase.from('plantillas_sesion').insert({ nombre, ...datos, ...(fartlek ? { fartlek } : {}) })
    if (error) return setError(mensajeError(error))
    setAviso(`Plantilla "${nombre}" guardada. La encontrás en cualquier día en "Usar una plantilla".`)
    recargarPlantillas()
  }

  async function copiarWhatsApp() {
    const nombres = Object.fromEntries(tipos.map((t) => [t.codigo, t.nombre]))
    const texto = textoWhatsApp(sesiones!.map(aSesion), lunes, nombres, nota)
    try {
      await navigator.clipboard.writeText(texto)
      setAviso('Texto copiado. Pegalo en el chat del alumno.')
    } catch {
      setError('No se pudo copiar. Probá de nuevo.')
    }
  }

  async function irASemana(nuevoLunes: string) {
    const actual = doc.current
    const antes = actual.restauradas
    // Si no se pudo guardar (o algo no se pudo quitar), se queda acá para que se vea.
    while (actual.version !== actual.guardada) if (!(await guardarAhora(actual))) return
    if (actual.restauradas !== antes || doc.current !== actual) return
    navigate(`/alumnos/${alumnoId}/plan?semana=${nuevoLunes}`, { replace: true })
  }

  if (fallo === 'red') return <SinConexion onReintentar={cargar} />
  if (fallo === 'no_existe')
    return (
      <Pantalla titulo="Plan" volver="/alumnos">
        <MensajeError>No se encontró el alumno.</MensajeError>
      </Pantalla>
    )
  if (!sesiones || !alumno || alumno.id !== alumnoId) return <Cargando pantalla />

  const totalKm = sesiones.reduce((t, b) => t + kmPlanificados(aSesion(b)).km, 0)
  const estimado = sesiones.some((b) => kmPlanificados(aSesion(b)).estimado)
  // Solo Pista, Rodaje, Competición y Descanso (y el tipo que ya tenga una sesión vieja, para no perderlo).
  const posicion = (c: string) => (TIPOS_ELEGIBLES.includes(c) ? TIPOS_ELEGIBLES.indexOf(c) : 50)
  const opcionesTipo = (actual?: string) => {
    const elegibles = tipos.filter((t) => TIPOS_ELEGIBLES.includes(t.codigo) || t.codigo === actual)
    return (elegibles.length ? elegibles : tipos)
      .slice()
      .sort((a, b) => posicion(a.codigo) - posicion(b.codigo))
      .map((t) => ({ valor: t.codigo, texto: t.nombre, color: t.color }))
  }

  return (
    <div className={resultado ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]' : 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]'}>
      <Pantalla ancho="ancho" titulo={`Plan de ${alumno.nombre.split(' ')[0]}`} volver={`/alumnos/${alumnoId}`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="lg:w-96 lg:shrink-0">
            <SelectorPeriodo
              texto={rangoSemana(lunes)}
              detalle={
                plan?.estado === 'publicado' ? (
                  <span className="font-semibold text-ok">Publicado · el alumno ya lo ve</span>
                ) : (
                  <span className="font-semibold text-parcial-tinta">Borrador · el alumno no lo ve</span>
                )
              }
              onAnterior={() => irASemana(sumarDias(lunes, -7))}
              onSiguiente={() => irASemana(sumarDias(lunes, 7))}
            />
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Boton variante="borde" onClick={duplicarAnterior}>
                <Icono n="copiar" tam={18} className="mr-2 inline align-text-bottom" />
                Duplicar semana anterior
              </Boton>
              <Boton variante="borde" onClick={async () => (await guardarAhora(), setCopiando(true))}>
                <Icono n="alumnos" tam={18} className="mr-2 inline align-text-bottom" />
                Copiar a otros
              </Boton>
            </div>
            <div className="ml-auto text-right">
              <p className="font-titulo text-xl font-bold leading-tight">
                {estimado ? '≈' : ''}
                {formatoKm(totalKm)} km
              </p>
              <p className="flex min-h-5 items-center justify-end gap-1 text-sm text-texto-2" role="status">
                {estadoGuardado === 'guardado' && <Icono n="ok" tam={15} className="text-ok" />}
                {estadoGuardado === 'guardando' ? 'Guardando…' : estadoGuardado === 'guardado' ? 'Guardado' : estadoGuardado === 'pendiente' ? 'Cambios sin guardar' : ''}
              </p>
            </div>
          </div>
        </div>

        <MensajeError>{error}</MensajeError>
        <MensajeError>{alerta}</MensajeError>
        <MensajeOk>{aviso}</MensajeOk>

        {d.oferta && (
          <div role="alert" className="flex flex-col gap-2 rounded-3xl border border-parcial bg-parcial/10 p-3 text-sm">
            <p className="font-semibold">Hay cambios de esta semana que no se llegaron a guardar.</p>
            <div className="flex flex-wrap gap-2">
              <Boton onClick={recuperarCopia}>Recuperar</Boton>
              <Boton variante="borde" onClick={descartarCopia}>
                Descartar
              </Boton>
            </div>
          </div>
        )}

        <AreaTexto
          id="nota-semana"
          label="Nota de la semana (la ve el alumno)"
          rows={2}
          value={nota}
          onChange={(e) => ((doc.current.nota = e.target.value), marcarCambio())}
        />

        <ul className="grid items-start gap-3 lg:grid-cols-2">
          {diasDeSemana(lunes).map((fecha, i) => {
            const delDia = sesiones.filter((b) => b.fecha === fecha).sort((a, b) => a.turno - b.turno)
            const estaAbierto = abierto === fecha
            const t1 = delDia[0]
            return (
              <li key={fecha} className={`min-w-0 rounded-3xl border bg-superficie ${estaAbierto ? 'border-azul' : fecha === hoy ? 'border-azul ring-2 ring-azul/20' : 'border-borde'}`}>
                <button
                  type="button"
                  aria-expanded={estaAbierto}
                  onClick={() => setAbierto(estaAbierto ? null : fecha)}
                  className="flex min-h-16 w-full items-center justify-between gap-2 rounded-3xl px-3 py-2 text-left md:px-4"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {DIAS[i]} <span className="font-normal text-texto-2">{formatoFecha(fecha)}</span> <ChipFase e={ciclo.fase(fecha)} corto />
                    </span>
                    {delDia.length === 0 && <span className="text-sm text-texto-2">Sin sesión (descanso)</span>}
                    {delDia.map((b) => (
                      <span key={b.clave} className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm">
                        <EtiquetaTipo nombre={tipo(b.tipo).nombre} color={tipo(b.tipo).color} />
                        <span className="truncate">{b.resumen}</span>
                        {(b.ritmoMin || b.ritmoMax) && (
                          <span className="font-mono text-xs text-texto-2">{formatoRango(leerRitmo(b.ritmoMin), leerRitmo(b.ritmoMax))}</span>
                        )}
                        {(b.fcMin || b.fcMax) && (
                          <span className="flex items-center gap-1 font-mono text-xs text-mal">
                            <Icono n="corazon" tam={13} /> {formatoPpm(leerNumero(b.fcMin), leerNumero(b.fcMax))}
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                  <Icono n="abajo" tam={20} className={`text-azul ${estaAbierto ? 'rotate-180' : ''}`} />
                </button>

                {estaAbierto && (
                  <div className="@container flex flex-col gap-4 border-t border-borde p-3 md:p-4">
                    {delDia.length === 0 && (
                      <Opciones label="Tipo de sesión" valor={null} onChange={(c) => elegirTipoDia(fecha, c)} opciones={opcionesTipo()} />
                    )}
                    {delDia.map((b) => (
                      <div key={b.clave} className="flex flex-col gap-3">
                        {delDia.length > 1 && <p className="font-titulo text-[0.93rem] font-bold">{b.turno === 1 ? 'Turno 1 · mañana' : 'Turno 2 · tarde'}</p>}
                        {b.registrada && <p className="flex items-center gap-1.5 self-start rounded-md bg-ok/12 px-2 py-0.5 text-sm font-semibold text-ok">
                          <Icono n="ok" tam={16} /> El alumno ya registró esta sesión.
                        </p>}
                        {plantillas && plantillas.length > 0 && (
                          <Selector
                            id={`plantilla-${b.clave}`}
                            label="Usar una plantilla"
                            value=""
                            onChange={(e) => {
                              const p = plantillas.find((x) => x.id === e.target.value)
                              if (p) usarPlantilla(b.clave, p)
                            }}
                          >
                            <option value="">Elegir…</option>
                            {plantillas.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nombre}
                              </option>
                            ))}
                          </Selector>
                        )}
                        <Opciones label="Tipo de sesión" valor={b.tipo} onChange={(c) => cambiarTipo(b.clave, c)} opciones={opcionesTipo(b.tipo)} />
                        {esCompeticion(b.tipo) && (
                          <BloqueCarrera
                            b={b}
                            carreras={carreras}
                            listo={vinculoListo}
                            onElegir={(c) => elegirCarrera(b, c)}
                            onNueva={(nombre, km) => nuevaCarrera(b, nombre, km)}
                          />
                        )}
                        {b.tipo === 'rodaje' && <CamposRodaje b={b} cambiar={(c) => cambiar(b.clave, c)} />}
                        {b.tipo !== 'descanso' && b.tipo !== 'rodaje' && (
                          <>
                            <Campo
                              id={`res-${b.clave}`}
                              label="Resumen"
                              placeholder="Ej: 12 km · 6×1000 · 40 min"
                              value={b.resumen}
                              onChange={(e) => cambiar(b.clave, { resumen: e.target.value })}
                            />
                            {b.tipo === 'especifico' ? (
                              <>
                                <p className="rounded-xl bg-suave px-3 py-2 text-sm">
                                  <Icono n="objetivo" tam={18} className="mr-1.5 inline align-text-bottom text-azul" />
                                  Entrenamiento específico: el alumno ve <b>"Consultá con tu entrenador"</b>. Si querés, después completá el resumen o el detalle.
                                </p>
                                <Campo
                                  id={`km-${b.clave}`}
                                  label="Distancia (km), opcional"
                                  inputMode="decimal"
                                  value={b.distancia}
                                  onChange={(e) => cambiar(b.clave, { distancia: e.target.value })}
                                />
                              </>
                            ) : (
                              <>
                            {esIntervalos(b.tipo) && <BloqueReps b={b} cambiar={(c) => cambiar(b.clave, c)} />}
                            {!esCompeticion(b.tipo) &&
                              (b.fartlek ? (
                                <div className="flex flex-col gap-1">
                                  <EditorFartlek id={`fk-${b.clave}`} modo="plan" valor={b.fartlek} onChange={(v) => cambiar(b.clave, { fartlek: v })} />
                                  <p className="text-xs text-texto-2">El resumen, la duración, la distancia y el detalle se completan solos si los dejás vacíos.</p>
                                  <Boton variante="texto" onClick={() => cambiar(b.clave, { fartlek: null })}>
                                    Quitar fartlek
                                  </Boton>
                                </div>
                              ) : fartlekListo ? (
                                <Boton variante="borde" onClick={() => cambiar(b.clave, { fartlek: { ...FARTLEK_VACIO } })}>
                                  <Icono n="repetir" tam={18} className="mr-2 inline align-text-bottom" />
                                  Agregar fartlek (cambios de ritmo por tiempo)
                                </Boton>
                              ) : null)}
                            <div className="grid grid-cols-2 gap-3">
                              <Campo
                                id={`km-${b.clave}`}
                                label="Distancia (km)"
                                inputMode="decimal"
                                value={b.distancia}
                                onChange={(e) => cambiar(b.clave, { distancia: e.target.value })}
                              />
                              <Campo
                                id={`min-${b.clave}`}
                                label="Duración (min)"
                                inputMode="numeric"
                                value={b.duracion}
                                onChange={(e) => cambiar(b.clave, { duracion: e.target.value.replace(/\D/g, '') })}
                              />
                            </div>
                            <div className="grid gap-3 @lg:grid-cols-2">
                            <fieldset>
                              <legend className="mb-1 text-sm font-medium">Ritmo objetivo (min/km)</legend>
                              <div className="flex items-center gap-2">
                                <span className="text-sm">de</span>
                                <input
                                  aria-label="Ritmo desde (más rápido)"
                                  placeholder="5:20"
                                  inputMode="numeric"
                                  className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono"
                                  value={b.ritmoMin}
                                  onChange={(e) => cambiar(b.clave, { ritmoMin: formatearRitmoTipeo(e.target.value) })}
                                />
                                <span className="text-sm">a</span>
                                <input
                                  aria-label="Ritmo hasta (más lento)"
                                  placeholder="5:40"
                                  inputMode="numeric"
                                  className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono"
                                  value={b.ritmoMax}
                                  onChange={(e) => cambiar(b.clave, { ritmoMax: formatearRitmoTipeo(e.target.value) })}
                                />
                              </div>
                            </fieldset>
                            <fieldset>
                              <legend className="mb-1 text-sm font-medium">Pulso objetivo (ppm)</legend>
                              <div className="flex items-center gap-2">
                                <span className="text-sm">de</span>
                                <input
                                  aria-label="Pulso desde"
                                  placeholder="125"
                                  inputMode="numeric"
                                  className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono"
                                  value={b.fcMin}
                                  onChange={(e) => cambiar(b.clave, { fcMin: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                                />
                                <span className="text-sm">a</span>
                                <input
                                  aria-label="Pulso hasta"
                                  placeholder="135"
                                  inputMode="numeric"
                                  className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono"
                                  value={b.fcMax}
                                  onChange={(e) => cambiar(b.clave, { fcMax: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                                />
                              </div>
                              <p className="mt-1 text-xs text-texto-2">Para un solo valor (ej: rodaje a 130), completá solo uno de los dos.</p>
                            </fieldset>
                            </div>
                              </>
                            )}
                            <AreaTexto
                              id={`est-${b.clave}`}
                              label="Detalle / estructura"
                              placeholder="Ej: 6×1000 @4:05, rec 2′"
                              rows={2}
                              value={b.estructura}
                              onChange={(e) => cambiar(b.clave, { estructura: e.target.value })}
                            />
                          </>
                        )}
                        <Campo
                          id={`notas-${b.clave}`}
                          label="Notas para el alumno"
                          value={b.notas}
                          onChange={(e) => cambiar(b.clave, { notas: e.target.value })}
                        />
                        <div className="flex flex-wrap gap-2 border-t border-borde pt-3">
                          {b.tipo !== 'descanso' && (
                            <Boton variante="borde" className="flex-1" onClick={() => guardarPlantilla(b)}>
                              <Icono n="piezas" tam={18} className="mr-2 inline align-text-bottom" />
                              Guardar como plantilla
                            </Boton>
                          )}
                          <Boton variante="peligro" className="flex-1" onClick={() => quitar(b)}>
                            <Icono n="borrar" tam={18} className="mr-2 inline align-text-bottom" />
                            {delDia.length > 1 ? `Quitar turno ${b.turno}` : 'Quitar sesión'}
                          </Boton>
                        </div>
                      </div>
                    ))}
                    {delDia.length === 1 && t1.tipo !== 'descanso' && (
                      <Boton variante="texto" onClick={() => agregarTurno(fecha)}>
                        <Icono n="sumar" tam={18} className="mr-1.5 inline align-text-bottom" />
                        Agregar 2º turno este día
                      </Boton>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Pantalla>

      <CopiarAOtros
        abierta={copiando}
        onCerrar={() => setCopiando(false)}
        alumnoOrigen={alumnoId!}
        lunes={lunes}
        sesiones={sesiones.map((b) => aFila(b, ''))}
        nota={nota}
        onListo={(m) => setAviso(m)}
      />

      <div className="barra-fija fixed inset-x-0 bottom-0 z-20 border-t border-borde bg-superficie pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3">
        <div className="mx-auto w-full max-w-xl px-4 md:max-w-[86rem] md:px-8">
        {resultado && (
          <div className="mb-2">
            {resultado.ok ? <MensajeOk>{resultado.texto}</MensajeOk> : <MensajeError>{resultado.texto}</MensajeError>}
          </div>
        )}
        <div className="flex gap-2 md:justify-end">
          <Boton variante="borde" className="flex-1 md:min-w-56 md:flex-none" onClick={copiarWhatsApp}>
            <Icono n="copiar" tam={18} className="mr-2 hidden align-text-bottom sm:inline" />
            Copiar para WhatsApp
          </Boton>
          {plan?.estado === 'publicado' ? (
            <Boton variante="oscuro" className="flex-1 md:min-w-56 md:flex-none" onClick={() => publicar('borrador')} disabled={publicando}>
              {publicando ? 'Guardando…' : 'Pasar a borrador'}
            </Boton>
          ) : (
            <Boton className="flex-1 md:min-w-56 md:flex-none" onClick={() => publicar('publicado')} disabled={publicando}>
              {publicando ? 'Publicando…' : 'Publicar plan'}
            </Boton>
          )}
        </div>
        </div>
      </div>
    </div>
  )
}

function vacio(fecha: string, turno: 1 | 2, tipo: string): Borrador {
  return { clave: nuevaClave(), fecha, turno, tipo, resumen: '', distancia: '', duracion: '', ritmoMin: '', ritmoMax: '', fcMin: '', fcMax: '', estructura: '', notas: '', reps: '', repM: '', repMin: '', repMax: '', recSeg: '', recTipo: 'trote' }
}

/** Al vincular una carrera se completan solos el resumen, la distancia, el ritmo y la nota (si estaban vacíos). */
function camposCarrera(b: Borrador, c: Competencia): Partial<Borrador> {
  const km = c.distancia_km ? Number(c.distancia_km) : null
  const est = km && c.tiempo_objetivo_seg ? estrategiaCarrera(km, c.tiempo_objetivo_seg) : null
  const cambia = !!b.competenciaId && b.competenciaId !== c.id // pasa de una carrera a otra: se pisa lo anterior
  const libre = (v: string) => cambia || !v.trim() || v.trim().startsWith('🏁')
  return {
    competenciaId: c.id,
    resumen: libre(b.resumen) ? `🏁 ${c.nombre}` : b.resumen,
    distancia: (cambia || !b.distancia) && km ? String(km).replace('.', ',') : b.distancia,
    ...(est && (cambia || (!b.ritmoMin && !b.ritmoMax))
      ? { ritmoMin: formatoRitmo(Math.round(est.ritmo - 5)), ritmoMax: formatoRitmo(Math.round(est.ritmo + 5)) }
      : {}),
    notas:
      (cambia || !b.notas.trim()) && c.tiempo_objetivo_seg
        ? `Objetivo ${formatoDuracion(c.tiempo_objetivo_seg)}. Mirá el modo carrera en la app.`
        : b.notas,
  }
}

/** Día de Competición: qué carrera va a correr el alumno (o cargar una nueva para ese día). */
function BloqueCarrera({
  b,
  carreras,
  listo,
  onElegir,
  onNueva,
}: {
  b: Borrador
  carreras: Competencia[]
  listo: boolean
  onElegir: (c: Competencia | null) => void
  onNueva: (nombre: string, km: number | null) => Promise<string>
}) {
  const [nueva, setNueva] = useState(false)
  const [nombre, setNombre] = useState('')
  const [km, setKm] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  if (!listo)
    return (
      <p className="rounded-2xl border border-dashed border-borde p-3 text-sm text-texto-2">
        <Icono n="bandera" tam={18} className="mr-1.5 inline align-text-bottom" />
        Para vincular la carrera a este día falta activar la función en Supabase (SQL de tipos y competición).
      </p>
    )
  const elegida = carreras.find((c) => c.id === b.competenciaId) ?? null
  const desde = sumarDias(b.fecha, -14)
  const distanciaDias = (f: string) => Math.abs(new Date(f).getTime() - new Date(b.fecha).getTime())
  const opciones = carreras
    .filter((c) => c.fecha >= desde || c.id === b.competenciaId)
    .sort((x, y) => distanciaDias(x.fecha) - distanciaDias(y.fecha))
    .slice(0, 12)

  async function guardarNueva() {
    if (!nombre.trim()) return setError('Poné el nombre de la carrera.')
    const n = km.trim() ? leerNumero(km) : null
    if (km.trim() && (!n || n <= 0 || n > 400)) return setError('Revisá la distancia (en km).')
    setGuardando(true)
    const e = await onNueva(nombre.trim(), n)
    setGuardando(false)
    if (e) return setError(e)
    setNueva(false)
    setNombre('')
    setKm('')
    setError('')
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-parcial/60 bg-parcial/10 p-3">
      <legend className="px-1 text-sm font-semibold">
        <Icono n="bandera" tam={16} className="mr-1.5 inline align-text-bottom" />
        Carrera a realizar
      </legend>
      {opciones.length > 0 && (
        <Selector
          id={`carrera-${b.clave}`}
          label="Carrera"
          value={b.competenciaId ?? ''}
          onChange={(e) => onElegir(carreras.find((c) => c.id === e.target.value) ?? null)}
        >
          <option value="">Elegí la carrera…</option>
          {opciones.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} · {formatoFecha(c.fecha)}
              {c.distancia_km ? ` · ${formatoKm(Number(c.distancia_km))} km` : ''}
              {c.estado === 'propuesta' ? ' (propuesta)' : ''}
            </option>
          ))}
        </Selector>
      )}
      {opciones.length === 0 && !nueva && <p className="text-sm text-texto-2">Este alumno no tiene carreras cargadas para estas fechas.</p>}
      {elegida && (
        <div className="text-sm">
          <p>
            <b>{elegida.nombre}</b> · {formatoFecha(elegida.fecha)}
            {elegida.hora_largada ? ` · largada ${elegida.hora_largada.slice(0, 5)}` : ''}
            {elegida.lugar ? ` · ${elegida.lugar}` : ''}
          </p>
          {elegida.tiempo_objetivo_seg && <p className="text-texto-2">Objetivo: {formatoDuracion(elegida.tiempo_objetivo_seg)}</p>}
          {elegida.fecha !== b.fecha && <p className="font-semibold text-parcial-tinta">
            <Icono n="alerta" tam={16} className="mr-1.5 inline align-text-bottom" />Esta carrera es el {formatoFecha(elegida.fecha)}, no este día.</p>}
          {elegida.estado === 'propuesta' && <p className="text-texto-2">El alumno la propuso y todavía no la aprobaste (Competencias).</p>}
          <p className="mt-1 text-texto-2">El alumno ve el modo carrera (ritmos, estrategia y clima) desde este día del plan.</p>
        </div>
      )}
      {!b.competenciaId && opciones.length > 0 && <p className="text-sm font-semibold text-parcial-tinta">Falta elegir qué carrera corre.</p>}
      {nueva ? (
        <div className="flex flex-col gap-2 rounded-xl bg-superficie p-3">
          <p className="text-sm font-semibold">Nueva carrera para el {formatoFecha(b.fecha)}</p>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <Campo id={`nc-nombre-${b.clave}`} label="Nombre" placeholder="Ej: 10K Asunción" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Campo id={`nc-km-${b.clave}`} label="Km" placeholder="10" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />
          </div>
          <MensajeError>{error}</MensajeError>
          <div className="flex gap-2">
            <Boton className="flex-1" onClick={guardarNueva} disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar y vincular'}
            </Boton>
            <Boton variante="texto" onClick={() => (setNueva(false), setError(''))}>
              Cancelar
            </Boton>
          </div>
        </div>
      ) : (
        <Boton variante="texto" onClick={() => setNueva(true)}>
          <Icono n="sumar" tam={18} className="mr-1.5 inline align-text-bottom" />
          Cargar una carrera nueva para este día
        </Boton>
      )}
    </fieldset>
  )
}

// "520" → "5:20" mientras se tipea (teclado numérico del celular).
/** Rodaje: el entrenador carga solo la distancia. */
function CamposRodaje({ b, cambiar }: { b: Borrador; cambiar: (c: Partial<Borrador>) => void }) {
  // Lo que quedó de antes se muestra y se quita solo si el entrenador lo pide.
  const viejo = b.conDetalle
    ? [
        b.duracion && `${b.duracion} min`,
        (b.ritmoMin || b.ritmoMax) && `ritmo ${[...new Set([b.ritmoMin, b.ritmoMax].filter(Boolean))].join('–')}`,
        (b.fcMin || b.fcMax) && `pulso ${[...new Set([b.fcMin, b.fcMax].filter(Boolean))].join('–')}`,
        b.fartlek && 'fartlek',
        b.estructura.trim(),
      ].filter(Boolean)
    : []
  return (
    <div className="flex flex-col gap-1">
      <Campo
        id={`km-${b.clave}`}
        label="Distancia (km)"
        placeholder="10"
        inputMode="decimal"
        value={b.distancia}
        onChange={(e) => cambiar({ distancia: e.target.value, resumen: leerNumero(e.target.value) ? `${e.target.value.trim()} km` : '' })}
      />
      <p className="text-xs text-texto-2">Solo la distancia. El alumno carga el resto al terminar, con Garmin o a mano.</p>
      {viejo.length > 0 && (
        <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-fondo px-3 py-1 text-sm">
          <span>De antes: {viejo.join(' · ')}</span>
          {b.distancia.trim() && (
            <Boton variante="texto" className="shrink-0" onClick={() => cambiar({ conDetalle: false })}>
              Dejar solo km
            </Boton>
          )}
        </div>
      )}
    </div>
  )
}

function formatearRitmoTipeo(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 4)
  if (d.length <= 2) return d
  return `${d.slice(0, d.length - 2)}:${d.slice(-2)}`
}

const DISTANCIAS_REP = [200, 400, 600, 800, 1000, 1600, 2000]

/** Pista / series: repeticiones, distancia de cada una, tiempo por vuelta y recuperación. */
function BloqueReps({ b, cambiar }: { b: Borrador; cambiar: (c: Partial<Borrador>) => void }) {
  const reps = leerNumero(b.reps)
  const repM = leerNumero(b.repM)
  const vMin = leerDuracion(b.repMin)
  const vMax = leerDuracion(b.repMax)
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-borde bg-fondo p-3">
      <legend className="px-1 text-sm font-semibold">
        <Icono n="repetir" tam={16} className="mr-1.5 inline align-text-bottom" />
        Repeticiones
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <Campo id={`reps-${b.clave}`} label="Cantidad" placeholder="15" inputMode="numeric" value={b.reps} onChange={(e) => cambiar({ reps: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
        <Campo id={`repm-${b.clave}`} label="Distancia c/u (metros)" placeholder="400" inputMode="numeric" value={b.repM} onChange={(e) => cambiar({ repM: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DISTANCIAS_REP.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => cambiar({ repM: String(m) })}
            aria-pressed={b.repM === String(m)}
            className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${b.repM === String(m) ? 'border-azul bg-suave text-azul' : 'border-borde bg-superficie hover:border-azul'}`}
          >
            {m >= 1000 ? `${m / 1000} km` : `${m} m`}
          </button>
        ))}
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Tiempo por repetición</legend>
        <div className="flex items-center gap-2">
          <span className="text-sm">de</span>
          <input aria-label="Vuelta desde (más rápida)" placeholder="1:44" inputMode="numeric" className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono" value={b.repMin} onChange={(e) => cambiar({ repMin: formatearRitmoTipeo(e.target.value) })} />
          <span className="text-sm">a</span>
          <input aria-label="Vuelta hasta (más lenta)" placeholder="1:48" inputMode="numeric" className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono" value={b.repMax} onChange={(e) => cambiar({ repMax: formatearRitmoTipeo(e.target.value) })} />
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-sm font-medium">
          Recuperación
          <input aria-label="Tiempo de recuperación" placeholder="1:30" inputMode="numeric" className="min-h-12 w-24 min-w-0 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono" value={b.recSeg} onChange={(e) => cambiar({ recSeg: formatearRitmoTipeo(e.target.value) })} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REC_TIPOS.map((r) => (
            <button
              key={r.valor}
              type="button"
              aria-pressed={b.recTipo === r.valor}
              onClick={() => cambiar({ recTipo: r.valor })}
              className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${b.recTipo === r.valor ? 'border-azul bg-suave text-azul' : 'border-borde bg-superficie hover:border-azul'}`}
            >
              {r.texto}
            </button>
          ))}
        </div>
      </div>
      {reps && repM ? (
        <p className="text-sm text-texto-2">
          = <b className="text-tinta">{formatoKm(kmReps(reps, repM))} km</b> de repeticiones
          {vMin || vMax ? (
            <>
              {' '}
              · ritmo ≈ <b className="font-mono text-tinta">{formatoRango(vMin ? ritmoDeVuelta(vMin, repM) : null, vMax ? ritmoDeVuelta(vMax, repM) : null)}/km</b>
            </>
          ) : null}
          . La distancia, el resumen y el ritmo se completan solos si los dejás vacíos.
        </p>
      ) : (
        <p className="text-xs text-texto-2">El alumno va a cargar cuántas hizo y su vuelta promedio.</p>
      )}
    </fieldset>
  )
}
