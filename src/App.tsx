import { Suspense, type ReactNode } from 'react'
import { pantalla, useActualizarAlNavegar } from './lib/version'
import { Navigate, Route, Routes } from 'react-router'
import { useSesion } from './lib/sesion'
import { configFaltante } from './lib/supabase'
import { MiAlumnoProvider, useMiAlumno } from './lib/alumno'
import { useNoLeidos } from './lib/chat'
import { Armazon, type Destino } from './components/Armazon'
import { ConPestanas } from './components/ConPestanas'
import { CargarRapido } from './components/CargarRapido'
import { Boton, Cargando, SinConexion, Tarjeta } from './components/ui'
import Ingreso from './pages/Ingreso'
import PrimerUso from './pages/PrimerUso'
import CambiarPin from './pages/CambiarPin'
import Registro from './pages/Registro'
const Solicitudes = pantalla(() => import('./pages/entrenador/Solicitudes'))
// Cada pantalla se descarga recién cuando se abre: la primera carga es más liviana.
const Inicio = pantalla(() => import('./pages/entrenador/Inicio'))
const Alumnos = pantalla(() => import('./pages/entrenador/Alumnos'))
const FichaAlumno = pantalla(() => import('./pages/entrenador/FichaAlumno'))
const AlumnoForm = pantalla(() => import('./pages/entrenador/AlumnoForm'))
const EditorPlan = pantalla(() => import('./pages/entrenador/EditorPlan'))
const EvaluarSesion = pantalla(() => import('./pages/entrenador/EvaluarSesion'))
const Planes = pantalla(() => import('./pages/entrenador/Planes'))
const Cuentas = pantalla(() => import('./pages/entrenador/Cuentas'))
const Evolucion = pantalla(() => import('./pages/entrenador/Evolucion'))
const CompetenciasEntrenador = pantalla(() => import('./pages/entrenador/CompetenciasEntrenador'))
const Hoy = pantalla(() => import('./pages/alumno/Hoy'))
const MiSemana = pantalla(() => import('./pages/alumno/MiSemana'))
const Progreso = pantalla(() => import('./pages/alumno/Progreso'))
const RegistrarSesion = pantalla(() => import('./pages/alumno/RegistrarSesion'))
const Carreras = pantalla(() => import('./pages/alumno/Carreras'))
const ChatAlumno = pantalla(() => import('./pages/alumno/ChatAlumno'))
const Mensajes = pantalla(() => import('./pages/entrenador/Mensajes'))
const ChatEntrenador = pantalla(() => import('./pages/entrenador/ChatEntrenador'))
const Perfil = pantalla(() => import('./pages/Perfil'))
const Calculadora = pantalla(() => import('./pages/Calculadora'))
const Salud = pantalla(() => import('./pages/alumno/Salud'))
const MisZapatillas = pantalla(() => import('./pages/alumno/MisZapatillas'))
const Ciclo = pantalla(() => import('./pages/alumno/Ciclo'))
const Agenda = pantalla(() => import('./pages/entrenador/Agenda'))
const Alertas = pantalla(() => import('./pages/entrenador/Alertas'))
const Emergencias = pantalla(() => import('./pages/entrenador/Emergencias'))
const MiAnio = pantalla(() => import('./pages/alumno/MiAnio'))
const ModoCarrera = pantalla(() => import('./pages/alumno/ModoCarrera'))
const Desafios = pantalla(() => import('./pages/entrenador/Desafios'))
const EventosEntrenador = pantalla(() => import('./pages/entrenador/EventosEntrenador'))
const MensajeMasivo = pantalla(() => import('./pages/entrenador/MensajeMasivo'))
const RankingEntrenador = pantalla(() => import('./pages/entrenador/RankingEntrenador'))
const PlanCarrera = pantalla(() => import('./pages/entrenador/PlanCarrera'))
const Finanzas = pantalla(() => import('./pages/entrenador/Finanzas'))
const Tablero = pantalla(() => import('./pages/entrenador/Tablero'))
const ResumenSemanal = pantalla(() => import('./pages/entrenador/ResumenSemanal'))
const MisPagos = pantalla(() => import('./pages/alumno/MisPagos'))
const Herramientas = pantalla(() => import('./pages/entrenador/Herramientas'))
const Anuncios = pantalla(() => import('./pages/entrenador/Anuncios'))
const Grupos = pantalla(() => import('./pages/entrenador/Grupos'))
const Plantillas = pantalla(() => import('./pages/entrenador/Plantillas'))
const Asistencia = pantalla(() => import('./pages/entrenador/Asistencia'))
const Equipo = pantalla(() => import('./pages/Equipo'))
const Asistente = pantalla(() => import('./pages/entrenador/Asistente'))
const TomarAsistencia = pantalla(() => import('./pages/entrenador/Asistencia').then((m) => ({ default: m.TomarAsistencia })))

// Menú del entrenador. En el celular entran cinco; Cuentas y Evolución quedan en "Más".
const cuentas: Destino = { a: '/cuentas', texto: 'Cuentas', icono: 'cuentas' }
const evolucion: Destino = { a: '/evolucion', texto: 'Evolución', icono: 'evolucion' }
const menuEntrenador = (chat: number): Destino[] => [
  { a: '/inicio', texto: 'Inicio', icono: 'inicio' },
  { a: '/alumnos', texto: 'Alumnos', icono: 'alumnos' },
  { a: '/planes', texto: 'Planes', icono: 'planes' },
  { a: '/mensajes', texto: 'Chat', icono: 'chat', aviso: chat },
]

const menuAlumno = (chat: number): Destino[] => [
  { a: '/hoy', texto: 'Hoy', icono: 'inicio' },
  { a: '/semana', texto: 'Semana', icono: 'semana' },
  { a: '/chat', texto: 'Chat', icono: 'chat', aviso: chat },
  { a: '/carreras', texto: 'Carreras', icono: 'bandera' },
  { a: '/progreso', texto: 'Progreso', icono: 'evolucion' },
]
const otrosAlumno: Destino[] = [
  { a: '/equipo', texto: 'Equipo', icono: 'alumnos' },
  { a: '/salud', texto: 'Mi salud', icono: 'corazon' },
  { a: '/pagos', texto: 'Mis pagos', icono: 'cuentas' },
  { a: '/calculadora', texto: 'Calculadora', icono: 'calculadora' },
  { a: '/perfil', texto: 'Mi perfil', icono: 'persona' },
]
export default function App() {
  const { cargando, session, perfil, salir, sinConexion, recargarPerfil } = useSesion()
  useActualizarAlNavegar()

  if (configFaltante) {
    return (
      <Aviso titulo="Falta configurar Supabase">
        Revisá VITE_SUPABASE_URL (tiene que ser https://….supabase.co) y VITE_SUPABASE_PUBLISHABLE_KEY en Netlify, y volvé a publicar con Trigger
        deploy.
      </Aviso>
    )
  }

  if (cargando) return <Cargando pantalla />

  if (!session) {
    return (
      <Routes>
        <Route path="/primer-uso" element={<PrimerUso />} />
        <Route path="/registro" element={<Registro />} />
        <Route path="*" element={<Ingreso />} />
      </Routes>
    )
  }

  if (!perfil && sinConexion) return <SinConexion onReintentar={recargarPerfil} />

  if (!perfil) {
    return (
      <Aviso titulo="Tu usuario no tiene perfil">
        Pedile a tu entrenador que revise tu acceso.
        <Boton variante="borde" onClick={salir} className="mt-4 w-full">
          Salir
        </Boton>
      </Aviso>
    )
  }

  if (perfil.debe_cambiar_clave) return <CambiarPin />

  if (perfil.rol === 'entrenador') return <RutasEntrenador miId={perfil.id} />

  return (
    <MiAlumnoProvider>
      <RutasAlumno miId={perfil.id} />
    </MiAlumnoProvider>
  )
}

function RutasEntrenador({ miId }: { miId: string }) {
  const { total } = useNoLeidos(miId)
  const menu = menuEntrenador(total)
  return (
    <Armazon
      principales={[...menu, cuentas, evolucion]}
      otros={[
        { a: '/competencias', texto: 'Competencias', icono: 'bandera' },
        { a: '/herramientas', texto: 'Más herramientas', icono: 'mas' },
        { a: '/perfil', texto: 'Mi perfil', icono: 'persona' },
      ]}
    >
      <Suspense fallback={<Cargando pantalla />}>
        <Routes>
          <Route element={<ConPestanas pestanas={[...menu, { a: '/herramientas', texto: 'Más', icono: 'mas' }]} />}>
            <Route path="/inicio" element={<Inicio />} />
            <Route path="/herramientas" element={<Herramientas />} />
            <Route path="/alumnos" element={<Alumnos />} />
            <Route path="/planes" element={<Planes />} />
            <Route path="/mensajes" element={<Mensajes />} />
            <Route path="/cuentas" element={<Cuentas />} />
            <Route path="/evolucion" element={<Evolucion />} />
          </Route>
          <Route path="/alumnos/nuevo" element={<AlumnoForm />} />
          <Route path="/alumnos/:id" element={<FichaAlumno />} />
          <Route path="/alumnos/:id/editar" element={<AlumnoForm />} />
          <Route path="/alumnos/:id/plan" element={<EditorPlan />} />
          <Route path="/evaluar/:sesionId" element={<EvaluarSesion />} />
          <Route path="/solicitudes" element={<Solicitudes />} />
          <Route path="/competencias" element={<CompetenciasEntrenador />} />
          <Route path="/chat/:alumnoId" element={<ChatEntrenador />} />
          <Route path="/anuncios" element={<Anuncios />} />
          <Route path="/grupos" element={<Grupos />} />
          <Route path="/plantillas" element={<Plantillas />} />
          <Route path="/asistencia" element={<Asistencia />} />
          <Route path="/asistencia/:id" element={<TomarAsistencia />} />
          <Route path="/calculadora" element={<Calculadora />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/alertas" element={<Alertas />} />
          <Route path="/emergencias" element={<Emergencias />} />
          <Route path="/desafios" element={<Desafios />} />
          <Route path="/eventos" element={<EventosEntrenador />} />
          <Route path="/mensaje-masivo" element={<MensajeMasivo />} />
          <Route path="/ranking" element={<RankingEntrenador />} />
          <Route path="/plan-carrera/:id" element={<PlanCarrera />} />
          <Route path="/finanzas" element={<Finanzas />} />
          <Route path="/tablero" element={<Tablero />} />
          <Route path="/resumen-semanal" element={<ResumenSemanal />} />
          <Route path="/equipo" element={<Equipo />} />
          <Route path="/asistente" element={<Asistente />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
      </Suspense>
    </Armazon>
  )
}

function RutasAlumno({ miId }: { miId: string }) {
  const { alumno } = useMiAlumno()
  const { total } = useNoLeidos(miId, alumno.id)
  const menu = menuAlumno(total)
  return (
    <Armazon principales={menu} otros={otrosAlumno} central={<CargarRapido lateral />}>
      <Suspense fallback={<Cargando pantalla />}>
        <Routes>
          <Route element={<ConPestanas pestanas={menu} central={<CargarRapido />} />}>
            <Route path="/hoy" element={<Hoy />} />
            <Route path="/semana" element={<MiSemana />} />
            <Route path="/chat" element={<ChatAlumno />} />
            <Route path="/carreras" element={<Carreras />} />
            <Route path="/progreso" element={<Progreso />} />
          </Route>
          <Route path="/registrar/:sesionId" element={<RegistrarSesion />} />
          <Route path="/calculadora" element={<Calculadora />} />
          <Route path="/salud" element={<Salud />} />
          <Route path="/zapatillas" element={<MisZapatillas />} />
          <Route path="/ciclo" element={<Ciclo />} />
          <Route path="/mi-anio" element={<MiAnio />} />
          <Route path="/carrera/:id" element={<ModoCarrera />} />
          <Route path="/pagos" element={<MisPagos />} />
          <Route path="/equipo" element={<Equipo />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="*" element={<Navigate to="/hoy" replace />} />
        </Routes>
      </Suspense>
    </Armazon>
  )
}
function Aviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm items-center px-4">
      <Tarjeta className="w-full">
        <h1 className="font-titulo text-xl font-extrabold">{titulo}</h1>
        <div className="mt-2 text-texto-2">{children}</div>
      </Tarjeta>
    </main>
  )
}
