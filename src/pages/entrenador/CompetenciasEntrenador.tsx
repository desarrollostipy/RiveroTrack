import { Icono } from '../../components/Iconos'
import { useCallback, useEffect, useState } from 'react'
import { avisarSiFalla } from '../../lib/consultas'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { hoyPY, sumarDias } from '../../lib/fechas'
import type { Alumno, Competencia } from '../../lib/tipos'
import { Pantalla } from '../../components/Pantalla'
import { DetalleCompetencia, RevisarCompetencia } from '../../components/Competencias'
import { Cargando, Opciones, Titulo, Vacio } from '../../components/ui'
import { disciplinaDe } from '../../lib/disciplinas'

type Vista = 'aprobar' | 'proximas' | 'resultados'

// Competencias de todos los alumnos: las propuestas para aprobar,
// las próximas y los resultados recientes.
export default function CompetenciasEntrenador() {
  const hoy = hoyPY()
  const [lista, setLista] = useState<Competencia[] | null>(null)
  const [nombres, setNombres] = useState<Record<string, string>>({})
  const [vista, setVista] = useState<Vista>('aprobar')

  const cargar = useCallback(async () => {
    const [c, a] = await Promise.all([
      supabase.from('competencias').select('*').gte('fecha', sumarDias(hoy, -120)).order('fecha'),
      supabase.from('alumnos').select('id, nombre, activo'),
    ])
    const bajas = new Set(((a.data ?? []) as Alumno[]).filter((x) => x.activo === false).map((x) => x.id))
    setLista(((c.data ?? []) as Competencia[]).filter((x) => !bajas.has(x.alumno_id)))
    setNombres(Object.fromEntries(((a.data ?? []) as Alumno[]).map((x) => [x.id, x.nombre])))
  }, [hoy])

  useEffect(() => {
    cargar()
  }, [cargar])

  const aprobar = (lista ?? []).filter((c) => c.estado === 'propuesta' && c.fecha >= hoy)
  const proximas = (lista ?? []).filter((c) => c.estado === 'aprobada' && c.fecha >= hoy)
  const resultados = (lista ?? []).filter((c) => c.estado === 'aprobada' && c.fecha < hoy).reverse()

  // Si no hay nada para aprobar, abrir directamente las próximas.
  useEffect(() => {
    if (lista && aprobar.length === 0 && vista === 'aprobar') setVista('proximas')
  }, [lista])

  const nombreDe = (c: Competencia) => (
    <Link to={`/alumnos/${c.alumno_id}`} className="font-semibold text-azul underline">
      {nombres[c.alumno_id] ?? 'Alumno'}
    </Link>
  )

  return (
    <Pantalla ancho="ancho" titulo="Competencias" subtitulo="De todos tus alumnos" volver="/inicio">
      {lista === null ? (
        <Cargando />
      ) : (
        <>
          <Opciones
            label="Mostrar"
            valor={vista}
            onChange={setVista}
            opciones={[
              { valor: 'aprobar', texto: `Para aprobar (${aprobar.length})` },
              { valor: 'proximas', texto: `Próximas (${proximas.length})` },
              { valor: 'resultados', texto: `Resultados (${resultados.length})` },
            ]}
          />

          {vista === 'aprobar' && (
            <>
              <Titulo>Para aprobar</Titulo>
              {aprobar.length === 0 && <Vacio>No hay competencias esperando tu respuesta.</Vacio>}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start xl:grid-cols-3">
              {aprobar.map((c) => (
                <DetalleCompetencia key={c.id} c={c}>
                  <p className="-mt-1 text-sm">Propuesta por {nombreDe(c)}</p>
                  <RevisarCompetencia c={c} onListo={cargar} />
                </DetalleCompetencia>
              ))}
              </div>
            </>
          )}

          {vista === 'proximas' && (
            <>
              <Titulo>Próximas</Titulo>
              {proximas.length === 0 && <Vacio>No hay competencias aprobadas próximamente.</Vacio>}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start xl:grid-cols-3">
              {proximas.map((c) => (
                <DetalleCompetencia key={c.id} c={c}>
                  <p className="-mt-1 text-sm">{nombreDe(c)}</p>
                  <HoraYPlan c={c} onCambio={cargar} />
                </DetalleCompetencia>
              ))}
              </div>
            </>
          )}

          {vista === 'resultados' && (
            <>
              <Titulo>Resultados (últimos 4 meses)</Titulo>
              {resultados.length === 0 && <Vacio>Todavía no hay carreras corridas.</Vacio>}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start xl:grid-cols-3">
              {resultados.map((c) => (
                <DetalleCompetencia key={c.id} c={c}>
                  <p className="-mt-1 text-sm">
                    {nombreDe(c)}
                    {!c.resultado_tiempo_seg && <span className="text-texto-2"> · sin resultado cargado (cargalo desde su ficha)</span>}
                  </p>
                </DetalleCompetencia>
              ))}
              </div>
            </>
          )}
        </>
      )}
    </Pantalla>
  )
}

/** Hora de largada (para el modo carrera y el clima) y acceso al plan de carrera. */
function HoraYPlan({ c, onCambio }: { c: Competencia; onCambio: () => void }) {
  const [hora, setHora] = useState(c.hora_largada?.slice(0, 5) ?? '')
  async function guardar(v: string) {
    setHora(v)
    avisarSiFalla(await supabase.from('competencias').update({ hora_largada: v || null }).eq('id', c.id))
    onCambio()
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col text-sm font-semibold">
        Largada
        <input type="time" value={hora} onChange={(e) => guardar(e.target.value)} className="min-h-11 rounded-xl border-[1.5px] border-borde bg-superficie px-3 font-mono" />
      </label>
      {disciplinaDe(c) === 'running' && (
        <Link to={`/plan-carrera/${c.id}`} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-borde bg-superficie px-3 text-sm font-semibold hover:border-azul hover:text-azul">
          <Icono n="bandera" tam={18} /> Armar plan de carrera
        </Link>
      )}
    </div>
  )
}
