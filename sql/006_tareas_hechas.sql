-- Tareas finalizadas (manual en Faro o, más adelante, resueltas en cele.be).
-- Aditivo: no borra ni cambia filas de leads.
-- Contrato para el import de Seguimientin (cele.be no trae hoy un estado de tarea resuelta):
--   proxima_hecha boolean  — true si la próxima acción actual ya está resuelta en cele.be
--   proxima_hecha_en timestamptz — cuándo se marcó hecha (zona -03)
--   Si hay una nueva próxima, seguir mandando proxima_accion / proxima_fecha (o vacío).
--   Mejor aún, insertar en seguimiento_tareas_hechas (fuente='cele.be', dedupe_key estable,
--   p.ej. celebe:<clave>:<id_tarea>) ON CONFLICT (dedupe_key) DO NOTHING.
--   Respetar editado_web_at >= fecha_snapshot: no pisar grupo / proxima_accion / proxima_fecha
--   ni una próxima que Faro acaba de cargar a mano.
--

CREATE TABLE IF NOT EXISTS public.seguimiento_tareas_hechas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seguimiento_id uuid NOT NULL REFERENCES public.seguimiento_leads(id) ON DELETE CASCADE,
  clave text,
  accion text NOT NULL,
  fecha_accion date,
  hecha_en timestamptz NOT NULL DEFAULT now(),
  hecha_por text,
  fuente text NOT NULL CHECK (fuente IN ('web', 'cele.be')),
  proxima_accion text,
  proxima_fecha date,
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS seguimiento_tareas_hechas_lead_idx
  ON public.seguimiento_tareas_hechas (seguimiento_id, hecha_en DESC);

ALTER TABLE public.seguimiento_leads
  ADD COLUMN IF NOT EXISTS proxima_hecha boolean NOT NULL DEFAULT false;

ALTER TABLE public.seguimiento_leads
  ADD COLUMN IF NOT EXISTS proxima_hecha_en timestamptz;

-- Si la web cambia la próxima acción, deja de valer una marca vieja de cele.be.
CREATE OR REPLACE FUNCTION public.crm_resetear_proxima_hecha()
RETURNS trigger
LANGUAGE plpgsql
AS $f$
BEGIN
  IF NEW.proxima_accion IS DISTINCT FROM OLD.proxima_accion
     OR NEW.proxima_fecha IS DISTINCT FROM OLD.proxima_fecha THEN
    NEW.proxima_hecha := false;
    NEW.proxima_hecha_en := NULL;
  END IF;
  RETURN NEW;
END;
$f$;

DROP TRIGGER IF EXISTS seguimiento_resetear_proxima_hecha ON public.seguimiento_leads;
CREATE TRIGGER seguimiento_resetear_proxima_hecha
  BEFORE UPDATE OF proxima_accion, proxima_fecha ON public.seguimiento_leads
  FOR EACH ROW
  EXECUTE FUNCTION public.crm_resetear_proxima_hecha();

CREATE OR REPLACE FUNCTION public.crm_finalizar_tarea(p_seguimiento_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
AS $f$
DECLARE
  r public.seguimiento_leads;
  v_email text := public.crm_email();
  v_accion text;
BEGIN
  IF NOT public.crm_puede_editar() THEN
    RAISE EXCEPTION 'no autorizado' USING ERRCODE = '42501';
  END IF;
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'sesion invalida' USING ERRCODE = '28000';
  END IF;
  SELECT * INTO r FROM public.seguimiento_leads WHERE id = p_seguimiento_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'lead no encontrado' USING ERRCODE = 'P0002';
  END IF;
  v_accion := COALESCE(NULLIF(btrim(COALESCE(r.proxima_accion, '')), ''), 'Tarea de seguimiento');
  INSERT INTO public.seguimiento_tareas_hechas (
    seguimiento_id, clave, accion, fecha_accion, hecha_en, hecha_por, fuente
  ) VALUES (
    r.id, r.clave, v_accion, r.proxima_fecha, now(), v_email, 'web'
  );
  UPDATE public.seguimiento_leads
     SET proxima_accion = NULL,
         proxima_fecha = NULL
   WHERE id = p_seguimiento_id;
END;
$f$;

REVOKE ALL ON FUNCTION public.crm_finalizar_tarea(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_finalizar_tarea(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.crm_resetear_proxima_hecha() FROM PUBLIC;

ALTER TABLE public.seguimiento_tareas_hechas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_leer ON public.seguimiento_tareas_hechas;
CREATE POLICY crm_leer ON public.seguimiento_tareas_hechas
  FOR SELECT TO authenticated USING (public.crm_es_usuario());

DROP POLICY IF EXISTS crm_insertar ON public.seguimiento_tareas_hechas;
CREATE POLICY crm_insertar ON public.seguimiento_tareas_hechas
  FOR INSERT TO authenticated WITH CHECK (public.crm_puede_editar());

REVOKE ALL ON public.seguimiento_tareas_hechas FROM anonymous, authenticated;
GRANT SELECT, INSERT ON public.seguimiento_tareas_hechas TO authenticated;

CREATE OR REPLACE VIEW public.v_seguimiento WITH (security_invoker = true) AS
SELECT id,
    clave,
    crm_id,
    empresa,
    contacto,
    email,
    pais,
    perfil,
    area,
    campana,
    etapa_crm,
    grupo,
    grupo_original,
    urgente,
    ultima_accion,
    ultima_fecha,
    proxima_accion,
    proxima_fecha,
    ultimo_comentario,
    nota_snapshot,
    notas_equipo,
    activo,
    fuente,
    fecha_snapshot,
    editado_por,
    editado_web_at,
    created_at,
    updated_at,
    activo AND proxima_fecha IS NOT NULL AND proxima_fecha < (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text)::date AND NOT proxima_hecha AS vencido,
        CASE
            WHEN ultima_fecha IS NULL THEN NULL::integer
            ELSE (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text)::date - ultima_fecha
        END AS dias_sin_movimiento,
        CASE grupo
            WHEN 'Caliente'::text THEN 1
            WHEN 'Nos toca'::text THEN 2
            WHEN 'Esperando'::text THEN 3
            WHEN 'Sin respuesta'::text THEN 4
            WHEN 'Excluido'::text THEN 9
            ELSE 5
        END AS grupo_orden,
    proxima_hecha,
    proxima_hecha_en
   FROM seguimiento_leads s;

GRANT SELECT ON public.v_seguimiento TO authenticated;
