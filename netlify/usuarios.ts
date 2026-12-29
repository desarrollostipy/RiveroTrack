// Alta de un usuario de Auth con su perfil (lo usan gestionar-acceso y solicitar-alta).

import type { SupabaseClient } from '@supabase/supabase-js'
import { emailDesdeCi } from '../src/lib/acceso.ts'

// Crea el usuario de Auth + su perfil. Si el perfil falla, borra el usuario.
export async function crearUsuario(
  admin: SupabaseClient,
  datos: { ci: string; pin: string; nombre: string; rol: 'entrenador' | 'alumno'; debeCambiar?: boolean; telefono?: string | null },
): Promise<{ id: string } | { error: string }> {
  const { data: existente } = await admin.from('profiles').select('id').eq('ci', datos.ci).maybeSingle()
  if (existente) return { error: 'Ya existe un acceso con esa CI.' }

  const { data, error: errAuth } = await admin.auth.admin.createUser({
    email: emailDesdeCi(datos.ci),
    password: datos.pin,
    email_confirm: true,
  })
  if (errAuth || !data.user) {
    return { error: errAuth?.message.includes('already') ? 'Ya existe un acceso con esa CI.' : 'No se pudo crear el acceso.' }
  }

  const { error: errPerfil } = await admin.from('profiles').insert({
    id: data.user.id,
    ci: datos.ci,
    rol: datos.rol,
    nombre: datos.nombre,
    debe_cambiar_clave: datos.debeCambiar ?? datos.rol === 'alumno',
    telefono: datos.telefono ?? null,
  })
  if (errPerfil) {
    await admin.auth.admin.deleteUser(data.user.id)
    return { error: 'No se pudo crear el perfil.' }
  }
  return { id: data.user.id }
}
