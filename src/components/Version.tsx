import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { actualizarApp, BASE_NECESARIA, VERSION, versionPublicada } from '../lib/version'
import { Icono } from './Iconos'
import { Boton, Tarjeta, Titulo } from './ui'

type Estado = 'buscando' | 'al_dia' | 'vieja' | 'sin_dato'

/** Qué versión está abierta y si es la última. Al entrenador también le dice si falta correr un SQL. */
export function Version({ entrenador }: { entrenador: boolean }) {
  const [app, setApp] = useState<Estado>('buscando')
  const [base, setBase] = useState<Estado>('buscando')
  const [actualizando, setActualizando] = useState(false)

  const comprobar = useCallback(async () => {
    setApp('buscando')
    setBase('buscando')
    const [publicada, b] = await Promise.all([versionPublicada(), entrenador ? supabase.rpc('version_base') : null])
    setApp(!publicada ? 'sin_dato' : publicada === VERSION ? 'al_dia' : 'vieja')
    // PGRST202: la función no existe, o sea que el SQL no se corrió.
    if (b) setBase(b.error ? (b.error.code === 'PGRST202' ? 'vieja' : 'sin_dato') : Number(b.data) >= BASE_NECESARIA ? 'al_dia' : 'vieja')
  }, [entrenador])
  useEffect(() => {
    comprobar()
  }, [comprobar])

  return (
    <Tarjeta>
      <Titulo
        accion={
          <Boton variante="texto" onClick={comprobar} disabled={app === 'buscando'}>
            Comprobar
          </Boton>
        }
      >
        Versión de la app
      </Titulo>
      <p className="text-texto-2">Publicada el {VERSION}</p>
      <div role="status" className="mt-2 flex flex-col gap-1.5">
        <Linea estado={app} bien="Tenés la última versión" mal="Hay una versión más nueva" />
        {entrenador && <Linea estado={base} bien="Base de datos al día" mal="Falta correr el último SQL en Supabase" />}
      </div>
      {app === 'vieja' && (
        <Boton
          className="mt-3"
          disabled={actualizando}
          onClick={() => {
            setActualizando(true)
            actualizarApp()
          }}
        >
          {actualizando ? 'Actualizando…' : 'Actualizar ahora'}
        </Boton>
      )}
    </Tarjeta>
  )
}

function Linea({ estado, bien, mal }: { estado: Estado; bien: string; mal: string }) {
  if (estado === 'buscando') return <p className="text-texto-2">Comprobando…</p>
  if (estado === 'sin_dato') return <p className="text-texto-2">No se pudo comprobar. Revisá la conexión.</p>
  return (
    <p className={`flex items-center gap-2 font-semibold ${estado === 'al_dia' ? 'text-ok' : 'text-parcial-tinta'}`}>
      <Icono n={estado === 'al_dia' ? 'ok' : 'alerta'} tam={20} /> {estado === 'al_dia' ? bien : mal}
    </p>
  )
}
