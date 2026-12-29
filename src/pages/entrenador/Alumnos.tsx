import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '../../lib/supabase'
import { useSesion } from '../../lib/sesion'
import { rangoSemana } from '../../lib/fechas'
import { rutaTanda, usePanel } from '../../lib/panel'
import { Icono } from '../../components/Iconos'
import { Pantalla } from '../../components/Pantalla'
import { CuadritosSemana, LeyendaCuadritos } from '../../components/Semana'
import { DatosPrueba } from './DatosPrueba'
import { Avatar, AvisoReintentar, Campo, Cargando, estadoVigente, GloboEstado, Opciones, Selector, Tarjeta, Vacio } from '../../components/ui'
import { useNoLeidos } from '../../lib/chat'
import { useGrupos } from '../../lib/grupos'
import { EtiquetaGrupo } from './Grupos'

type Filtro = 'todos' | 'falta' | 'por_evaluar' | 'al_dia'
const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Alumnos() {
  const { perfil } = useSesion()
  const { porAlumno: noLeidos } = useNoLeidos(perfil?.id)
  const { grupos, grupo } = useGrupos()
  const [grupoFiltro, setGrupoFiltro] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [texto, setTexto] = useState('')
  const { hoy, lunes, alumnos, filas, tanda, error, cargar } = usePanel()

  const conPorEvaluar = filas.filter((f) => f.porEvaluar)
  const conFalta = filas.filter((f) => f.estadoHoy === 'falta')
  const alDia = filas.filter((f) => !f.alertas.length && !f.porEvaluar)
  const visibles = (filtro === 'falta' ? conFalta : filtro === 'al_dia' ? alDia : filtro === 'por_evaluar' ? conPorEvaluar : filas).filter(
    (f) => (!grupoFiltro || f.a.grupo_id === grupoFiltro) && sinAcentos(f.a.nombre).includes(sinAcentos(texto.trim())),
  )

  return (
    <Pantalla
      ancho="ancho"
      titulo="Alumnos"
      subtitulo={`Semana ${rangoSemana(lunes)}`}
      derecha={
        <Link to="/alumnos/nuevo" className="boton-accion flex min-h-11 items-center gap-2 rounded-xl px-3.5 font-semibold">
          <Icono n="sumar" tam={20} /> Dar de alta
        </Link>
      }
    >
      {error && <AvisoReintentar onReintentar={cargar}>{error}</AvisoReintentar>}
      {alumnos === null && !error && <Cargando />}
      {alumnos && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Campo id="buscar" label="Buscar" type="search" placeholder="Nombre del alumno" value={texto} onChange={(e) => setTexto(e.target.value)} />
            {grupos.length > 0 && (
              <Selector id="filtro-grupo" label="Grupo" value={grupoFiltro} onChange={(e) => setGrupoFiltro(e.target.value)}>
                <option value="">Todos los grupos</option>
                {grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Opciones
              label="Mostrar"
              valor={filtro}
              onChange={setFiltro}
              opciones={[
                { valor: 'todos', texto: `Todos (${filas.length})` },
                { valor: 'falta', texto: `Falta cargar (${conFalta.length})` },
                { valor: 'por_evaluar', texto: `Por evaluar (${conPorEvaluar.length})` },
                { valor: 'al_dia', texto: `Al día (${alDia.length})` },
              ]}
            />
            {tanda.length > 0 && (
              <Link to={rutaTanda(tanda)} className="flex min-h-11 items-center gap-2 rounded-xl border border-borde bg-superficie px-4 font-semibold hover:border-azul hover:text-azul">
                <Icono n="evaluar" tam={20} /> Evaluar en serie ({tanda.length})
              </Link>
            )}
          </div>

          {alumnos.length === 0 && (
            <Vacio>
              Todavía no hay alumnos. Tocá <strong>Dar de alta</strong> para agregar el primero.
            </Vacio>
          )}
          {alumnos.length > 0 && visibles.length === 0 && <Vacio>Ningún alumno coincide con lo que buscás.</Vacio>}

          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibles.map((f) => (
              <li key={f.a.id}>
                <Link to={`/alumnos/${f.a.id}`} className="block h-full rounded-3xl">
                  <Tarjeta className="flex h-full flex-col gap-3 hover:border-azul">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar url={f.foto} nombre={f.a.nombre} tam={44} />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                            {f.a.nombre} <EtiquetaGrupo grupo={grupo(f.a.grupo_id)} />
                          </p>
                          <p className="truncate text-sm text-texto-2">{f.a.objetivo || 'Sin objetivo cargado'}</p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-semibold" aria-label={`${f.hechas} de ${f.plan} sesiones hechas`}>
                        {f.hechas}/{f.plan}
                      </p>
                    </div>
                    <CuadritosSemana sesiones={f.sesiones} lunes={lunes} hoy={hoy} hayPlan={!!f.actual} />
                    {f.perfil && estadoVigente(f.perfil) && <GloboEstado estado={estadoVigente(f.perfil)} className="self-start" />}
                    {((noLeidos[f.a.id] ?? 0) > 0 || f.deuda.vencidas.length > 0 || f.porEvaluar > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {(noLeidos[f.a.id] ?? 0) > 0 && (
                          <span className="rounded-md bg-azul px-2 py-0.5 text-sm font-semibold text-sobre-azul">{noLeidos[f.a.id]} sin leer</span>
                        )}
                        {f.deuda.vencidas.length > 0 && <span className="rounded-md bg-mal/12 px-2 py-0.5 text-sm font-semibold text-mal">Cuota vencida</span>}
                        {f.porEvaluar > 0 && <span className="rounded-md bg-suave px-2 py-0.5 text-sm font-semibold text-azul">{f.porEvaluar} por evaluar</span>}
                      </div>
                    )}
                    {f.alertas.length > 0 && (
                      <ul className="text-sm text-mal">
                        {f.alertas.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </Tarjeta>
                </Link>
              </li>
            ))}
          </ul>

          {alumnos.length > 0 && <LeyendaCuadritos />}
          <DadosDeBaja />
          <DatosPrueba hayAlumnos={alumnos.length > 0} onCambio={cargar} />
        </>
      )}
    </Pantalla>
  )
}

/** Alumnos dados de baja: no aparecen en ningún lado, pero se pueden volver a activar desde su ficha. */
function DadosDeBaja() {
  const [lista, setLista] = useState<{ id: string; nombre: string }[]>([])
  useEffect(() => {
    supabase
      .from('alumnos')
      .select('id, nombre')
      .eq('activo', false)
      .order('nombre')
      .then(({ data }) => setLista((data ?? []) as { id: string; nombre: string }[]))
  }, [])
  if (!lista.length) return null
  return (
    <details className="rounded-2xl border border-borde bg-superficie p-3">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Dados de baja ({lista.length})</summary>
      <p className="mb-2 text-sm text-texto-2">Para volver a activar a alguien, abrí su ficha y tocá "Volver a activar".</p>
      <ul className="flex flex-col divide-y divide-borde">
        {lista.map((a) => (
          <li key={a.id}>
            <Link to={`/alumnos/${a.id}`} className="flex min-h-11 items-center justify-between text-texto-2 hover:text-tinta">
              {a.nombre} <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  )
}
