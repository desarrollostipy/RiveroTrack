import { Link } from 'react-router'
import { Icono } from '../../components/Iconos'
import { useMiAlumno } from '../../lib/alumno'
import { hoyPY } from '../../lib/fechas'
import { formatoFecha } from '../../lib/formato'
import { estimarCicloPersonal, useCiclo } from '../../lib/ciclo'

// Resumen del ciclo en "Hoy" (solo alumnas). Todo el detalle está en /ciclo.
export function MiCiclo() {
  const { alumno } = useMiAlumno()
  const { registros, perfil, sintomas } = useCiclo(alumno.id)
  const hoy = hoyPY()
  if (perfil === undefined) return null
  const e = estimarCicloPersonal(registros, hoy, perfil)
  const cargadoHoy = sintomas.some((s) => s.fecha === hoy)

  return (
    <Link to="/ciclo" className="block rounded-3xl border border-ciclo/20 bg-ciclo-fondo p-4 text-ciclo md:p-5" aria-label="Mi ciclo">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-titulo text-[1.06rem] font-bold">
          <Icono n="ciclo" /> Mi ciclo
        </h2>
        <Icono n="derecha" />
      </div>
      {!perfil ? (
        <p className="mt-1 text-sm">Personalizá tu ciclo: predicción con tus datos, síntomas y consejos para entrenar.</p>
      ) : e ? (
        <>
          <p className="mt-1 text-xl font-semibold">
            Día {e.dia}
            {e.fase ? ` · fase ${e.fase}` : e.enPeriodo ? ' · con período' : ''}
          </p>
          <p className="text-sm">
            {e.atrasado ? 'Se esperaba' : 'Próximo'} entre el {formatoFecha(e.ventana[0])} y el {formatoFecha(e.ventana[1])}
          </p>
          {!cargadoHoy && <p className="mt-1 text-sm font-semibold underline">¿Cómo te sentís hoy? Registrá tus síntomas</p>}
        </>
      ) : (
        <p className="mt-1 text-sm">Registrá el inicio de tu período para ver el día y la predicción.</p>
      )}
    </Link>
  )
}
