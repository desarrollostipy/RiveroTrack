import { Link } from 'react-router'
import { Pantalla } from '../../components/Pantalla'

type Herramienta = { a: string; icono: string; titulo: string; texto: string }

// Agrupadas por para qué sirven, en el orden en que se usan durante la semana.
const SECCIONES: { titulo: string; items: Herramienta[] }[] = [
  {
    titulo: 'El día a día',
    items: [
      { a: '/tablero', icono: '👥', titulo: 'Tablero del grupo', texto: 'Quién entrenó hoy, alertas, ciclo, cuotas y carga' },
      { a: '/agenda', icono: '📆', titulo: 'Agenda del día', texto: 'Quién entrena hoy y quién ya registró' },
      { a: '/alertas', icono: '🔔', titulo: 'Alertas', texto: 'Molestias, bienestar bajo, carga y cuotas' },
      { a: '/asistente', icono: '🤖', titulo: 'Asistente', texto: 'Informe de la semana: a quién felicitar y a quién mirar' },
      { a: '/resumen-semanal', icono: '📋', titulo: 'Resumen semanal', texto: 'La semana de cada alumno y su evaluación' },
      { a: '/asistencia', icono: '📍', titulo: 'Asistencia', texto: 'Quién vino a los entrenamientos grupales' },
    ],
  },
  {
    titulo: 'Comunicar y motivar',
    items: [
      { a: '/equipo', icono: '👏', titulo: 'Muro del equipo', texto: 'Las sesiones de todos y los aplausos' },
      { a: '/anuncios', icono: '📢', titulo: 'Anuncios', texto: 'Avisos para todo el grupo o para un grupo' },
      { a: '/mensaje-masivo', icono: '✉️', titulo: 'Mensaje a varios', texto: 'A todos o a un grupo, con plantillas' },
      { a: '/desafios', icono: '🎖️', titulo: 'Desafíos del mes', texto: 'Insignias y quiénes las ganaron' },
      { a: '/ranking', icono: '🏅', titulo: 'Ranking', texto: 'Km, sesiones y constancia del mes' },
      { a: '/eventos', icono: '📅', titulo: 'Eventos', texto: 'Fondos especiales y viajes, con cupo' },
    ],
  },
  {
    titulo: 'Carreras',
    items: [
      { a: '/competencias', icono: '🏁', titulo: 'Competencias', texto: 'Aprobar carreras y ver resultados' },
      { a: '/calculadora', icono: '📊', titulo: 'Calculadora de ritmos', texto: 'Tiempos estimados y ritmos de entrenamiento' },
    ],
  },
  {
    titulo: 'Administración',
    items: [
      { a: '/solicitudes', icono: '📝', titulo: 'Solicitudes de alta', texto: 'Alumnos que se registraron solos' },
      { a: '/finanzas', icono: '💰', titulo: 'Finanzas', texto: 'Ingresos del mes, deudas y Excel de respaldo' },
      { a: '/grupos', icono: '🧑‍🤝‍🧑', titulo: 'Grupos', texto: 'Principiantes, Grupo 21K… para planes y anuncios' },
      { a: '/plantillas', icono: '🧩', titulo: 'Plantillas de sesión', texto: 'Sesiones guardadas para reutilizar' },
      { a: '/emergencias', icono: '🆘', titulo: 'Emergencias', texto: 'Contactos y datos médicos de todos' },
    ],
  },
]

export default function Herramientas() {
  return (
    <Pantalla titulo="Herramientas" volver="/alumnos">
      {SECCIONES.map((s) => (
        <section key={s.titulo} className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-texto-2">{s.titulo}</h2>
          <ul className="grid grid-cols-2 gap-2">
            {s.items.map((h) => (
              <li key={h.a}>
                <Link to={h.a} className="flex h-full min-h-28 flex-col gap-1 rounded-2xl border border-borde bg-superficie p-3 hover:border-azul">
                  <span className="text-3xl" aria-hidden="true">
                    {h.icono}
                  </span>
                  <span className="font-semibold">{h.titulo}</span>
                  <span className="text-xs text-texto-2">{h.texto}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Pantalla>
  )
}
