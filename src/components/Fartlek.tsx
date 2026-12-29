import { useState } from 'react'
import { compararTramo, ciclosFartlek, kmFartlek, resumenCiclos, textoFartlek, textoTramo, type CicloFk, type Fartlek } from '../lib/fartlek'
import { formatoKm, formatoRitmo, leerDuracion, leerNumero, leerRitmo } from '../lib/formato'
import { Icono } from './Iconos'

/** Los campos del fartlek tal como se tipean. */
export type FartlekTexto = { total: string; rap: string; rapRitmo: string; sua: string; suaRitmo: string }

export const FARTLEK_VACIO: FartlekTexto = { total: '', rap: '', rapRitmo: '', sua: '', suaRitmo: '' }

const tramoTexto = (seg: number) => (seg % 60 ? `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}` : String(seg / 60))

export function aTexto(f: Fartlek | null): FartlekTexto {
  if (!f) return FARTLEK_VACIO
  return {
    total: String(f.total_min),
    rap: tramoTexto(f.rapido_seg),
    rapRitmo: f.rapido_ritmo ? formatoRitmo(f.rapido_ritmo) : '',
    sua: tramoTexto(f.suave_seg),
    suaRitmo: f.suave_ritmo ? formatoRitmo(f.suave_ritmo) : '',
  }
}

/** Null si falta el total o la duración de algún tramo. */
export function deTexto(t: FartlekTexto): Fartlek | null {
  const total = leerNumero(t.total)
  const rap = leerDuracion(t.rap)
  const sua = leerDuracion(t.sua)
  if (!total || total <= 0 || total > 300 || !rap || !sua) return null
  const ritmo = (v: string) => {
    const r = leerRitmo(v)
    return r && r >= 150 && r <= 900 ? r : null
  }
  return { total_min: Math.round(total), rapido_seg: rap, rapido_ritmo: ritmo(t.rapRitmo), suave_seg: sua, suave_ritmo: ritmo(t.suaRitmo) }
}

// El teclado numérico de Android no tiene ":": el punto o la coma hacen de separador.
// "3" sigue siendo 3 minutos y "1,30" queda "1:30".
export const tipeoTramo = (v: string) => {
  const [min, ...seg] = v.replace(/[.,]/g, ':').replace(/[^\d:]/g, '').split(':')
  return (seg.length ? `${min}:${seg.join('')}` : min).slice(0, 5)
}

// "430" → "4:30" mientras se tipea.
const tipeoRitmo = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length <= 2 ? d : `${d.slice(0, d.length - 2)}:${d.slice(-2)}`
}

const COMPARA = { en_rango: ['ok', 'text-ok'], rapido: ['rayo', 'text-parcial-tinta'], lento: ['reloj', 'text-parcial-tinta'] } as const

/**
 * Editor del fartlek. `modo="plan"`: el entrenador pide los ritmos.
 * `modo="registro"`: el alumno carga su ritmo promedio en cada tramo (y se compara con `objetivo`).
 */
export function EditorFartlek({
  id,
  valor,
  onChange,
  modo,
  objetivo,
}: {
  id: string
  valor: FartlekTexto
  onChange: (v: FartlekTexto) => void
  modo: 'plan' | 'registro'
  objetivo?: Fartlek | null
}) {
  const f = deTexto(valor)
  const cambiar = (c: Partial<FartlekTexto>) => onChange({ ...valor, ...c })
  const km = f ? kmFartlek(f) : null
  const etiquetaRitmo = modo === 'plan' ? 'Ritmo' : 'Tu ritmo prom.'

  const tramo = (cual: 'rap' | 'sua') => {
    const esRap = cual === 'rap'
    const ritmoKey = esRap ? 'rapRitmo' : 'suaRitmo'
    const obj = esRap ? objetivo?.rapido_ritmo : objetivo?.suave_ritmo
    const c = compararTramo(leerRitmo(valor[ritmoKey]), obj ?? null)
    return (
      <div className={`flex min-w-0 flex-col gap-2 rounded-xl border bg-superficie p-2 ${esRap ? 'border-azul/50' : 'border-ok/50'}`}>
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${esRap ? 'text-azul' : 'text-ok'}`}>
          <Icono n={esRap ? 'rayo' : 'zapatilla'} tam={16} /> {esRap ? 'Tramo rápido' : 'Tramo suave'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col text-xs font-medium">
            Duración
            <input
              id={`${id}-${cual}`}
              aria-label={`Duración del tramo ${esRap ? 'rápido' : 'suave'} (minutos)`}
              placeholder={esRap ? '3' : '1'}
              inputMode="decimal"
              className="min-h-11 rounded-xl border border-borde bg-superficie px-3 font-mono text-base"
              value={valor[cual]}
              onChange={(e) => cambiar({ [cual]: tipeoTramo(e.target.value) } as Partial<FartlekTexto>)}
            />
            <span className="font-normal text-texto-2">min (1,30 = 1′30″)</span>
          </label>
          <label className="flex flex-col text-xs font-medium">
            {etiquetaRitmo}
            <input
              aria-label={`${etiquetaRitmo} del tramo ${esRap ? 'rápido' : 'suave'} (min/km)`}
              placeholder={obj ? formatoRitmo(obj) : esRap ? '4:30' : '5:30'}
              inputMode="numeric"
              className="min-h-11 rounded-xl border border-borde bg-superficie px-3 font-mono text-base"
              value={valor[ritmoKey]}
              onChange={(e) => cambiar({ [ritmoKey]: tipeoRitmo(e.target.value) } as Partial<FartlekTexto>)}
            />
            <span className="font-normal text-texto-2">
              min/km{obj && modo === 'registro' ? ` · objetivo ${formatoRitmo(obj)}` : ''}
            </span>
          </label>
        </div>
        {c && (
          <p className={`text-xs font-semibold ${COMPARA[c][1]}`}>
            <Icono n={COMPARA[c][0]} tam={14} className="mr-1 inline align-text-bottom" />
            {c === 'en_rango' ? 'En el objetivo' : c === 'rapido' ? 'Más rápido que el objetivo' : 'Más lento que el objetivo'}
          </p>
        )}
      </div>
    )
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-2xl border border-borde bg-fondo p-3">
      <legend className="px-1 text-sm font-semibold">
        <Icono n="repetir" tam={16} className="mr-1.5 inline align-text-bottom" />
        Fartlek · cambios de ritmo por tiempo</legend>
      <label className="flex items-center gap-2 text-sm font-medium">
        Tiempo total
        <input
          id={`${id}-total`}
          aria-label="Tiempo total del fartlek (minutos)"
          placeholder="60"
          inputMode="numeric"
          className="min-h-11 w-20 rounded-xl border border-borde bg-superficie px-3 font-mono text-base"
          value={valor.total}
          onChange={(e) => cambiar({ total: e.target.value.replace(/\D/g, '').slice(0, 3) })}
        />
        min
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        {tramo('rap')}
        {tramo('sua')}
      </div>
      {f ? (
        <p className="text-sm">
          = <b>{textoFartlek(f)}</b>
          {ciclosFartlek(f).ciclos === 0 && <span className="text-mal"> · los tramos son más largos que el total</span>}
          {km ? (
            <>
              {' '}
              · ≈ <b className="font-mono">{formatoKm(km)} km</b>
            </>
          ) : null}
        </p>
      ) : (
        <p className="text-xs text-texto-2">
          Ej: 60 min alternando {textoTramo(180)} rápido a 4:30 y {textoTramo(60)} suave a 5:30.
        </p>
      )}
      {modo === 'registro' && (
        <p className="text-xs text-texto-2">
          Si cargás tus dos ritmos, la distancia y el tiempo se calculan solos (salvo que los haya leído Garmin). Si no tenés el dato de cada tramo, dejalos vacíos.
        </p>
      )}
    </fieldset>
  )
}

// ---------- Registro del alumno: repetición por repetición ----------

/** Una repetición como se tipea: tiempo y ritmo de la carrera y de la recuperación. */
export type CicloTexto = { c: string; cr: string; r: string; rr: string }

const mmss = (seg: number) => `${Math.floor(seg / 60)}:${String(Math.round(seg % 60)).padStart(2, '0')}`

export function ciclosATexto(cs: CicloFk[]): CicloTexto[] {
  return cs.map((x) => ({ c: mmss(x.c_seg), cr: x.c_ritmo ? formatoRitmo(x.c_ritmo) : '', r: x.r_seg ? mmss(x.r_seg) : '', rr: x.r_ritmo ? formatoRitmo(x.r_ritmo) : '' }))
}

const ritmoValido = (v: string) => {
  const r = leerRitmo(v)
  return r && r >= 150 && r <= 1200 ? r : null
}

/** Las repeticiones válidas (con tiempo de carrera). */
export function textoACiclos(cs: CicloTexto[]): CicloFk[] {
  return cs
    .map((x) => ({ c_seg: leerDuracion(x.c) ?? 0, c_ritmo: ritmoValido(x.cr), r_seg: x.r.trim() ? (leerDuracion(x.r) ?? 0) : 0, r_ritmo: ritmoValido(x.rr) }))
    .filter((x) => x.c_seg > 0)
}

/** Para guardar: las repeticiones y, además, el resumen que leen las otras pantallas. */
export function fartlekDeCiclos(cs: CicloFk[]): (Fartlek & { ciclos: CicloFk[] }) | null {
  if (!cs.length) return null
  const r = resumenCiclos(cs)
  return {
    total_min: Math.max(1, Math.round(r.segTotal / 60)),
    rapido_seg: cs[0].c_seg,
    rapido_ritmo: r.ritmoC,
    suave_seg: cs[0].r_seg || 1,
    suave_ritmo: r.ritmoR,
    ciclos: cs,
  }
}

/** Arma las repeticiones vacías con la estructura (del plan o la que pone el alumno). */
export function armarCiclos(reps: number, cSeg: number, rSeg: number): CicloTexto[] {
  return Array.from({ length: reps }, () => ({ c: mmss(cSeg), cr: '', r: rSeg ? mmss(rSeg) : '', rr: '' }))
}

const tipeoTiempo = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length <= 2 ? d : `${d.slice(0, d.length - 2)}:${d.slice(-2)}`
}

/**
 * El alumno carga lo que hizo en cada repetición: el tiempo y el ritmo de la carrera
 * y de la recuperación (como lo muestra el reloj en cada vuelta / lap).
 */
export function RegistroCiclos({
  valor,
  onChange,
  objetivo,
}: {
  valor: CicloTexto[]
  onChange: (v: CicloTexto[]) => void
  objetivo: Fartlek | null
}) {
  // Estructura para armar la lista (sale del plan si lo hay).
  const [reps, setReps] = useState(objetivo ? String(ciclosFartlek(objetivo).ciclos) : '')
  const [cMin, setCMin] = useState(objetivo ? mmss(objetivo.rapido_seg) : '')
  const [rMin, setRMin] = useState(objetivo ? mmss(objetivo.suave_seg) : '')
  const [editarTiempos, setEditarTiempos] = useState(false)
  const cs = textoACiclos(valor)
  const res = resumenCiclos(cs)
  const cambiar = (i: number, c: Partial<CicloTexto>) => onChange(valor.map((x, j) => (j === i ? { ...x, ...c } : x)))
  const claseObj = (real: string, obj: number | null | undefined) => {
    const c = compararTramo(leerRitmo(real), obj ?? null)
    return c === 'en_rango' ? 'border-ok bg-ok/10' : c ? 'border-parcial bg-parcial/10' : 'border-borde'
  }
  const input = 'min-h-11 w-full rounded-lg border bg-superficie px-2 text-center font-mono text-base'

  if (!valor.length) {
    const n = Number(reps), c = leerDuracion(cMin), r = rMin.trim() ? leerDuracion(rMin) : 0
    const puede = n > 0 && n <= 60 && !!c && r !== null
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-texto-2">
          {objetivo ? (
            <>
              Tu entrenador pidió <b className="text-tinta">{textoFartlek(objetivo)}</b>. Confirmá cuántas hiciste y armamos la lista para que cargues cada una.
            </>
          ) : (
            'Contanos cómo fue y armamos la lista para que cargues cada repetición.'
          )}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col text-xs font-medium">
            Repeticiones
            <input aria-label="Cantidad de repeticiones" inputMode="numeric" placeholder="15" className={`${input} border-borde`} value={reps} onChange={(e) => setReps(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </label>
          <label className="flex flex-col text-xs font-medium">
            Carrera
            <input aria-label="Tiempo de cada tramo de carrera" inputMode="numeric" placeholder="3:00" className={`${input} border-borde`} value={cMin} onChange={(e) => setCMin(tipeoTiempo(e.target.value))} />
          </label>
          <label className="flex flex-col text-xs font-medium">
            Recuperación
            <input aria-label="Tiempo de cada recuperación" inputMode="numeric" placeholder="1:00" className={`${input} border-borde`} value={rMin} onChange={(e) => setRMin(tipeoTiempo(e.target.value))} />
          </label>
        </div>
        <p className="-mt-1 text-xs text-texto-2">Tiempos en minutos:segundos (3:00 = 3 minutos).</p>
        <button type="button" disabled={!puede} onClick={() => onChange(armarCiclos(n, c!, r ?? 0))} className="boton-accion min-h-12 rounded-xl font-bold disabled:opacity-40">
          Armar mis {n || ''} repeticiones
        </button>
      </div>
    )
  }

  // Los tiempos casi siempre son iguales en todas: se cargan una sola vez arriba y cada fila pide solo el ritmo.
  // Si alguna repetición fue distinta, se abren los tiempos de cada fila.
  // Al completar un ritmo (4:32 o 10:05) se pasa solo al siguiente casillero.
  const saltar = (v: string, antes: string, orden: number) => {
    const d = v.replace(/\D/g, "")
    if (d.length > antes.replace(/\D/g, "").length && (d.length === 4 || (d.length === 3 && d[0] !== "1")))
      setTimeout(() => (document.querySelector(`[data-fk-orden="${orden + 1}"]`) as HTMLInputElement | null)?.focus(), 0)
  }
  const iguales = valor.every((x) => x.c === valor[0].c && x.r === valor[0].r)
  const porFila = editarTiempos || !iguales
  const ritmoC = (x: CicloTexto, i: number) => (
    <input aria-label={`Repetición ${i + 1}: ritmo de carrera`} inputMode="numeric" placeholder={objetivo?.rapido_ritmo ? formatoRitmo(objetivo.rapido_ritmo) : '4:30'} data-fk-orden={i * 2} className={`${input} ${claseObj(x.cr, objetivo?.rapido_ritmo)}`} value={x.cr} onChange={(e) => (cambiar(i, { cr: tipeoRitmo(e.target.value) }), saltar(e.target.value, x.cr, i * 2))} />
  )
  const ritmoR = (x: CicloTexto, i: number) => (
    <input aria-label={`Repetición ${i + 1}: ritmo de recuperación`} inputMode="numeric" placeholder={objetivo?.suave_ritmo ? formatoRitmo(objetivo.suave_ritmo) : '—'} data-fk-orden={i * 2 + 1} className={`${input} ${claseObj(x.rr, objetivo?.suave_ritmo)}`} value={x.rr} onChange={(e) => (cambiar(i, { rr: tipeoRitmo(e.target.value) }), saltar(e.target.value, x.rr, i * 2 + 1))} />
  )

  return (
    <div className="flex flex-col gap-2">
      {!porFila && (
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col rounded-xl bg-azul/10 p-2 text-xs font-semibold">
            Cada carrera
            <input aria-label="Tiempo de cada tramo de carrera (todas)" inputMode="numeric" className={`${input} border-azul/50`} value={valor[0].c} onChange={(e) => onChange(valor.map((x) => ({ ...x, c: tipeoTiempo(e.target.value) })))} />
          </label>
          <label className="flex flex-col rounded-xl bg-ok/10 p-2 text-xs font-semibold">
            Cada recuperación
            <input aria-label="Tiempo de cada recuperación (todas)" inputMode="numeric" className={`${input} border-ok/40`} value={valor[0].r} onChange={(e) => onChange(valor.map((x) => ({ ...x, r: tipeoTiempo(e.target.value) })))} />
          </label>
        </div>
      )}
      <p className="text-sm text-texto-2">
        {porFila ? 'En cada repetición poné el tiempo y el ritmo' : 'Ahora poné solo el ritmo de cada repetición'} que te marcó el reloj (en cada vuelta / lap). En la recuperación, si caminaste o paraste, dejá el ritmo vacío.
      </p>
      <div className={`grid ${porFila ? 'grid-cols-[1.5rem_1fr_1fr_1fr_1fr]' : 'grid-cols-[1.5rem_1fr_1fr]'} items-end gap-1 text-xs font-semibold text-texto-2`}>
        <span>#</span>
        {porFila && <span className="text-center text-azul">Rápido · tiempo</span>}
        <span className="text-center text-azul">Rápido · ritmo{!porFila && ` (${valor[0].c})`}</span>
        {porFila && <span className="text-center text-ok">Suave · tiempo</span>}
        <span className="text-center text-ok">Suave · ritmo{!porFila && valor[0].r ? ` (${valor[0].r})` : ''}</span>
      </div>
      <ol className="flex flex-col gap-1">
        {valor.map((x, i) => (
          <li key={i} className={`grid ${porFila ? 'grid-cols-[1.5rem_1fr_1fr_1fr_1fr]' : 'grid-cols-[1.5rem_1fr_1fr]'} items-center gap-1`}>
            <span className="text-sm font-bold text-texto-2">{i + 1}</span>
            {porFila && <input aria-label={`Repetición ${i + 1}: tiempo de carrera`} inputMode="numeric" className={`${input} border-azul/50`} value={x.c} onChange={(e) => cambiar(i, { c: tipeoTiempo(e.target.value) })} />}
            {ritmoC(x, i)}
            {porFila && <input aria-label={`Repetición ${i + 1}: tiempo de recuperación`} inputMode="numeric" className={`${input} border-ok/40`} value={x.r} onChange={(e) => cambiar(i, { r: tipeoTiempo(e.target.value) })} />}
            {ritmoR(x, i)}
          </li>
        ))}
      </ol>
      {!porFila && (
        <button type="button" onClick={() => setEditarTiempos(true)} className="flex min-h-11 items-center gap-1.5 self-start text-left text-sm font-semibold text-azul">
          <Icono n="editar" tam={16} /> ¿Alguna repetición duró distinto? Cambiar el tiempo de cada una
        </button>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onChange([...valor, { ...valor[valor.length - 1], cr: '', rr: '' }])} className="min-h-11 rounded-xl border border-borde px-3 text-sm font-semibold">
          <Icono n="sumar" tam={16} className="mr-1 inline align-text-bottom" />
          Repetición
        </button>
        {valor.length > 1 && (
          <button type="button" onClick={() => onChange(valor.slice(0, -1))} className="min-h-11 rounded-xl border border-borde px-3 text-sm font-semibold">
            Quitar la última
          </button>
        )}
        {valor[0] && (valor[0].cr || valor[0].rr) && valor.length > 1 && (
          <button type="button" onClick={() => onChange(valor.map((x) => ({ ...x, cr: x.cr || valor[0].cr, rr: x.rr || valor[0].rr })))} className="min-h-11 rounded-xl border border-borde px-3 text-sm font-semibold">
            Copiar ritmos de la 1ª a las vacías
          </button>
        )}
        <button type="button" onClick={() => confirm('¿Borrar la lista y armarla de nuevo?') && onChange([])} className="min-h-11 px-2 text-sm font-semibold text-mal">
          Rearmar
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-azul/10 px-3 py-2">
          <p className="text-xs text-texto-2">Carrera · {textoTramo(res.segC)}</p>
          <p className="font-mono font-bold">{res.ritmoC ? `${formatoRitmo(res.ritmoC)} /km` : '—'}</p>
          {res.kmC > 0 && <p className="text-xs text-texto-2">{formatoKm(res.kmC)} km</p>}
        </div>
        <div className="rounded-xl bg-ok/10 px-3 py-2">
          <p className="text-xs text-texto-2">Recuperación · {textoTramo(res.segR || 0) || '0″'}</p>
          <p className="font-mono font-bold">{res.ritmoR ? `${formatoRitmo(res.ritmoR)} /km` : '—'}</p>
          {res.kmR > 0 && <p className="text-xs text-texto-2">{formatoKm(res.kmR)} km</p>}
        </div>
      </div>
      {res.km > 0 && (
        <p className="text-sm">
          Total: <b className="font-mono">{formatoKm(res.km)} km</b> en <b className="font-mono">{mmss(res.segTotal)}</b>. La distancia y el tiempo de abajo se completan solos (salvo que los haya leído Garmin).
        </p>
      )}
    </div>
  )
}