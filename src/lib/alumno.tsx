import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useSesion } from './sesion'
import type { Alumno } from './tipos'
import { formatoFecha } from './formato'
import { Boton, Cargando, Logo, SinConexion, Tarjeta } from '../components/ui'
import { Icono, type NombreIcono } from '../components/Iconos'

// La ficha del alumno que inició sesión.
const Contexto = createContext<{ alumno: Alumno; recargar: () => Promise<void> } | null>(null)

export function MiAlumnoProvider({ children }: { children: ReactNode }) {
  const { perfil } = useSesion()
  const [alumno, setAlumno] = useState<Alumno | null | undefined>(undefined)
  const [sinConexion, setSinConexion] = useState(false)

  const recargar = useCallback(async () => {
    const { data, error } = await supabase.from('alumnos').select('*').eq('profile_id', perfil!.id).maybeSingle()
    setSinConexion(!!error)
    // Si falló la conexión no se asume "no vinculado": se ofrece reintentar.
    if (!error) setAlumno(data as Alumno | null)
  }, [perfil])

  useEffect(() => {
    recargar()
  }, [recargar])

  if (alumno === undefined && sinConexion) return <SinConexion onReintentar={recargar} />
  if (alumno === undefined) return <Cargando pantalla />
  if (alumno === null) return <SolicitudPendiente onRevisar={recargar} />
  if (alumno.activo === false) return <CuentaInactiva onRevisar={recargar} />
  return <Contexto.Provider value={{ alumno, recargar }}>{children}</Contexto.Provider>
}

// Marco común de los avisos de cuenta: logo y una tarjeta con el mensaje y sus acciones.
function AvisoCuenta({ icono, titulo, children }: { icono: NombreIcono; titulo: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-4 py-8 text-center">
      <Logo className="h-24" />
      <Tarjeta className="flex w-full flex-col items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-suave text-azul">
          <Icono n={icono} tam={28} />
        </span>
        <h1 className="font-titulo text-2xl font-bold">{titulo}</h1>
        {children}
      </Tarjeta>
    </main>
  )
}

// Dado de baja: no se entra a nada, pero el historial no se borra.
function CuentaInactiva({ onRevisar }: { onRevisar: () => Promise<void> }) {
  const { salir } = useSesion()
  const [revisando, setRevisando] = useState(false)
  return (
    <AvisoCuenta icono="pausa" titulo="Tu cuenta está inactiva">
      <p className="text-texto-2">Hablá con tu entrenador. Tu historial queda guardado.</p>
      <Boton
        className="w-full"
        disabled={revisando}
        onClick={async () => {
          setRevisando(true)
          await onRevisar()
          setRevisando(false)
        }}
      >
        {revisando ? 'Revisando…' : 'Revisar'}
      </Boton>
      <Boton variante="borde" className="w-full" onClick={salir}>
        Salir
      </Boton>
    </AvisoCuenta>
  )
}

// Se registró solo y todavía no lo aceptaron.
function SolicitudPendiente({ onRevisar }: { onRevisar: () => Promise<void> }) {
  const { perfil, salir } = useSesion()
  const [solicitud, setSolicitud] = useState<{ created_at: string } | null | undefined>(undefined)
  const [revisando, setRevisando] = useState(false)

  useEffect(() => {
    supabase
      .from('solicitudes_alta')
      .select('created_at')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setSolicitud(data))
  }, [])

  return (
    <AvisoCuenta icono="reloj" titulo={<>Hola, {perfil?.nombre.split(' ')[0]}</>}>
      {solicitud === undefined ? (
        <Cargando />
      ) : solicitud ? (
        <>
          <p className="text-lg">Tu solicitud está <strong>pendiente de aprobación</strong>.</p>
          <p className="text-texto-2">
            La enviaste el {formatoFecha(solicitud.created_at)}. Cuando tu entrenador te dé de alta, vas a ver acá tu plan de cada semana.
          </p>
        </>
      ) : (
        <p className="text-texto-2">Tu usuario todavía no está vinculado a una ficha de alumno. Avisale a tu entrenador.</p>
      )}
      <Boton
        className="w-full"
        disabled={revisando}
        onClick={async () => {
          setRevisando(true)
          await onRevisar()
          setRevisando(false)
        }}
      >
        {revisando ? 'Revisando…' : 'Ya me aceptaron · Revisar'}
      </Boton>
      <Boton variante="borde" className="w-full" onClick={salir}>
        Salir
      </Boton>
    </AvisoCuenta>
  )
}

export function useMiAlumno() {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useMiAlumno fuera de MiAlumnoProvider')
  return ctx
}
