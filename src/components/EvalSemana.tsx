import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { mensajeError } from '../lib/consultas'
import { borrarEvalSemana, cargarEvalSemanas, guardarEvalSemana, RESULTADO_SEMANA, type EvalSemana } from '../lib/evaluacionSemana'
import type { Resultado } from '../lib/tipos'
import { AreaTexto, Boton, MensajeError } from './ui'

/** Evaluar la semana: resultado + comentario. Le llega un aviso al alumno. */
export function FormEvalSemana({
  alumnoId,
  nombre,
  lunes,
  ev,
  sugerido,
  onGuardado,
}: {
  alumnoId: string
  nombre: string
  lunes: string
  ev: EvalSemana | null
  sugerido: Resultado | null
  onGuardado: () => void
}) {
  const [resultado, setResultado] = useState<Resultado | null>(ev?.resultado ?? null)
  const [comentario, setComentario] = useState(ev?.comentario ?? '')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    if (!resultado) return setError('Elegí Cumplió, Parcial o No cumplió.')
    setGuardando(true)
    const e = await guardarEvalSemana(alumnoId, lunes, resultado, comentario, nombre)
    setGuardando(false)
    if (e) return setError(mensajeError(e))
    setError('')
    setOk('Evaluación guardada. Le llegó un aviso.')
    onGuardado()
  }

  async function borrar() {
    if (!ev || !confirm('¿Borrar la evaluación de esta semana?')) return
    const e = await borrarEvalSemana(ev.id)
    if (e) return setError(mensajeError(e))
    setResultado(null)
    setComentario('')
    onGuardado()
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-azul/30 bg-azul/5 p-3">
      <legend className="px-1 font-titulo font-extrabold">📋 Evaluación de la semana</legend>
      {ev?.leida_at && <p className="text-xs text-ok">✓ {nombre.split(' ')[0]} ya la leyó.</p>}
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(RESULTADO_SEMANA) as Resultado[]).map((valor) => (
          <button
            key={valor}
            type="button"
            aria-pressed={resultado === valor}
            onClick={() => (setResultado(valor), setOk(''))}
            className={`min-h-12 rounded-xl border-2 text-sm font-bold ${resultado === valor ? `${RESULTADO_SEMANA[valor].clase} border-marino` : 'border-borde bg-superficie text-tinta'}`}
          >
            {RESULTADO_SEMANA[valor].texto}
          </button>
        ))}
      </div>
      {!resultado && sugerido && (
        <button type="button" onClick={() => setResultado(sugerido)} className="self-start text-left text-sm font-semibold text-azul">
          💡 Según los números: {RESULTADO_SEMANA[sugerido].texto} (tocá para usarlo)
        </button>
      )}
      <AreaTexto
        id={`eval-sem-${alumnoId}`}
        label="Comentario para el alumno"
        placeholder="Ej: Muy buena semana, cumpliste el volumen. La próxima cuidá el ritmo del rodaje."
        rows={3}
        maxLength={1000}
        value={comentario}
        onChange={(e) => (setComentario(e.target.value), setOk(''))}
      />
      <MensajeError>{error}</MensajeError>
      {ok && <p className="text-sm font-semibold text-ok">✓ {ok}</p>}
      <div className="flex gap-2">
        <Boton className="flex-1" onClick={guardar} disabled={guardando}>
          {guardando ? 'Guardando…' : ev ? 'Actualizar evaluación' : 'Guardar evaluación'}
        </Boton>
        {ev && (
          <Boton variante="texto" onClick={borrar}>
            Borrar
          </Boton>
        )}
      </div>
    </fieldset>
  )
}

/** Evaluación de una semana de un alumno (null = sin evaluar; undefined = cargando o falta el SQL). */
export function useEvalSemana(alumnoId: string, lunes: string) {
  const [ev, setEv] = useState<EvalSemana | null | undefined>(undefined)
  const [listo, setListo] = useState(true)
  const recargar = useCallback(async () => {
    const r = await cargarEvalSemanas(lunes, alumnoId)
    setListo(r !== null)
    setEv(r ? (r[0] ?? null) : undefined)
  }, [alumnoId, lunes])
  useEffect(() => {
    setEv(undefined)
    recargar()
  }, [recargar])
  return { ev, listo, recargar }
}

/** Lo que ve el alumno en Mi semana: el resultado y el comentario del entrenador. Al verla, queda leída. */
export function EvalSemanaAlumno({ alumnoId, lunes }: { alumnoId: string; lunes: string }) {
  const { ev } = useEvalSemana(alumnoId, lunes)
  useEffect(() => {
    if (ev && !ev.leida_at) supabase.from('evaluaciones_semana').update({ leida_at: new Date().toISOString() }).eq('id', ev.id).then(() => {})
  }, [ev])
  if (!ev) return null
  const r = RESULTADO_SEMANA[ev.resultado]
  return (
    <section className="rounded-3xl border-2 bg-superficie p-4" style={{ borderColor: r.color }}>
      <p className="text-xs font-bold uppercase tracking-widest text-texto-2">📋 Evaluación de tu semana</p>
      <p className="mt-1 flex items-center gap-2">
        <span className={`rounded-full px-3 py-1 font-bold ${r.clase}`}>
          {r.emoji} {r.texto}
        </span>
      </p>
      {ev.comentario && <p className="mt-2 whitespace-pre-line rounded-xl bg-fondo px-3 py-2 text-sm">💬 {ev.comentario}</p>}
    </section>
  )
}
