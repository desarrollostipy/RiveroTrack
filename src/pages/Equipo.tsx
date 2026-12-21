import { useCallback, useState } from 'react'
import { useSesion } from '../lib/sesion'
import { useMiAlumno } from '../lib/alumno'
import { supabase } from '../lib/supabase'
import { aplausosNuevos, marcarAplausosVistos, type Aplauso, type PublicacionMuro } from '../lib/aplausos'
import { Pantalla } from '../components/Pantalla'
import { Muro } from '../components/comunidad/Muro'
import { Boton } from '../components/ui'

/** Muro del equipo con aplausos (alumno y entrenador). */
export default function Equipo() {
  const { perfil } = useSesion()
  const esEntrenador = perfil?.rol === 'entrenador'
  const [nuevos, setNuevos] = useState<Aplauso[]>([])
  const [version, setVersion] = useState(0)

  const alCargar = useCallback(
    (m: PublicacionMuro[]) => {
      if (esEntrenador) return
      // Se muestran una vez y quedan como vistos.
      setNuevos((ya) => (ya.length ? ya : aplausosNuevos(m)))
      marcarAplausosVistos()
    },
    [esEntrenador],
  )

  return (
    <Pantalla
      titulo="👏 Muro del equipo"
      subtitulo={esEntrenador ? 'Las sesiones de los últimos 7 días: aplaudí a tus alumnos' : 'Lo que entrenaron tus compañeros esta semana'}
      volver={esEntrenador ? '/herramientas' : '/hoy'}
    >
      {nuevos.length > 0 && (
        <p role="status" className="animate-pop rounded-3xl bg-volt px-4 py-3 text-center font-semibold text-[#0B1B3A]">
          🎉 Recibiste {nuevos.length} {nuevos.length === 1 ? 'aplauso nuevo' : 'aplausos nuevos'}: {[...new Set(nuevos.map((a) => a.emoji))].join('')}
        </p>
      )}
      {!esEntrenador && <AparecerEnMuro onCambio={() => setVersion((v) => v + 1)} />}
      <Muro key={version} modo={esEntrenador ? 'entrenador' : 'alumno'} onCargado={alCargar} />
    </Pantalla>
  )
}

/** Aparecer en el muro es opcional: si está oculto, se le ofrece acá. */
function AparecerEnMuro({ onCambio }: { onCambio: () => void }) {
  const { alumno, recargar } = useMiAlumno()
  const [guardando, setGuardando] = useState(false)
  if (alumno.en_ranking !== false) return null
  return (
    <div className="rounded-3xl border border-dashed border-azul/60 bg-superficie p-4">
      <p className="font-semibold">Todavía no aparecés en el muro ni en el ranking</p>
      <p className="mt-1 text-sm text-texto-2">
        Igual podés ver y aplaudir a tus compañeros. Si aparecés, ellos ven tus km, tiempo y ritmo (nunca salud ni comentarios).
      </p>
      <Boton
        className="mt-3 w-full"
        disabled={guardando}
        onClick={async () => {
          setGuardando(true)
          await supabase.rpc('set_mi_ranking', { p_visible: true })
          await recargar()
          setGuardando(false)
          onCambio()
        }}
      >
        {guardando ? 'Guardando…' : '👋 Quiero aparecer'}
      </Boton>
    </div>
  )
}
