import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { aplaudir, cargarMuro, destacado, EMOJIS_APLAUSO, MENSAJES_RAPIDOS, quitarAplauso, type EmojiAplauso, type PublicacionMuro } from '../../lib/aplausos'
import { mensajeError } from '../../lib/consultas'
import { DIAS, diaSemana, hoyPY, sumarDias } from '../../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoRitmo } from '../../lib/formato'
import { Icono } from '../Iconos'
import { useTipos } from '../Semana'
import { Avatar, Boton, Cargando, Hoja, MensajeError, Vacio } from '../ui'

function etiquetaDia(fecha: string, hoy: string) {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  return `${DIAS[diaSemana(fecha)]} ${formatoFecha(fecha)}`
}

/** Muro del equipo: las sesiones de los últimos días y los aplausos de los compañeros. */
export function Muro({ modo, onCargado }: { modo: 'alumno' | 'entrenador'; onCargado?: (m: PublicacionMuro[]) => void }) {
  const hoy = hoyPY()
  const [muro, setMuro] = useState<PublicacionMuro[] | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'mios'>('todos')
  const [mensajePara, setMensajePara] = useState<PublicacionMuro | null>(null)
  const { tipo } = useTipos()

  const cargar = useCallback(async () => {
    try {
      const m = await cargarMuro(7)
      setMuro(m)
      if (m) onCargado?.(m)
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cargar el muro.'))
      setMuro([])
    }
  }, [onCargado])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function tocarEmoji(p: PublicacionMuro, emoji: EmojiAplauso) {
    const mio = p.aplausos.find((a) => a.soy_yo)
    setError('')
    // Tocar el mismo emoji otra vez quita el aplauso.
    const err = mio?.emoji === emoji ? await quitarAplauso(p.sesion_id) : await aplaudir(p.sesion_id, emoji, mio?.mensaje ?? '')
    if (err) setError(mensajeError(err, 'No se pudo guardar el aplauso.'))
    cargar()
  }

  if (muro === undefined) return <Cargando />
  if (muro === null)
    return (
      <Vacio>El muro del equipo se activa cuando tu entrenador actualice la app (SQL de aplausos).</Vacio>
    )

  const visibles = filtro === 'mios' ? muro.filter((p) => p.es_mio) : muro
  const dias = [...new Set(visibles.map((p) => p.fecha))]
  const recibidos = muro.filter((p) => p.es_mio).reduce((t, p) => t + p.aplausos.length, 0)

  return (
    <div className="flex flex-col gap-3">
      <MensajeError>{error}</MensajeError>
      {modo === 'alumno' && (
        <div className="flex gap-2 md:max-w-md" role="group" aria-label="Qué sesiones ver">
          {(
            [
              ['todos', 'Todo el equipo'],
              ['mios', 'Las mías'],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filtro === v}
              onClick={() => setFiltro(v)}
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold ${filtro === v ? 'border-azul bg-suave text-azul' : 'border-borde bg-superficie hover:border-azul'}`}
            >
              {t}
              {v === 'mios' && recibidos > 0 && (
                <span className="flex items-center gap-1">
                  · {recibidos} <Icono n="aplauso" tam={18} />
                  <span className="sr-only">aplausos</span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {visibles.length === 0 && (
        <Vacio>{filtro === 'mios' ? 'No registraste sesiones esta semana. ¡Cargá la próxima y que te aplaudan!' : 'Nadie registró sesiones en los últimos 7 días.'}</Vacio>
      )}

      {dias.map((d) => (
        <section key={d} className="grid items-start gap-2 md:grid-cols-2 md:gap-3 xl:grid-cols-3 [&>*]:min-w-0">
          <h2 className="col-span-full px-1 font-titulo text-[1.06rem] font-bold">{etiquetaDia(d, hoy)}</h2>
          {visibles
            .filter((p) => p.fecha === d)
            .map((p) => (
              <TarjetaMuro key={p.sesion_id} p={p} modo={modo} nombreTipo={p.tipo ? tipo(p.tipo).nombre : 'Sesión'} onEmoji={(e) => tocarEmoji(p, e)} onMensaje={() => setMensajePara(p)} />
            ))}
        </section>
      ))}

      {modo === 'alumno' && (
        <p className="text-center text-sm text-texto-2">
          Se ven los compañeros que eligieron aparecer en el ranking. Solo se muestran km, tiempo y ritmo: nada de salud ni comentarios.{' '}
          <Link to="/progreso?tab=ranking" className="font-semibold text-azul">
            Cambiar si aparezco
          </Link>
        </p>
      )}

      <Hoja titulo={mensajePara ? `Mensaje para ${mensajePara.nombre.split(' ')[0]}` : ''} abierta={!!mensajePara} onCerrar={() => setMensajePara(null)}>
        {mensajePara && (
          <FormMensaje
            p={mensajePara}
            onListo={() => {
              setMensajePara(null)
              cargar()
            }}
          />
        )}
      </Hoja>
    </div>
  )
}

function TarjetaMuro({ p, modo, nombreTipo, onEmoji, onMensaje }: { p: PublicacionMuro; modo: 'alumno' | 'entrenador'; nombreTipo: string; onEmoji: (e: EmojiAplauso) => void; onMensaje: () => void }) {
  const mio = p.aplausos.find((a) => a.soy_yo)
  const extra = destacado(p)
  const puedeAplaudir = !p.es_mio
  const emojis = [...new Set(p.aplausos.map((a) => a.emoji))]
  const nombres = [...p.aplausos].sort((a, b) => Number(b.soy_yo) - Number(a.soy_yo)).map((a) => (a.soy_yo ? 'vos' : a.nombre.split(' ')[0]))
  const quienes = nombres.length <= 3 ? nombres.join(', ') : `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más`
  const conMensaje = p.aplausos.filter((a) => a.mensaje)

  return (
    <article className={`rounded-3xl border bg-superficie p-3 ${p.es_mio ? 'border-azul/60' : 'border-borde'}`}>
      <header className="flex items-center gap-3">
        <Avatar url={p.avatar_url} nombre={p.nombre} tam={42} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {p.nombre}
            {p.es_mio && <span className="font-normal text-texto-2"> (vos)</span>}
          </p>
          <p className="truncate text-sm text-texto-2">{p.resumen || nombreTipo}</p>
        </div>
        {extra && <span className="shrink-0 rounded-md bg-suave px-2 py-0.5 text-sm font-semibold text-azul">{extra}</span>}
      </header>

      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ['km', p.km > 0 ? formatoKm(p.km) : '—'],
            ['tiempo', p.duracion_seg ? formatoDuracion(p.duracion_seg) : '—'],
            ['ritmo /km', p.ritmo_seg ? formatoRitmo(p.ritmo_seg) : '—'],
          ] as const
        ).map(([t, v]) => (
          <div key={t} className="rounded-lg bg-suave py-1.5">
            <dd className="font-titulo text-lg font-bold">{v}</dd>
            <dt className="text-xs text-texto-2">{t}</dt>
          </div>
        ))}
      </dl>

      {p.aplausos.length > 0 && (
        <div className="mt-2 text-sm">
          <p>
            <span className="mr-1 text-base">{emojis.join('')}</span>
            <span className="text-texto-2">{quienes}</span>
          </p>
          {conMensaje.length > 0 && (
            <ul className="mt-1 flex flex-col gap-1">
              {conMensaje.map((a, i) => (
                <li key={i} className="flex items-start gap-2 rounded-xl bg-suave px-2 py-1.5">
                  <Avatar url={a.avatar_url} nombre={a.nombre} tam={22} />
                  <span className="min-w-0">
                    <b className="font-semibold">{a.soy_yo ? 'Vos' : a.entrenador ? 'Entrenador' : a.nombre.split(' ')[0]}</b> {a.emoji} {a.mensaje}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {puedeAplaudir ? (
        <div className="mt-2 flex items-center border-t border-borde pt-2 sm:gap-1">
          {EMOJIS_APLAUSO.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={mio?.emoji === e ? `Quitar ${e}` : `Aplaudir con ${e}`}
              aria-pressed={mio?.emoji === e}
              onClick={() => onEmoji(e)}
              className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg text-xl transition-transform active:scale-125 ${mio?.emoji === e ? 'bg-suave ring-2 ring-azul' : 'hover:bg-suave'}`}
            >
              {e}
            </button>
          ))}
          <button type="button" onClick={onMensaje} className="ml-auto flex min-h-11 items-center gap-1 rounded-xl px-0.5 text-sm xl:px-2 font-semibold text-azul hover:bg-azul/10">
            <Icono n="chat" tam={18} className="max-sm:hidden" /> {mio?.mensaje ? 'Editar' : 'Mensaje'}
          </button>
        </div>
      ) : (
        p.aplausos.length === 0 && (
          <p className="mt-2 border-t border-borde pt-2 text-sm text-texto-2">{modo === 'alumno' ? 'Todavía sin aplausos. ¡Ya van a llegar!' : ''}</p>
        )
      )}
    </article>
  )
}

function FormMensaje({ p, onListo }: { p: PublicacionMuro; onListo: () => void }) {
  const mio = p.aplausos.find((a) => a.soy_yo)
  const [emoji, setEmoji] = useState<EmojiAplauso>(mio?.emoji ?? '👏')
  const [texto, setTexto] = useState(mio?.mensaje ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function enviar() {
    setGuardando(true)
    const err = await aplaudir(p.sesion_id, emoji, texto)
    setGuardando(false)
    if (err) return setError(mensajeError(err, 'No se pudo enviar.'))
    onListo()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between gap-1">
        {EMOJIS_APLAUSO.map((e) => (
          <button
            key={e}
            type="button"
            aria-pressed={emoji === e}
            onClick={() => setEmoji(e)}
            className={`flex min-h-12 flex-1 items-center justify-center rounded-xl text-2xl ${emoji === e ? 'bg-suave ring-2 ring-azul' : 'bg-superficie border border-borde'}`}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {MENSAJES_RAPIDOS.map((m) => (
          <button key={m} type="button" onClick={() => setTexto(m)} className="min-h-11 rounded-lg border border-borde bg-superficie px-3 text-sm hover:border-azul">
            {m}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Tu mensaje (opcional)
        <input
          value={texto}
          maxLength={80}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="¡Qué fondo, crack!"
          className="min-h-11 w-full rounded-xl border border-borde bg-superficie px-3 text-base font-normal"
        />
        <span className="text-right text-xs font-normal text-texto-2">{texto.length}/80</span>
      </label>
      <MensajeError>{error}</MensajeError>
      <Boton onClick={enviar} disabled={guardando}>
        {guardando ? 'Enviando…' : `Enviar ${emoji}`}
      </Boton>
    </div>
  )
}
