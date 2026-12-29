// Filas de la base de datos, tal como las devuelve Supabase.

export type Nivel = 'principiante' | 'intermedio' | 'avanzado'
export type Resultado = 'cumplio' | 'parcial' | 'no_cumplio'
export type Medio = 'transferencia' | 'efectivo'
export type Molestia = 'ninguna' | 'leves' | 'fuertes'

export type Alumno = {
  id: string
  profile_id: string | null
  ci: string | null
  nombre: string
  fecha_nacimiento: string | null
  objetivo: string | null
  nivel: Nivel
  fc_max: number | null
  fc_reposo?: number | null
  altura_cm: number | null
  sexo: 'F' | 'M'
  comparte_ciclo: boolean
  km_descarga?: number | null // límite de km entre descargas musculares (null = 150)
  cuota_mensual: number
  dia_vencimiento: number
  activo: boolean
  grupo_id?: string | null
  en_ranking?: boolean // aparece en el ranking y el muro del equipo
  telefono?: string | null
  created_at: string
}

export type TipoSesion = { codigo: string; nombre: string; color: string; orden: number }

export type Plan = {
  id: string
  alumno_id: string
  semana_inicio: string
  estado: 'borrador' | 'publicado'
  nota_semana: string | null
  copiado_de: string | null
  publicado_at: string | null
}

export type SesionPlan = {
  id: string
  plan_id: string
  fecha: string
  turno: 1 | 2
  tipo: string
  resumen: string | null
  distancia_km: number | null
  duracion_min: number | null
  ritmo_min_seg: number | null
  ritmo_max_seg: number | null
  fc_obj_min: number | null
  fc_obj_max: number | null
  estructura: string | null
  notas: string | null
  reps?: number | null
  rep_m?: number | null
  rep_seg_min?: number | null
  rep_seg_max?: number | null
  rec_seg?: number | null
  rec_tipo?: 'trote' | 'caminando' | 'parado' | null
  competencia_id?: string | null
  fartlek?: unknown
}

export type Split = { km: number; tiempo_seg: number; ritmo_seg: number; fc?: number | null }

export type SesionReg = {
  id: string
  alumno_id: string
  sesion_planificada_id: string
  fecha: string
  origen: 'garmin' | 'manual'
  garmin_url: string | null
  distancia_km: number | null
  duracion_seg: number | null
  ritmo_prom_seg: number | null
  fc_prom: number | null
  fc_max: number | null
  splits: Split[]
  calzado_id?: string | null
  calentamiento_km?: number | null
  calentamiento_min?: number | null
  afloje_km?: number | null
  afloje_min?: number | null
  calentamiento_garmin_url?: string | null
  calentamiento_fc_prom?: number | null
  calentamiento_fc_max?: number | null
  afloje_garmin_url?: string | null
  afloje_fc_prom?: number | null
  afloje_fc_max?: number | null
  pista_bloques?: unknown
  recuperacion_km?: number | null // recuperaciones trotadas en pista (suman km, no ritmo)
  fartlek?: unknown // lo que hizo en el fartlek (ver lib/fartlek)
  reps_hechas?: number | null
  rep_prom_seg?: number | null
  calorias?: number | null
  sensacion: number | null
  comentario_alumno: string | null
  // ritmo_max_seg (el más rápido) y temperatura_c: los carga el alumno en los rodajes.
  datos_crudos?: { titulo?: string | null; desnivel_m?: number | null; ritmo_max_seg?: number | null; temperatura_c?: number | null; sin_reloj?: boolean } | null
  created_at: string
}

export type Evaluacion = {
  id: string
  sesion_planificada_id: string
  resultado: Resultado
  comentario: string | null
  created_at: string
  leida_at: string | null
}

export type Cuota = {
  id: string
  alumno_id: string
  periodo: string
  monto: number
  vencimiento: string
  estado: 'pendiente' | 'pagada'
  pago_id: string | null
}

export type Pago = {
  id: string
  alumno_id: string
  fecha: string
  monto: number
  medio: Medio
  referencia: string | null
  created_at: string
}

export type Medicion = { id: string; alumno_id: string; fecha: string; peso_kg: number; cargado_por: string }

export type Marca = {
  id: string
  alumno_id: string
  distancia: '5K' | '10K' | '21K' | '42K' | 'otra'
  tiempo_seg: number
  fecha: string | null
  carrera: string | null
}

export type Competencia = {
  id: string
  alumno_id: string
  nombre: string
  fecha: string
  distancia_km: number | null
  tiempo_objetivo_seg: number | null
  prioridad: 'A' | 'B' | 'C'
  estado: 'propuesta' | 'aprobada' | 'rechazada'
  propuesta_por: 'alumno' | 'entrenador'
  lugar: string | null
  hora_largada?: string | null
  comentario_alumno: string | null
  comentario_entrenador: string | null
  respondida_at: string | null
  resultado_tiempo_seg: number | null
  resultado_posicion: string | null
  resultado_comentario: string | null
  resultado_link: string | null
  resultado_distancia_km?: number | null
  disciplina?: 'running' | 'pista' | 'natacion' | 'ciclismo'
  resultado_pos_general?: number | null
  resultado_total_general?: number | null
  resultado_categoria?: string | null
  resultado_pos_categoria?: number | null
  resultado_total_categoria?: number | null
  created_at: string
}

export type Ciclo = { id: string; alumno_id: string; fecha_inicio: string; fecha_fin: string | null }

// Sesión planificada con lo que hizo el alumno y la evaluación.
export type SesionCompleta = SesionPlan & { registro: SesionReg | null; evaluacion: Evaluacion | null }
export type SemanaCompleta = Plan & { sesiones: SesionCompleta[] }

export type Grupo = { id: string; nombre: string; color: string }

export type Plantilla = {
  id: string
  nombre: string
  tipo: string
  resumen: string | null
  distancia_km: number | null
  duracion_min: number | null
  ritmo_min_seg: number | null
  ritmo_max_seg: number | null
  fc_obj_min: number | null
  fc_obj_max: number | null
  estructura: string | null
  notas: string | null
  reps?: number | null
  rep_m?: number | null
  rep_seg_min?: number | null
  rep_seg_max?: number | null
  rec_seg?: number | null
  rec_tipo?: 'trote' | 'caminando' | 'parado' | null
  fartlek?: unknown
}

export type Anuncio = { id: string; texto: string; grupo_id: string | null; fijado: boolean; created_at: string }

export type EntrenamientoGrupal = {
  id: string
  fecha: string
  hora: string | null
  lugar: string | null
  descripcion: string | null
  grupo_id: string | null
}
