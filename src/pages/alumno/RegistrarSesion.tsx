import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useMiAlumno } from '../../lib/alumno'
import { llamarFuncion } from '../../lib/api'
import { cargarCuerpo, formatoKcal, kcalSesion, type DatosCuerpo } from '../../lib/calorias'
import { notificar } from '../../lib/push'
import { esCompeticion, mensajeError } from '../../lib/consultas'
import { ciclosFartlek, leerCiclos, leerFartlek, resumenCiclos } from '../../lib/fartlek'
import { armarCiclos, ciclosATexto, fartlekDeCiclos, RegistroCiclos, textoACiclos, type CicloTexto } from '../../components/Fartlek'
import { DIAS, diaSemana } from '../../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoRitmo, leerDuracion, leerNumero, leerRitmo, tipearDuracion } from '../../lib/formato'
import type { Molestia, SesionPlan, SesionReg, Split } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { BotonCompartir, imagenDeSesion } from '../../components/Compartir'
import { useZapatillas } from '../../components/salud/Zapatillas'
import { compararVuelta, esIntervalos, kmReps, textoDistanciaRep, textoReps } from '../../lib/intervalos'
import { kmRecuperacion, leerBloques, resumenBloque, resumenPista, type BloquePista } from '../../lib/pista'
import { EditorPista } from '../../components/PistaVueltas'
import { Icono, type NombreIcono } from '../../components/Iconos'
import { ObjetivosSesion, useTipos } from '../../components/Semana'
import { AreaTexto, Boton, Campo, Cargando, EtiquetaTipo, MensajeError, Opciones, Pestanas, SinConexion, Tarjeta, Titulo } from '../../components/ui'

type DatosGarmin = {
  link: string
  titulo: string | null
  desnivel_m: number | null
  distancia_km: number
  duracion_seg: number
  ritmo_prom_seg: number
  fc_prom: number | null
  fc_max: number | null
  splits: Split[]
  datos_crudos: unknown
}

// Acepta el link solo o el mensaje entero que comparte la app de Garmin.
const linkGarmin = (texto: string) => {
  const id = texto.match(/garmin\.com\/[^\s]*?activity\/(\d{6,})/i)?.[1]
  return id ? `https://connect.garmin.com/modern/activity/${id}` : null
}

const SENSACIONES = [
  { valor: 1, texto: '1 · Muy mal' },
  { valor: 2, texto: '2 · Mal' },
  { valor: 3, texto: '3 · Normal' },
  { valor: 4, texto: '4 · Bien' },
  { valor: 5, texto: '5 · Excelente' },
]

export default function RegistrarSesion() {
  const { sesionId } = useParams()
  const { alumno } = useMiAlumno()
  const { tipo } = useTipos()
  const [sesion, setSesion] = useState<SesionPlan | null | undefined>(undefined)
  const [sinConexion, setSinConexion] = useState(false)
  const [intento, setIntento] = useState(0)
  const [existente, setExistente] = useState<SesionReg | null>(null)
  const [modo, setModo] = useState<'garmin' | 'manual'>('garmin')
  // Rodaje: distancia, tiempo, ritmo promedio y máximo, frecuencia cardíaca promedio y máxima, calorías, temperatura y elevación (obligatorios).
  // ritmoRod = lo que escribió el alumno; null = se calcula con la distancia y el tiempo.
  const [ritmoRod, setRitmoRod] = useState<string | null>(null)
  const [ritmoMax, setRitmoMax] = useState('')
  const [temperatura, setTemperatura] = useState('')
  const [elevacion, setElevacion] = useState('')
  // Rodaje sin reloj: no se piden ritmo máximo, pulso ni calorías (distinto del "sinReloj" de la pista).
  const [sinRelojRodaje, setSinRelojRodaje] = useState(false)
  // true = el tiempo lo calculó la app (se puede recalcular); false = lo escribió el alumno, vino del reloj o estaba guardado.
  const [tiempoAuto, setTiempoAuto] = useState(false)
  // Después del primer "Guardar" se marcan los campos con problemas.
  const [intentado, setIntentado] = useState(false)
  // Lo que ya se escribió en la base si el guardado quedó a medias.
  const guardadoParcial = useRef<object | null>(null)

  // Formulario
  const [distancia, setDistancia] = useState('')
  const [tiempo, setTiempo] = useState('')
  const [fcProm, setFcProm] = useState('')
  const [fcMax, setFcMax] = useState('')
  const [repsHechas, setRepsHechas] = useState('')
  const [vuelta, setVuelta] = useState('')
  const [calKm, setCalKm] = useState('')
  const [calMin, setCalMin] = useState('')
  const [aflKm, setAflKm] = useState('')
  const [aflMin, setAflMin] = useState('')
  // Pista vuelta por vuelta (el alumno arma los bloques al registrar).
  const [vueltaPorVuelta, setVueltaPorVuelta] = useState(false)
  const [bloquesPista, setBloquesPista] = useState<BloquePista[]>([])
  // Sin reloj (o con el GPS mal en la pista): la distancia sale de la pista y no se piden links.
  const [sinReloj, setSinReloj] = useState(false)
  const [ritmoSuave, setRitmoSuave] = useState(RITMO_SUAVE_BASE)
  // Fartlek: cambios de ritmo por tiempo (lo pide el plan o lo agrega el alumno).
  const [fkActivo, setFkActivo] = useState(false)
  const [ciclos, setCiclos] = useState<CicloTexto[]>([])
  // Calentamiento y afloje: también con su link de Garmin y su pulso.
  const [calLink, setCalLink] = useState('')
  const [calFcp, setCalFcp] = useState('')
  const [calFcm, setCalFcm] = useState('')
  const [aflLink, setAflLink] = useState('')
  const [aflFcp, setAflFcp] = useState('')
  const [aflFcm, setAflFcm] = useState('')
  const [calorias, setCalorias] = useState('')
  const [cuerpo, setCuerpo] = useState<DatosCuerpo | null>(null)
  const [sensacion, setSensacion] = useState<number | null>(null)
  const [molestia, setMolestia] = useState<Molestia | null>(null)
  const [comentario, setComentario] = useState('')
  const { lista: zapatillas } = useZapatillas(alumno.id)
  const [calzado, setCalzado] = useState<string | null | undefined>(undefined) // undefined = la principal

  // Garmin
  const [link, setLink] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const [garmin, setGarmin] = useState<DatosGarmin | null>(null)

  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    cargarCuerpo(alumno.id).then(setCuerpo)
    // Ritmo suave de cada uno (para pasar minutos de calentamiento a km): la mediana de sus
    // sesiones de 4 km o más, un poco más lenta. Sin datos, 6:30/km.
    supabase
      .from('sesiones_registradas')
      .select('distancia_km, ritmo_prom_seg')
      .eq('alumno_id', alumno.id)
      .order('fecha', { ascending: false })
      .limit(30)
      .then(({ data }) => {
        const ritmos = ((data ?? []) as { distancia_km: number | null; ritmo_prom_seg: number | null }[])
          .filter((x) => Number(x.distancia_km) >= 4 && x.ritmo_prom_seg && x.ritmo_prom_seg >= 180 && x.ritmo_prom_seg <= 600)
          .map((x) => x.ritmo_prom_seg!)
          .sort((a, b) => a - b)
        if (ritmos.length >= 3) setRitmoSuave(Math.min(600, Math.max(270, ritmos[Math.floor(ritmos.length / 2)] + 30)))
      })
  }, [alumno.id])

  useEffect(() => {
    ;(async () => {
      const [s, r] = await Promise.all([
        supabase.from('sesiones_planificadas').select('*').eq('id', sesionId!).maybeSingle(),
        supabase.from('sesiones_registradas').select('*').eq('sesion_planificada_id', sesionId!).maybeSingle(),
      ])
      // Sin conexión no se dice "no existe": se ofrece reintentar.
      if (s.error || r.error) {
        setSinConexion(true)
        return
      }
      setSinConexion(false)
      const plan = s.data as SesionPlan | null
      setSesion(plan)
      const reg = r.data as SesionReg | null
      if (plan?.reps) setRepsHechas(String(reg?.reps_hechas ?? plan.reps))
      if (reg?.rep_prom_seg) setVuelta(formatoDuracion(reg.rep_prom_seg))
      // Fartlek: las repeticiones que ya cargó; si el plan lo pide, se arma con su estructura.
      const cicReg = leerCiclos(reg?.fartlek)
      const fkPlan = leerFartlek(plan?.fartlek)
      if (cicReg.length) setCiclos(ciclosATexto(cicReg))
      else if (fkPlan) setCiclos(armarCiclos(ciclosFartlek(fkPlan).ciclos, fkPlan.rapido_seg, fkPlan.suave_seg))
      if (cicReg.length || fkPlan) setFkActivo(true)
      setExistente(reg)
      if (reg) {
        setDistancia(reg.distancia_km ? String(reg.distancia_km).replace('.', ',') : '')
        setTiempo(reg.duracion_seg ? formatoDuracion(reg.duracion_seg) : '')
        setFcProm(reg.fc_prom ? String(reg.fc_prom) : '')
        setFcMax(reg.fc_max ? String(reg.fc_max) : '')
        const txt = (n: number | null | undefined) => (n ? String(n).replace('.', ',') : '')
        setCalKm(txt(reg.calentamiento_km))
        setCalMin(txt(reg.calentamiento_min))
        setAflKm(txt(reg.afloje_km))
        setAflMin(txt(reg.afloje_min))
        setCalorias(reg.calorias ? String(reg.calorias) : '')
        const dc = reg.datos_crudos
        setRitmoMax(dc?.ritmo_max_seg ? formatoRitmo(dc.ritmo_max_seg) : '')
        setTemperatura(dc?.temperatura_c != null ? String(dc.temperatura_c).replace('.', ',') : '')
        setElevacion(dc?.desnivel_m != null ? String(dc.desnivel_m) : '')
        setSinRelojRodaje(!!dc?.sin_reloj)
        const bp = leerBloques(reg.pista_bloques)
        if (bp.length) {
          setBloquesPista(bp)
          setVueltaPorVuelta(true)
          if (!reg.garmin_url) setSinReloj(true)
        }
        setCalLink(reg.calentamiento_garmin_url ?? '')
        setCalFcp(reg.calentamiento_fc_prom ? String(reg.calentamiento_fc_prom) : '')
        setCalFcm(reg.calentamiento_fc_max ? String(reg.calentamiento_fc_max) : '')
        setAflLink(reg.afloje_garmin_url ?? '')
        setAflFcp(reg.afloje_fc_prom ? String(reg.afloje_fc_prom) : '')
        setAflFcm(reg.afloje_fc_max ? String(reg.afloje_fc_max) : '')
        setSensacion(reg.sensacion)
        setComentario(reg.comentario_alumno ?? '')
        setCalzado(reg.calzado_id ?? null)
        if (reg.garmin_url) setLink(reg.garmin_url)
        else setModo('manual')
        const m = await supabase.from('molestias_ciclo').select('nivel').eq('sesion_registrada_id', reg.id).maybeSingle()
        setMolestia((m.data?.nivel as Molestia) ?? null)
      }
      // Borrador: si quedó algo a medio cargar (más nuevo que lo guardado), se recupera.
      const b = leerBorrador(sesionId!)
      const guardadoEl = reg ? Date.parse((reg as { updated_at?: string; created_at?: string }).updated_at ?? (reg as { created_at?: string }).created_at ?? '') || 0 : 0
      if (b && b.t > guardadoEl) {
        const v = b.v
        setModo(v.modo); setDistancia(v.distancia); setTiempo(v.tiempo); setFcProm(v.fcProm); setFcMax(v.fcMax)
        setRepsHechas(v.repsHechas); setVuelta(v.vuelta); setCalKm(v.calKm); setCalMin(v.calMin); setAflKm(v.aflKm); setAflMin(v.aflMin)
        setVueltaPorVuelta(v.vueltaPorVuelta); setBloquesPista(leerBloques(v.bloquesPista)); setSinReloj(v.sinReloj)
        setFkActivo(v.fkActivo); setCiclos(Array.isArray(v.ciclos) ? v.ciclos : [])
        setCalLink(v.calLink); setCalFcp(v.calFcp); setCalFcm(v.calFcm); setAflLink(v.aflLink); setAflFcp(v.aflFcp); setAflFcm(v.aflFcm)
        setCalorias(v.calorias); setSensacion(v.sensacion); setMolestia(v.molestia); setComentario(v.comentario); setCalzado(v.calzado ?? undefined)
        setRitmoRod(v.ritmoRod ?? null); setRitmoMax(v.ritmoMax ?? ''); setTemperatura(v.temperatura ?? ''); setElevacion(v.elevacion ?? '')
        setSinRelojRodaje(!!v.sinRelojRodaje); setTiempoAuto(!!v.tiempoAuto)
        setRecuperado(true)
      }
      base.current = null
      setBorradorListo(true)
    })()
  }, [sesionId, intento])

  // Se guarda un borrador en el celular mientras se carga (por si se cierra la app o se corta la señal).
  const [borradorListo, setBorradorListo] = useState(false)
  const base = useRef<string | null>(null)
  const [recuperado, setRecuperado] = useState(false)
  const borrador: Borrador = {
    modo, distancia, tiempo, fcProm, fcMax, repsHechas, vuelta, calKm, calMin, aflKm, aflMin, vueltaPorVuelta, bloquesPista, sinReloj,
    fkActivo, ciclos, calLink, calFcp, calFcm, aflLink, aflFcp, aflFcm, calorias, sensacion, molestia, comentario, calzado: calzado ?? null,
    ritmoRod, ritmoMax, temperatura, elevacion, sinRelojRodaje, tiempoAuto,
  }
  const textoBorrador = JSON.stringify(borrador)
  useEffect(() => {
    if (!borradorListo || listo) return
    // Lo que se acaba de abrir es la base: solo se guarda borrador si se cambió algo.
    if (base.current === null) {
      base.current = textoBorrador
      return
    }
    if (textoBorrador === base.current) return
    const t = window.setTimeout(() => guardarBorrador(sesionId!, textoBorrador), 600)
    return () => window.clearTimeout(t)
  }, [textoBorrador, borradorListo, sesionId, listo])

  function descartarBorrador() {
    borrarBorrador(sesionId!)
    // Se vuelve a abrir la pantalla limpia, con lo que hay guardado.
    window.location.reload()
  }

  const enUso = (zapatillas ?? []).filter((z) => !z.retirada)
  const calzadoElegido = calzado === undefined ? (enUso.find((z) => z.principal)?.id ?? null) : calzado

  // Pista / series: con repeticiones hechas y vuelta promedio salen la distancia y el tiempo (sin recuperación).
  const conReps = !!(sesion?.reps && sesion.rep_m)
  const conBloques = vueltaPorVuelta && bloquesPista.some((b) => resumenBloque(b))

  // Al cargar vueltas, la distancia y el tiempo (sin recuperación) salen solos.
  function cambiarBloques(b: BloquePista[]) {
    setBloquesPista(b)
    const r = resumenPista(b)
    if (r.km > 0) {
      setDistancia(String(r.km).replace('.', ','))
      setTiempo(formatoDuracion(r.segundos))
      setTiempoAuto(true)
    }
  }
  // Si el profe dejó las repeticiones, se arranca con ese bloque (y su forma de recuperar).
  function empezarVueltas() {
    if (!bloquesPista.length && sesion?.reps && sesion.rep_m)
      setBloquesPista([{ distancia_m: sesion.rep_m, reps: Array.from({ length: sesion.reps }, () => ({ vueltas: [], rec_seg: null })), rec_modo: sesion.rec_tipo ?? null, rec_m: null }])
    setVueltaPorVuelta(true)
  }
  function corriSinReloj() {
    setSinReloj(true)
    setModo('manual')
    setGarmin(null)
    empezarVueltas()
  }
  // Con los ritmos de cada repetición, la distancia y el tiempo salen solos (si no los leyó Garmin).
  function cambiarCiclos(v: CicloTexto[]) {
    setCiclos(v)
    const r = resumenCiclos(textoACiclos(v))
    if (r.km > 0 && !garmin) {
      setRitmoRod(null)
      setDistancia(String(r.km).replace('.', ','))
      setTiempo(formatoDuracion(r.segTotal))
      setTiempoAuto(true)
    }
  }
  function cambiarReps(n: string, v: string) {
    setRepsHechas(n)
    setVuelta(v)
    const cant = leerNumero(n)
    const seg = leerDuracion(v)
    if (cant && sesion?.rep_m) setDistancia(String(kmReps(cant, sesion.rep_m)).replace('.', ','))
    if (cant && seg) {
      setTiempo(formatoDuracion(Math.round(cant * seg)))
      setTiempoAuto(true)
    }
  }

  const km = leerNumero(distancia)
  // Calentamiento y afloje: suman km, pero no cambian el ritmo de la parte principal.
  // Si solo se cargaron minutos, los km se estiman con el ritmo suave del alumno.
  const extraMin = (t: string) => (t.trim() ? leerNumero(t) : null)
  const estimarKm = (min: string) => {
    const m = extraMin(min)
    return m && m > 0 ? Math.round(((m * 60) / ritmoSuave) * 10) / 10 || null : null
  }
  const calEstimado = !calKm.trim() ? estimarKm(calMin) : null
  const aflEstimado = !aflKm.trim() ? estimarKm(aflMin) : null
  const extraKm = (t: string) => (t.trim() ? leerNumero(t) : null)
  const calKmFinal = extraKm(calKm) ?? calEstimado
  const aflKmFinal = extraKm(aflKm) ?? aflEstimado
  const recKm = conBloques ? kmRecuperacion(bloquesPista) : 0
  const totalKm = (km ?? 0) + (calKmFinal ?? 0) + (aflKmFinal ?? 0) + recKm
  const esPista = !!sesion && (esIntervalos(sesion.tipo) || conReps || vueltaPorVuelta)
  const seg = leerDuracion(tiempo)
  const ritmo = km && seg ? Math.round(seg / km) : null
  const esRodaje = sesion?.tipo === 'rodaje'
  const sinRelojActivo = esRodaje && sinRelojRodaje && modo === 'manual' && !sinReloj
  // Rodaje: con la distancia y el tiempo sale el ritmo; con la distancia y el ritmo sale el tiempo.
  // Un tiempo escrito por el alumno (o leído del reloj, o ya guardado) nunca se pisa.
  function cambiarRodaje(kmTexto: string, ritmoTexto: string | null) {
    const calculable = !tiempo.trim() || tiempoAuto
    setDistancia(kmTexto)
    // Con un tiempo fijo, al cambiar la distancia el ritmo vuelve a salir de los dos.
    setRitmoRod(!calculable && kmTexto !== distancia ? null : ritmoTexto)
    const k = leerNumero(kmTexto)
    const r = ritmoTexto ? leerRitmo(ritmoTexto) : null
    if (calculable && k && k > 0 && r) {
      setTiempo(formatoDuracion(Math.round(k * r)))
      setTiempoAuto(true)
    }
  }
  function cambiarTiempo(v: string) {
    setTiempo(tipearDuracion(v))
    setTiempoAuto(false)
    setRitmoRod(null)
  }
  const ritmoRodaje = ritmoRod ?? (ritmo ? formatoRitmo(ritmo) : '')
  const ritmoEscrito = ritmoRod ? leerRitmo(ritmoRod) : null
  const ritmoNoCoincide = !!(ritmoEscrito && ritmo && Math.abs(ritmoEscrito - ritmo) > 2)

  /** Lo que falta o está mal, por id de campo y en el orden de la pantalla. */
  function validar(): Record<string, string> {
    const e: Record<string, string> = {}
    const fueraDeRango = (v: string) => {
      const n = leerNumero(v)
      return !n || n < 40 || n > 240
    }
    if (!km || km <= 0) e['reg-km'] = 'Ingresá la distancia.'
    if (!seg || seg <= 0) e['reg-tiempo'] = tiempo.trim() ? 'Revisá el tiempo: por ejemplo 52:30 o 1:05:10 (los segundos van hasta 59).' : 'Ingresá el tiempo, por ejemplo 52:30 o 1:05:10.'
    else if (esRodaje && ritmo !== null && (ritmo < 150 || ritmo > 1200)) e['reg-tiempo'] = `Revisá el tiempo o la distancia: el ritmo da ${formatoRitmo(ritmo)} /km.`
    if (esRodaje) {
      if (!leerRitmo(ritmoRodaje)) e['reg-ritmo'] = 'Ingresá el ritmo promedio, por ejemplo 5:45.'
      if (!sinRelojActivo) {
        const max = leerRitmo(ritmoMax)
        if (!max) e['reg-ritmo-max'] = 'Ingresá tu ritmo más rápido, por ejemplo 4:50.'
        else if (ritmo && max > ritmo) e['reg-ritmo-max'] = 'Es el más rápido: no puede ser más lento que el promedio.'
      }
    }
    if (!sinRelojActivo) {
      if ((esRodaje || fcProm.trim()) && fueraDeRango(fcProm))
        e['reg-fcp'] = fcProm.trim() ? 'La frecuencia cardíaca va entre 40 y 240.' : 'Ingresá la frecuencia cardíaca promedio, por ejemplo 145.'
      if ((esRodaje || fcMax.trim()) && fueraDeRango(fcMax))
        e['reg-fcm'] = fcMax.trim() ? 'La frecuencia cardíaca va entre 40 y 240.' : 'Ingresá la frecuencia cardíaca máxima, por ejemplo 168.'
      else if (esRodaje && !e['reg-fcp'] && leerNumero(fcMax)! < leerNumero(fcProm)!) e['reg-fcm'] = 'La máxima no puede ser menor que la promedio.'
    }
    if (esRodaje) {
      const kcal = leerNumero(calorias)
      if (!sinRelojActivo && (!kcal || kcal > 10000)) e['reg-kcal'] = 'Ingresá las calorías.'
      const temp = leerNumero(temperatura)
      if (temp === null || temp < -20 || temp > 55) e['reg-temp'] = 'Ingresá la temperatura en grados, por ejemplo 28.'
      const elev = leerNumero(elevacion)
      if (elev === null || elev < 0 || elev > 9000) e['reg-elev'] = 'Ingresá la elevación en metros (si fue todo plano, poné 0).'
    }
    if (!sinRelojActivo) {
      for (const [id, v] of [['reg-cal-fcp', calFcp], ['reg-cal-fcm', calFcm], ['reg-afl-fcp', aflFcp], ['reg-afl-fcm', aflFcm]] as const) {
        if (v.trim() && fueraDeRango(v)) e[id] = 'La frecuencia cardíaca va entre 40 y 240.'
      }
    }
    return e
  }
  const errores: Record<string, string> = intentado ? validar() : {}
  const conError = Object.keys(errores)
  const estimadas =
    cuerpo && km && seg
      ? kcalSesion(
          { fecha: '', distancia_km: km, duracion_seg: seg, fc_prom: leerNumero(fcProm), calentamiento_km: calKmFinal, calentamiento_min: extraMin(calMin), afloje_km: aflKmFinal, afloje_min: extraMin(aflMin), calentamiento_fc_prom: calFcp ? leerNumero(calFcp) : null, afloje_fc_prom: aflFcp ? leerNumero(aflFcp) : null, recuperacion_km: recKm || null },
          cuerpo,
        ).kcal
      : null

  // Lee el resumen de Garmin y completa el formulario. El pulso no viene
  // (Garmin no lo comparte en el link público): se carga a mano si se quiere.
  async function leerGarmin(texto = link) {
    setError('')
    setGarmin(null)
    if (!linkGarmin(texto)) return setError('Pegá el link (o el mensaje) que comparte Garmin Connect.')
    setLeyendo(true)
    const r = await llamarFuncion<DatosGarmin>('leer-garmin', { url: texto.trim() })
    setLeyendo(false)
    if (r.error !== null) return setError(r.error)
    setGarmin(r.datos)
    // En pista manda la distancia de la pista: el GPS ahí suele marcar mal.
    if (conReps || conBloques) return
    setDistancia(String(r.datos.distancia_km).replace('.', ','))
    setTiempo(formatoDuracion(r.datos.duracion_seg))
    setTiempoAuto(false)
    setRitmoRod(null)
    if (r.datos.desnivel_m != null) setElevacion(String(r.datos.desnivel_m))
  }

  async function guardar() {
    setError('')
    setIntentado(true)
    const primero = Object.keys(validar())[0]
    if (primero) {
      // Espera a que se dibujen los mensajes para que el lector de pantalla los lea al enfocar.
      window.setTimeout(() => {
        const campo = document.getElementById(primero)
        const plegado = campo?.closest('details')
        if (plegado) plegado.open = true
        campo?.focus({ preventScroll: true })
        campo?.scrollIntoView({ block: 'center' })
      }, 0)
      return
    }
    if (!km || !seg) return
    if (!sensacion && !esRodaje) return setError('Elegí cómo te sentiste.')
    if (conReps && repsHechas.trim() && leerNumero(repsHechas) === null) return setError('Escribí cuántas repeticiones hiciste.')
    if (fkActivo && ciclos.length && !textoACiclos(ciclos).length)
      return setError('Completá el tiempo de carrera de cada repetición del fartlek (o tocá "No usar fartlek").')
    if (conBloques && bloquesPista.some((b) => b.rec_modo === 'trote' && !b.rec_m && b.reps.length > 1))
      return setError('Elegí cuántos metros trotaste en cada recuperación (o marcá "Caminando" o "Parado").')
    for (const [v, nombre] of [[calKm, 'los km del calentamiento'], [calMin, 'los minutos del calentamiento'], [aflKm, 'los km del afloje'], [aflMin, 'los minutos del afloje']] as const) {
      const n = v.trim() ? leerNumero(v) : null
      if (v.trim() && (!n || n <= 0)) return setError(`Revisá ${nombre}: tiene que ser un número mayor a cero.`)
    }
    // Sin reloj no se guarda nada de lo que sale del reloj.
    const delReloj = (v: string) => (!sinRelojActivo && v ? leerNumero(v) : null)
    const extrasParte = {
      calentamiento_garmin_url: sinRelojActivo ? null : linkGarmin(calLink),
      calentamiento_fc_prom: delReloj(calFcp),
      calentamiento_fc_max: delReloj(calFcm),
      afloje_garmin_url: sinRelojActivo ? null : linkGarmin(aflLink),
      afloje_fc_prom: delReloj(aflFcp),
      afloje_fc_max: delReloj(aflFcm),
    }
    // Lo que ya está en la base (incluido un intento anterior que quedó a medias).
    const previo = { ...existente, ...guardadoParcial.current } as Partial<SesionReg>
    const habiaParte = previo.calentamiento_garmin_url || previo.calentamiento_fc_prom || previo.calentamiento_fc_max || previo.afloje_garmin_url || previo.afloje_fc_prom || previo.afloje_fc_max
    const kcalFinal = sinRelojActivo ? '' : calorias
    // El link se guarda siempre que haya uno, aunque no se haya podido leer:
    // el entrenador lo abre para ver la actividad completa.
    const url = sinRelojActivo ? null : linkGarmin(link)
    const fkFinal = fkActivo ? fartlekDeCiclos(textoACiclos(ciclos)) : null
    const fila = {
      sesion_planificada_id: sesionId,
      alumno_id: alumno.id,
      origen: !sinRelojActivo && (garmin || (url && existente?.origen === 'garmin')) ? 'garmin' : 'manual',
      garmin_url: url,
      distancia_km: Math.round(km * 100) / 100,
      duracion_seg: seg,
      ritmo_prom_seg: ritmo,
      fc_prom: delReloj(fcProm),
      fc_max: delReloj(fcMax),
      reps_hechas: conReps && repsHechas.trim() ? Math.round(leerNumero(repsHechas) ?? 0) : null,
      rep_prom_seg: conReps ? leerDuracion(vuelta) : null,
      calentamiento_km: calKmFinal ? Math.round(calKmFinal * 100) / 100 : null,
      calentamiento_min: extraMin(calMin) ? Math.round(extraMin(calMin)!) : null,
      afloje_km: aflKmFinal ? Math.round(aflKmFinal * 100) / 100 : null,
      afloje_min: extraMin(aflMin) ? Math.round(extraMin(aflMin)!) : null,
      splits: sinRelojActivo ? [] : (existente?.splits ?? []),
      datos_crudos: esRodaje
        ? {
            ...(((sinRelojActivo ? null : garmin?.datos_crudos) ?? existente?.datos_crudos ?? {}) as object),
            desnivel_m: Math.round(leerNumero(elevacion)!),
            ritmo_max_seg: sinRelojActivo ? null : leerRitmo(ritmoMax),
            temperatura_c: leerNumero(temperatura),
            sin_reloj: sinRelojActivo,
          }
        : garmin
          ? garmin.datos_crudos
          : undefined,
      sensacion,
      comentario_alumno: comentario.trim() || null,
      calzado_id: calzadoElegido,
      // Solo si se cargó (así no falla si la base todavía no tiene la columna).
      ...(kcalFinal || previo.calorias ? { calorias: kcalFinal ? Math.round(leerNumero(kcalFinal) ?? 0) || null : null } : {}),
      ...(Object.values(extrasParte).some((v) => v !== null) || habiaParte ? extrasParte : {}),
      // Pista vuelta por vuelta: solo si se usó (o si ya estaba guardada, para poder borrarla).
      ...(conBloques || previo.pista_bloques ? { pista_bloques: conBloques ? bloquesPista : null } : {}),
      // Recuperaciones trotadas: solo si hay (así no falla si todavía no se corrió el SQL nuevo).
      ...(recKm > 0 || previo.recuperacion_km ? { recuperacion_km: recKm > 0 ? recKm : null } : {}),
      // Fartlek: solo si se usó (o si ya estaba guardado, para poder borrarlo).
      ...(fkFinal || previo.fartlek ? { fartlek: fkFinal } : {}),
      // Con un solo bloque, también quedan las repeticiones y la vuelta promedio.
      ...(conBloques && bloquesPista.length === 1 && resumenBloque(bloquesPista[0])
        ? { reps_hechas: resumenBloque(bloquesPista[0])!.hechas, rep_prom_seg: resumenBloque(bloquesPista[0])!.promedio }
        : {}),
    }
    setGuardando(true)
    try {
      const q = existente
        ? supabase.from('sesiones_registradas').update(fila).eq('id', existente.id).select('id').single()
        : // Si un intento anterior guardó la sesión y falló después, se actualiza en vez de duplicar.
          supabase.from('sesiones_registradas').upsert(fila, { onConflict: 'sesion_planificada_id' }).select('id').single()
      const { data, error } = await q
      if (error) throw error
      guardadoParcial.current = fila
      const regId = (data as { id: string }).id
      if (alumno.sexo === 'F') {
        if (molestia) {
          const { error: e2 } = await supabase.from('molestias_ciclo').upsert({ sesion_registrada_id: regId, alumno_id: alumno.id, nivel: molestia })
          if (e2) throw e2
        } else {
          await supabase.from('molestias_ciclo').delete().eq('sesion_registrada_id', regId)
        }
      }
      if (!existente) notificar({ tipo: 'sesion', sesion_planificada_id: sesionId! })
      borrarBorrador(sesionId!)
      setListo(true)
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setGuardando(false)
    }
  }

  if (sesion === undefined && sinConexion) return <SinConexion onReintentar={() => setIntento((n) => n + 1)} />
  if (sesion === undefined) return <Cargando pantalla />
  if (sesion === null)
    return (
      <Pantalla titulo="Registrar sesión" volver="/hoy">
        <MensajeError>No se encontró la sesión planificada.</MensajeError>
      </Pantalla>
    )

  if (listo)
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-4 text-center">
        <span className="grid h-20 w-20 animate-pop place-items-center rounded-3xl bg-ok/12 text-ok">
          <Icono n="ok" tam={44} />
        </span>
        <h1 className="font-titulo text-2xl font-bold">¡Sesión guardada!</h1>
        <p className="text-texto-2">
          {formatoKm(km!)} km · {formatoDuracion(seg!)} · {formatoRitmo(ritmo!)}/km
        </p>
        {totalKm > (km ?? 0) + 0.05 && (
          <p className="flex items-center gap-2 font-semibold">
            <Icono n="distancia" /> Total del día: <span className="font-mono">{formatoKm(totalKm)} km</span>
          </p>
        )}
        <p className="text-texto-2">Tu entrenador ya la puede ver y evaluar.</p>
        {sesion.competencia_id && (
          <Link to="/carreras" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-parcial px-3 font-semibold">
            <Icono n="trofeo" /> Cargá tu resultado oficial (tiempo y puesto)
          </Link>
        )}
        <BotonCompartir
          variante="primario"
          className="w-full"
          nombreArchivo="rivero-entrenamiento.png"
          etiqueta="Compartir mi entrenamiento"
          generar={(estilo) =>
            imagenDeSesion({
              estilo,
              planKm: sesion.distancia_km,
              registro: { pista_bloques: conBloques ? bloquesPista : null, reps_hechas: conReps ? leerNumero(repsHechas) : null, rep_prom_seg: conReps ? leerDuracion(vuelta) : null, rep_m: sesion.rep_m ?? null, fecha: sesion.fecha, distancia_km: km, calentamiento_km: calKmFinal, afloje_km: aflKmFinal, recuperacion_km: recKm || null, duracion_seg: seg, ritmo_prom_seg: ritmo, fc_prom: sinRelojActivo ? null : leerNumero(fcProm), sensacion, splits: sinRelojActivo ? [] : (garmin?.splits ?? existente?.splits ?? []), datos_crudos: esRodaje ? { desnivel_m: leerNumero(elevacion) } : garmin ? { desnivel_m: garmin.desnivel_m } : existente?.datos_crudos },
              tipo: tipo(sesion.tipo).nombre,
              titulo: sesion.resumen || tipo(sesion.tipo).nombre,
              nombre: alumno.nombre,
            })
          }
        />
        <Link to="/hoy" className="flex min-h-12 w-full items-center justify-center rounded-xl bg-azul font-semibold text-sobre-azul">
          Volver a Hoy
        </Link>
        <Link to="/semana" className="flex min-h-11 w-full items-center justify-center rounded-xl font-semibold text-azul">
          Ver mi semana
        </Link>
      </main>
    )

  const t = tipo(sesion.tipo)

  return (
    <Pantalla titulo={existente ? 'Editar sesión' : 'Registrar sesión'} volver="/hoy">
      {recuperado && (
        <p role="status" className="flex items-center gap-2 rounded-2xl border border-azul/40 bg-suave px-3 py-2 text-sm">
          <Icono n="info" className="text-azul" />
          <span className="flex-1">Recuperamos lo que estabas cargando. Revisalo y tocá Guardar.</span>
          <button type="button" onClick={descartarBorrador} className="min-h-11 min-w-11 shrink-0 font-semibold text-azul">
            Descartar
          </button>
        </p>
      )}
      <Tarjeta>
        <p className="text-sm text-texto-2">
          {DIAS[diaSemana(sesion.fecha)]} {formatoFecha(sesion.fecha)}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <EtiquetaTipo nombre={t.nombre} color={t.color} />
          <span className="font-semibold">{sesion.resumen || t.nombre}</span>
        </div>
        <div className="mt-2">
          <ObjetivosSesion s={sesion} />
        </div>
      </Tarjeta>

      {esPista && !sinReloj && (
        <button
          type="button"
          onClick={corriSinReloj}
          className="flex items-center gap-3 rounded-3xl border-2 border-dashed border-azul/50 bg-superficie p-3 text-left hover:border-azul"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-suave text-azul">
            <Icono n="cronometro" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">¿Corriste sin reloj o el GPS marcó mal?</span>
            <span className="block text-sm text-texto-2">Cargá solo tus tiempos: la distancia la calculamos con la pista.</span>
          </span>
          <Icono n="derecha" className="text-azul" />
        </button>
      )}

      {sinReloj && (
        <div className="flex flex-wrap items-start gap-3 rounded-3xl bg-ok/10 p-3 text-sm" role="status">
          <Icono n="distancia" className="text-ok" />
          <p className="min-w-0 flex-1 basis-48">
            <b>Sin reloj:</b> cargá el tiempo de cada repetición y cómo recuperaste. Los km salen solos con las medidas de la pista (400 m por vuelta).
          </p>
          <Boton variante="texto" className="!min-h-11 !px-2" onClick={() => setSinReloj(false)}>
            Tengo reloj
          </Boton>
        </div>
      )}

      {!sinReloj && (
        <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
          <div className="md:flex-1">
            <Pestanas
              valor={modo}
              onChange={setModo}
              opciones={[
                { valor: 'garmin', texto: 'Link de Garmin' },
                { valor: 'manual', texto: 'Carga manual' },
              ]}
            />
          </div>
          {esRodaje && (
            <label className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl border px-4 font-semibold md:flex-1 ${sinRelojActivo ? 'border-azul bg-suave text-azul' : 'border-borde bg-superficie'}`}>
              <input
                type="checkbox"
                className="h-5 w-5 accent-azul"
                checked={sinRelojRodaje && modo === 'manual'}
                onChange={(e) => {
                  setSinRelojRodaje(e.target.checked)
                  if (e.target.checked) setModo('manual')
                }}
              />
              Corrí sin reloj
            </label>
          )}
        </div>
      )}

      {modo === 'garmin' && !sinReloj && (
        <Tarjeta className="flex flex-col gap-3">
          <p className="text-sm text-texto-2">
            En la app <strong>Garmin Connect</strong>: abrí la actividad, tocá <strong>Compartir</strong> y después <strong>Copiar</strong>. Pegalo acá.
          </p>
          <AreaTexto
            id="garmin-link"
            label="Link o mensaje de Garmin"
            rows={2}
            placeholder="Consulta mi actividad… https://connect.garmin.com/modern/activity/…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onPaste={(e) => {
              // Al pegar, se lee solo.
              const pegado = e.clipboardData.getData('text')
              if (linkGarmin(pegado)) setTimeout(() => leerGarmin(pegado), 0)
            }}
          />
          <Boton variante="oscuro" onClick={() => leerGarmin()} disabled={leyendo}>
            {leyendo ? 'Leyendo…' : 'Leer'}
          </Boton>
          {garmin && (
            <div className="rounded-xl bg-ok/10 p-3 text-sm text-ok" role="status">
              <p className="flex items-center gap-1.5 font-semibold">
                <Icono n="ok" tam={18} /> Leído de Garmin{garmin.titulo ? `: ${garmin.titulo}` : ''}
              </p>
              <p className="font-mono text-tinta">
                {formatoKm(garmin.distancia_km)} km · {formatoDuracion(garmin.duracion_seg)} · {formatoRitmo(garmin.ritmo_prom_seg)}/km
                {garmin.desnivel_m ? ` · ↑${garmin.desnivel_m} m` : ''}
              </p>
              <p className="mt-1 text-texto-2">
                {esRodaje
                  ? 'Garmin no comparte en el link el ritmo máximo, la frecuencia cardíaca, las calorías ni la temperatura: completalos abajo.'
                  : conBloques || conReps
                  ? 'En pista usamos la distancia de tus repeticiones, no la del GPS. El link queda guardado para tu entrenador.'
                  : 'Revisá los datos abajo. El pulso no viene en el link: si querés, cargalo a mano.'}
              </p>
            </div>
          )}
          <p className="text-xs text-texto-2">
            La actividad tiene que ser pública. Si no se puede leer, completá los datos abajo: el link queda guardado igual para tu entrenador.
          </p>
        </Tarjeta>
      )}

      {fkActivo ? (
        <Tarjeta className="flex flex-col gap-3 !p-3 md:!p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold">
              <Icono n="repetir" className="text-azul" /> Fartlek · repetición por repetición
            </p>
            <Boton variante="texto" className="!min-h-11" onClick={() => setFkActivo(false)}>
              No usar
            </Boton>
          </div>
          <RegistroCiclos valor={ciclos} onChange={cambiarCiclos} objetivo={leerFartlek(sesion.fartlek)} />
        </Tarjeta>
      ) : (
        !esPista &&
        !esRodaje &&
        sesion.tipo !== 'descanso' &&
        !esCompeticion(sesion.tipo) && (
          <button
            type="button"
            onClick={() => setFkActivo(true)}
            className="flex items-center gap-3 rounded-3xl border border-dashed border-azul/50 bg-superficie p-3 text-left hover:border-azul"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-suave text-azul">
              <Icono n="repetir" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">¿Hiciste fartlek o cambios de ritmo?</span>
              <span className="block text-sm text-texto-2">Ej: 60′ alternando 3′ a 4:30 y 1′ a 5:30. Cargá cada tramo y su ritmo.</span>
            </span>
            <Icono n="derecha" className="text-azul" />
          </button>
        )
      )}

      {sesion && (esIntervalos(sesion.tipo) || vueltaPorVuelta) && (
        <Tarjeta className="flex flex-col gap-3 !p-3 md:!p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold">
              <Icono n="repetir" className="text-pista" /> Vuelta por vuelta
            </p>
            {vueltaPorVuelta && (
              <Boton variante="texto" className="!min-h-11" onClick={() => setVueltaPorVuelta(false)}>
                No usar
              </Boton>
            )}
          </div>
          {!vueltaPorVuelta ? (
            <>
              <p className="-mt-2 text-sm text-texto-2">Armá lo que hiciste (por ejemplo 6×800 y 4×400) y cargá el tiempo de cada vuelta de 400 m y tus recuperaciones.</p>
              <Boton onClick={empezarVueltas}>
                Cargar vuelta por vuelta
              </Boton>
            </>
          ) : (
            <>
              <EditorPista inicial={bloquesPista} onChange={cambiarBloques} />
              <p className="text-xs text-texto-2">La distancia y el tiempo de abajo se calculan solos con tus repeticiones (sin contar la recuperación).</p>
            </>
          )}
        </Tarjeta>
      )}

      {conReps && sesion && !vueltaPorVuelta && (
        <Tarjeta className="flex flex-col gap-3">
          <p className="flex items-center gap-2 font-semibold">
            <Icono n="repetir" className="text-pista" /> Repeticiones
          </p>
          <p className="-mt-2 text-sm text-texto-2">
            Objetivo: <b className="text-tinta">{textoReps(sesion)}</b>
          </p>
          <div className="grid grid-cols-2 items-start gap-3 max-sm:[&_label]:flex max-sm:[&_label]:min-h-10 max-sm:[&_label]:items-end">
            <Campo id="reg-reps" label="¿Cuántas hiciste?" inputMode="numeric" value={repsHechas} onChange={(e) => cambiarReps(e.target.value.replace(/\D/g, '').slice(0, 3), vuelta)} />
            <Campo id="reg-vuelta" label={`Vuelta promedio (${textoDistanciaRep(sesion.rep_m!)})`} placeholder="1:46" inputMode="numeric" value={vuelta} onChange={(e) => cambiarReps(repsHechas, formatearTiempoTipeo(e.target.value))} />
          </div>
          {(() => {
            const prom = leerDuracion(vuelta)
            const c = prom ? compararVuelta(prom, sesion.rep_seg_min, sesion.rep_seg_max) : null
            if (!c) return null
            return (
              <p className={`flex items-center gap-1.5 text-sm font-semibold ${c === 'en_rango' ? 'text-ok' : 'text-parcial-tinta'}`}>
                <Icono n={c === 'en_rango' ? 'ok' : c === 'rapido' ? 'rayo' : 'reloj'} tam={18} />
                {c === 'en_rango' ? 'Dentro del objetivo' : c === 'rapido' ? 'Más rápido que el objetivo' : 'Más lento que el objetivo'}
              </p>
            )
          })()}
          <p className="text-xs text-texto-2">
            La distancia y el tiempo de abajo se calculan solos con tus repeticiones (sin contar la recuperación). Si hiciste algo distinto, corregilos.
            {garmin && ' El link de Garmin quedó guardado, pero su total incluye las recuperaciones: por eso no lo usamos para el ritmo.'}
          </p>
        </Tarjeta>
      )}

      {esRodaje ? (
        <Tarjeta className="flex flex-col gap-3">
          <Titulo>Datos de la sesión</Titulo>
          <p className="-mt-3 text-sm text-texto-2">
            {sinRelojActivo ? 'Cargá distancia, tiempo, temperatura y elevación.' : 'Todos los datos son obligatorios.'} El ritmo promedio se calcula solo con la distancia y el tiempo.
          </p>
          <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-3 max-sm:[&_label]:flex max-sm:[&_label]:min-h-10 max-sm:[&_label]:items-end">
            <Campo id="reg-km" label="Distancia (km)" placeholder="10" inputMode="decimal" value={distancia} error={errores['reg-km']} onChange={(e) => cambiarRodaje(e.target.value, ritmoRod)} />
            <Campo id="reg-tiempo" label="Tiempo" placeholder="52:30" inputMode="numeric" value={tiempo} error={errores['reg-tiempo']} onChange={(e) => cambiarTiempo(e.target.value)} />
            <Campo
              id="reg-ritmo"
              label="Ritmo promedio (min/km)"
              placeholder="5:45"
              inputMode="numeric"
              value={ritmoRodaje}
              error={errores['reg-ritmo']}
              ayuda={ritmoNoCoincide ? `Con tu distancia y tiempo da ${formatoRitmo(ritmo!)}. Si el tiempo está mal, corregilo.` : undefined}
              onChange={(e) => cambiarRodaje(distancia, formatearTiempoTipeo(e.target.value))}
            />
            {!sinRelojActivo && (
              <>
                <Campo id="reg-ritmo-max" label="Ritmo máximo (el más rápido)" placeholder="4:50" inputMode="numeric" value={ritmoMax} error={errores['reg-ritmo-max']} onChange={(e) => setRitmoMax(formatearTiempoTipeo(e.target.value))} />
                <Campo id="reg-fcp" label="Frecuencia cardíaca promedio" placeholder="145" inputMode="numeric" value={fcProm} error={errores['reg-fcp']} onChange={(e) => setFcProm(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <Campo id="reg-fcm" label="Frecuencia cardíaca máxima" placeholder="168" inputMode="numeric" value={fcMax} error={errores['reg-fcm']} onChange={(e) => setFcMax(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <Campo id="reg-kcal" label="Calorías (kcal)" placeholder={estimadas ? `≈ ${estimadas}` : '600'} inputMode="numeric" value={calorias} error={errores['reg-kcal']} onChange={(e) => setCalorias(e.target.value.replace(/\D/g, '').slice(0, 5))} />
              </>
            )}
            <Campo id="reg-temp" label="Temperatura (°C)" placeholder="28" inputMode="decimal" value={temperatura} error={errores['reg-temp']} onChange={(e) => setTemperatura(e.target.value)} />
            <Campo id="reg-elev" label="Elevación (m)" placeholder="45" inputMode="numeric" value={elevacion} error={errores['reg-elev']} onChange={(e) => setElevacion(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          </div>
          <p className="text-xs text-texto-2">
            Si corriste en plano, poné 0 en elevación.{estimadas && !calorias && !sinRelojActivo ? ` Si no tenés las calorías, nuestro estimado es ${estimadas}.` : ''}
          </p>
        </Tarjeta>
      ) : (
        <Tarjeta className="flex flex-col gap-3">
      <Titulo>Datos de la sesión</Titulo>
      <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-4 max-sm:[&_label]:flex max-sm:[&_label]:min-h-10 max-sm:[&_label]:items-end">
        <Campo id="reg-km" label={conReps ? 'Distancia de las repeticiones (km)' : 'Distancia principal (km)'} inputMode="decimal" value={distancia} error={errores['reg-km']} onChange={(e) => setDistancia(e.target.value)} />
        <Campo id="reg-tiempo" label={conReps ? 'Tiempo sin recuperación' : 'Tiempo'} placeholder="52:30" inputMode="numeric" value={tiempo} error={errores['reg-tiempo']} onChange={(e) => cambiarTiempo(e.target.value)} />
        <Campo id="reg-fcp" label="FC promedio" inputMode="numeric" value={fcProm} error={errores['reg-fcp']} onChange={(e) => setFcProm(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        <Campo id="reg-fcm" label="FC máxima" inputMode="numeric" value={fcMax} error={errores['reg-fcm']} onChange={(e) => setFcMax(e.target.value.replace(/\D/g, '').slice(0, 3))} />
      </div>
      <p className="text-sm" aria-live="polite">
        Ritmo: <strong className="font-mono">{ritmo ? `${formatoRitmo(ritmo)}/km` : '—'}</strong> <span className="text-texto-2">(se calcula solo)</span>
      </p>
      <Campo
        id="reg-kcal"
        label="Calorías (opcional, si tu reloj las muestra)"
        inputMode="numeric"
        placeholder={estimadas ? `≈ ${estimadas}` : ''}
        ayuda={estimadas && !calorias ? `Si lo dejás vacío, usamos un estimado: ≈ ${formatoKcal(estimadas)}.` : undefined}
        value={calorias}
        onChange={(e) => setCalorias(e.target.value.replace(/\D/g, '').slice(0, 5))}
      />
        </Tarjeta>
      )}

      <details className="group rounded-3xl border border-borde bg-superficie p-3 md:p-5" open={!!(calKm || calMin || aflKm || aflMin || calLink || aflLink || sinReloj)}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          <Icono n="fuego" className="text-azul" />
          <span className="flex-1">
            Calentamiento y afloje <span className="font-normal text-texto-2">(opcional)</span>
          </span>
          <Icono n="abajo" className="text-texto-2 group-open:rotate-180" />
        </summary>
        <p className="mt-1 text-xs text-texto-2">
          Si los hiciste aparte de la parte principal, cargalos acá: suman a tus km de la semana, pero no cambian el ritmo de la sesión.
          {esPista && ' Sin reloj: poné las vueltas a la pista, o solo los minutos y calculamos los km con tu ritmo suave.'}
        </p>
        <ParteExtra
          id="cal"
          pista={esPista}
          sinReloj={sinReloj}
          sinPulso={sinRelojActivo}
          errores={errores}
          estimado={calEstimado}
          ritmoSuave={ritmoSuave}
          icono="fuego"
          titulo="Calentamiento"
          km={calKm}
          setKm={setCalKm}
          min={calMin}
          setMin={setCalMin}
          link={calLink}
          setLink={setCalLink}
          fcp={calFcp}
          setFcp={setCalFcp}
          fcm={calFcm}
          setFcm={setCalFcm}
        />
        <ParteExtra
          id="afl"
          pista={esPista}
          sinReloj={sinReloj}
          sinPulso={sinRelojActivo}
          errores={errores}
          estimado={aflEstimado}
          ritmoSuave={ritmoSuave}
          icono="descanso"
          titulo="Afloje / enfriamiento"
          km={aflKm}
          setKm={setAflKm}
          min={aflMin}
          setMin={setAflMin}
          link={aflLink}
          setLink={setAflLink}
          fcp={aflFcp}
          setFcp={setAflFcp}
          fcm={aflFcm}
          setFcm={setAflFcm}
        />
        {totalKm > (km ?? 0) && !esPista && (
          <p className="mt-2 text-sm">
            Total corrido: <strong className="font-mono">{formatoKm(totalKm)} km</strong>
          </p>
        )}
      </details>

      {esPista && totalKm > 0 && (
        <TotalDelDia
          partes={[
            { icono: 'fuego', texto: 'Calentamiento', km: calKmFinal, estimado: !!calEstimado },
            { icono: 'distancia', texto: conBloques || conReps ? 'Series' : 'Parte principal', km },
            { icono: 'repetir', texto: 'Recuperaciones trotadas', km: recKm || null },
            { icono: 'descanso', texto: 'Afloje', km: aflKmFinal, estimado: !!aflEstimado },
          ]}
          total={totalKm}
        />
      )}

      <Tarjeta className="flex flex-col gap-4">
      <Titulo>Cómo te fue</Titulo>
      <Opciones label={esRodaje ? '¿Cómo te sentiste? (opcional)' : '¿Cómo te sentiste?'} valor={sensacion} onChange={setSensacion} opciones={SENSACIONES} />

      {enUso.length > 0 && (
        <Opciones
          label="Zapatillas"
          valor={calzadoElegido ?? 'ninguna'}
          onChange={(v) => setCalzado(v === 'ninguna' ? null : v)}
          opciones={[...enUso.map((z) => ({ valor: z.id, texto: z.nombre })), { valor: 'ninguna', texto: 'Otras' }]}
        />
      )}

      {alumno.sexo === 'F' && (
        <div>
          <Opciones
            label="Molestias del ciclo hoy (opcional)"
            valor={molestia}
            onChange={(v) => setMolestia(v === molestia ? null : v)}
            opciones={[
              { valor: 'ninguna', texto: 'Ninguna', color: 'var(--color-ciclo)' },
              { valor: 'leves', texto: 'Leves', color: 'var(--color-ciclo)' },
              { valor: 'fuertes', texto: 'Fuertes', color: 'var(--color-ciclo)' },
            ]}
            className="[&_button[aria-pressed=true]]:!text-superficie"
          />
          <p className="mt-1 text-xs text-texto-2">Tu entrenador lo ve solo si compartís tu ciclo.</p>
        </div>
      )}

      <AreaTexto id="reg-comentario" label="Comentario (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} />
      </Tarjeta>
      {/* Queda pegado abajo; en el celular, mientras se escribe vuelve a su lugar para no tapar campos. */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-borde bg-fondo/95 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 md:-mx-8 md:items-end md:px-8 pointer-coarse:[body:has(:is(input:not([type=checkbox]),textarea):focus)_&]:static">
        <div className="md:self-stretch">
          <MensajeError>
            {conError.length > 0 ? `Falta completar o revisar: ${conError.map((id) => NOMBRE_CAMPO[id]).join(', ')}.` : error}
          </MensajeError>
        </div>
        <Boton onClick={guardar} disabled={guardando} className="min-h-13 w-full md:w-80">
          {guardando ? 'Guardando…' : 'Guardar sesión'}
        </Boton>
      </div>
    </Pantalla>
  )
}

// "146" → "1:46" mientras se tipea.
function formatearTiempoTipeo(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 4)
  if (d.length <= 2) return d
  return `${d.slice(0, d.length - 2)}:${d.slice(-2)}`
}

/** Calentamiento + series + recuperaciones + afloje = total del día (en pista). */
function TotalDelDia({ partes, total }: { partes: { icono: NombreIcono; texto: string; km: number | null; estimado?: boolean }[]; total: number }) {
  const con = partes.filter((x) => x.km && x.km > 0)
  return (
    <Tarjeta>
      <p className="flex items-center gap-2 font-semibold">
        <Icono n="distancia" className="text-azul" /> Total del día
      </p>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {con.map((x) => (
          <li key={x.texto} className="flex justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Icono n={x.icono} tam={16} className="text-texto-2" />
              {x.texto}
              {x.estimado && <span className="text-xs text-texto-2"> (estimado)</span>}
            </span>
            <span className="font-mono">{formatoKm(x.km!)} km</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex items-baseline justify-between border-t border-borde pt-2">
        <span className="font-semibold">Total corrido</span>
        <strong className="font-titulo text-2xl font-bold">{formatoKm(total)} km</strong>
      </p>
      <p className="mt-1 text-xs text-texto-2">Esto suma a tus km de la semana. El ritmo es solo el de las series.</p>
    </Tarjeta>
  )
}

const NOMBRE_CAMPO: Record<string, string> = {
  'reg-km': 'distancia',
  'reg-tiempo': 'tiempo',
  'reg-ritmo': 'ritmo promedio',
  'reg-ritmo-max': 'ritmo máximo',
  'reg-fcp': 'FC promedio',
  'reg-fcm': 'FC máxima',
  'reg-kcal': 'calorías',
  'reg-temp': 'temperatura',
  'reg-elev': 'elevación',
  'reg-cal-fcp': 'FC promedio del calentamiento',
  'reg-cal-fcm': 'FC máxima del calentamiento',
  'reg-afl-fcp': 'FC promedio del afloje',
  'reg-afl-fcm': 'FC máxima del afloje',
}

const RITMO_SUAVE_BASE = 390 // 6:30/km, si todavía no hay sesiones para calcularlo

/** Calentamiento o afloje: km (o vueltas a la pista) y minutos, link de Garmin (completa km y min) y pulso. */
function ParteExtra(p: {
  id: string
  pista: boolean
  sinReloj: boolean
  /** Rodaje sin reloj: sin link de Garmin ni pulso. */
  sinPulso: boolean
  errores: Record<string, string>
  estimado: number | null
  ritmoSuave: number
  icono: NombreIcono
  titulo: string
  km: string
  setKm: (v: string) => void
  min: string
  setMin: (v: string) => void
  link: string
  setLink: (v: string) => void
  fcp: string
  setFcp: (v: string) => void
  fcm: string
  setFcm: (v: string) => void
}) {
  const [leyendo, setLeyendo] = useState(false)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')

  async function leer() {
    setError('')
    setAviso('')
    if (!linkGarmin(p.link)) return setError('Pegá el link (o el mensaje) que comparte Garmin Connect.')
    setLeyendo(true)
    const r = await llamarFuncion<DatosGarmin>('leer-garmin', { url: p.link.trim() })
    setLeyendo(false)
    if (r.error !== null) return setError(r.error)
    p.setLink(r.datos.link)
    p.setKm(String(r.datos.distancia_km).replace('.', ','))
    p.setMin(String(Math.max(1, Math.round(r.datos.duracion_seg / 60))))
    setAviso(`Leído: ${formatoKm(r.datos.distancia_km)} km en ${formatoDuracion(r.datos.duracion_seg)}. El pulso no viene en el link: cargalo a mano si querés.`)
  }

  const conGarmin = !!linkGarmin(p.link)
  // Vueltas a la pista ↔ km (400 m cada una). Solo se muestra un número entero de vueltas.
  const kmNum = p.km.trim() ? leerNumero(p.km) : null
  const vueltas = kmNum ? kmNum / 0.4 : null
  const textoVueltas = vueltas && Math.abs(vueltas - Math.round(vueltas)) < 0.01 ? String(Math.round(vueltas)) : ''
  const ponerVueltas = (n: number) => p.setKm(n > 0 ? String(Math.round(n * 0.4 * 100) / 100).replace('.', ',') : '')
  return (
    <fieldset className="mt-3 flex flex-col gap-2 rounded-xl bg-fondo p-3">
      <legend className="sr-only">{p.titulo}</legend>
      <p className="flex items-center gap-2 font-semibold">
        <Icono n={p.icono} tam={20} className="text-azul" /> {p.titulo}
      </p>
      {!p.sinReloj && !p.sinPulso && (
        <div className="flex items-end gap-2">
          <Campo id={`reg-${p.id}-link`} className="flex-1" label="Link de Garmin (opcional)" placeholder="https://connect.garmin.com/…" value={p.link} onChange={(e) => p.setLink(e.target.value)} />
          <Boton variante="borde" onClick={leer} disabled={leyendo || !p.link.trim()}>
            {leyendo ? 'Leyendo…' : 'Leer'}
          </Boton>
        </div>
      )}
      {aviso && <p className="text-sm font-semibold text-ok">{aviso}</p>}
      <MensajeError>{error}</MensajeError>
      {p.pista && (
        <div className="flex items-center gap-2">
          <span className="flex-1 text-sm font-medium">Vueltas a la pista</span>
          <Boton variante="borde" className="!min-h-11 !px-3" aria-label="Una vuelta menos" onClick={() => ponerVueltas(Math.max(0, Math.round(vueltas ?? 0) - 1))}>
            −
          </Boton>
          <input
            id={`reg-${p.id}-vueltas`}
            inputMode="numeric"
            aria-label={`Vueltas a la pista (${p.titulo})`}
            className="min-h-11 w-14 rounded-xl border border-borde bg-superficie text-center font-mono text-lg"
            placeholder="0"
            value={textoVueltas}
            onChange={(e) => ponerVueltas(Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || 0)}
          />
          <Boton variante="borde" className="!min-h-11 !px-3" aria-label="Una vuelta más" onClick={() => ponerVueltas(Math.round(vueltas ?? 0) + 1)}>
            +
          </Boton>
        </div>
      )}
      <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-4">
        <Campo id={`reg-${p.id}-km`} label="Km" inputMode="decimal" placeholder={p.estimado ? `≈ ${formatoKm(p.estimado)}` : ''} value={p.km} onChange={(e) => p.setKm(e.target.value)} />
        <Campo id={`reg-${p.id}-min`} label="Minutos" inputMode="numeric" value={p.min} onChange={(e) => p.setMin(e.target.value.replace(/\D/g, ''))} />
        {!p.sinPulso && (
          <>
            <Campo id={`reg-${p.id}-fcp`} label="FC promedio" inputMode="numeric" value={p.fcp} error={p.errores[`reg-${p.id}-fcp`]} onChange={(e) => p.setFcp(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            <Campo id={`reg-${p.id}-fcm`} label="FC máxima" inputMode="numeric" value={p.fcm} error={p.errores[`reg-${p.id}-fcm`]} onChange={(e) => p.setFcm(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          </>
        )}
      </div>
      {p.estimado && (
        <p className="text-xs font-semibold text-azul">
          ≈ {formatoKm(p.estimado)} km estimados con tu ritmo suave ({formatoRitmo(p.ritmoSuave)}/km). Si sabés los km o las vueltas, cargalos.
        </p>
      )}
      {conGarmin && !aviso && !p.sinReloj && !p.sinPulso && <p className="text-xs text-texto-2">Tocá Leer para completar los km y los minutos desde Garmin.</p>}
    </fieldset>
  )
}
// ---------- Borrador en el celular ----------
type Borrador = {
  modo: 'garmin' | 'manual'
  distancia: string
  tiempo: string
  fcProm: string
  fcMax: string
  repsHechas: string
  vuelta: string
  calKm: string
  calMin: string
  aflKm: string
  aflMin: string
  vueltaPorVuelta: boolean
  bloquesPista: BloquePista[]
  sinReloj: boolean
  fkActivo: boolean
  ciclos: CicloTexto[]
  calLink: string
  calFcp: string
  calFcm: string
  aflLink: string
  aflFcp: string
  aflFcm: string
  calorias: string
  sensacion: number | null
  molestia: Molestia | null
  comentario: string
  calzado: string | null
  // Rodaje (los borradores viejos no los tienen).
  ritmoRod?: string | null
  ritmoMax?: string
  temperatura?: string
  elevacion?: string
  sinRelojRodaje?: boolean
  tiempoAuto?: boolean
}
const claveBorrador = (id: string) => `rivero-borrador-${id}`
// Se descartan los de más de 7 días: ya no sirven.
const VIDA_BORRADOR = 7 * 24 * 3600 * 1000

function leerBorrador(id: string): { t: number; v: Borrador } | null {
  try {
    const x = JSON.parse(localStorage.getItem(claveBorrador(id)) ?? 'null') as { t?: unknown; v?: unknown } | null
    if (!x || typeof x.t !== 'number' || !x.v || typeof x.v !== 'object' || Date.now() - x.t > VIDA_BORRADOR) return null
    return { t: x.t, v: x.v as Borrador }
  } catch {
    return null
  }
}
function guardarBorrador(id: string, texto: string) {
  try {
    localStorage.setItem(claveBorrador(id), `{"t":${Date.now()},"v":${texto}}`)
  } catch {
    /* sin espacio: no pasa nada */
  }
}
function borrarBorrador(id: string) {
  try {
    localStorage.removeItem(claveBorrador(id))
  } catch {
    /* sin almacenamiento */
  }
}