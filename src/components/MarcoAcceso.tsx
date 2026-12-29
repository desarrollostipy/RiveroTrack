import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BotonTema } from './BotonTema'
import { Firma } from './Firma'
import { Icono } from './Iconos'

/** Marco de las pantallas de acceso (registro, primer uso, PIN): la misma familia que Ingreso. */
export function MarcoAcceso({
  titulo,
  subtitulo,
  lema,
  volver,
  derecha,
  children,
}: {
  titulo: string
  subtitulo?: ReactNode
  lema: string
  /** Ruta a la que vuelve si no hay historial. Si se indica, aparece el botón de volver. */
  volver?: string
  derecha?: ReactNode
  children: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-start">
      <section className="ingreso-marca relative flex flex-col justify-between gap-4 overflow-hidden bg-[#071A3D] px-6 pb-14 pt-[max(env(safe-area-inset-top),1.25rem)] text-white lg:sticky lg:top-0 lg:h-dvh lg:px-10 lg:py-11">
        <svg viewBox="0 0 700 800" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d="M380 210H700V300H470L120 800H-30z" fill="#0A41B8" />
          <path d="M560 372H700v90h-92L370 800H262z" fill="#0A41B8" opacity=".55" />
          <path d="M700 545v130l-88 125H520z" fill="#7EA6FF" opacity=".28" />
        </svg>
        <img src="/logo-rivero-oscuro.png" alt="Rivero Track & Field" width={640} height={320} className="relative h-auto w-28 lg:w-48" />
        <p className="relative max-w-[14ch] font-titulo text-[1.4rem] font-bold leading-[1.05] sm:text-3xl lg:text-4xl xl:text-5xl">{lema}</p>
      </section>

      <section className="flex min-w-0 flex-col px-4 pb-8 pt-3 sm:px-6 lg:min-h-dvh lg:justify-center lg:px-10 lg:py-10">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <header className="flex items-start gap-3">
            {volver && (
              <button
                type="button"
                onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(volver, { replace: true }))}
                aria-label="Volver"
                title="Volver"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-borde bg-superficie text-tinta hover:border-azul hover:text-azul"
              >
                <Icono n="izquierda" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="font-titulo text-2xl font-bold leading-tight">{titulo}</h1>
              {subtitulo && <p className="mt-1 text-texto-2">{subtitulo}</p>}
            </div>
            {derecha}
            <BotonTema />
          </header>
          {children}
          <Firma />
        </div>
      </section>
    </main>
  )
}
