import { useEffect, useRef, useState } from 'react'
import { compartirImagen, descargarImagen, ESTILOS, FORMATOS, tarjetaCarrera, tarjetaSesion, type Dato, type Diseno, type Estilo, type Formato } from '../lib/tarjetas'
import { DIAS, diaSemana } from '../lib/fechas'
import { formatoDuracion, formatoFecha, formatoKm, formatoRitmo } from '../lib/formato'
import type { Competencia, SesionReg } from '../lib/tipos'
import { kmCarrera, textoPuesto } from './Competencias'
import { leerBloques, resumenBloque } from '../lib/pista'
import { DISCIPLINAS, disciplinaDe, textoDistanciaComp, textoRitmoComp } from '../lib/disciplinas'
import { kmCorridos } from '../lib/extras'
import { textoDistanciaRep, textoTiempo } from '../lib/intervalos'
import { Icono } from './Iconos'
import { Boton, Hoja, MensajeOk, Pestanas } from './ui'

const SENSACION = ['', '😣 Muy mal', '😕 Mal', '🙂 Normal', '😄 Bien', '🤩 Excelente']

/** Arma la imagen de un entrenamiento registrado. */
export function imagenDeSesion(o: {
  registro: Pick<SesionReg, 'fecha' | 'distancia_km' | 'duracion_seg' | 'ritmo_prom_seg' | 'fc_prom' | 'sensacion' | 'splits'> & { datos_crudos?: { desnivel_m?: number | null } | null; calentamiento_km?: number | null; afloje_km?: number | null; recuperacion_km?: number | null; reps_hechas?: number | null; rep_prom_seg?: number | null; rep_m?: number | null; pista_bloques?: unknown }
  tipo: string
  titulo: string
  nombre: string
  planKm?: number | null
  estilo: Diseno
}) {
  const r = o.registro
  const datos: Dato[] = []
  // Pista vuelta por vuelta: un dato por bloque ("6×800 m · 🔁 2:58 prom").
  const bloques = leerBloques(r.pista_bloques)
  for (const b of bloques.slice(0, 2)) {
    const res = resumenBloque(b)
    if (res) datos.push({ etiqueta: `${res.hechas}×${textoDistanciaRep(b.distancia_m)}`, valor: `🔁 ${textoTiempo(res.promedio)} prom` })
  }
  if (!bloques.length && r.reps_hechas && r.rep_m) datos.push({ etiqueta: 'Repeticiones', valor: `${r.reps_hechas}×${textoDistanciaRep(r.rep_m)}` })
  if (!bloques.length && r.rep_prom_seg) datos.push({ etiqueta: 'Vuelta prom.', valor: textoTiempo(r.rep_prom_seg) })
  if (r.duracion_seg) datos.push({ etiqueta: 'Tiempo', valor: formatoDuracion(r.duracion_seg) })
  if (r.ritmo_prom_seg) datos.push({ etiqueta: 'Ritmo', valor: `${formatoRitmo(r.ritmo_prom_seg)}/km` })
  if (r.fc_prom) datos.push({ etiqueta: 'Pulso prom.', valor: `${r.fc_prom} ppm` })
  if (r.datos_crudos?.desnivel_m) datos.push({ etiqueta: 'Desnivel', valor: `${r.datos_crudos.desnivel_m} m` })
  if (r.sensacion) datos.push({ etiqueta: 'Sensación', valor: SENSACION[r.sensacion] })
  const total = kmCorridos(r)
  if (r.distancia_km && total > Number(r.distancia_km)) datos.push({ etiqueta: 'Total corrido', valor: `${formatoKm(total)} km` })
  return tarjetaSesion({
    estilo: o.estilo,
    nombre: o.nombre,
    fecha: `${DIAS[diaSemana(r.fecha)]} ${formatoFecha(r.fecha)}`,
    tipo: o.tipo,
    titulo: o.titulo,
    numero: r.distancia_km ? formatoKm(r.distancia_km) : r.duracion_seg ? formatoDuracion(r.duracion_seg) : '✓',
    unidad: r.distancia_km ? 'km' : '',
    datos,
    parciales: (r.splits ?? []).map((s) => s.ritmo_seg),
    plan: o.planKm && r.distancia_km ? { valor: o.planKm, hecho: r.distancia_km, unidad: 'km' } : null,
  })
}

/** Arma la imagen del resultado de una carrera. */
export function imagenDeCarrera(c: Competencia, nombre: string, estilo: Diseno) {
  const seg = c.resultado_tiempo_seg ?? 0
  const km = kmCarrera(c)
  const d = disciplinaDe(c)
  const objetivo =
    c.tiempo_objetivo_seg && seg
      ? seg <= c.tiempo_objetivo_seg
        ? `¡Objetivo cumplido!${seg < c.tiempo_objetivo_seg ? ` ${formatoDuracion(c.tiempo_objetivo_seg - seg)} menos` : ''}`
        : null
      : null
  return tarjetaCarrera({
    estilo,
    nombre,
    carrera: c.nombre,
    fecha: `${DIAS[diaSemana(c.fecha)]} ${formatoFecha(c.fecha)}`,
    etiqueta: `${DISCIPLINAS[d].emoji} ${DISCIPLINAS[d].resultado}`,
    detalle: [textoDistanciaComp(d, km), c.lugar].filter(Boolean).join(' · '),
    tiempo: formatoDuracion(seg),
    ritmo: km && seg ? textoRitmoComp(d, seg, km) : null,
    objetivo,
    general: textoPuesto(c.resultado_pos_general, c.resultado_total_general) ?? (!c.resultado_pos_categoria ? c.resultado_posicion : null),
    categoria: c.resultado_pos_categoria ? { nombre: c.resultado_categoria || '', puesto: textoPuesto(c.resultado_pos_categoria, c.resultado_total_categoria)! } : null,
  })
}

function leer(clave: string) {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}
function guardar(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}
function estiloGuardado(): Estilo {
  const e = leer('rivero-estilo-imagen')
  return ESTILOS.some((x) => x.valor === e) ? (e as Estilo) : 'noche'
}
function formatoGuardado(): Formato {
  return leer('rivero-formato-imagen') === 'publicacion' ? 'publicacion' : 'historia'
}

/**
 * Botón "📤 Compartir": arma la imagen (fondo azul, blanco o sin fondo), la muestra
 * y la comparte (WhatsApp, Instagram…) o la descarga si el celular no permite compartir.
 */
export function BotonCompartir({
  generar,
  nombreArchivo,
  texto = '#RiveroTrack 🏃',
  etiqueta = 'Compartir',
  variante = 'borde',
  className = '',
  permitirFoto = false,
}: {
  permitirFoto?: boolean
  generar: (diseno: Diseno) => Promise<Blob>
  nombreArchivo: string
  texto?: string
  etiqueta?: string
  variante?: 'borde' | 'primario' | 'texto'
  className?: string
}) {
  const [abierta, setAbierta] = useState(false)
  const [estilo, setEstilo] = useState<Estilo>(estiloGuardado)
  const [formato, setFormato] = useState<Formato>(formatoGuardado)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [generando, setGenerando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [foto, setFoto] = useState<ImageBitmap | null>(null)
  const entradaFoto = useRef<HTMLInputElement>(null)

  async function elegirFoto(archivo: File | undefined) {
    if (!archivo) return
    try {
      setFoto(await createImageBitmap(archivo))
      setAviso('')
    } catch {
      setAviso('No se pudo abrir esa foto. Probá con otra (JPG o PNG).')
    }
  }

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  // Se vuelve a dibujar cada vez que se elige otro fondo.
  useEffect(() => {
    if (!abierta) return
    let vigente = true
    setGenerando(true)
    generar({ fondo: estilo, formato, foto })
      .then((b) => {
        if (!vigente) return
        setBlob(b)
        setUrl(URL.createObjectURL(b))
      })
      .finally(() => vigente && setGenerando(false))
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta, estilo, formato, foto])

  function elegir(e: Estilo) {
    setEstilo(e)
    setAviso('')
    guardar('rivero-estilo-imagen', e)
  }

  function elegirFormato(f: Formato) {
    setFormato(f)
    setAviso('')
    guardar('rivero-formato-imagen', f)
  }

  async function compartir() {
    if (!blob) return
    const r = await compartirImagen(blob, nombreArchivo, texto)
    if (r === 'descargada') setAviso('Imagen descargada: la encontrás en tus descargas o en la galería.')
  }

  function descargar() {
    if (!blob) return
    descargarImagen(blob, nombreArchivo)
    setAviso('Imagen guardada: la encontrás en Descargas o en tu Galería (carpeta Download).')
  }

  function cerrar() {
    setAbierta(false)
    setBlob(null)
    setUrl('')
    setAviso('')
    setFoto(null)
  }

  // Para "sin fondo" se muestra sobre cuadritos, como en los editores de fotos.
  const fondoVista =
    estilo === 'transparente' && !foto ? { background: 'repeating-conic-gradient(#8a93a6 0% 25%, #b9c0cf 0% 50%) 50% / 24px 24px' } : undefined

  return (
    <>
      <Boton
        variante={variante}
        onClick={() => setAbierta(true)}
        disabled={abierta && generando}
        className={`flex items-center justify-center gap-2 ${className}`}
      >
        <Icono n="compartir" tam={20} /> {etiqueta.replace(/^(📤|📸)\s*/u, '')}
      </Boton>
      <Hoja titulo="Compartir o descargar" abierta={abierta} onCerrar={cerrar}>
        <Pestanas valor={formato} onChange={elegirFormato} opciones={FORMATOS.map((f) => ({ valor: f.valor, texto: f.texto.replace(/^\P{L}+/u, '') }))} />
        {permitirFoto && (
          <div className="flex gap-2">
            <input ref={entradaFoto} type="file" accept="image/*" className="hidden" onChange={(e) => (elegirFoto(e.target.files?.[0]), (e.target.value = ''))} />
            <Boton variante={foto ? 'borde' : 'primario'} className="flex flex-1 items-center justify-center gap-2" onClick={() => entradaFoto.current?.click()}>
              <Icono n="camara" tam={20} /> {foto ? 'Cambiar foto' : 'Agregar mi foto'}
            </Boton>
            {foto && (
              <Boton variante="texto" onClick={() => setFoto(null)}>
                Quitar
              </Boton>
            )}
          </div>
        )}
        {!foto && (
          <div role="radiogroup" aria-label="Diseño de la imagen" className="flex justify-between gap-1.5">
            {ESTILOS.map((e) => (
              <button
                key={e.valor}
                type="button"
                role="radio"
                aria-checked={estilo === e.valor}
                onClick={() => elegir(e.valor)}
                className="flex flex-1 flex-col items-center gap-1 text-xs font-semibold"
              >
                <span
                  className={`h-11 w-11 rounded-xl border-2 transition-transform ${estilo === e.valor ? 'scale-110 border-azul ring-2 ring-azul' : 'border-borde'}`}
                  style={{ background: e.muestra }}
                />
                <span className={estilo === e.valor ? 'text-tinta' : 'text-texto-2'}>{e.texto}</span>
              </button>
            ))}
          </div>
        )}
        <div
          className={`relative mx-auto w-full overflow-hidden rounded-2xl shadow-lg ${formato === 'historia' ? 'aspect-[9/16] max-w-[14rem]' : 'aspect-[4/5] max-w-xs'}`}
          style={fondoVista}
        >
          {url && <img src={url} alt="Imagen para compartir" className={`h-full w-full ${generando ? 'opacity-50' : ''}`} />}
          {generando && <p className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-texto-2">Creando imagen…</p>}
        </div>
        {foto && <p className="text-center text-xs text-texto-2">Tu foto queda en tu celular: no se sube a la app.</p>}
        {estilo === 'transparente' && !foto && (
          <p className="text-center text-xs text-texto-2">Ideal para pegarla encima de una foto en tus historias de Instagram.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Boton className="flex items-center justify-center gap-2" onClick={descargar} disabled={!blob || generando}>
            <Icono n="descargar" tam={20} /> Descargar
          </Boton>
          <Boton variante="borde" className="flex items-center justify-center gap-2" onClick={compartir} disabled={!blob || generando}>
            <Icono n="compartir" tam={20} /> Compartir
          </Boton>
        </div>
        <p className="-mt-1 text-center text-xs text-texto-2">Descargar la guarda en tu celular. Compartir la manda directo a WhatsApp, Instagram…</p>
        <MensajeOk>{aviso}</MensajeOk>
        <p className="text-center text-xs text-texto-2">Usá #RiveroTrack al publicar.</p>
      </Hoja>
    </>
  )
}
