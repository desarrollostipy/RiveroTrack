import { Icono } from '../../../components/Iconos'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../../lib/supabase'
import { cargarSemanas, mensajeError } from '../../../lib/consultas'
import { resumenSemana } from '../../../lib/calculos'
import { hoyPY, lunesDe, rangoSemana, sumarDias } from '../../../lib/fechas'
import { formatoKm } from '../../../lib/formato'
import type { SemanaCompleta } from '../../../lib/tipos'
import { ListaDias } from '../../../components/Semana'
import { ChipExtra } from '../../../components/ActividadesExtra'
import { useExtras } from '../../../lib/extras'
import { AreaTexto, Boton, Cargando, MensajeError, MensajeOk, SelectorPeriodo, Tarjeta, Titulo, Vacio } from '../../../components/ui'
import { CompetenciasDeLaSemana, EnergiaSemana } from '../../../components/Energia'
import { kmDeCompetencias, useCompetenciasHechas } from '../../../lib/competenciasSemana'
import { FormEvalSemana, useEvalSemana } from '../../../components/EvalSemana'
import { numerosSemana } from '../../../lib/evaluacionSemana'

export function TabSemana({ alumnoId, nombre }: { alumnoId: string; nombre: string }) {
  const hoy = hoyPY()
  const [lunes, setLunes] = useState(lunesDe(hoy))
  const evalSem = useEvalSemana(alumnoId, lunes)
  const [semana, setSemana] = useState<SemanaCompleta | null | undefined>(undefined)
  const { extras } = useExtras(alumnoId, lunes, sumarDias(lunes, 6))
  const competencias = useCompetenciasHechas(alumnoId, lunes, sumarDias(lunes, 6))

  const pedido = useRef(0)
  const cargar = useCallback(async () => {
    // Solo vale la respuesta del último pedido (al cambiar de semana rápido).
    const n = ++pedido.current
    try {
      const [s] = await cargarSemanas({ alumnoId, desde: lunes, hasta: lunes })
      if (n === pedido.current) setSemana(s ?? null)
    } catch {
      if (n === pedido.current) setSemana((x) => (x === undefined ? null : x))
    }
  }, [alumnoId, lunes])

  useEffect(() => {
    setSemana(undefined)
  }, [alumnoId, lunes])

  useEffect(() => {
    cargar()
  }, [cargar])

  useEffect(() => {
    const canal = supabase
      .channel(`ficha-${alumnoId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sesiones_registradas', filter: `alumno_id=eq.${alumnoId}` }, () => cargar())
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [alumnoId, cargar])

  // Las competencias de running y pista con resultado también suman km a la semana.
  const kmComp = kmDeCompetencias(
    competencias,
    (semana?.sesiones ?? []).filter((s) => s.registro).map((s) => ({ fecha: s.fecha, distancia_km: s.registro!.distancia_km })),
  )
  const base = semana ? resumenSemana(semana.sesiones, extras) : null
  const r = base ? { ...base, kmReal: base.kmReal + kmComp } : null

  return (
    <div className="flex flex-col gap-3">
      <SelectorPeriodo
        texto={rangoSemana(lunes)}
        detalle={semana === undefined ? '' : semana ? (semana.estado === 'publicado' ? 'Publicado · el alumno lo ve' : 'Borrador · el alumno no lo ve') : 'Sin plan'}
        onAnterior={() => setLunes(sumarDias(lunes, -7))}
        onSiguiente={() => setLunes(sumarDias(lunes, 7))}
      />
      {r && (
        <p className="text-sm text-texto-2">
          <span className="font-mono font-semibold text-tinta">
            {formatoKm(r.kmReal)} / {r.estimado ? '≈' : ''}
            {formatoKm(r.kmPlan)} km
          </span>{' '}
          · {r.hechas}/{r.plan} sesiones
        </p>
      )}
      {semana?.nota_semana && <Tarjeta className="flex items-start gap-2 text-sm">
          <Icono n="nota" tam={18} className="mt-0.5 text-texto-2" /> {semana.nota_semana}
        </Tarjeta>}
      <CompetenciasDeLaSemana lista={competencias} />
      {lunes <= hoy && <EnergiaSemana alumnoId={alumnoId} lunes={lunes} deOtro />}

      <Link
        to={`/alumnos/${alumnoId}/plan?semana=${lunes}`}
        className="boton-accion flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold"
      >
        {semana ? 'Editar plan' : 'Armar plan de esta semana'}
      </Link>

      {semana === undefined && <Cargando />}
      {semana === null && <Vacio>No hay plan para esta semana.</Vacio>}
      {semana === null && extras.map((x) => <ChipExtra key={x.id} a={x} />)}
      {semana && (
        <ListaDias
          lunes={lunes}
          sesiones={semana.sesiones}
          extras={extras}
          hoy={hoy}
          accion={(s) =>
            s.registro && !s.evaluacion ? (
              <Link to={`/evaluar/${s.id}`} className="boton-accion flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold">
                Evaluar
              </Link>
            ) : s.evaluacion || (s.fecha < hoy && !s.registro) ? (
              <Link to={`/evaluar/${s.id}`} className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-azul hover:bg-azul/10">
                {s.evaluacion ? 'Ver / editar' : 'Comentar'}
              </Link>
            ) : null
          }
        />
      )}

      {semana && lunes <= hoy && semana.sesiones.some((s) => s.tipo !== 'descanso') && evalSem.listo && evalSem.ev !== undefined && (
        <FormEvalSemana
          key={`${lunes}-${evalSem.ev?.id ?? 'nueva'}`}
          alumnoId={alumnoId}
          nombre={nombre}
          lunes={lunes}
          ev={evalSem.ev}
          sugerido={numerosSemana(semana, hoy).sugerido}
          onGuardado={evalSem.recargar}
        />
      )}
      <Link to={`/resumen-semanal?semana=${lunes}`} className="flex min-h-11 items-center justify-center gap-2 text-center text-sm font-semibold text-azul">
        <Icono n="semana" tam={18} /> Ver el resumen de todos los alumnos esta semana
      </Link>

      <NotasPrivadas alumnoId={alumnoId} />
    </div>
  )
}

function NotasPrivadas({ alumnoId }: { alumnoId: string }) {
  const [notas, setNotas] = useState('')
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('notas_privadas')
      .select('notas')
      .eq('alumno_id', alumnoId)
      .maybeSingle()
      .then(({ data }) => setNotas(data?.notas ?? ''))
  }, [alumnoId])

  async function guardar() {
    setError('')
    const { error } = await supabase.from('notas_privadas').upsert({ alumno_id: alumnoId, notas: notas.trim() })
    if (error) setError(mensajeError(error))
    else setEstado('Notas guardadas.')
  }

  return (
    <Tarjeta className="mt-2 !bg-suave">
      <Titulo>
        <span className="flex items-center gap-2">
          <Icono n="candado" tam={20} /> Notas privadas
        </span>
      </Titulo>
      <p className="mb-2 text-sm text-texto-2">Solo las ves vos. El alumno no puede leerlas.</p>
      <AreaTexto id="notas-privadas" label="Notas" value={notas} onChange={(e) => (setNotas(e.target.value), setEstado(''))} rows={4} />
      <div className="mt-2 flex items-center gap-3">
        <Boton variante="borde" onClick={guardar}>
          Guardar notas
        </Boton>
        <MensajeOk>{estado}</MensajeOk>
      </div>
      <MensajeError>{error}</MensajeError>
    </Tarjeta>
  )
}
