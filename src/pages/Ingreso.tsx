import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { supabase } from '../lib/supabase'
import { useSesion } from '../lib/sesion'
import { esCiValida, esPinValido } from '../lib/acceso'
import { BotonTema } from '../components/BotonTema'
import { Firma } from '../components/Firma'
import { Boton, Campo, MensajeError } from '../components/ui'

export default function Ingreso() {
  const { ingresar } = useSesion()
  const [ci, setCi] = useState('')
  const [pin, setPin] = useState('')
  const [errores, setErrores] = useState<{ ci?: string; pin?: string; general?: string }>({})
  const [enviando, setEnviando] = useState(false)
  const [hayEntrenador, setHayEntrenador] = useState<boolean | null>(null)

  useEffect(() => {
    supabase.rpc('hay_entrenador').then(({ data, error }) => setHayEntrenador(error ? null : Boolean(data)))
  }, [])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const faltan = {
      ci: esCiValida(ci) ? undefined : 'Ingresá tu número de CI, solo números.',
      pin: esPinValido(pin) ? undefined : 'El PIN tiene 6 números.',
    }
    setErrores(faltan)
    if (faltan.ci || faltan.pin) return document.getElementById(faltan.ci ? 'ci' : 'pin')?.focus()
    setEnviando(true)
    const err = await ingresar(ci, pin)
    setEnviando(false)
    if (err) setErrores({ general: err })
  }

  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[1.12fr_1fr]">
      <section className="ingreso-marca relative flex flex-col justify-between gap-6 overflow-hidden bg-[#071A3D] px-6 pb-14 pt-[max(env(safe-area-inset-top),1.5rem)] text-white lg:px-12 lg:py-11">
        <svg viewBox="0 0 700 800" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <path d="M380 210H700V300H470L120 800H-30z" fill="#0A41B8" />
          <path d="M560 372H700v90h-92L370 800H262z" fill="#0A41B8" opacity=".55" />
          <path d="M700 545v130l-88 125H520z" fill="#7EA6FF" opacity=".28" />
        </svg>
        <img src="/logo-rivero-oscuro.png" alt="Rivero Track & Field" width={640} height={320} className="relative h-auto w-36 lg:w-52" />
        <div className="relative">
          <p className="max-w-[12ch] font-titulo text-[1.7rem] font-bold leading-[1.05] sm:text-4xl lg:text-5xl xl:text-6xl">Tu semana de entrenamiento, clara.</p>
          <p className="mt-4 hidden max-w-[34ch] text-lg text-[#C9D8FA] lg:block">Mirá qué toca hoy, cargá lo que corriste y seguí el camino a tu próxima carrera.</p>
        </div>
      </section>

      <section className="relative flex flex-col justify-center px-6 pb-8 pt-4 lg:px-10">
        <BotonTema className="!absolute right-6 top-2 lg:top-6" />
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="pr-14 lg:pr-0">
            <h1 className="font-titulo text-2xl font-bold leading-tight">Ingresá a tu cuenta</h1>
            <p className="mt-1 text-texto-2">Con tu número de CI y tu PIN de 6 números.</p>
          </div>
          <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
            <Campo
              id="ci"
              label="Número de CI"
              inputMode="numeric"
              autoComplete="username"
              value={ci}
              error={errores.ci}
              onChange={(e) => setCi(e.target.value.replace(/\D/g, ''))}
            />
            <CampoPin valor={pin} onChange={setPin} error={errores.pin} />
            <MensajeError>{errores.general}</MensajeError>
            <Boton type="submit" disabled={enviando} className="min-h-13">
              {enviando ? 'Ingresando…' : 'Ingresar'}
            </Boton>
          </form>

          <div className="flex flex-col gap-3 border-t border-borde pt-5">
            {hayEntrenador !== false && (
              <>
                <p className="text-texto-2">¿Todavía no sos parte del equipo?</p>
                <Link to="/registro" className="flex min-h-12 items-center justify-center rounded-xl border border-borde bg-superficie px-4 font-semibold hover:border-azul hover:text-azul">
                  Registrarme como alumno
                </Link>
              </>
            )}
            {hayEntrenador === false && (
              <Link to="/primer-uso" className="flex min-h-12 items-center justify-center rounded-xl border border-dashed border-azul px-4 text-center font-semibold text-azul">
                Primer uso: crear el acceso del entrenador
              </Link>
            )}
          </div>
          <Firma />
        </div>
      </section>
    </main>
  )
}

/** PIN en seis casilleros. Es un solo campo real: sirve pegar, borrar y que el celular lo autocomplete. */
function CampoPin({ valor, onChange, error }: { valor: string; onChange: (v: string) => void; error?: string }) {
  const campo = useRef<HTMLInputElement>(null)
  const [foco, setFoco] = useState(false)
  return (
    <div>
      <label htmlFor="pin" className="mb-1 block text-sm font-medium">
        PIN
      </label>
      <div className="relative">
        <input
          ref={campo}
          id="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={6}
          value={valor}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'pin-error pin-ayuda' : 'pin-ayuda'}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
        />
        <div aria-hidden="true" className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className={`grid h-14 place-items-center rounded-xl border-[1.5px] bg-superficie ${
                foco && i === Math.min(valor.length, 5) ? 'border-azul ring-3 ring-azul/20' : error ? 'border-mal' : 'border-borde'
              }`}
            >
              {i < valor.length && <span className="h-3 w-3 rounded-full bg-tinta" />}
            </span>
          ))}
        </div>
      </div>
      {error && (
        <p id="pin-error" role="alert" className="mt-1 text-sm font-medium text-mal">
          {error}
        </p>
      )}
      <p id="pin-ayuda" className="mt-1.5 text-sm text-texto-2">
        ¿Lo olvidaste? Pedile a tu entrenador que te lo cambie.
      </p>
    </div>
  )
}
