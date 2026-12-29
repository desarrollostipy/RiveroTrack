-- =====================================================================
-- Control completo (diciembre 2026). Se puede correr más de una vez sin problema.
--  1. Molestias del ciclo: el entrenador las ve solo si la alumna comparte síntomas.
--  2. Alumnos dados de baja: no ven ni escriben nada (su historial no se borra).
--  3. No se puede aprobar un comprobante de una cuota que ya está paga.
--  4. La fecha de una sesión registrada sale siempre de la sesión planificada.
--  5. Las funciones de privacidad del ciclo solo responden al entrenador o a la propia alumna.
--  6. copiar_semana: copia una semana completa en un solo paso.
--  7. registrar_push: notificaciones en celulares compartidos.
--  8. version_base: la app sabe si falta correr este SQL.
--
-- Vuelta atrás: no borra ni modifica datos. Para deshacer, volver a correr las
-- definiciones anteriores de estas funciones y reglas (migraciones 01 a
-- 20261221000200) y, si hace falta, quitar copiar_semana, registrar_push,
-- version_base y cuenta_inactiva (solo después de restaurar las reglas que la usan).
-- =====================================================================

do $$
begin
  if to_regprocedure('public.es_miembro()') is null or to_regclass('public.aplausos') is null then
    raise exception 'Falta una actualización anterior: primero corré supabase/instalar-o-actualizar.sql completo.';
  end if;
end $$;

-- ---------- 1. Molestias del ciclo ----------
drop policy if exists "entrenador: ve molestias compartidas" on public.molestias_ciclo;
create policy "entrenador: ve molestias compartidas" on public.molestias_ciclo
  for select to authenticated
  using ((select public.es_entrenador()) and public.comparte_sintomas_ciclo(alumno_id));

-- ---------- 2. Alumnos dados de baja ----------
-- El alumno dado de baja sigue leyendo su propia ficha (regla "alumno: ve su ficha",
-- por profile_id), así la app puede avisarle que su cuenta está inactiva.

-- Solo fichas activas: cierra todas las reglas y funciones que dependen de ella.
create or replace function public.mi_alumno_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.alumnos where profile_id = auth.uid() and activo;
$$;

create or replace function public.mi_grupo_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select grupo_id from public.alumnos where profile_id = auth.uid() and activo;
$$;

-- Verdadero solo para un alumno dado de baja (no para el entrenador ni para solicitudes pendientes).
create or replace function public.cuenta_inactiva()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not public.es_entrenador()
     and exists (select 1 from public.alumnos where profile_id = auth.uid() and not activo);
$$;

create or replace function public.set_comparte_ciclo(p_comparte boolean)
returns void
language sql security definer set search_path = ''
as $$
  update public.alumnos
     set comparte_ciclo = p_comparte
   where profile_id = auth.uid() and sexo = 'F' and activo;
$$;

create or replace function public.set_mi_altura(p_altura_cm smallint)
returns void
language sql security definer set search_path = ''
as $$
  update public.alumnos set altura_cm = p_altura_cm where profile_id = auth.uid() and activo;
$$;

create or replace function public.set_mi_pulso(p_fc_max smallint, p_fc_reposo smallint)
returns void
language sql security definer set search_path = ''
as $$
  update public.alumnos
     set fc_max = p_fc_max, fc_reposo = p_fc_reposo
   where profile_id = auth.uid() and activo;
$$;

create or replace function public.set_mi_ranking(p_visible boolean)
returns void
language sql security definer set search_path = ''
as $$
  update public.alumnos set en_ranking = p_visible where profile_id = auth.uid() and activo;
$$;

create or replace function public.marcar_evaluacion_leida(p_evaluacion_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.evaluaciones e
     set leida_at = now()
    from public.sesiones_planificadas sp
    join public.planes_semanales p on p.id = sp.plan_id
    join public.alumnos a          on a.id = p.alumno_id
   where e.id = p_evaluacion_id
     and e.leida_at is null
     and sp.id = e.sesion_planificada_id
     and p.estado = 'publicado'
     and a.profile_id = auth.uid()
     and a.activo;
$$;

create or replace function public.set_mi_avatar(p_url text)
returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set avatar_url = nullif(trim(p_url), '')
   where id = auth.uid() and not public.cuenta_inactiva();
$$;

create or replace function public.set_mi_estado(p_emoji text, p_texto text, p_cancion text)
returns void
language sql security definer set search_path = ''
as $$
  update public.profiles
     set estado_emoji   = nullif(trim(p_emoji), ''),
         estado_texto   = nullif(trim(p_texto), ''),
         estado_cancion = nullif(trim(p_cancion), ''),
         estado_at      = case when coalesce(trim(p_emoji), trim(p_texto), trim(p_cancion), '') = '' then null else now() end
   where id = auth.uid() and not public.cuenta_inactiva();
$$;

create or replace function public.quitar_aplauso(p_sesion_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.aplausos where sesion_id = p_sesion_id and autor_id = auth.uid() and public.es_miembro();
$$;

revoke execute on function
  public.mi_alumno_id(), public.mi_grupo_id(), public.cuenta_inactiva(),
  public.set_comparte_ciclo(boolean), public.set_mi_altura(smallint), public.set_mi_pulso(smallint, smallint),
  public.set_mi_ranking(boolean), public.marcar_evaluacion_leida(uuid), public.set_mi_avatar(text),
  public.set_mi_estado(text, text, text), public.quitar_aplauso(uuid)
from public, anon;
grant execute on function
  public.mi_alumno_id(), public.mi_grupo_id(), public.cuenta_inactiva(),
  public.set_comparte_ciclo(boolean), public.set_mi_altura(smallint), public.set_mi_pulso(smallint, smallint),
  public.set_mi_ranking(boolean), public.marcar_evaluacion_leida(uuid), public.set_mi_avatar(text),
  public.set_mi_estado(text, text, text), public.quitar_aplauso(uuid)
to authenticated;

-- Notificaciones: puede borrar su suscripción, pero no crear ni cambiar si está de baja.
drop policy if exists "cada uno: sus suscripciones" on public.push_suscripciones;
create policy "cada uno: sus suscripciones" on public.push_suscripciones
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()) and not (select public.cuenta_inactiva()));

-- Archivos: fotos de perfil.
drop policy if exists "avatares: subir la propia" on storage.objects;
create policy "avatares: subir la propia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text
              and not (select public.cuenta_inactiva()));

drop policy if exists "avatares: cambiar la propia" on storage.objects;
create policy "avatares: cambiar la propia" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text
         and not (select public.cuenta_inactiva()));

drop policy if exists "avatares: borrar la propia" on storage.objects;
create policy "avatares: borrar la propia" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text
         and not (select public.cuenta_inactiva()));

-- Archivos: comprobantes de pago.
drop policy if exists "comprobantes: subir el propio" on storage.objects;
create policy "comprobantes: subir el propio" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (select auth.uid())::text
              and not (select public.cuenta_inactiva()));

drop policy if exists "comprobantes: ver el propio o entrenador" on storage.objects;
create policy "comprobantes: ver el propio o entrenador" on storage.objects
  for select to authenticated
  using (bucket_id = 'comprobantes'
         and (((storage.foldername(name))[1] = (select auth.uid())::text and not (select public.cuenta_inactiva()))
              or (select public.es_entrenador())));

drop policy if exists "comprobantes: borrar el propio" on storage.objects;
create policy "comprobantes: borrar el propio" on storage.objects
  for delete to authenticated
  using (bucket_id = 'comprobantes'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and not (select public.cuenta_inactiva())
         and not public.comprobante_aprobado(name));

-- ---------- 3. Comprobantes: no pagar dos veces ----------
create or replace function public.aprobar_comprobante(p_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  c      public.comprobantes_pago;
  v_pago uuid;
begin
  if not public.es_entrenador() then raise exception 'Solo el entrenador puede aprobar pagos'; end if;
  select * into c from public.comprobantes_pago where id = p_id for update;
  if not found or c.estado <> 'pendiente' then raise exception 'Este comprobante ya fue revisado'; end if;
  -- Se bloquean las cuotas para que no se paguen por otro lado mientras se aprueba.
  perform 1 from public.cuotas where id = any (c.cuota_ids) for update;
  if exists (select 1 from public.cuotas where id = any (c.cuota_ids) and pago_id is not null) then
    raise exception 'Alguna de esas cuotas ya está paga. Rechazá el comprobante.';
  end if;
  v_pago := public.registrar_pago(c.alumno_id, c.fecha, c.monto, 'transferencia', coalesce(c.referencia, 'Comprobante en la app'), c.cuota_ids);
  update public.comprobantes_pago set estado = 'aprobado', pago_id = v_pago, revisado_at = now() where id = p_id;
  return v_pago;
end $$;
revoke execute on function public.aprobar_comprobante(uuid) from public, anon;
grant execute on function public.aprobar_comprobante(uuid) to authenticated;

-- ---------- 4. Fecha de la sesión registrada ----------
create or replace function public.completar_sesion_registrada()
returns trigger
language plpgsql
as $$
declare
  v_alumno uuid;
  v_fecha  date;
begin
  select p.alumno_id, sp.fecha into v_alumno, v_fecha
    from public.sesiones_planificadas sp
    join public.planes_semanales p on p.id = sp.plan_id
   where sp.id = new.sesion_planificada_id;

  if v_alumno is null then
    raise exception 'La sesión planificada no existe o todavía no está publicada';
  end if;

  new.alumno_id := v_alumno;
  new.fecha     := v_fecha;
  return new;
end $$;

drop trigger if exists sesiones_registradas_completar on public.sesiones_registradas;
create trigger sesiones_registradas_completar
  before insert or update of sesion_planificada_id, fecha on public.sesiones_registradas
  for each row execute function public.completar_sesion_registrada();

-- ---------- 5. Privacidad del ciclo ----------
create or replace function public.comparte_ciclo(p_alumno_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select comparte_ciclo from public.alumnos
      where id = p_alumno_id and sexo = 'F'
        and (public.es_entrenador() or id = public.mi_alumno_id())),
    false
  );
$$;

create or replace function public.comparte_sintomas_ciclo(p_alumno_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select a.comparte_ciclo and p.compartir = 'sintomas' and not p.pausado
      from public.alumnos a join public.perfil_ciclo p on p.alumno_id = a.id
     where a.id = p_alumno_id and a.sexo = 'F'
       and (public.es_entrenador() or a.id = public.mi_alumno_id())
  ), false);
$$;
revoke execute on function public.comparte_ciclo(uuid), public.comparte_sintomas_ciclo(uuid) from public, anon;
grant execute on function public.comparte_ciclo(uuid), public.comparte_sintomas_ciclo(uuid) to authenticated;

-- ---------- 6. Copiar una semana en un solo paso ----------
-- Devuelve 'copiado', u 'omitido' si esa semana ya tiene sesiones registradas.
-- Corre con los permisos de quien la llama (RLS). Si algo falla, no cambia nada.
create or replace function public.copiar_semana(
  p_alumno_id uuid,
  p_semana    date,
  p_nota      text,
  p_sesiones  jsonb,
  p_publicar  boolean
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_plan     uuid;
  v_sesion   jsonb;
  v_fila     jsonb;
  v_columnas text;
  v_carrera  uuid;
begin
  if not public.es_entrenador() then
    raise exception 'Solo el entrenador puede copiar semanas';
  end if;

  insert into public.planes_semanales (alumno_id, semana_inicio)
  values (p_alumno_id, p_semana)
  on conflict (alumno_id, semana_inicio) do nothing;

  select id into v_plan from public.planes_semanales
   where alumno_id = p_alumno_id and semana_inicio = p_semana
     for update;

  if exists (
    select 1 from public.sesiones_registradas r
      join public.sesiones_planificadas sp on sp.id = r.sesion_planificada_id
     where sp.plan_id = v_plan
  ) then
    return 'omitido';
  end if;

  if coalesce(jsonb_typeof(p_sesiones), '') <> 'array' then
    raise exception 'No hay sesiones para copiar';
  end if;
  if jsonb_array_length(p_sesiones) = 0 then
    raise exception 'No hay sesiones para copiar';
  end if;

  delete from public.sesiones_planificadas where plan_id = v_plan;

  for v_sesion in select value from jsonb_array_elements(p_sesiones) loop
    -- Se descartan los valores vacíos para que rijan los valores por defecto.
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_fila
      from jsonb_each(v_sesion) e
     where e.value <> 'null'::jsonb and e.key not in ('id', 'plan_id', 'competencia_id');
    v_fila := v_fila || jsonb_build_object('plan_id', v_plan);

    -- La carrera vinculada es la de ESTE alumno en esa fecha (si tiene).
    if v_sesion ->> 'competencia_id' is not null then
      v_carrera := null;
      select c.id into v_carrera from public.competencias c
       where c.alumno_id = p_alumno_id
         and c.fecha = (v_sesion ->> 'fecha')::date
         and c.estado <> 'rechazada'
       order by (c.estado = 'aprobada') desc, c.prioridad, c.created_at
       limit 1;
      if v_carrera is not null then
        v_fila := v_fila || jsonb_build_object('competencia_id', v_carrera);
      end if;
    end if;

    select string_agg(format('%I', a.attname), ', ' order by a.attnum) into v_columnas
      from pg_catalog.pg_attribute a
     where a.attrelid = 'public.sesiones_planificadas'::regclass
       and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
       and v_fila ? a.attname::text;

    execute format(
      'insert into public.sesiones_planificadas (%s) select %s from jsonb_populate_record(null::public.sesiones_planificadas, $1)',
      v_columnas, v_columnas)
    using v_fila;
  end loop;

  update public.planes_semanales
     set nota_semana  = nullif(trim(p_nota), ''),
         estado       = case when coalesce(p_publicar, false) then 'publicado' else 'borrador' end,
         publicado_at = case when coalesce(p_publicar, false) then now() else publicado_at end
   where id = v_plan;

  return 'copiado';
end $$;
revoke execute on function public.copiar_semana(uuid, date, text, jsonb, boolean) from public, anon;
grant execute on function public.copiar_semana(uuid, date, text, jsonb, boolean) to authenticated;

-- ---------- 7. Notificaciones en un celular compartido ----------
-- La suscripción queda a nombre de quien tiene la sesión iniciada en ese celular.
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  if public.cuenta_inactiva() then
    raise exception 'Tu cuenta está inactiva';
  end if;
  insert into public.push_suscripciones (profile_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
revoke execute on function public.registrar_push(text, text, text) from public, anon;
grant execute on function public.registrar_push(text, text, text) to authenticated;

-- ---------- 8. Versión de la base ----------
create or replace function public.version_base()
returns integer
language sql immutable set search_path = ''
as $$ select 20261229 $$;
revoke execute on function public.version_base() from public, anon;
grant execute on function public.version_base() to authenticated;
