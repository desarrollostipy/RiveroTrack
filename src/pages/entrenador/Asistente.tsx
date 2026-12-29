import { Icono } from '../../components/Iconos'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { armarInforme, type Informe, type Item } from '../../lib/asistente'
import { mensajeError } from '../../lib/consultas'
import { hoyPY, lunesDe, rangoSemana, sumarDias } from '../../lib/fechas'
import { formatoKm } from '../../lib/formato'
import { linkWhatsApp } from '../../lib/whatsapp'
import { Pantalla } from '../../components/Pantalla'
import { Boton, Cargando, Indicador, MensajeError, SelectorPeriodo, Tarjeta, Titulo, Vacio } from '../../components/ui'

/** Asistente sin costo: el informe de la semana armado con reglas, listo para actuar. */
export default function Asistente() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const hoy = hoyPY()
  // Por defecto, la semana pasada (la que ya terminó).
  const lunes = lunesDe(params.get('semana') || sumarDias(lunesDe(hoy), -7))
  const [inf, setInf] = useState<Informe | null>(null)
  const [error, setError] = useState('')
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let vigente = true
    setInf(null)
    setError('')
    armarInforme(lunes)
      .then((i) => vigente && setInf(i))
      .catch((e) => vigente && setError(mensajeError(e, 'No se pudo armar el informe.')))
    return () => {
      vigente = false
    }
  }, [lunes])

  async function copiar() {
    if (!inf) return
    try {
      await navigator.clipboard.writeText(inf.mensajeGrupo)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      setError('No se pudo copiar. Mantené apretado el texto para copiarlo.')
    }
  }

  const g = inf?.grupo
  const variacion = g && g.kmAntes > 0 ? Math.round((100 * (g.km - g.kmAntes)) / g.kmAntes) : null

  return (
    <Pantalla ancho="ancho" titulo="Asistente" subtitulo="Tu informe de la semana, armado solo y sin costo" volver="/herramientas">
      <div className="w-full md:max-w-md">
      <SelectorPeriodo
        texto={rangoSemana(lunes)}
        detalle={lunes === lunesDe(hoy) ? <span className="text-sm text-texto-2">Semana en curso</span> : undefined}
        onAnterior={() => navigate(`/asistente?semana=${sumarDias(lunes, -7)}`, { replace: true })}
        onSiguiente={() => lunes < lunesDe(hoy) && navigate(`/asistente?semana=${sumarDias(lunes, 7)}`, { replace: true })}
      />
      </div>
      <MensajeError>{error}</MensajeError>
      {!inf && !error && <Cargando />}
      {inf && g && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Indicador valor={`${formatoKm(g.km)}`} texto={`km del grupo${variacion !== null ? ` (${variacion >= 0 ? '+' : ''}${variacion}% vs. anterior)` : ''}`} tono="azul" />
            <Indicador valor={g.sesionesPlan ? `${Math.round((100 * g.sesiones) / g.sesionesPlan)}%` : '—'} texto={`cumplimiento (${g.sesiones}/${g.sesionesPlan} sesiones)`} tono="ok" />
          </div>

          <Tarjeta>
            <Titulo>Tus pendientes</Titulo>
            {inf.tareas.length === 0 ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-ok">
                <Icono n="ok" tam={18} /> Nada pendiente. ¡Todo al día!
              </p>
            ) : (
              <ul className="flex flex-col gap-1">
                {inf.tareas.map((t) => (
                  <li key={t.texto}>
                    <Link to={t.a} className="flex min-h-11 items-center gap-2 rounded-xl px-2 hover:bg-fondo">
                      <span className="flex-1">{t.texto}</span>
                      <Icono n="derecha" tam={20} className="text-texto-2" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>

          <Seccion titulo={`Para felicitar (${inf.felicitar.length})`} vacio="Esta semana nadie se destacó por encima de su promedio." items={inf.felicitar} tono="ok" />
          <Seccion titulo={`Para mirar (${inf.mirar.length})`} vacio="Nadie con señales raras esa semana." items={inf.mirar} tono="parcial" />

          {inf.ahora.length > 0 && (
            <Tarjeta>
              <Titulo accion={<Link to="/alertas" className="flex min-h-11 items-center text-sm font-semibold text-azul">Ver alertas</Link>}>Urgente ahora</Titulo>
              <ul className="flex flex-col gap-1 text-sm">
                {inf.ahora.slice(0, 6).map((a, i) => (
                  <li key={i}>
                    <Link to={`/alumnos/${a.alumnoId}?tab=${a.tab}`} className="flex gap-2 rounded-xl px-2 py-1.5 hover:bg-fondo">
                      <Icono n="alerta" tam={18} className="mt-0.5 text-mal" />
                      <span>
                        <b>{a.nombre.split(' ')[0]}</b>: {a.titulo}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}

          <Tarjeta>
            <Titulo>Mensaje para el grupo</Titulo>
            <pre className="whitespace-pre-wrap rounded-2xl bg-fondo p-3 font-sans text-sm">{inf.mensajeGrupo}</pre>
            <p className="mt-1 text-xs text-texto-2">Solo nombra a quienes aparecen en el ranking. Revisalo antes de mandarlo.</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Boton variante="borde" onClick={copiar}>
                {copiado ? 'Copiado' : 'Copiar'}
              </Boton>
              <a
                href={linkWhatsApp(null, inf.mensajeGrupo)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center justify-center rounded-xl border border-borde bg-superficie font-semibold text-ok hover:border-ok"
              >
                WhatsApp
              </a>
            </div>
          </Tarjeta>
          <p className="text-center text-xs text-texto-2">
            El asistente compara la semana de cada alumno con sus 4 semanas anteriores. No usa inteligencia artificial: no tiene costo y tus datos no salen de la app.
          </p>
        </>
      )}
    </Pantalla>
  )
}

function Seccion({ titulo, vacio, items, tono }: { titulo: string; vacio: string; items: Item[]; tono: 'ok' | 'parcial' }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-titulo text-[1.06rem] font-bold">{titulo}</h2>
      {items.length === 0 ? (
        <Vacio>{vacio}</Vacio>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
          {items.map((it, i) => (
            <li key={`${it.alumnoId}-${i}`} className="flex items-start gap-3 rounded-2xl border border-borde bg-superficie p-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tono === 'ok' ? 'bg-ok/12 text-ok' : 'bg-parcial/20 text-parcial-tinta'}`}>
                <Icono n={tono === 'ok' ? 'aplauso' : 'alerta'} />
              </span>
              <span className="min-w-0 flex-1">
                <Link to={`/alumnos/${it.alumnoId}`} className="block font-semibold hover:text-azul">
                  {it.nombre}
                </Link>
                <span className="block text-sm text-texto-2">{it.texto}</span>
              </span>
              <a
                href={linkWhatsApp(it.telefono, it.whatsapp)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Escribirle a ${it.nombre} por WhatsApp`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-borde text-ok hover:border-ok"
              >
                <Icono n="chat" tam={20} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
