import { useState } from 'react'
import { Link } from 'react-router'
import { useMiAlumno } from '../lib/alumno'
import { cargarSemanas } from '../lib/consultas'
import { hoyPY, lunesDe } from '../lib/fechas'
import type { SesionCompleta } from '../lib/tipos'
import { FormExtra } from './ActividadesExtra'
import { useTipos } from './Semana'
import { Icono } from './Iconos'
import { Hoja } from './ui'

/** Botón "+" del centro del menú: registrar la sesión de hoy, una actividad extra o un resultado. */
export function CargarRapido({ lateral = false }: { lateral?: boolean }) {
  const { alumno } = useMiAlumno()
  const { tipo } = useTipos()
  const [abierta, setAbierta] = useState(false)
  const [extra, setExtra] = useState(false)
  const [deHoy, setDeHoy] = useState<SesionCompleta[] | null>(null)
  const [fallo, setFallo] = useState(false)
  const hoy = hoyPY()

  function buscar() {
    setFallo(false)
    setDeHoy(null)
    const lunes = lunesDe(hoy)
    cargarSemanas({ alumnoId: alumno.id, desde: lunes, hasta: lunes })
      .then((s) => setDeHoy((s[0]?.sesiones ?? []).filter((x) => x.fecha === hoy && x.tipo !== 'descanso')))
      // Sin conexión no se dice "hoy no tenés sesión": se ofrece reintentar.
      .catch(() => setFallo(true))
  }

  function abrir() {
    setAbierta(true)
    navigator.vibrate?.(10)
    buscar()
  }

  const opcion = 'flex min-h-16 items-center gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3 text-left font-semibold hover:border-azul'

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-label="Cargar: sesión, actividad extra o resultado"
        className={
          lateral
            ? 'mb-3 flex min-h-12 items-center gap-3 whitespace-nowrap rounded-xl bg-white px-3.5 font-semibold text-[#071A3D] hover:bg-volt'
            : 'flex flex-col items-center gap-0.5 text-[0.72rem] font-medium text-texto-2'
        }
      >
        {lateral ? (
          <>
            <Icono n="sumar" />
            <span className="lateral-texto">Cargar entrenamiento</span>
          </>
        ) : (
          <>
            <span className="boton-accion -mt-2 grid h-10.5 w-10.5 place-items-center rounded-xl">
              <Icono n="sumar" />
            </span>
            Cargar
          </>
        )}
      </button>
      <Hoja titulo="¿Qué querés cargar?" abierta={abierta} onCerrar={() => setAbierta(false)}>
        {fallo ? (
          <p className="flex items-center justify-between gap-2 rounded-2xl bg-superficie px-3 py-2 text-sm text-texto-2">
            No se pudo buscar tu sesión de hoy (sin conexión).
            <button type="button" onClick={buscar} className="min-h-11 shrink-0 font-semibold text-azul">
              Reintentar
            </button>
          </p>
        ) : (
          deHoy === null && <p className="text-sm text-texto-2">Buscando tu sesión de hoy…</p>
        )}
        {deHoy?.map((s) => (
          <Link key={s.id} to={`/registrar/${s.id}`} onClick={() => setAbierta(false)} className={`${opcion} !border-transparent boton-accion`}>
            <Icono n="rayo" />
            <span>
              <span className="block">{s.registro ? 'Editar' : 'Registrar'} la sesión de hoy</span>
              <span className="text-sm font-normal opacity-80">{s.resumen || tipo(s.tipo).nombre}</span>
            </span>
          </Link>
        ))}
        {deHoy?.length === 0 && <p className="rounded-2xl bg-superficie px-3 py-2 text-sm text-texto-2">Hoy no tenés sesión planificada.</p>}
        <button
          type="button"
          className={opcion}
          onClick={() => {
            setAbierta(false)
            setExtra(true)
          }}
        >
          <Icono n="natacion" className="text-azul" />
          <span>
            <span className="block">Actividad extra</span>
            <span className="text-sm font-normal text-texto-2">Natación, bici, gimnasio…</span>
          </span>
        </button>
        <Link to="/carreras" onClick={() => setAbierta(false)} className={opcion}>
          <Icono n="bandera" className="text-azul" />
          <span>
            <span className="block">Resultado de una carrera</span>
            <span className="text-sm font-normal text-texto-2">Tiempo, puesto y foto para compartir</span>
          </span>
        </Link>
      </Hoja>
      <FormExtra alumnoId={alumno.id} fecha={hoy} abierta={extra} onCerrar={() => setExtra(false)} onListo={() => setExtra(false)} />
    </>
  )
}
