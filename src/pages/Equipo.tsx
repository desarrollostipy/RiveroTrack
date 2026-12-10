import { useCallback, useState } from 'react'
import { useSesion } from '../lib/sesion'
import { aplausosNuevos, marcarAplausosVistos, type Aplauso, type PublicacionMuro } from '../lib/aplausos'
import { Pantalla } from '../components/Pantalla'
import { Muro } from '../components/comunidad/Muro'

/** Muro del equipo con aplausos (alumno y entrenador). */
export default function Equipo() {
  const { perfil } = useSesion()
  const esEntrenador = perfil?.rol === 'entrenador'
  const [nuevos, setNuevos] = useState<Aplauso[]>([])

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
      <Muro modo={esEntrenador ? 'entrenador' : 'alumno'} onCargado={alCargar} />
    </Pantalla>
  )
}
