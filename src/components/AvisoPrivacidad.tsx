import { Hoja } from './ui'

/** Aviso de privacidad: qué datos se guardan, quién los ve y cómo pedir que se borren. */
export function AvisoPrivacidad({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <Hoja titulo="Aviso de privacidad" abierta={abierto} onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <p>
          Esta app la usan <b>Rivero Track &amp; Field</b> y sus alumnos para planificar y seguir los entrenamientos.
        </p>
        <div>
          <h3 className="mb-1 font-titulo text-base font-bold">Qué datos guardamos</h3>
          <ul className="ml-4 flex list-disc flex-col gap-1">
            <li>Tus datos de contacto: nombre, CI y teléfono.</li>
            <li>Tus entrenamientos: sesiones, ritmos, pulso, peso y competencias.</li>
            <li>Datos de salud que vos cargues: bienestar, molestias, ficha médica y ciclo (este último solo si elegís compartirlo).</li>
            <li>Tus cuotas, pagos y los comprobantes que subas.</li>
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-titulo text-base font-bold">Quién los ve</h3>
          <ul className="ml-4 flex list-disc flex-col gap-1">
            <li>Vos y tu entrenador. Ningún otro alumno ve tus datos.</li>
            <li>En el ranking del mes solo aparecen tu nombre y tus km, y podés elegir no aparecer.</li>
            <li>Las imágenes para redes se publican solo si vos las compartís.</li>
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-titulo text-base font-bold">Cómo se protegen</h3>
          <p>Se guardan en servidores con acceso restringido por usuario. Nadie más que vos y tu entrenador puede consultarlos.</p>
        </div>
        <div>
          <h3 className="mb-1 font-titulo text-base font-bold">Tus derechos</h3>
          <p>Podés pedirle a tu entrenador ver, corregir o borrar tus datos en cualquier momento.</p>
        </div>
      </div>
    </Hoja>
  )
}
