import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { mensajeError } from '../../lib/consultas'
import { useGrupos } from '../../lib/grupos'
import { notificar } from '../../lib/push'
import { rangoSemana } from '../../lib/fechas'
import type { Alumno } from '../../lib/tipos'
import { Boton, Hoja, MensajeError } from '../../components/ui'

type FilaSesion = Record<string, unknown> & { fecha: string; turno: number }

export const FALTA_BASE = 'Falta actualizar la base de datos. No se tocó ningún plan.'

/** Reemplaza la semana de un alumno en un solo paso (si ya registró sesiones, se omite). */
export async function copiarSemana(
  alumnoId: string,
  semana: string,
  nota: string,
  sesiones: object[],
  publicar: boolean,
): Promise<{ resultado: 'copiado' | 'omitido' | 'falta' | 'error'; mensaje?: string }> {
  const { data, error } = await supabase.rpc('copiar_semana', {
    p_alumno_id: alumnoId,
    p_semana: semana,
    p_nota: nota.trim() || null,
    p_sesiones: sesiones.map((s) => {
      const { id: _id, plan_id: _p, created_at: _c, updated_at: _u, ...resto } = s as Record<string, unknown>
      return resto
    }),
    p_publicar: publicar,
  })
  if (error?.code === 'PGRST202' || error?.code === '42883') return { resultado: 'falta' }
  if (error) return { resultado: 'error', mensaje: mensajeError(error, 'no se pudo confirmar la copia') }
  if (data === 'copiado' || data === 'omitido') return { resultado: data }
  return { resultado: 'error', mensaje: 'no se pudo confirmar la copia' }
}

/**
 * Copia el plan de esta semana a otros alumnos (por ejemplo, a todo un grupo).
 * Si un alumno ya registró sesiones esa semana, no se le toca el plan.
 */
export function CopiarAOtros({
  abierta,
  onCerrar,
  alumnoOrigen,
  lunes,
  sesiones,
  nota,
  onListo,
}: {
  abierta: boolean
  onCerrar: () => void
  alumnoOrigen: string
  lunes: string
  sesiones: FilaSesion[]
  nota: string
  onListo: (mensaje: string) => void
}) {
  const { grupos } = useGrupos()
  const [alumnos, setAlumnos] = useState<Pick<Alumno, 'id' | 'nombre' | 'grupo_id'>[]>([])
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [publicar, setPublicar] = useState(false)
  const [trabajando, setTrabajando] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierta) return
    setError('')
    supabase
      .from('alumnos')
      .select('id, nombre, grupo_id')
      .eq('activo', true)
      .neq('id', alumnoOrigen)
      .order('nombre')
      .then(({ data }) => setAlumnos((data ?? []) as Alumno[]))
  }, [abierta, alumnoOrigen])

  const alternar = (id: string) => setElegidos((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])))
  const elegirGrupo = (grupoId: string) => setElegidos(new Set(alumnos.filter((a) => a.grupo_id === grupoId).map((a) => a.id)))

  async function copiar() {
    setError('')
    if (!sesiones.length) return setError('Esta semana está vacía: no hay nada para copiar.')
    const destino = alumnos.filter((x) => elegidos.has(x.id))
    if (!destino.length) return setError('Elegí al menos un alumno.')
    setTrabajando('Revisando los planes…')
    const { data, error: eRevisar } = await supabase
      .from('planes_semanales')
      .select('alumno_id, estado, sesiones_planificadas(id)')
      .eq('semana_inicio', lunes)
      .in('alumno_id', destino.map((a) => a.id))
    if (eRevisar) {
      setTrabajando('')
      return setError(mensajeError(eRevisar, 'No se pudieron revisar los planes. No se copió nada.'))
    }
    const conPlan = ((data ?? []) as { estado: string; sesiones_planificadas: unknown[] }[]).filter((p) => p.estado === 'publicado' || p.sesiones_planificadas.length > 0)
    const publicados = conPlan.filter((p) => p.estado === 'publicado').length
    const reemplaza = conPlan.length
      ? `${conPlan.length} ya ${conPlan.length === 1 ? 'tiene' : 'tienen'} plan esa semana (${publicados} publicado${publicados === 1 ? '' : 's'}) y se ${conPlan.length === 1 ? 'reemplaza' : 'reemplazan'}.${publicados && !publicar ? ' Los publicados quedan en borrador y el alumno deja de verlos.' : ''}`
      : 'Ninguno tiene plan esa semana.'
    if (!confirm(`Copiar a ${destino.length} alumno${destino.length === 1 ? '' : 's'}. ${reemplaza} ¿Seguir?`)) return setTrabajando('')

    const copiados: { id: string; nombre: string }[] = []
    const omitidos: string[] = []
    const fallidos: { id: string; texto: string }[] = []
    for (const a of destino) {
      setTrabajando(`Copiando a ${a.nombre}…`)
      const r = await copiarSemana(a.id, lunes, nota, sesiones, publicar)
      if (r.resultado === 'falta') {
        setTrabajando('')
        return setError(FALTA_BASE)
      }
      if (r.resultado === 'copiado') copiados.push(a)
      else if (r.resultado === 'omitido') omitidos.push(a.nombre)
      else fallidos.push({ id: a.id, texto: `${a.nombre} (${r.mensaje})` })
    }
    if (publicar && copiados.length) notificar({ tipo: 'plan_publicado', alumno_ids: copiados.map((a) => a.id), semana: lunes })
    setTrabajando('')

    const hecho = copiados.length
      ? `Plan copiado ${publicar ? 'y publicado' : '(en borrador)'} a: ${copiados.map((a) => a.nombre).join(', ')}.`
      : 'No se copió el plan a nadie.'
    const saltados = omitidos.length ? ` No se tocó a ${omitidos.join(', ')}: ya registraron sesiones esta semana.` : ''
    // Con fallos el panel queda abierto, con los que faltan ya elegidos para reintentar.
    if (fallidos.length) {
      setElegidos(new Set(fallidos.map((x) => x.id)))
      return setError(`${hecho}${saltados} Falló con: ${fallidos.map((x) => x.texto).join(', ')}. Revisá su plan antes de reintentar.`)
    }
    setElegidos(new Set())
    onCerrar()
    onListo(hecho + saltados)
  }

  return (
    <Hoja titulo="Copiar este plan a otros" abierta={abierta} onCerrar={onCerrar}>
      <p className="text-sm text-texto-2">
        Semana {rangoSemana(lunes)}. Se reemplaza el plan de esa semana de cada alumno elegido; después podés ajustar a cada uno.
      </p>
      {grupos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {grupos.map((g) => (
            <Boton key={g.id} variante="borde" onClick={() => elegirGrupo(g.id)}>
              <span className="mr-1 inline-block h-3 w-3 rounded-full align-middle" style={{ background: g.color }} />
              Todo {g.nombre}
            </Boton>
          ))}
        </div>
      )}
      <ul className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
        {alumnos.map((a) => (
          <li key={a.id}>
            <label className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-suave ${elegidos.has(a.id) ? 'bg-suave font-semibold' : ''}`}>
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-azul" checked={elegidos.has(a.id)} onChange={() => alternar(a.id)} />
              <span>{a.nombre}</span>
            </label>
          </li>
        ))}
      </ul>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-azul" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} />
        <span>Publicar directamente (les llega el aviso)</span>
      </label>
      {trabajando && <p role="status" className="font-semibold text-azul">{trabajando}</p>}
      <MensajeError>{sesiones.length ? error : 'Esta semana está vacía: no hay nada para copiar.'}</MensajeError>
      <Boton onClick={copiar} disabled={!!trabajando || !sesiones.length}>
        Copiar a {elegidos.size} alumno{elegidos.size === 1 ? '' : 's'}
      </Boton>
    </Hoja>
  )
}
