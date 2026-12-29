import { compararVuelta, textoTiempo } from '../../lib/intervalos'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { supabase } from '../../lib/supabase'
import { mensajeError } from '../../lib/consultas'
import { notificar } from '../../lib/push'
import { compararFc, compararRitmo, kmPlanificados } from '../../lib/calculos'
import { faseCompartida, infoDe, type RegistroCiclo } from '../../lib/ciclo'
import { DIAS, diaSemana } from '../../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoPpm, formatoRango, formatoRitmo } from '../../lib/formato'
import type { Alumno, Evaluacion, Resultado, SesionPlan, SesionReg } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { MarcaEstado, useTipos } from '../../components/Semana'
import { Icono, type NombreIcono } from '../../components/Iconos'
import { AreaTexto, Boton, Cargando, EtiquetaTipo, MensajeError, Tarjeta, Titulo } from '../../components/ui'
import { leerBloques } from '../../lib/pista'
import { ResumenPista } from '../../components/PistaVueltas'
import { compararTramo, kmFartlek, leerCiclos, leerFartlek, textoFartlek, type CicloFk, type Fartlek } from '../../lib/fartlek'

/** Fartlek: lo que hizo (ritmo en rápidos y suaves) contra lo que pedía el plan. */
function FartlekHecho({ real, plan, ciclos }: { real: Fartlek | null; plan: Fartlek | null; ciclos: CicloFk[] }) {
  if (!real) return null
  const color = (r: number | null, o: number | null | undefined) => {
    const c = compararTramo(r, o ?? null)
    return c === 'en_rango' ? 'text-ok' : c ? 'text-mal' : ''
  }
  const fila = (texto: string, r: number | null, o: number | null) => {
    const c = compararTramo(r, o)
    return (
      <li>
        {texto}: <b className={`font-mono ${c === 'en_rango' ? 'text-ok' : c ? 'text-mal' : ''}`}>{r ? formatoRitmo(r) : '—'}</b>
        {o ? <span className="text-texto-2"> (obj. {formatoRitmo(o)})</span> : null}
      </li>
    )
  }
  const km = kmFartlek(real)
  return (
    <div className="mt-1 rounded-xl bg-suave px-3 py-2 text-xs">
      <p className="font-semibold"><Icono n="repetir" tam={15} className="mr-1 inline align-text-bottom" />{textoFartlek({ ...real, rapido_ritmo: null, suave_ritmo: null })}</p>
      <ul>
        {fila('Rápidos', real.rapido_ritmo, plan?.rapido_ritmo ?? null)}
        {fila('Suaves', real.suave_ritmo, plan?.suave_ritmo ?? null)}
      </ul>
      {km && !ciclos.length ? <p className="text-texto-2">≈ {formatoKm(km)} km según sus ritmos</p> : null}
      {ciclos.length > 0 && (
        <ol className="mt-1 grid gap-0.5 font-mono">
          {ciclos.map((c, i) => (
            <li key={i}>
              {String(i + 1).padStart(2, ' ')}. rápido {textoTiempo(c.c_seg)} <b className={color(c.c_ritmo, plan?.rapido_ritmo)}>{c.c_ritmo ? `@${formatoRitmo(c.c_ritmo)}` : ''}</b>
              {c.r_seg ? (
                <>
                  {' '}
                  · suave {textoTiempo(c.r_seg)} <span className={color(c.r_ritmo, plan?.suave_ritmo)}>{c.r_ritmo ? `@${formatoRitmo(c.r_ritmo)}` : 'caminando/parado'}</span>
                </>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const SENSACION = ['', 'Muy mal', 'Mal', 'Normal', 'Bien', 'Excelente']

export default function EvaluarSesion() {
  const { sesionId } = useParams()
  const navigate = useNavigate()
  const { tipo } = useTipos()
  const [datos, setDatos] = useState<{
    sesion: SesionPlan & { alumno_id: string }
    registro: SesionReg | null
    evaluacion: Evaluacion | null
    alumno: Alumno
    molestia: string | null
    ciclo: ReturnType<typeof faseCompartida>
  } | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [comentario, setComentario] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Evaluar en serie: ?cola=id2,id3… son las que siguen y ?n= el total de la tanda.
  const [params] = useSearchParams()
  const cola = (params.get('cola') ?? '').split(',').filter(Boolean)
  const totalTanda = Number(params.get('n')) || 0
  const enSerie = totalTanda > 0
  const siguiente = () => {
    if (!cola.length) return navigate('/inicio', { replace: true })
    const [prox, ...resto] = cola
    navigate(`/evaluar/${prox}?n=${totalTanda}&cola=${resto.join(',')}`, { replace: true })
  }
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setDatos(null)
    setError('')
    const fallo = () => vigente && setError('No se pudo cargar la sesión. Revisá la conexión.')
    ;(async () => {
      const { data: s, error: eSesion } = await supabase.from('sesiones_planificadas').select('*, planes_semanales(alumno_id)').eq('id', sesionId!).maybeSingle()
      if (eSesion) return fallo()
      if (!vigente) return
      if (!s) return setError('No se encontró la sesión.')
      const alumnoId = (Array.isArray(s.planes_semanales) ? s.planes_semanales[0] : s.planes_semanales).alumno_id as string
      const [r, e, a] = await Promise.all([
        supabase.from('sesiones_registradas').select('*').eq('sesion_planificada_id', sesionId!).maybeSingle(),
        supabase.from('evaluaciones').select('*').eq('sesion_planificada_id', sesionId!).maybeSingle(),
        supabase.from('alumnos').select('*').eq('id', alumnoId).single(),
      ])
      // Sin esta verificación, un error de red se vería como "No registró".
      if (r.error || e.error || a.error) return fallo()
      const alumno = a.data as Alumno
      const registro = r.data as SesionReg | null
      let molestia: string | null = null
      let ciclo: ReturnType<typeof faseCompartida> = null
      // RLS: solo devuelve datos del ciclo si la alumna los comparte.
      if (alumno.sexo === 'F' && alumno.comparte_ciclo) {
        const [m, c, i] = await Promise.all([
          registro ? supabase.from('molestias_ciclo').select('nivel').eq('sesion_registrada_id', registro.id).maybeSingle() : Promise.resolve({ data: null }),
          supabase.from('ciclos_menstruales').select('id, fecha_inicio, fecha_fin').eq('alumno_id', alumnoId),
          infoDe(alumnoId),
        ])
        molestia = (m.data as { nivel: string } | null)?.nivel ?? null
        if (i) ciclo = faseCompartida((c.data ?? []) as RegistroCiclo[], i, s.fecha)
      }
      if (!vigente) return
      const evaluacion = e.data as Evaluacion | null
      setDatos({ sesion: { ...(s as SesionPlan), alumno_id: alumnoId }, registro, evaluacion, alumno, molestia, ciclo })
      setResultado(evaluacion?.resultado ?? (registro ? null : 'no_cumplio'))
      setComentario(evaluacion?.comentario ?? '')
    })().catch(fallo)
    return () => {
      vigente = false
    }
  }, [sesionId, intento])

  async function guardar() {
    if (!resultado) return setError('Elegí Cumplió, Parcial o No cumplió.')
    setGuardando(true)
    const { error } = await supabase
      .from('evaluaciones')
      .upsert({ sesion_planificada_id: sesionId, resultado, comentario: comentario.trim() || null, leida_at: null }, { onConflict: 'sesion_planificada_id' })
    setGuardando(false)
    if (error) return setError(mensajeError(error))
    notificar({ tipo: 'evaluacion', sesion_planificada_id: sesionId! })
    navigator.vibrate?.(15)
    if (enSerie) siguiente()
    else navigate(-1)
  }

  if (!datos)
    return error ? (
      <Pantalla titulo="Evaluar sesión" volver="/inicio">
        <MensajeError>{error}</MensajeError>
        <Boton onClick={() => setIntento((n) => n + 1)}>Reintentar</Boton>
        {enSerie && (
          <Boton variante="borde" onClick={siguiente}>
            Saltar
          </Boton>
        )}
      </Pantalla>
    ) : (
      <Cargando pantalla />
    )
  const { sesion: s, registro: r, alumno, molestia, ciclo } = datos
  const t = tipo(s.tipo)
  const kmPlan = kmPlanificados(s)

  return (
    <Pantalla
      ancho="ancho"
      titulo="Evaluar sesión"
      subtitulo={`${alumno.nombre} · ${DIAS[diaSemana(s.fecha)]} ${formatoFecha(s.fecha)}`}
      volver={enSerie ? '/inicio' : `/alumnos/${alumno.id}`}
      derecha={
        enSerie ? (
          <Boton variante="borde" className="flex items-center gap-1 text-sm" onClick={siguiente}>
            Saltar <Icono n="derecha" tam={18} />
          </Boton>
        ) : undefined
      }
    >
      {enSerie && (
        <div className="flex items-center gap-2">
          <div className="h-2 flex-1 bg-borde corte-avance">
            <div className="h-full bg-azul transition-[width] duration-500 corte-avance" style={{ width: `${(100 * (totalTanda - cola.length)) / totalTanda}%` }} />
          </div>
          <span className="font-mono text-sm text-texto-2">
            {totalTanda - cola.length} de {totalTanda}
          </span>
        </div>
      )}
      <div className="grid gap-3 md:gap-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-3 md:gap-4">
      <div className="grid grid-cols-2 gap-2 md:gap-3">
        <Tarjeta className="min-w-0 !p-3 md:!p-4">
          <p className="mb-1 text-sm text-texto-2">Plan</p>
          <EtiquetaTipo nombre={t.nombre} color={t.color} />
          <p className="mt-1 font-semibold">{s.resumen || t.nombre}</p>
          {kmPlan.km > 0 && (
            <p className="font-mono text-sm">
              {kmPlan.estimado ? '≈' : ''}
              {formatoKm(kmPlan.km)} km
            </p>
          )}
          {s.duracion_min && <p className="font-mono text-sm">{s.duracion_min} min</p>}
          {(s.ritmo_min_seg || s.ritmo_max_seg) && <p className="font-mono text-sm">{formatoRango(s.ritmo_min_seg, s.ritmo_max_seg)}/km</p>}
          {(s.fc_obj_min || s.fc_obj_max) && <p className="font-mono text-sm text-mal"><Icono n="corazon" tam={15} className="mr-1 inline align-text-bottom" />{formatoPpm(s.fc_obj_min, s.fc_obj_max)}</p>}
          {s.estructura && <p className="mt-1 text-xs text-texto-2">{s.estructura}</p>}
        </Tarjeta>
        <Tarjeta className="min-w-0 !p-3 md:!p-4">
          <p className="mb-1 text-sm text-texto-2">Real</p>
          {r ? (
            <dl className="font-mono text-sm">
              <p className="mb-1 text-xs text-texto-2">{r.datos_crudos?.sin_reloj ? 'Corrió sin reloj' : r.origen === 'garmin' ? 'Garmin' : 'Carga manual'}</p>
              {r.datos_crudos?.titulo && <p className="text-xs text-texto-2">“{r.datos_crudos.titulo}”</p>}
              {r.datos_crudos?.desnivel_m || (s.tipo === 'rodaje' && r.datos_crudos?.desnivel_m === 0) ? <p className="text-xs text-texto-2"><Icono n="montana" tam={15} className="mr-1 inline align-text-bottom" />{r.datos_crudos.desnivel_m} m de desnivel</p> : null}
              {r.distancia_km && <p className="text-base font-semibold">{formatoKm(r.distancia_km)} km</p>}
              {r.reps_hechas != null && s.reps && (
                <p className={`font-semibold ${r.reps_hechas >= s.reps ? 'text-ok' : 'text-parcial-tinta'}`}>
                  <Icono n="repetir" tam={15} className="mr-1 inline align-text-bottom" />{r.reps_hechas}/{s.reps} repeticiones
                </p>
              )}
              {r.rep_prom_seg && (
                <p className={claseVuelta(compararVuelta(r.rep_prom_seg, s.rep_seg_min, s.rep_seg_max))}>
                  Vuelta prom. {textoTiempo(r.rep_prom_seg)}
                  {s.rep_seg_min || s.rep_seg_max ? <span className="text-texto-2"> · objetivo {formatoRango(s.rep_seg_min ?? null, s.rep_seg_max ?? null)}</span> : null}
                </p>
              )}
              {r.duracion_seg && <p>{formatoDuracion(r.duracion_seg)}</p>}
              <ResumenPista bloques={leerBloques(r.pista_bloques)} />
              {r.recuperacion_km ? <p className="text-xs text-pista"><Icono n="repetir" tam={15} className="mr-1 inline align-text-bottom" />+ {formatoKm(r.recuperacion_km)} km trotados en las recuperaciones</p> : null}
              <FartlekHecho real={leerFartlek(r.fartlek)} plan={leerFartlek(s.fartlek)} ciclos={leerCiclos(r.fartlek)} />
              {(r.calentamiento_km || r.calentamiento_min || r.calentamiento_garmin_url) && (
                <ParteRegistrada icono="fuego" titulo="Calentamiento" km={r.calentamiento_km} min={r.calentamiento_min} fcp={r.calentamiento_fc_prom} fcm={r.calentamiento_fc_max} link={r.calentamiento_garmin_url} />
              )}
              {(r.afloje_km || r.afloje_min || r.afloje_garmin_url) && (
                <ParteRegistrada icono="pausa" titulo="Afloje" km={r.afloje_km} min={r.afloje_min} fcp={r.afloje_fc_prom} fcm={r.afloje_fc_max} link={r.afloje_garmin_url} />
              )}
              {r.ritmo_prom_seg && (
                <p className={claseRitmo(compararRitmo(r.ritmo_prom_seg, s.ritmo_min_seg, s.ritmo_max_seg))}>{formatoRitmo(r.ritmo_prom_seg)}/km</p>
              )}
              {r.datos_crudos?.ritmo_max_seg ? <p className="text-xs text-texto-2"><Icono n="rayo" tam={15} className="mr-1 inline align-text-bottom" />Máx. {formatoRitmo(r.datos_crudos.ritmo_max_seg)}/km</p> : null}
              {r.calorias ? <p className="text-xs text-texto-2"><Icono n="fuego" tam={15} className="mr-1 inline align-text-bottom" />{r.calorias} kcal</p> : null}
              {r.datos_crudos?.temperatura_c != null && <p className="text-xs text-texto-2"><Icono n="termometro" tam={15} className="mr-1 inline align-text-bottom" />{String(r.datos_crudos.temperatura_c).replace('.', ',')} °C</p>}
              {(r.fc_prom || r.fc_max) && (
                <p>
                  FC <span className={claseFc(compararFc(r.fc_prom, s.fc_obj_min, s.fc_obj_max))}>{r.fc_prom ?? '—'}</span> / {r.fc_max ?? '—'}
                  {compararFc(r.fc_prom, s.fc_obj_min, s.fc_obj_max) === 'alto' && <span className="block font-sans text-xs text-mal">pulso más alto que el objetivo</span>}
                  {compararFc(r.fc_prom, s.fc_obj_min, s.fc_obj_max) === 'bajo' && <span className="block font-sans text-xs text-mal">pulso más bajo que el objetivo</span>}
                  {compararFc(r.fc_prom, s.fc_obj_min, s.fc_obj_max) === 'en_rango' && <span className="block font-sans text-xs text-ok">pulso en rango</span>}
                </p>
              )}
              {!r.fc_prom && (s.fc_obj_min || s.fc_obj_max) && <p className="font-sans text-xs text-texto-2">No cargó el pulso.</p>}
            </dl>
          ) : (
            <p className="text-sm text-mal">No registró esta sesión.</p>
          )}
        </Tarjeta>
      </div>

      {r?.garmin_url && (
        <a
          href={r.garmin_url}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-borde bg-superficie px-4 font-semibold hover:border-azul hover:text-azul"
        >
          Ver la actividad completa en Garmin Connect <Icono n="derecha" tam={18} />
        </a>
      )}

      {r && r.splits?.length > 0 && (
        <Tarjeta className="overflow-x-auto">
          <Titulo>Splits</Titulo>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-texto-2">
              <tr>
                <th className="py-1">Km</th>
                <th>Tiempo</th>
                <th>Ritmo</th>
                <th>FC</th>
                <th>Rango</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {r.splits.map((sp) => {
                const c = compararRitmo(sp.ritmo_seg, s.ritmo_min_seg, s.ritmo_max_seg)
                return (
                  <tr key={sp.km} className="border-t border-borde">
                    <td className="py-1">{sp.km}</td>
                    <td>{formatoDuracion(sp.tiempo_seg)}</td>
                    <td>{formatoRitmo(sp.ritmo_seg)}</td>
                    <td>{sp.fc ?? '—'}</td>
                    <td className={`font-sans text-xs font-semibold ${claseRitmo(c)}`}>
                      {c === 'en_rango' ? 'en rango' : c === 'lento' ? 'más lento' : c === 'rapido' ? 'más rápido' : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Tarjeta>
      )}

      {r && (
        <Tarjeta>
          <Titulo>Lo que dice {alumno.nombre.split(' ')[0]}</Titulo>
          {r.sensacion && (
            <p>
              Sensación: <strong>{r.sensacion}/5 · {SENSACION[r.sensacion]}</strong>
            </p>
          )}
          {r.comentario_alumno ? <p className="mt-1 text-texto-2">“{r.comentario_alumno}”</p> : <p className="text-sm text-texto-2">Sin comentario.</p>}
        </Tarjeta>
      )}

      {ciclo && (
        <p className="rounded-2xl bg-ciclo-fondo px-4 py-3 text-ciclo">
          Ciclo: día {ciclo.dia}{ciclo.fase ? ` · fase ${ciclo.fase}` :ciclo.enPeriodo ? ' · con período' : ''}
          {molestia ? ` · molestias ${molestia}` : ''} <span className="text-sm">(estimado)</span>
        </p>
      )}

      </div>

      <Tarjeta className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24">
      <fieldset>
        <legend className="mb-2 font-titulo text-lg font-bold">Resultado</legend>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['cumplio', 'Cumplió', 'bg-ok text-sobre-ok'],
              ['parcial', 'Parcial', 'bg-parcial/25 text-parcial-tinta'],
              ['no_cumplio', 'No cumplió', 'bg-mal text-sobre-mal'],
            ] as const
          ).map(([valor, texto, clase]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={resultado === valor}
              onClick={() => setResultado(valor)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border-2 text-[0.93rem] font-bold ${resultado === valor ? `${clase} border-tinta` : 'border-borde bg-superficie text-tinta hover:border-azul'}`}
            >
              <MarcaEstado estado={valor} />
              {texto}
            </button>
          ))}
        </div>
      </fieldset>
      <AreaTexto id="comentario-eval" label="Comentario para el alumno" value={comentario} onChange={(e) => setComentario(e.target.value)} />
      <MensajeError>{error}</MensajeError>
      <Boton onClick={guardar} disabled={guardando}>
        {guardando ? 'Guardando…' : enSerie && cola.length ? 'Guardar y seguir' : 'Guardar evaluación'}
      </Boton>
      </Tarjeta>
      </div>
    </Pantalla>
  )
}

const claseFc = (c: ReturnType<typeof compararFc>) => (c === 'en_rango' ? 'text-ok' : c ? 'text-mal' : '')
const claseRitmo = (c: ReturnType<typeof compararRitmo>) => (c === 'en_rango' ? 'text-ok' : c === 'lento' || c === 'rapido' ? 'text-mal' : '')

const claseVuelta = (c: ReturnType<typeof compararVuelta>) => (c === 'en_rango' ? 'font-semibold text-ok' : c ? 'font-semibold text-mal' : '')

/** Calentamiento o afloje registrado: km, minutos, pulso y link a Garmin. */
function ParteRegistrada({ icono, titulo, km, min, fcp, fcm, link }: { icono: NombreIcono; titulo: string; km?: number | null; min?: number | null; fcp?: number | null; fcm?: number | null; link?: string | null }) {
  const pulso = fcp || fcm ? `FC ${[fcp, fcm].filter(Boolean).join(' / ')}${fcp && fcm ? ' (prom / máx)' : fcp ? ' prom' : ' máx'}` : null
  return (
    <p className="text-sm text-texto-2">
      <Icono n={icono} tam={15} className="mr-1 inline align-text-bottom" />
      {titulo} {[km ? `${formatoKm(km)} km` : null, min ? `${min} min` : null, pulso].filter(Boolean).join(' · ')}
      {link && (
        <>
          {' · '}
          <a href={link} target="_blank" rel="noreferrer" className="font-semibold text-azul underline">
            Garmin
          </a>
        </>
      )}
    </p>
  )
}