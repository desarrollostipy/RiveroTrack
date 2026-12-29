import { useEffect, useState } from 'react'
import { guardarTema } from '../lib/tema'
import { Icono } from './Iconos'

/** Cambia entre modo claro y oscuro (queda guardado en este dispositivo). */
export function BotonTema({ className = '' }: { className?: string }) {
  const [oscuro, setOscuro] = useState(() => document.documentElement.dataset.theme === 'oscuro')
  // El modo también se cambia desde Mi perfil o con el del celular: el ícono sigue al que se ve.
  useEffect(() => {
    const html = document.documentElement
    const mirar = new MutationObserver(() => setOscuro(html.dataset.theme === 'oscuro'))
    mirar.observe(html, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mirar.disconnect()
  }, [])
  return (
    <button
      type="button"
      aria-label={oscuro ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}
      onClick={() => {
        guardarTema(oscuro ? 'claro' : 'oscuro')
        setOscuro(!oscuro)
      }}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-borde bg-superficie text-tinta hover:border-azul hover:text-azul ${className}`}
    >
      <Icono n={oscuro ? 'sol' : 'luna'} />
    </button>
  )
}
