import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { climaCarrera, estrategiaCarrera, type Clima } from '../../lib/comunidad'
import { DIAS, diaSemana, diasEntre, hoyPY } from '../../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoRitmo, leerDuracion } from '../../lib/formato'
import type { Competencia } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { Icono, type NombreIcono } from '../../components/Iconos'
import { Campo, Cargando, MensajeError, Tarjeta, Titulo } from '../../components/ui'

const LISTA = [
  { cuando: 'La noche anterior', items: ['Ropa y zapatillas preparadas (nada nuevo)', 'Número y alfileres', 'Reloj y celular cargados', 'Cena liviana y conocida', 'Dormir temprano'] },
  { cuando: 'La mañana de la carrera', items: ['Desayuno 2 a 3 horas antes', 'Vaselina donde roza', 'Llegar 45 minutos antes', 'Entrada en calor de 10 minutos', 'Ir al baño con tiempo'] },
]

function leerMarcas(id: string): string[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(`rivero-carrera-${id}`) ?? '[]')
    return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** Modo carrera: cuenta regresiva, estrategia de ritmos, clima y lista para no olvidarse nada. */
export default function ModoCarrera() {
  const { id } = useParams()
  const hoy = hoyPY()
  const [c, setC] = useState<Competencia | null | undefined>(undefined)
  const [clima, setClima] = useState<Clima | null | undefined>(undefined)
  const [prueba, setPrueba] = useState('')
  const [marcas, setMarcas] = useState<string[]>(() => leerMarcas(id!))

  useEffect(() => {
    supabase
      .from('competencias')
      .select('*')
      .eq('id', id!)
      .maybeSingle()
      .then(({ data }) => {
        const comp = data as Competencia | null
        setC(comp)
        if (comp) climaCarrera(comp.lugar, comp.fecha, comp.hora_largada ?? null).then(setClima)
      })
  }, [id])

  function marcar(item: string) {
    const nuevas = marcas.includes(item) ? marcas.filter((m) => m !== item) : [...marcas, item]
    setMarcas(nuevas)
    try {
      localStorage.setItem(`rivero-carrera-${id}`, JSON.stringify(nuevas))
    } catch {
      /* sin almacenamiento */
    }
  }

  if (c === undefined) return <Cargando pantalla />
  if (c === null)
    return (
      <Pantalla titulo="Modo carrera" volver="/carreras">
        <MensajeError>No se encontró la competencia.</MensajeError>
      </Pantalla>
    )

  const faltan = diasEntre(hoy, c.fecha)
  const objetivo = c.tiempo_objetivo_seg ?? leerDuracion(prueba)
  const km = c.distancia_km ? Number(c.distancia_km) : null
  const est = km && objetivo ? estrategiaCarrera(km, objetivo) : null

  return (
    <Pantalla titulo="Modo carrera" volver="/carreras" ancho="ancho">
      <div className="tarjeta-heroe rounded-3xl bg-cobalto p-5 text-white md:p-8">
        <p className="font-titulo text-2xl font-bold md:text-3xl">{c.nombre}</p>
        <p className="text-white/85">
          {DIAS[diaSemana(c.fecha)]} {formatoFecha(c.fecha)}
          {c.hora_largada ? ` · largada ${c.hora_largada.slice(0, 5)}` : ''}
          {c.lugar ? ` · ${c.lugar}` : ''}
        </p>
        <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <p className="font-titulo text-8xl font-bold leading-none md:text-9xl">{faltan > 0 ? faltan : faltan === 0 ? '¡HOY!' : <Icono n="ok" tam={96} aria-label="Carrera realizada" aria-hidden={false} role="img" />}</p>
            {faltan > 0 && <p className="text-white/85">{faltan === 1 ? 'día · ¡es mañana!' : 'días'}</p>}
          </div>
          {km && (
            <div>
              <p className="font-titulo text-5xl font-bold leading-none md:text-6xl">{formatoKm(km)} km</p>
              {objetivo && <p className="mt-1 text-lg text-white/85">objetivo {formatoDuracion(objetivo)}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-2 [&>*]:min-w-0">
      <Tarjeta>
        <Titulo>Estrategia de ritmos</Titulo>
        {!km ? (
          <p className="text-sm text-texto-2">Falta la distancia de la carrera. Pedile a tu entrenador que la cargue.</p>
        ) : (
          <>
            {!c.tiempo_objetivo_seg && (
              <Campo id="prueba-objetivo" label="¿En cuánto querés terminar?" placeholder="Ej.: 52:00" value={prueba} onChange={(e) => setPrueba(e.target.value)} />
            )}
            {est && (
              <>
                <p className="mb-2 mt-1 text-sm text-texto-2">
                  Ritmo promedio <b className="font-titulo text-xl font-bold text-tinta">{formatoRitmo(Math.round(est.ritmo))}/km</b>. Empezá tranquilo y terminá fuerte.
                </p>
                <ul className="flex flex-col gap-2">
                  {est.tramos.map((t, i) => (
                    <li key={i} className="flex items-center gap-3 rounded-xl bg-suave py-2.5 pl-2 pr-3">
                      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-titulo font-bold ${['bg-ok text-sobre-ok', 'bg-azul text-sobre-azul', 'bg-mal text-sobre-mal'][i]}`}>{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {t.nombre} · km {formatoKm(t.desde)}–{formatoKm(t.hasta)}
                        </span>
                        <span className="block text-sm text-texto-2">{t.consejo}</span>
                      </span>
                      <span className="shrink-0 font-titulo text-2xl font-bold">{formatoRitmo(Math.round(t.ritmo))}</span>
                    </li>
                  ))}
                </ul>
                <p className="mb-2 mt-4 font-semibold">Tiempos de paso</p>
                <div className="grid grid-cols-3 gap-1.5 text-center sm:grid-cols-4">
                  {est.parciales.map((p) => (
                    <div key={p.km} className="rounded-xl bg-suave p-2">
                      <p className="text-xs font-semibold text-texto-2">km {formatoKm(p.km)}</p>
                      <p className="font-titulo text-lg font-bold">{formatoDuracion(p.seg)}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </Tarjeta>

      <Tarjeta>
        <Titulo>Clima para la largada</Titulo>
        {clima === undefined ? (
          <Cargando />
        ) : clima === null ? (
          <p className="text-sm text-texto-2">{faltan > 15 ? 'El pronóstico aparece unos 15 días antes de la carrera.' : 'No se pudo obtener el pronóstico.'}</p>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2 text-center">
              {(
                [
                  ['termometro', `${clima.temp}°`, `sensación ${clima.sensacion}°`],
                  ['gota', `${clima.lluvia}%`, 'lluvia'],
                  ['semana', `${clima.viento}`, 'km/h viento'],
                  ['gota', `${clima.humedad}%`, 'humedad'],
                ] as [NombreIcono, string, string][]
              ).map(([i, v, t]) => (
                <div key={t} className="min-w-0 rounded-xl bg-suave p-2">
                  <Icono n={i} className="mx-auto text-azul" />
                  <p className="font-titulo text-xl font-bold">{v}</p>
                  <p className="text-xs text-texto-2">{t}</p>
                </div>
              ))}
            </div>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {clima.consejos.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Icono n="info" tam={18} className="mt-0.5 text-azul" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-texto-2">
              Pronóstico para {clima.lugar} a las {(c.hora_largada ?? '07:00').slice(0, 5)} · Open-Meteo
            </p>
          </>
        )}
      </Tarjeta>

      <Tarjeta className="lg:col-span-2">
        <Titulo>Para no olvidarte nada</Titulo>
        <div className="grid gap-3 md:grid-cols-2 md:gap-4">
        {LISTA.map((g) => (
          <div key={g.cuando}>
            <p className="mb-1 text-sm font-semibold text-texto-2">{g.cuando}</p>
            <ul className="flex flex-col gap-1">
              {g.items.map((it) => (
                <li key={it}>
                  <label className="flex min-h-11 items-center gap-3 rounded-xl px-2 hover:bg-suave">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--color-azul)]" checked={marcas.includes(it)} onChange={() => marcar(it)} />
                    <span className={marcas.includes(it) ? 'text-texto-2 line-through' : ''}>{it}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
        </div>
      </Tarjeta>
      </div>
    </Pantalla>
  )
}
