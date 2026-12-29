import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { Icono, type NombreIcono } from './Iconos'

export type Destino = { a: string; texto: string; icono: NombreIcono; aviso?: number }

const CLAVE = 'rivero-menu'
const leer = () => {
  try {
    return localStorage.getItem(CLAVE) === 'plegado' ? 'plegado' : 'abierto'
  } catch {
    return 'abierto'
  }
}

/**
 * Marco de la app con el menú lateral (tablet y computadora).
 * En el celular no se ve: ahí manda la barra de abajo (ver ConPestanas).
 */
export function Armazon({ principales, otros, central, children }: { principales: Destino[]; otros: Destino[]; central?: ReactNode; children: ReactNode }) {
  const [menu, setMenu] = useState<'abierto' | 'plegado'>(leer)

  useEffect(() => {
    document.documentElement.dataset.lateral = menu
    try {
      localStorage.setItem(CLAVE, menu)
    } catch {
      /* sin almacenamiento: vale solo por ahora */
    }
  }, [menu])
  // Al salir de la cuenta el login ocupa toda la pantalla.
  useEffect(() => () => void delete document.documentElement.dataset.lateral, [])

  const item = (d: Destino) => (
    <li key={d.a}>
      <NavLink
        to={d.a}
        title={d.texto}
        className={({ isActive }) =>
          `relative flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3.5 focus-visible:outline-volt ${isActive ? 'bg-[#0A41B8] font-semibold text-white' : 'text-[#C5D3F2] hover:bg-marino-2 hover:text-white'}`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && <span aria-hidden="true" className="corte-marca absolute -left-3.5 h-6 w-2 bg-volt" />}
            <Icono n={d.icono} />
            <span className="lateral-texto">{d.texto}</span>
            {d.aviso ? (
              <span className="lateral-aviso absolute right-1 top-0.5 rounded-md bg-volt px-1.5 text-xs font-bold text-volt-tinta">
                {d.aviso > 99 ? '99+' : d.aviso}
                <span className="sr-only"> pendientes</span>
              </span>
            ) : null}
          </>
        )}
      </NavLink>
    </li>
  )

  return (
    <div className="con-lateral min-h-dvh">
      <nav aria-label="Menú" className="lateral fixed inset-y-0 left-0 z-30 hidden flex-col overflow-y-auto overflow-x-hidden bg-marino px-3.5 py-5 md:flex">
        <img src="/logo-rivero-oscuro.png" alt="Rivero Track & Field" width={640} height={320} className="mb-4 h-auto max-h-16 w-full object-contain object-left" />
        {central}
        <ul className="flex flex-col gap-1">{principales.map(item)}</ul>
        <hr className="mx-1.5 my-3 border-marino-2" />
        <ul className="flex flex-col gap-1">{otros.map(item)}</ul>
        <button
          type="button"
          onClick={() => setMenu(menu === 'abierto' ? 'plegado' : 'abierto')}
          aria-expanded={menu === 'abierto'}
          title={menu === 'abierto' ? 'Achicar menú' : 'Agrandar menú'}
          className="mt-auto hidden min-h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3.5 text-[#C5D3F2] hover:bg-marino-2 hover:text-white lg:flex"
        >
          <Icono n="plegar" className="lateral-flecha" />
          <span className="lateral-texto">Achicar menú</span>
          <span className="sr-only">{menu === 'abierto' ? '' : 'Agrandar menú'}</span>
        </button>
      </nav>
      {children}
    </div>
  )
}
