import { Suspense, type ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { Destino } from './Armazon'
import { Icono } from './Iconos'
import { Cargando } from './ui'

// Pantallas de inicio de cada rol, con el menú de abajo en el celular (en pantallas grandes está el lateral).
// `central`: botón destacado en el medio del menú (el "+ Cargar" del alumno).
export function ConPestanas({ pestanas, central }: { pestanas: Destino[]; central?: ReactNode }) {
  const mitad = Math.ceil(pestanas.length / 2)
  const item = (p: Destino) => (
    <li key={p.a} className="min-w-0 flex-1">
      <NavLink
        to={p.a}
        className={({ isActive }) =>
          `relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.72rem] ${isActive ? 'font-bold text-azul' : 'font-medium text-texto-2 hover:text-tinta'}`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && <span aria-hidden="true" className="corte-avance absolute -top-1.5 h-1.5 w-9 bg-azul" />}
            <span className="relative">
              <Icono n={p.icono} tam={23} />
              {p.aviso ? (
                <span className="absolute -right-3 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-mal px-1 text-[0.65rem] font-bold text-sobre-mal ring-2 ring-superficie">
                  {p.aviso > 9 ? '9+' : p.aviso}
                </span>
              ) : null}
            </span>
            {p.texto}
            {p.aviso ? <span className="sr-only"> ({p.aviso} sin leer)</span> : null}
          </>
        )}
      </NavLink>
    </li>
  )
  return (
    <div className="min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8">
      {/* Al cambiar de pestaña, el menú queda fijo mientras carga. */}
      <Suspense fallback={<Cargando />}>
        <Outlet />
      </Suspense>
      <nav
        aria-label="Navegación principal"
        className="barra-inferior fixed inset-x-0 bottom-0 z-20 border-t border-borde bg-superficie px-1.5 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1.5 md:hidden"
      >
        <ul className="mx-auto flex max-w-xl items-center">
          {pestanas.slice(0, central ? mitad : pestanas.length).map(item)}
          {central && <li className="flex flex-1 shrink-0 justify-center">{central}</li>}
          {central && pestanas.slice(mitad).map(item)}
        </ul>
      </nav>
    </div>
  )
}
