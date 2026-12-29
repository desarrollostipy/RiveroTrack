import { Icono } from '../../components/Iconos'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { pantalla } from '../../lib/version'
import { Link, useParams, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { cargarAlumno, mensajeError } from '../../lib/consultas'
import { estadoDeuda } from '../../lib/calculos'
import { diasEntre, edad, fechaLarga, hoyPY } from '../../lib/fechas'
import { conSigno, fechaPY, formatoFecha, formatoPeso, leerNumero } from '../../lib/formato'
import type { Alumno, Cuota, Medicion, Pago } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { Logros, useHistorial } from '../../components/Logros'
import { Records } from '../../components/Records'
import { AsistenciaMes } from '../../components/AsistenciaMes'
import { Boton, Campo, Cargando, MensajeError, Pestanas, Tarjeta } from '../../components/ui'
// Los gráficos pesan: se descargan solo al abrir la pestaña Evolución.
const EvolucionAlumno = pantalla(() => import('../../components/EvolucionAlumno').then((m) => ({ default: m.EvolucionAlumno })))
import { TabSemana } from './ficha/TabSemana'
import { TabPagos } from './ficha/TabPagos'
import { Acceso } from './ficha/Acceso'
import { Competencias, Marcas } from './ficha/MarcasCompetencias'
import { TabSalud } from './ficha/TabSalud'
import { BannerCiclo } from '../../components/ciclo/CicloEntrenador'

type Tab = 'semana' | 'salud' | 'pagos' | 'evolucion'

export default function FichaAlumno() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'semana'
  const setTab = (t: Tab) => setParams((p) => ({ ...Object.fromEntries(p), tab: t }), { replace: true })
  const hoy = hoyPY()

  const [alumno, setAlumno] = useState<Alumno | null | undefined>(undefined)
  const [pesos, setPesos] = useState<Medicion[]>([])
  const [cuotas, setCuotas] = useState<Cuota[]>([])
  const [pagos, setPagos] = useState<Pago[]>([])
  const [versionMarcas, setVersionMarcas] = useState(0)

  const cargar = useCallback(async () => {
    const [a, m, c, p] = await Promise.all([
      cargarAlumno(id!),
      supabase.from('mediciones').select('*').eq('alumno_id', id!).order('fecha'),
      supabase.from('cuotas').select('*').eq('alumno_id', id!).order('periodo', { ascending: false }),
      supabase.from('pagos').select('*').eq('alumno_id', id!).order('fecha', { ascending: false }),
    ])
    setAlumno(a)
    setPesos((m.data ?? []) as Medicion[])
    setCuotas((c.data ?? []) as Cuota[])
    setPagos((p.data ?? []) as Pago[])
  }, [id])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (alumno === undefined) return <Cargando pantalla />
  if (alumno === null)
    return (
      <Pantalla titulo="Alumno" volver="/alumnos">
        <MensajeError>No se encontró el alumno.</MensajeError>
      </Pantalla>
    )

  const anios = edad(alumno.fecha_nacimiento, hoy)
  const deuda = estadoDeuda(cuotas, hoy)

  return (
    <Pantalla
      ancho="ancho"
      titulo={alumno.nombre}
      subtitulo={[alumno.sexo === 'F' ? 'Mujer' : 'Hombre', alumno.nivel[0].toUpperCase() + alumno.nivel.slice(1), anios ? `${anios} años` : null, alumno.activo ? null : 'INACTIVO']
        .filter(Boolean)
        .join(' · ')}
      volver="/alumnos"
      derecha={
        <Link to={`/alumnos/${alumno.id}/editar`} aria-label="Editar" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-borde bg-superficie px-3 font-semibold hover:border-azul hover:text-azul sm:px-4">
          <Icono n="editar" tam={20} /> <span className="max-sm:hidden">Editar</span>
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-2">
          {alumno.objetivo && (
            <p className="flex items-center gap-2 text-texto-2">
              <Icono n="objetivo" tam={20} /> {alumno.objetivo}
            </p>
          )}
          <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
            <button
              type="button"
              onClick={() => setTab('pagos')}
              className={`min-h-11 rounded-xl px-4 py-2 text-left md:flex-1 ${deuda.vencidas.length ? 'bg-mal/12 text-mal' : 'bg-ok/12 text-ok'}`}
            >
              <p className="font-semibold">{deuda.titulo}</p>
              {deuda.vencidas.length > 0 && <p className="text-sm">{deuda.texto}</p>}
            </button>
            {alumno.profile_id && (
              <Link to={`/chat/${alumno.id}`} className="boton-accion flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 font-semibold">
                <Icono n="chat" tam={20} /> Chat con {alumno.nombre.split(' ')[0]}
              </Link>
            )}
          </div>
          {alumno.sexo === 'F' && <BannerCiclo alumnoId={alumno.id} activo={alumno.comparte_ciclo} />}
        </div>
        <DatosFisicos alumno={alumno} pesos={pesos} onCambio={cargar} />
      </div>

      <div className="w-full md:max-w-lg">
        <Pestanas
          valor={tab}
          onChange={setTab}
          opciones={[
            { valor: 'semana', texto: 'Semana' },
            { valor: 'salud', texto: 'Salud' },
            { valor: 'pagos', texto: 'Pagos' },
            { valor: 'evolucion', texto: 'Evolución' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 md:gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:items-start">
        <div className="min-w-0">
          {tab === 'semana' && <TabSemana alumnoId={alumno.id} nombre={alumno.nombre} />}
          {tab === 'salud' && <TabSalud alumno={alumno} onCambio={cargar} />}
          {tab === 'pagos' && <TabPagos alumno={alumno} cuotas={cuotas} pagos={pagos} onCambio={cargar} />}
          {tab === 'evolucion' && (
            <Suspense fallback={<Cargando />}>
              <EvolucionAlumno alumnoId={alumno.id} />
              <div className="mt-3 flex flex-col gap-3">
                <AsistenciaMes alumnoId={alumno.id} />
                <RecordsDe alumnoId={alumno.id} nombre={alumno.nombre} />
                <Logros alumnoId={alumno.id} nombre={alumno.nombre} />
              </div>
            </Suspense>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          <Competencias alumnoId={alumno.id} onMarca={() => setVersionMarcas((v) => v + 1)} />
          <Marcas key={versionMarcas} alumnoId={alumno.id} />
          <Acceso alumno={alumno} onCambio={cargar} />
          <DarDeBaja alumno={alumno} onCambio={cargar} />
        </div>
      </div>
      <p className="text-center text-xs text-texto-2">Alta: {fechaLarga(fechaPY(alumno.created_at))}</p>
    </Pantalla>
  )
}

/** Baja: el alumno deja de aparecer en listas, planes, ranking y muro. Se puede volver a activar; no se borra nada. */
function DarDeBaja({ alumno, onCambio }: { alumno: Alumno; onCambio: () => void }) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const nombre = alumno.nombre.split(' ')[0]
  async function cambiar() {
    const ok = alumno.activo
      ? confirm(`¿Dar de baja a ${alumno.nombre}?\n\nDeja de aparecer en Alumnos, planes, ranking y muro, y no ve más los datos del equipo. Su historial y pagos quedan guardados y lo podés volver a activar cuando quieras.`)
      : confirm(`¿Volver a activar a ${alumno.nombre}?`)
    if (!ok) return
    setGuardando(true)
    setError('')
    const { error } = await supabase.from('alumnos').update({ activo: !alumno.activo }).eq('id', alumno.id)
    setGuardando(false)
    if (error) return setError(mensajeError(error))
    onCambio()
  }
  return (
    <Tarjeta className={`flex flex-col gap-2 ${alumno.activo ? '' : 'border-2 border-mal/40'}`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icono n={alumno.activo ? 'salir' : 'pausa'} tam={20} /> {alumno.activo ? 'Dar de baja' : 'Alumno dado de baja'}
      </p>
      <p className="text-sm text-texto-2">
        {alumno.activo
          ? `Si ${nombre} dejó de entrenar, dalo de baja: no aparece más, pero no se borra nada.`
          : `${nombre} no aparece en las listas. Su historial sigue guardado.`}
      </p>
      <MensajeError>{error}</MensajeError>
      <Boton variante={alumno.activo ? 'peligro' : 'primario'} disabled={guardando} onClick={cambiar}>
        {guardando ? 'Guardando…' : alumno.activo ? `Dar de baja a ${nombre}` : `Volver a activar a ${nombre}`}
      </Boton>
    </Tarjeta>
  )
}

function DatosFisicos({ alumno, pesos, onCambio }: { alumno: Alumno; pesos: Medicion[]; onCambio: () => void }) {
  const hoy = hoyPY()
  const [abierto, setAbierto] = useState(false)
  const [peso, setPeso] = useState('')
  const [error, setError] = useState('')
  const ultimo = pesos[pesos.length - 1]
  // Variación contra la medición más vieja de las últimas 8 semanas.
  const referencia = pesos.find((p) => diasEntre(p.fecha, hoy) <= 56)
  const variacion = ultimo && referencia && referencia !== ultimo ? ultimo.peso_kg - referencia.peso_kg : null
  const semanas = ultimo && referencia ? Math.max(1, Math.round(diasEntre(referencia.fecha, ultimo.fecha) / 7)) : 0

  async function guardar() {
    const kg = leerNumero(peso)
    if (!kg || kg < 25 || kg > 250) return setError('Ingresá un peso válido, por ejemplo 68,5.')
    const { error } = await supabase.from('mediciones').insert({ alumno_id: alumno.id, fecha: hoy, peso_kg: Math.round(kg * 10) / 10 })
    if (error) return setError(mensajeError(error))
    setPeso('')
    setError('')
    setAbierto(false)
    onCambio()
  }

  return (
    <Tarjeta>
      <div className="flex items-start justify-between gap-2">
        <div className="grid flex-1 grid-cols-2 gap-2">
          <div>
            <p className="text-xs text-texto-2">Altura</p>
            <p className="font-mono text-lg font-semibold">{alumno.altura_cm ? `${alumno.altura_cm} cm` : '—'}</p>
          </div>
          <div>
            <p className="text-xs text-texto-2">Último peso {ultimo ? `(${formatoFecha(ultimo.fecha)})` : ''}</p>
            <p className="font-mono text-lg font-semibold">{ultimo ? `${formatoPeso(ultimo.peso_kg)} kg` : '—'}</p>
            {variacion !== null && (
              <p className="text-xs text-texto-2">
                {conSigno(variacion)} kg en {semanas} sem.
              </p>
            )}
          </div>
        </div>
        <Boton variante="borde" onClick={() => setAbierto(!abierto)}>
          <span className="flex items-center gap-1.5">
            <Icono n="sumar" tam={18} /> Peso
          </span>
        </Boton>
      </div>
      {abierto && (
        <div className="mt-3 flex items-end gap-2">
          <Campo id="peso-hoy" label="Peso de hoy (kg)" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} className="flex-1" />
          <Boton onClick={guardar}>Guardar</Boton>
        </div>
      )}
      <MensajeError>{error}</MensajeError>
    </Tarjeta>
  )
}

/** Récords del alumno (el entrenador también los puede compartir). */
function RecordsDe({ alumnoId, nombre }: { alumnoId: string; nombre: string }) {
  const h = useHistorial(alumnoId)
  return h ? <Records h={h} nombre={nombre} /> : <Cargando />
}
