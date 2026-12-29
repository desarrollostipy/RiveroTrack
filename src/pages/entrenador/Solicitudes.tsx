import { Icono } from '../../components/Iconos'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { supabase } from '../../lib/supabase'
import { gestionarAcceso } from '../../lib/api'
import { mensajeError } from '../../lib/consultas'
import { edad, hoyPY } from '../../lib/fechas'
import { formatoFecha, formatoPeso, leerMonto, miles } from '../../lib/formato'
import type { Alumno, Nivel } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { Boton, Campo, Cargando, MensajeError, Opciones, Selector, Tarjeta, Vacio } from '../../components/ui'

export type Solicitud = {
  id: string
  ci: string
  nombre: string
  sexo: 'F' | 'M'
  fecha_nacimiento: string | null
  telefono: string | null
  objetivo: string | null
  nivel_declarado: Nivel | null
  altura_cm: number | null
  peso_kg: number | null
  comentario: string | null
  estado: 'pendiente' | 'aceptada' | 'rechazada'
  alumno_id: string | null
  created_at: string
  revisado_at: string | null
}

const NIVELES: { valor: Nivel; texto: string }[] = [
  { valor: 'principiante', texto: 'Principiante' },
  { valor: 'intermedio', texto: 'Intermedio' },
  { valor: 'avanzado', texto: 'Avanzado' },
]

// El entrenador revisa a los alumnos que se registraron solos y los da de alta.
export default function Solicitudes() {
  const [pendientes, setPendientes] = useState<Solicitud[] | null>(null)
  const [revisadas, setRevisadas] = useState<Solicitud[]>([])
  const [sinAcceso, setSinAcceso] = useState<Pick<Alumno, 'id' | 'nombre' | 'ci'>[]>([])
  const [config, setConfig] = useState({ monto: 0, dia: 10 })
  const [buscar, setBuscar] = useState('')

  const cargar = useCallback(async () => {
    const [p, r, a, c] = await Promise.all([
      supabase.from('solicitudes_alta').select('*').eq('estado', 'pendiente').order('created_at'),
      supabase.from('solicitudes_alta').select('*').neq('estado', 'pendiente').order('revisado_at', { ascending: false }).limit(10),
      supabase.from('alumnos').select('id, nombre, ci').is('profile_id', null).order('nombre'),
      supabase.from('config_cuotas').select('*').maybeSingle(),
    ])
    setPendientes((p.data ?? []) as Solicitud[])
    setRevisadas((r.data ?? []) as Solicitud[])
    setSinAcceso((a.data ?? []) as Alumno[])
    if (c.data) setConfig({ monto: c.data.monto_default, dia: c.data.dia_vencimiento_default })
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <Pantalla ancho="ancho" titulo="Solicitudes de alta" subtitulo="Alumnos que se registraron desde la app" volver="/inicio">
      {pendientes === null && <Cargando />}
      {pendientes?.length === 0 && <Vacio>No hay solicitudes pendientes.</Vacio>}
      {(pendientes?.length ?? 0) > 4 && (
        <Campo id="buscar-solicitud" className="md:max-w-sm" label="Buscar" type="search" placeholder="Nombre o CI" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      )}
      {!!pendientes?.length && (
        <ul className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {pendientes.map((s) => (
            // Las que no coinciden se ocultan sin desmontarse: no se pierde lo ya cargado.
            <li key={s.id} className={`${s.nombre} ${s.ci}`.toLowerCase().includes(buscar.trim().toLowerCase()) ? '' : 'hidden'}>
              <TarjetaSolicitud s={s} sinAcceso={sinAcceso} config={config} onCambio={cargar} />
            </li>
          ))}
        </ul>
      )}

      {revisadas.length > 0 && (
        <details className="rounded-2xl border border-borde bg-superficie p-3 text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Revisadas recientemente</summary>
          <ul className="flex flex-col divide-y divide-borde">
            {revisadas.map((s) => (
              <li key={s.id} className="flex justify-between gap-2 py-2">
                <span>
                  {s.nombre} · CI {s.ci}
                </span>
                <span className={`self-start rounded-md px-2 py-0.5 font-semibold ${s.estado === 'aceptada' ? 'bg-ok/12 text-ok' : 'bg-mal/12 text-mal'}`}>
                  {s.estado === 'aceptada' ? 'Aceptada' : 'Rechazada'} {s.revisado_at ? formatoFecha(s.revisado_at) : ''}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Pantalla>
  )
}

function TarjetaSolicitud({
  s,
  sinAcceso,
  config,
  onCambio,
}: {
  s: Solicitud
  sinAcceso: Pick<Alumno, 'id' | 'nombre' | 'ci'>[]
  config: { monto: number; dia: number }
  onCambio: () => void
}) {
  const navigate = useNavigate()
  const [nivel, setNivel] = useState<Nivel>(s.nivel_declarado ?? 'principiante')
  const [cuota, setCuota] = useState(miles(config.monto))
  const [dia, setDia] = useState(String(config.dia))
  const [vincular, setVincular] = useState('')
  const [error, setError] = useState('')
  const [trabajando, setTrabajando] = useState(false)

  // Cuando llega la configuración general, precarga cuota y día.
  useEffect(() => {
    setCuota(miles(config.monto))
    setDia(String(config.dia))
  }, [config.monto, config.dia])

  // Ficha cargada a mano con la misma CI: se vincula sí o sí (una CI = un alumno).
  const mismaCi = sinAcceso.find((a) => a.ci === s.ci)
  // Si no, sugerir la que tenga el mismo nombre.
  useEffect(() => {
    const parecido = mismaCi ?? sinAcceso.find((a) => !a.ci && a.nombre.trim().toLowerCase() === s.nombre.trim().toLowerCase())
    if (parecido) setVincular(parecido.id)
  }, [sinAcceso, s.nombre, mismaCi])

  const nombreDistinto = !!mismaCi && mismaCi.nombre.trim().toLowerCase() !== s.nombre.trim().toLowerCase()
  const [confirmado, setConfirmado] = useState(false)

  async function aceptar() {
    setError('')
    if (mismaCi && !confirmado) return setError(`Confirmá que ${s.nombre} es la misma persona que ${mismaCi.nombre} antes de vincularla.`)
    const d = Number(dia)
    if (!Number.isInteger(d) || d < 1 || d > 28) return setError('El día de vencimiento va de 1 a 28.')
    setTrabajando(true)
    const { data, error } = await supabase.rpc('aceptar_solicitud', {
      p_solicitud_id: s.id,
      p_nivel: nivel,
      p_cuota: leerMonto(cuota),
      p_dia: d,
      p_alumno_existente: vincular || null,
    })
    setTrabajando(false)
    if (error) return setError(mensajeError(error))
    navigate(`/alumnos/${data as string}`)
  }

  async function rechazar() {
    if (!confirm(`¿Rechazar la solicitud de ${s.nombre}? Se borra su acceso y no va a poder ingresar.`)) return
    setTrabajando(true)
    const r = await gestionarAcceso({ accion: 'rechazar-solicitud', solicitud_id: s.id })
    setTrabajando(false)
    if (r.error !== null) return setError(r.error)
    onCambio()
  }

  const anios = edad(s.fecha_nacimiento, hoyPY())

  return (
    <Tarjeta className="flex flex-col gap-3">
      <div>
        <p className="font-titulo text-lg font-bold">{s.nombre}</p>
        <p className="text-sm text-texto-2">
          CI {s.ci} · {s.sexo === 'F' ? 'Mujer' : 'Hombre'}
          {anios ? ` · ${anios} años` : ''} · se registró el {formatoFecha(s.created_at)}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {s.telefono && (
          <>
            <dt className="text-texto-2">Celular</dt>
            <dd>
              <a className="font-semibold text-azul underline" href={`https://wa.me/595${s.telefono.replace(/\D/g, '').replace(/^0/, '')}`} target="_blank" rel="noreferrer">
                {s.telefono}
              </a>
            </dd>
          </>
        )}
        {s.objetivo && (
          <>
            <dt className="text-texto-2">Objetivo</dt>
            <dd>{s.objetivo}</dd>
          </>
        )}
        {s.nivel_declarado && (
          <>
            <dt className="text-texto-2">Se considera</dt>
            <dd>{NIVELES.find((n) => n.valor === s.nivel_declarado)?.texto}</dd>
          </>
        )}
        {(s.altura_cm || s.peso_kg) && (
          <>
            <dt className="text-texto-2">Altura / peso</dt>
            <dd className="font-mono">
              {s.altura_cm ? `${s.altura_cm} cm` : '—'} / {s.peso_kg ? `${formatoPeso(s.peso_kg)} kg` : '—'}
            </dd>
          </>
        )}
      </dl>
      {s.comentario && <p className="rounded-xl bg-fondo px-3 py-2 text-sm">“{s.comentario}”</p>}

      <div className="flex flex-col gap-3 rounded-xl border border-borde p-3">
        <p className="font-semibold">Para darlo de alta</p>
        <Opciones label="Nivel" valor={nivel} onChange={setNivel} opciones={NIVELES} />
        <div className="grid grid-cols-2 gap-3">
          <Campo id={`cuota-${s.id}`} label="Cuota mensual (Gs.)" inputMode="numeric" value={cuota} onChange={(e) => setCuota(miles(leerMonto(e.target.value)))} />
          <Campo id={`dia-${s.id}`} label="Vence el día (1 a 28)" inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, ''))} />
        </div>
        {mismaCi ? (
          <div className={`rounded-xl px-3 py-2 text-sm ${nombreDistinto ? 'bg-mal/10 text-mal' : 'bg-ok/10 text-ok'}`}>
            <p>
              Ya tenías cargada la ficha de <strong>{mismaCi.nombre}</strong> con la CI {s.ci}. Al aceptar, esta persona entra a esa ficha con todo su
              historial (salud, pagos, sesiones).
              {nombreDistinto && (
                <strong className="mt-1 flex items-start gap-1.5">
                  <Icono n="alerta" tam={18} /> El nombre no coincide: verificá por teléfono que sea la misma persona.
                </strong>
              )}
            </p>
            <label className="mt-2 flex min-h-11 items-center gap-2 font-semibold">
              <input type="checkbox" className="h-5 w-5" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} />
              Confirmo que es la misma persona
            </label>
          </div>
        ) : sinAcceso.some((a) => !a.ci) && (
          <Selector
            id={`vinc-${s.id}`}
            label="¿Ya lo tenías cargado? (opcional)"
            value={vincular}
            onChange={(e) => setVincular(e.target.value)}
            ayuda="Si lo cargaste a mano antes, elegilo para no duplicarlo: se le asigna este acceso."
          >
            <option value="">No, es un alumno nuevo</option>
            {sinAcceso.filter((a) => !a.ci).map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </Selector>
        )}
      </div>

      <MensajeError>{error}</MensajeError>
      <div className="flex gap-2">
        <Boton variante="peligro" onClick={rechazar} disabled={trabajando} className="flex-1">
          Rechazar
        </Boton>
        <Boton onClick={aceptar} disabled={trabajando} className="flex-[2]">
          {trabajando ? 'Guardando…' : 'Aceptar y dar de alta'}
        </Boton>
      </div>
    </Tarjeta>
  )
}
