import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/consultas'
import { DIAS, diaSemana, hoyPY, sumarDias } from '../lib/fechas'
import { formatoDuracion, formatoFecha, formatoRitmo, leerDuracion, leerNumero, leerRitmo, tipearDuracion } from '../lib/formato'
import { DEPORTES, nombreActividad, textoDistancia, type ActividadExtra, type Deporte } from '../lib/extras'
import { AreaTexto, Boton, Campo, Hoja, MensajeError, Opciones } from './ui'
import { Icono } from './Iconos'

const SENSACIONES = [
  { valor: 1, texto: '😣' },
  { valor: 2, texto: '😕' },
  { valor: 3, texto: '🙂' },
  { valor: 4, texto: '😄' },
  { valor: 5, texto: '🤩' },
]

const EXTRA_GUARDADA = 'rivero:extra-guardada'

/** Avisa a las pantallas abiertas cuando se guarda una actividad desde cualquier lado (también el botón "+"). */
export function useAlGuardarExtra(alGuardar: () => void) {
  const fn = useRef(alGuardar)
  fn.current = alGuardar
  useEffect(() => {
    const oir = () => fn.current()
    window.addEventListener(EXTRA_GUARDADA, oir)
    return () => window.removeEventListener(EXTRA_GUARDADA, oir)
  }, [])
}

/** Una actividad extra en forma de etiqueta: "🏊 Natación · 45 min · 1.500 m". */
export function ChipExtra({ a, onBorrar }: { a: ActividadExtra; onBorrar?: () => void }) {
  const partes = [`${a.duracion_min} min`, textoDistancia(a), a.ritmo_seg ? `${formatoRitmo(a.ritmo_seg)}/km` : null, a.fc_prom ? `FC ${a.fc_prom}` : null, a.sensacion ? SENSACIONES[a.sensacion - 1].texto : null].filter(Boolean)
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-pista/25 bg-pista/10 px-3 py-2 text-sm">
      <div className="min-w-0 flex-1 break-words">
        <p>
          <span aria-hidden="true">{DEPORTES[a.deporte].emoji}</span> <b>{nombreActividad(a)}</b>
          <span className="text-texto-2"> · {partes.join(' · ')}</span>
        </p>
        {a.comentario && <p className="text-texto-2">{a.comentario}</p>}
      </div>
      {onBorrar && (
        <button type="button" className="-my-1 -mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-texto-2 hover:text-mal" onClick={onBorrar} aria-label={`Borrar ${nombreActividad(a)}`} title="Borrar">
          <Icono n="borrar" tam={18} />
        </button>
      )}
    </div>
  )
}

/** Cargar una actividad extra: natación, bici, gimnasio… (no la planifica el entrenador). */
export function FormExtra({
  alumnoId,
  fecha,
  abierta,
  onCerrar,
  onListo,
  deporteInicial = null,
}: {
  alumnoId: string
  fecha: string
  abierta: boolean
  onCerrar: () => void
  onListo: () => void
  deporteInicial?: Deporte | null
}) {
  const hoy = hoyPY()
  const [dia, setDia] = useState(fecha)
  const [deporte, setDeporte] = useState<Deporte | null>(null)
  const [nombre, setNombre] = useState('')
  const [minutos, setMinutos] = useState('')
  const [ritmo, setRitmo] = useState('')
  const [distancia, setDistancia] = useState('')
  const [fc, setFc] = useState('')
  const [kcal, setKcal] = useState('')
  const [sensacion, setSensacion] = useState<number | null>(null)
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState(false)

  useEffect(() => {
    if (!guardado) return
    const t = window.setTimeout(() => setGuardado(false), 3000)
    return () => window.clearTimeout(t)
  }, [guardado])

  // Tocar afuera, ✕ o "atrás" no descarta lo escrito sin preguntar.
  function intentarCerrar() {
    const escrito = [nombre, minutos, ritmo, distancia, fc, kcal, comentario].some((x) => x.trim()) || sensacion !== null
    if (escrito && !window.confirm('¿Descartar lo que escribiste?')) return false
    onCerrar()
    return true
  }

  useEffect(() => {
    if (!abierta) return
    setGuardado(false)
    setDia(fecha)
    setDeporte(deporteInicial)
    setRitmo('')
    setNombre('')
    setMinutos('')
    setDistancia('')
    setFc('')
    setKcal('')
    setSensacion(null)
    setComentario('')
    setError('')
  }, [abierta, fecha, deporteInicial])

  const unidad = deporte ? DEPORTES[deporte].distancia : null
  const esCarrera = deporte === 'carrera'
  // Carrera: con dos de los tres datos (tiempo, distancia, ritmo) sale el tercero.
  const segC = esCarrera ? leerDuracion(minutos) : null
  const kmC = esCarrera ? leerNumero(distancia) : null
  const ritC = esCarrera ? leerRitmo(ritmo) : null
  const calc = {
    ritmo: !ritC && segC && kmC ? Math.round(segC / kmC) : null,
    km: !kmC && segC && ritC ? Math.round((segC / ritC) * 100) / 100 : null,
    seg: !segC && kmC && ritC ? Math.round(kmC * ritC) : null,
  }

  async function guardar() {
    setError('')
    if (!deporte) return setError('Elegí la actividad.')
    if (esCarrera && minutos.trim() && !segC) return setError('Revisá el tiempo, por ejemplo 45:30 (los segundos van hasta 59).')
    if (deporte === 'otro' && !nombre.trim()) return setError('Escribí qué actividad hiciste.')
    let min = esCarrera ? (segC ?? calc.seg ?? 0) / 60 : leerNumero(minutos)
    if (esCarrera && ritmo.trim() && !ritC) return setError('El ritmo va como minutos:segundos, por ejemplo 5:30.')
    if (!min || min <= 0 || min > 1440) return setError(esCarrera ? 'Escribí cuánto tiempo corriste (por ejemplo 45:30) o la distancia y el ritmo.' : 'Escribí cuántos minutos duró.')
    const dist = esCarrera ? (kmC ?? calc.km) : distancia.trim() ? leerNumero(distancia) : null
    if (distancia.trim() && (!dist || dist <= 0)) return setError('La distancia tiene que ser un número.')
    if (esCarrera && !dist) return setError('Escribí la distancia o el ritmo para saber cuánto corriste.')
    const ritmoSeg = esCarrera && dist ? (ritC ?? Math.round((min * 60) / dist)) : null
    if (ritmoSeg && (ritmoSeg < 120 || ritmoSeg > 1500)) return setError('Revisá los datos: el ritmo da ' + formatoRitmo(ritmoSeg) + ' /km.')
    min = Math.max(1, min)
    const fcProm = fc.trim() ? leerNumero(fc) : null
    if (fc.trim() && (!fcProm || fcProm < 40 || fcProm > 240)) return setError('El pulso va entre 40 y 240.')
    setGuardando(true)
    const { error } = await supabase.from('actividades_extra').insert({
      alumno_id: alumnoId,
      fecha: dia,
      deporte,
      nombre: deporte === 'otro' ? nombre.trim() : null,
      duracion_min: Math.round(min),
      // Natación se carga en metros y se guarda en km.
      distancia_km: dist ? Math.round((unidad === 'm' ? dist / 1000 : dist) * 100) / 100 : null,
      fc_prom: fcProm ? Math.round(fcProm) : null,
      sensacion,
      comentario: comentario.trim() || null,
      // Solo si se cargó (así no falla si la base todavía no tiene la columna).
      ...(ritmoSeg ? { ritmo_seg: ritmoSeg } : {}),
      ...(kcal ? { calorias: Math.round(leerNumero(kcal) ?? 0) || null } : {}),
    })
    setGuardando(false)
    if (error)
      return setError(
        esCarrera && /check|ritmo_seg|deporte/i.test(error.message ?? '')
          ? 'Falta actualizar la base de datos para cargar carreras. Avisale a tu entrenador.'
          : mensajeError(error),
      )
    setGuardado(true)
    window.dispatchEvent(new Event(EXTRA_GUARDADA))
    onListo()
    onCerrar()
  }

  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -i))

  return (
    <>
    {guardado &&
      createPortal(
        <p role="status" className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-2xl bg-ok px-4 py-3 text-center font-semibold text-sobre-ok shadow-lg">
          <Icono n="ok" /> Guardado
        </p>,
        document.getElementById('root') ?? document.body, // fuera de #root se oculta (ver index.css)
      )}
    <Hoja titulo={esCarrera ? 'Carrera / trote' : 'Actividad extra'} abierta={abierta} onCerrar={intentarCerrar}>
      <p className="-mt-2 text-sm text-texto-2">Algo que hiciste además de tu plan. Tu entrenador lo ve en tu semana.</p>
      <div>
        <p className="mb-1 text-sm font-semibold">¿Qué hiciste?</p>
        <div className="grid grid-cols-4 gap-1.5 md:gap-2">
          {(Object.keys(DEPORTES) as Deporte[]).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={deporte === d}
              onClick={() => {
                if ((d === 'carrera') !== esCarrera) setMinutos('')
                setDeporte(d)
              }}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border-2 p-1 text-center ${deporte === d ? 'border-azul bg-suave text-azul' : 'border-borde bg-superficie'}`}
            >
              <span className="text-2xl" aria-hidden="true">
                {DEPORTES[d].emoji}
              </span>
              <span className="text-xs font-semibold leading-tight">{DEPORTES[d].nombre}</span>
            </button>
          ))}
        </div>
      </div>
      {deporte === 'otro' && <Campo id="ex-nombre" label="¿Cuál?" placeholder="Ej.: Remo, Crossfit…" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} />}
      <Opciones
        label="Día"
        valor={dia}
        onChange={setDia}
        opciones={dias.map((d) => ({ valor: d, texto: d === hoy ? 'Hoy' : d === sumarDias(hoy, -1) ? 'Ayer' : `${DIAS[diaSemana(d)].slice(0, 3)} ${formatoFecha(d)}` }))}
      />
      {esCarrera ? (
        <>
          <div className="grid grid-cols-3 items-start gap-2 max-sm:[&_label]:flex max-sm:[&_label]:min-h-10 max-sm:[&_label]:items-end">
            <Campo id="ex-tiempo" label="Tiempo" inputMode="numeric" placeholder={calc.seg ? formatoDuracion(calc.seg) : '45:30'} value={minutos} onChange={(e) => setMinutos(tipearDuracion(e.target.value))} />
            <Campo id="ex-km" label="Distancia (km)" inputMode="decimal" placeholder={calc.km ? String(calc.km).replace('.', ',') : '8'} value={distancia} onChange={(e) => setDistancia(e.target.value)} />
            <Campo id="ex-ritmo" label="Ritmo /km" inputMode="numeric" placeholder={calc.ritmo ? formatoRitmo(calc.ritmo) : '5:30'} value={ritmo} onChange={(e) => setRitmo(tipearDuracion(e.target.value.replace(/\D/g, '').slice(0, 4)))} />
          </div>
          <p className="-mt-2 text-xs text-texto-2">
            Tiempo como 45:30 o 1:05:00. Con dos datos calculamos el tercero
            {calc.ritmo ? <b className="text-tinta"> · ritmo {formatoRitmo(calc.ritmo)} /km</b> : calc.km ? <b className="text-tinta"> · {String(calc.km).replace('.', ',')} km</b> : calc.seg ? <b className="text-tinta"> · {formatoDuracion(calc.seg)}</b> : '.'}
          </p>
          <div className="grid grid-cols-2 items-start gap-3">
            <Campo id="ex-fc" label="Pulsaciones prom." inputMode="numeric" placeholder="150" value={fc} onChange={(e) => setFc(e.target.value.replace(/\D/g, ''))} />
            <Campo id="ex-kcal" label="Calorías (opcional)" inputMode="numeric" placeholder="del reloj" value={kcal} onChange={(e) => setKcal(e.target.value.replace(/\D/g, '').slice(0, 5))} />
          </div>
        </>
      ) : (
      <div className="grid grid-cols-2 gap-3">
        <Campo id="ex-min" label="Duración (min)" inputMode="numeric" value={minutos} onChange={(e) => setMinutos(e.target.value.replace(/\D/g, ''))} />
        {unidad && (
          <Campo id="ex-dist" label={`Distancia (${unidad})`} inputMode="decimal" placeholder={unidad === 'm' ? '1500' : ''} value={distancia} onChange={(e) => setDistancia(e.target.value)} />
        )}
        <Campo id="ex-fc" label="Pulso prom. (opcional)" inputMode="numeric" value={fc} onChange={(e) => setFc(e.target.value.replace(/\D/g, ''))} />
        <Campo id="ex-kcal" label="Calorías (opcional)" inputMode="numeric" placeholder="del reloj" value={kcal} onChange={(e) => setKcal(e.target.value.replace(/\D/g, '').slice(0, 5))} />
      </div>
      )}
      <p className="-mt-2 text-xs text-texto-2">Si no las sabés, dejalo vacío: las estimamos con tu peso y la duración.</p>
      <Opciones label="¿Cómo te sentiste? (opcional)" valor={sensacion} onChange={(v) => setSensacion(v === sensacion ? null : v)} opciones={SENSACIONES} />
      <AreaTexto id="ex-com" label="Comentario (opcional)" rows={2} value={comentario} maxLength={300} onChange={(e) => setComentario(e.target.value)} />
      <MensajeError>{error}</MensajeError>
      <Boton onClick={guardar} disabled={guardando}>
        {guardando ? 'Guardando…' : 'Guardar actividad'}
      </Boton>
    </Hoja>
    </>
  )
}
