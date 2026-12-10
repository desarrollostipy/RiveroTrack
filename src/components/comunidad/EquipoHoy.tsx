import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { aplausosNuevos, cargarMuro, type PublicacionMuro } from '../../lib/aplausos'
import { hoyPY } from '../../lib/fechas'
import { Avatar } from '../ui'

/** Tarjeta de la pantalla Hoy: quién entrenó y si recibió aplausos nuevos. */
export function EquipoHoy() {
  const [muro, setMuro] = useState<PublicacionMuro[] | null | undefined>(undefined)

  useEffect(() => {
    cargarMuro(7)
      .then(setMuro)
      .catch(() => setMuro(null))
  }, [])

  // Sin el SQL todavía (o sin conexión) no se muestra nada.
  if (!muro) return null
  const hoy = hoyPY()
  const otros = muro.filter((p) => !p.es_mio)
  const deHoy = new Map(otros.filter((p) => p.fecha === hoy).map((p) => [p.alumno_id, p]))
  const caras = [...new Map(otros.map((p) => [p.alumno_id, p])).values()].slice(0, 5)
  const nuevos = aplausosNuevos(muro)
  const sinAplaudir = otros.filter((p) => !p.aplausos.some((a) => a.soy_yo)).length

  return (
    <Link to="/equipo" className="flex flex-col gap-2 rounded-3xl border border-borde bg-superficie p-3 hover:border-azul/50">
      <span className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-texto-2">
        <span>👏 Muro del equipo</span>
        <span className="normal-case tracking-normal text-azul">Ver ›</span>
      </span>
      {nuevos.length > 0 && (
        <span className="rounded-2xl bg-volt px-3 py-2 text-sm font-bold text-[#0B1B3A]">
          🎉 ¡Recibiste {nuevos.length} {nuevos.length === 1 ? 'aplauso' : 'aplausos'}! {[...new Set(nuevos.map((a) => a.emoji))].join('')}
        </span>
      )}
      <span className="flex items-center gap-3">
        {caras.length > 0 && (
          <span className="flex -space-x-2">
            {caras.map((p) => (
              <Avatar key={p.alumno_id} url={p.avatar_url} nombre={p.nombre} tam={30} className="ring-2 ring-superficie" />
            ))}
          </span>
        )}
        <span className="text-sm">
          {otros.length === 0
            ? 'Todavía nadie del equipo cargó sesiones esta semana.'
            : deHoy.size > 0
              ? `${deHoy.size} ${deHoy.size === 1 ? 'compañero entrenó' : 'compañeros entrenaron'} hoy`
              : `${otros.length} ${otros.length === 1 ? 'sesión' : 'sesiones'} del equipo esta semana`}
          {sinAplaudir > 0 && <span className="block text-texto-2">{sinAplaudir} para aplaudir 👏</span>}
        </span>
      </span>
    </Link>
  )
}
