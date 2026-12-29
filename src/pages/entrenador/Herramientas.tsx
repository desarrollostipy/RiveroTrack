import { Link } from 'react-router'
import { Icono, type NombreIcono } from '../../components/Iconos'
import { Pantalla } from '../../components/Pantalla'
import { Titulo } from '../../components/ui'

type Herramienta = { a: string; icono: NombreIcono; titulo: string; texto: string }

// Agrupadas por para qué sirven, en el orden en que se usan durante la semana.
// `soloCelular`: en tablet y computadora ya están en el menú lateral.
const SECCIONES: { titulo: string; items: Herramienta[]; soloCelular?: boolean }[] = [
  {
    titulo: 'El día a día',
    items: [
      { a: '/tablero', icono: 'alumnos', titulo: 'Tablero del grupo', texto: 'Quién entrenó hoy, alertas, ciclo, cuotas y carga' },
      { a: '/agenda', icono: 'planes', titulo: 'Agenda del día', texto: 'Quién entrena hoy y quién ya registró' },
      { a: '/resumen-semanal', icono: 'semana', titulo: 'Resumen semanal', texto: 'La semana de cada alumno y su evaluación' },
      { a: '/asistencia', icono: 'lugar', titulo: 'Asistencia', texto: 'Quién vino a los entrenamientos grupales' },
    ],
  },
  {
    titulo: 'Cuentas y progreso',
    soloCelular: true,
    items: [
      { a: '/cuentas', icono: 'cuentas', titulo: 'Cuentas', texto: 'Cuotas, pagos y comprobantes' },
      { a: '/evolucion', icono: 'evolucion', titulo: 'Evolución', texto: 'Km y ritmos de cada alumno' },
      { a: '/perfil', icono: 'persona', titulo: 'Mi perfil', texto: 'Tu foto, tu PIN y salir' },
    ],
  },
  {
    titulo: 'Comunicar y motivar',
    items: [
      { a: '/equipo', icono: 'aplauso', titulo: 'Muro del equipo', texto: 'Las sesiones de todos y los aplausos' },
      { a: '/anuncios', icono: 'megafono', titulo: 'Anuncios', texto: 'Avisos para todo el grupo o para un grupo' },
      { a: '/mensaje-masivo', icono: 'correo', titulo: 'Mensaje a varios', texto: 'A todos o a un grupo, con plantillas' },
      { a: '/desafios', icono: 'medalla', titulo: 'Desafíos del mes', texto: 'Insignias y quiénes las ganaron' },
      { a: '/ranking', icono: 'trofeo', titulo: 'Ranking', texto: 'Km, sesiones y constancia del mes' },
      { a: '/eventos', icono: 'estrella', titulo: 'Eventos', texto: 'Fondos especiales y viajes, con cupo' },
    ],
  },
  {
    titulo: 'Carreras',
    items: [
      { a: '/competencias', icono: 'bandera', titulo: 'Competencias', texto: 'Aprobar carreras y ver resultados' },
      { a: '/calculadora', icono: 'calculadora', titulo: 'Calculadora de ritmos', texto: 'Tiempos estimados y ritmos de entrenamiento' },
    ],
  },
  {
    titulo: 'Administración',
    items: [
      { a: '/solicitudes', icono: 'persona', titulo: 'Solicitudes de alta', texto: 'Alumnos que se registraron solos' },
      { a: '/finanzas', icono: 'dinero', titulo: 'Finanzas', texto: 'Ingresos del mes, deudas y Excel de respaldo' },
      { a: '/grupos', icono: 'alumnos', titulo: 'Grupos', texto: 'Principiantes, Grupo 21K… para planes y anuncios' },
      { a: '/plantillas', icono: 'piezas', titulo: 'Plantillas de sesión', texto: 'Sesiones guardadas para reutilizar' },
      { a: '/emergencias', icono: 'emergencia', titulo: 'Emergencias', texto: 'Contactos y datos médicos de todos' },
    ],
  },
]

export default function Herramientas() {
  return (
    <Pantalla ancho="ancho" titulo="Herramientas">
      {SECCIONES.map((s) => (
        <section key={s.titulo} className={`flex flex-col ${s.soloCelular ? 'md:hidden' : ''}`}>
          <Titulo>{s.titulo}</Titulo>
          <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 xl:grid-cols-4">
            {s.items.map((h) => (
              <li key={h.a}>
                <Link to={h.a} className="flex h-full min-h-28 flex-col gap-1.5 rounded-3xl border border-borde bg-superficie p-3 hover:border-azul md:p-4">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-suave text-azul">
                    <Icono n={h.icono} />
                  </span>
                  <span className="font-semibold leading-tight">{h.titulo}</span>
                  <span className="text-sm leading-snug text-texto-2">{h.texto}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Pantalla>
  )
}
