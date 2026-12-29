import { useCallback, useEffect, useState } from 'react'
import { avisarSiFalla } from '../../lib/consultas'
import { supabase } from '../../lib/supabase'
import { useMiAlumno } from '../../lib/alumno'
import { mensajeError } from '../../lib/consultas'
import { notificar } from '../../lib/push'
import { Link } from 'react-router'
import { hoyPY } from '../../lib/fechas'
import { leerDuracion, tipearDuracion } from '../../lib/formato'
import type { Competencia } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { Icono } from '../../components/Iconos'
import { DetalleCompetencia, FormResultado, OpcionesDistancia, SelectorDisciplina } from '../../components/Competencias'
import { DISCIPLINAS, disciplinaDe, errorDistanciaComp, leerDistanciaComp, type Disciplina } from '../../lib/disciplinas'
import { EventosAlumno } from '../../components/comunidad/Eventos'
import { BotonCompartir, imagenDeCarrera } from '../../components/Compartir'
import { AreaTexto, Boton, Campo, Cargando, Hoja, MensajeError, MensajeOk, Titulo, Vacio } from '../../components/ui'

// Las competencias del alumno: proponer, ver si el profe la aprobó,
// cargar el resultado y ver el historial.
export default function Carreras() {
  const { alumno } = useMiAlumno()
  const hoy = hoyPY()
  const [lista, setLista] = useState<Competencia[] | null>(null)
  const [proponiendo, setProponiendo] = useState(false)
  const [resultadoDe, setResultadoDe] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(async () => {
    const { data } = await supabase.from('competencias').select('*').eq('alumno_id', alumno.id).order('fecha')
    setLista((data ?? []) as Competencia[])
  }, [alumno.id])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function retirar(c: Competencia) {
    if (!confirm(`¿Retirar la propuesta "${c.nombre}"?`)) return
    avisarSiFalla(await supabase.from('competencias').delete().eq('id', c.id))
    cargar()
  }

  // El día de la carrera ya aparece en Resultados para cargar el tiempo apenas termina.
  const proximas = (lista ?? []).filter((c) => c.fecha > hoy || (c.fecha === hoy && c.estado !== 'aprobada'))
  const pasadas = (lista ?? []).filter((c) => c.fecha <= hoy && c.estado === 'aprobada').reverse()

  return (
    <Pantalla
      titulo="Carreras"
      ancho="ancho"
      subtitulo="Tus competencias y resultados"
      derecha={
        <div className="flex gap-2">
          <Link to="/calculadora" aria-label="Calculadora de ritmos" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-borde bg-superficie hover:border-azul hover:text-azul">
            <Icono n="calculadora" />
          </Link>
          <Boton className="flex items-center gap-1.5" onClick={() => setProponiendo(true)}>
            <Icono n="sumar" tam={20} /> Proponer
          </Boton>
        </div>
      }
    >
      <MensajeOk>{aviso}</MensajeOk>
      <EventosAlumno alumnoId={alumno.id} />
      {lista === null && <Cargando />}

      {lista && (
        <>
          <Titulo>Próximas</Titulo>
          {proximas.length === 0 && (
            <Vacio>
              ¿Querés correr alguna carrera? Tocá <strong>Proponer</strong> y tu entrenador te dice si la podés correr.
            </Vacio>
          )}
          <div className="grid items-start gap-3 empty:hidden md:grid-cols-2 md:gap-4 xl:grid-cols-3 [&>*]:min-w-0">
          {proximas.map((c) => (
            <DetalleCompetencia key={c.id} c={c}>
              {c.estado === 'aprobada' && disciplinaDe(c) === 'running' && (
                <Link to={`/carrera/${c.id}`} className="boton-accion flex min-h-11 items-center justify-center gap-2 rounded-xl font-semibold">
                  <Icono n="bandera" tam={20} /> Modo carrera
                </Link>
              )}
              {c.estado === 'propuesta' && (
                <Boton variante="texto" className="self-start" onClick={() => retirar(c)}>
                  Retirar propuesta
                </Boton>
              )}
            </DetalleCompetencia>
          ))}
          </div>

          <Titulo>Resultados</Titulo>
          {pasadas.length === 0 && <Vacio>Acá van a quedar tus carreras con sus resultados.</Vacio>}
          <div className="grid items-start gap-3 empty:hidden md:grid-cols-2 md:gap-4 xl:grid-cols-3 [&>*]:min-w-0">
          {pasadas.map((c) => (
            <DetalleCompetencia key={c.id} c={c}>
              {c.fecha === hoy && !c.resultado_tiempo_seg && resultadoDe !== c.id && disciplinaDe(c) === 'running' && (
                <Link to={`/carrera/${c.id}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-azul font-semibold text-azul">
                  <Icono n="bandera" tam={20} /> Modo carrera
                </Link>
              )}
              {resultadoDe === c.id ? (
                <FormResultado
                  c={c}
                  onCancelar={() => setResultadoDe(null)}
                  onListo={() => (setResultadoDe(null), setAviso('¡Resultado guardado! Compartilo con tu foto.'), cargar())}
                />
              ) : c.resultado_tiempo_seg ? (
                <div className="flex flex-wrap items-center gap-2">
                  <BotonCompartir
                    permitirFoto
                    variante="primario"
                    etiqueta="Compartir mi resultado"
                    nombreArchivo={`carrera-${c.fecha}.png`}
                    texto={`🏁 ${c.nombre} #RiveroTrack`}
                    generar={(d) => imagenDeCarrera(c, alumno.nombre, d)}
                  />
                  <Boton variante="texto" onClick={() => setResultadoDe(c.id)}>
                    Editar resultado
                  </Boton>
                </div>
              ) : (
                <Boton className="flex items-center gap-2 self-start" onClick={() => setResultadoDe(c.id)}>
                  <Icono n="cronometro" tam={20} /> Cargar mi resultado
                </Boton>
              )}
            </DetalleCompetencia>
          ))}
          </div>
        </>
      )}

      <Proponer abierta={proponiendo} onCerrar={() => setProponiendo(false)} onListo={() => (setAviso('Propuesta enviada. Tu entrenador te va a responder acá.'), cargar())} />
    </Pantalla>
  )
}

function Proponer({ abierta, onCerrar, onListo }: { abierta: boolean; onCerrar: () => void; onListo: () => void }) {
  const [disciplina, setDisciplina] = useState<Disciplina>('running')
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState('')
  const [km, setKm] = useState('')
  const [lugar, setLugar] = useState('')
  const [objetivo, setObjetivo] = useState('')
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState('')

  async function enviar() {
    setError('')
    if (!nombre.trim() || !fecha) return setError('Completá el nombre y la fecha.')
    if (fecha < hoyPY()) return setError('La fecha ya pasó.')
    const errDist = errorDistanciaComp(disciplina, km.trim() ? leerDistanciaComp(disciplina, km) : null)
    if (errDist) return setError(errDist)
    if (objetivo.trim() && !leerDuracion(objetivo)) return setError('Revisá el tiempo objetivo, por ejemplo 50:00 (los segundos van hasta 59).')
    const { data: nuevaId, error } = await supabase.rpc('proponer_competencia', {
      p_nombre: nombre,
      p_fecha: fecha,
      p_distancia_km: leerDistanciaComp(disciplina, km),
      p_tiempo_objetivo_seg: objetivo ? leerDuracion(objetivo) : null,
      p_lugar: lugar,
      p_comentario: comentario,
      // Running va sin este dato para que funcione aunque la base no tenga todavía las disciplinas.
      ...(disciplina !== 'running' ? { p_disciplina: disciplina } : {}),
    })
    if (error) return setError(mensajeError(error))
    if (nuevaId) notificar({ tipo: 'competencia', competencia_id: nuevaId as string })
    setDisciplina('running')
    setNombre('')
    setFecha('')
    setKm('')
    setLugar('')
    setObjetivo('')
    setComentario('')
    onCerrar()
    onListo()
  }

  return (
    <Hoja titulo="Proponer una competencia" abierta={abierta} onCerrar={onCerrar}>
      <p className="text-sm text-texto-2">Tu entrenador la revisa y te dice si la podés correr.</p>
      <SelectorDisciplina valor={disciplina} onChange={(d) => (setDisciplina(d), setKm(''))} />
      <Campo id="prop-nombre" label="Nombre de la competencia" placeholder="Ej: 10K Nocturna de Asunción" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Campo id="prop-fecha" label="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      <div>
        <Campo id="prop-km" label={`Distancia (${DISCIPLINAS[disciplina].unidad})`} inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />
        <div className="mt-2">
          <OpcionesDistancia valor={km} onChange={setKm} disciplina={disciplina} />
        </div>
      </div>
      <Campo id="prop-lugar" label="Lugar (opcional)" placeholder="Ej: Costanera de Asunción" value={lugar} onChange={(e) => setLugar(e.target.value)} />
      <Campo id="prop-obj" label="Tiempo que te gustaría hacer (opcional)" placeholder="50:00" inputMode="numeric" value={objetivo} onChange={(e) => setObjetivo(tipearDuracion(e.target.value))} />
      <AreaTexto
        id="prop-com"
        label="Comentario para tu entrenador (opcional)"
        rows={2}
        placeholder="Ej: Es con mi grupo del trabajo, la quiero correr tranquilo."
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
      />
      <MensajeError>{error}</MensajeError>
      <Boton onClick={enviar}>Enviar propuesta</Boton>
    </Hoja>
  )
}
