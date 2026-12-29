import { DIAS_CORTOS, hoyPY, sumarDias } from '../lib/fechas'
import { formatoKcal, useEnergia, type DatosCuerpo } from '../lib/calorias'
import { miles } from '../lib/formato'
import { Tarjeta, Titulo } from './ui'
import { Icono } from './Iconos'
import { DISCIPLINAS, textoDistanciaComp, textoRitmoComp } from '../lib/disciplinas'
import { formatoDuracion, formatoFecha } from '../lib/formato'
import type { CompetenciaHecha } from '../lib/competenciasSemana'

const AVISO = 'Estimado con tu peso, el tiempo y el pulso (o lo que marcó tu reloj). Es una referencia, no un dato médico.'

function NotaPeso({ cuerpo, deOtro }: { cuerpo: DatosCuerpo; deOtro?: boolean }) {
  if (cuerpo.pesoReal) return null
  return (
    <p className="mt-2 flex items-start gap-1.5 text-xs text-parcial-tinta">
      <Icono n="info" tam={16} />
      <span>{deOtro ? 'Sin peso cargado: se usa un peso promedio. Cargalo en Datos físicos.' : 'Sin tu peso cargado se usa un promedio. Cargalo en Progreso, en Peso y altura.'}</span>
    </p>
  )
}

/** Calorías quemadas hoy en entrenamientos y gasto total estimado del día. */
export function EnergiaHoy({ alumnoId }: { alumnoId: string }) {
  const hoy = hoyPY()
  const datos = useEnergia(alumnoId, hoy, hoy)
  if (!datos) return null
  const d = datos.dias[0]
  if (!d.entrenamiento && !d.reposo) return null
  return (
    <Tarjeta>
      <Titulo>
        <span className="flex items-center gap-2">
          <Icono n="fuego" className="text-azul" /> Energía de hoy
        </span>
      </Titulo>
      {d.entrenamiento ? (
        <>
          <p>
            <span className="font-titulo text-3xl font-bold">{miles(d.entrenamiento)}</span> <span className="font-semibold">kcal en entrenamientos</span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {d.partes.map((p, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-md bg-suave px-2 py-0.5 text-xs font-semibold text-texto-2">
                {p.texto} · {formatoKcal(p.kcal)}
                {p.delReloj && <Icono n="reloj" tam={14} role="img" aria-label="según tu reloj" aria-hidden={false} />}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="text-texto-2">Todavía no registraste entrenamientos hoy.</p>
      )}
      {d.reposo && (
        <p className="mt-2 text-sm">
          Gasto total estimado del día: <b className="font-mono">≈ {formatoKcal(d.reposo + d.entrenamiento)}</b>
          <span className="text-texto-2"> ({miles(d.reposo)} del día a día + {miles(d.entrenamiento)} entrenando)</span>
        </p>
      )}
      <NotaPeso cuerpo={datos.cuerpo} />
      <p className="mt-1 text-xs text-texto-2">{AVISO}</p>
    </Tarjeta>
  )
}

/** Calorías de entrenamiento por día de una semana, con el total. */
export function EnergiaSemana({ alumnoId, lunes, deOtro = false }: { alumnoId: string; lunes: string; deOtro?: boolean }) {
  const datos = useEnergia(alumnoId, lunes, sumarDias(lunes, 6))
  if (!datos) return null
  const total = datos.dias.reduce((t, d) => t + d.entrenamiento, 0)
  if (!total) return null
  const max = Math.max(...datos.dias.map((d) => d.entrenamiento))
  const conEntreno = datos.dias.filter((d) => d.entrenamiento > 0).length
  const reposo = datos.dias[0].reposo
  const hoy = hoyPY()
  // El promedio diario cuenta solo los días que ya pasaron (en la semana actual).
  const transcurridos = datos.dias.filter((d) => d.fecha <= hoy).length || 7
  return (
    <Tarjeta>
      <Titulo>
        <span className="flex items-center gap-2">
          <Icono n="fuego" className="text-azul" /> Calorías de la semana
        </span>
      </Titulo>
      <p>
        <span className="font-titulo text-2xl font-bold">{miles(total)}</span> <span className="font-semibold">kcal entrenando</span>
        <span className="text-sm text-texto-2"> · {miles(total / conEntreno)} por día de entrenamiento</span>
      </p>
      <div className="mt-3 grid h-28 grid-cols-7 gap-1.5" aria-label="Calorías por día">
        {datos.dias.map((d, i) => (
          <div key={d.fecha} className="flex flex-col items-center justify-end gap-1" title={d.partes.map((p) => `${p.texto}: ${formatoKcal(p.kcal)}`).join(' · ')}>
            <span className="text-xs font-semibold text-texto-2">{d.entrenamiento ? miles(d.entrenamiento) : ''}</span>
            <span
              className={`w-full max-w-8 rounded-t-sm ${d.fecha === hoy ? 'bg-hecho' : 'bg-hecho/60'}`}
              style={{ height: d.entrenamiento ? `${Math.max(6, (d.entrenamiento / max) * 64)}px` : '3px', opacity: d.entrenamiento ? 1 : 0.3 }}
            />
            <span className={`text-xs ${d.fecha === hoy ? 'font-bold' : 'text-texto-2'}`}>{DIAS_CORTOS[i]}</span>
          </div>
        ))}
      </div>
      {reposo && (
        <p className="mt-2 text-sm">
          Gasto total estimado: <b className="font-mono">≈ {formatoKcal(total / transcurridos + reposo)}</b> por día en promedio
        </p>
      )}
      <NotaPeso cuerpo={datos.cuerpo} deOtro={deOtro} />
      <p className="mt-1 text-xs text-texto-2">{AVISO.replace('tu peso', deOtro ? 'su peso' : 'tu peso').replace('tu reloj', deOtro ? 'su reloj' : 'tu reloj')}</p>
    </Tarjeta>
  )
}

/** Competencias de la semana con su resultado (suman km si son de running o pista). */
export function CompetenciasDeLaSemana({ lista }: { lista: CompetenciaHecha[] }) {
  if (!lista.length) return null
  return (
    <Tarjeta className="border-azul/40">
      <Titulo>
        <span className="flex items-center gap-2">
          <Icono n="bandera" className="text-azul" /> Competencias de la semana
        </span>
      </Titulo>
      <ul className="flex flex-col gap-1.5">
        {lista.map((c) => (
          <li key={c.id} className="text-sm">
            <b>
              {DISCIPLINAS[c.disciplina].emoji} {c.nombre}
            </b>
            <span className="text-texto-2">
              {' · '}
              {[formatoFecha(c.fecha), textoDistanciaComp(c.disciplina, c.km), formatoDuracion(c.tiempo_seg), textoRitmoComp(c.disciplina, c.tiempo_seg, c.km)].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-texto-2">Suman a las calorías de la semana; las de running y pista, también a los km.</p>
    </Tarjeta>
  )
}