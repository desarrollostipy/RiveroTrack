import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BotonTema } from './BotonTema'
import { Icono } from './Iconos'

type Props = {
  titulo: ReactNode
  subtitulo?: ReactNode
  /** Ruta a la que vuelve si no hay historial. Si se indica, aparece "Volver". */
  volver?: string
  derecha?: ReactNode
  /** 'ancho': tableros, listas y tablas que aprovechan la computadora. 'normal': lectura y formularios. */
  ancho?: 'normal' | 'ancho'
  children?: ReactNode
}

export function Pantalla({ titulo, subtitulo, volver, derecha, ancho = 'normal', children }: Props) {
  const navigate = useNavigate()

  const irAtras = () => {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate(volver!, { replace: true })
  }

  return (
    <div className={`mx-auto w-full max-w-xl px-4 pb-6 md:px-8 ${ancho === 'ancho' ? 'md:max-w-[86rem]' : 'md:max-w-4xl'}`}>
      <header className="sticky top-0 z-10 -mx-4 mb-1 flex items-center gap-3 bg-fondo/95 px-4 pb-3 pt-[max(env(safe-area-inset-top),0.85rem)] md:-mx-8 md:mb-2 md:px-8 md:pt-6">
        {volver && (
          <button
            type="button"
            onClick={irAtras}
            aria-label="Volver"
            title="Volver"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-borde bg-superficie text-tinta hover:border-azul hover:text-azul"
          >
            <Icono n="izquierda" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-titulo text-[1.4rem] font-bold leading-tight md:text-[1.7rem]">{titulo}</h1>
          {subtitulo && <p className="text-[0.93rem] text-texto-2 md:text-base">{subtitulo}</p>}
        </div>
        {derecha}
        <BotonTema className="!hidden md:!grid" />
      </header>
      <div className="pantalla-contenido flex flex-col gap-3 md:gap-4">{children}</div>
    </div>
  )
}
