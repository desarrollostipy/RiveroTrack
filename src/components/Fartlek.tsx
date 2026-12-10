import { compararTramo, ciclosFartlek, kmFartlek, textoFartlek, textoTramo, type Fartlek } from '../lib/fartlek'
import { formatoKm, formatoRitmo, leerDuracion, leerNumero, leerRitmo } from '../lib/formato'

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

// "430" → "4:30" mientras se tipea.
const tipeoRitmo = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length <= 2 ? d : `${d.slice(0, d.length - 2)}:${d.slice(-2)}`
}

const COMPARA = { en_rango: ['✓', 'text-ok'], rapido: ['⚡', 'text-[#9A6B00]'], lento: ['🐢', 'text-[#9A6B00]'] } as const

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
      <div className={`flex flex-col gap-2 rounded-xl border-2 p-2 ${esRap ? 'border-[#E2366B]/40 bg-[#E2366B]/5' : 'border-ok/40 bg-ok/5'}`}>
        <p className="text-sm font-semibold">{esRap ? '⚡ Tramo rápido' : '🌿 Tramo suave'}</p>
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
              onChange={(e) => cambiar({ [cual]: e.target.value.replace(/[^\d:]/g, '').slice(0, 5) } as Partial<FartlekTexto>)}
            />
            <span className="font-normal text-texto-2">min (1:30 = 1′30″)</span>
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
            {COMPARA[c][0]} {c === 'en_rango' ? 'En el objetivo' : c === 'rapido' ? 'Más rápido que el objetivo' : 'Más lento que el objetivo'}
          </p>
        )}
      </div>
    )
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-[#8B5CF6]/40 bg-[#8B5CF6]/5 p-3">
      <legend className="px-1 text-sm font-semibold">🔀 Fartlek · cambios de ritmo por tiempo</legend>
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
