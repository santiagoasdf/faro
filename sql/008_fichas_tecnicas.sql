-- Fichas técnicas por lead (Seguimiento) o por negocio (Páginas web). SOLO ADITIVO.
-- Neon Object Storage no está disponible en aws-sa-east-1 y un sitio estático no puede guardar
-- credenciales S3, así que los archivos (PDF o imagen, hasta 5 MB) se guardan como bytea en Postgres.
-- Privado: solo lo leen usuarios de crm_usuarios (crm_es_usuario); suben y borran los editores
-- (crm_puede_editar). Sin UPDATE: para corregir una ficha se borra y se sube de nuevo.
-- La lista de la web lee v_fichas (sin la columna contenido); abrir/descargar pide contenido por id.
-- Idempotente: se puede correr más de una vez. No toca filas existentes.

CREATE TABLE IF NOT EXISTS public.seguimiento_fichas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seguimiento_id uuid REFERENCES public.seguimiento_leads(id) ON DELETE CASCADE,
  negocio_id uuid REFERENCES public.negocios(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  nombre_archivo text,
  mime text NOT NULL,
  tamano_bytes integer NOT NULL,
  contenido bytea NOT NULL,
  subido_por text NOT NULL DEFAULT public.crm_email(),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Igual que crm_notas: la ficha cuelga de un lead o de un negocio, nunca de los dos.
  CONSTRAINT seguimiento_fichas_un_duenio CHECK (num_nonnulls(seguimiento_id, negocio_id) = 1),
  CONSTRAINT seguimiento_fichas_nombre_check CHECK (btrim(nombre) <> ''),
  CONSTRAINT seguimiento_fichas_mime_check CHECK (
    mime = ANY (ARRAY['application/pdf'::text, 'image/png'::text, 'image/jpeg'::text, 'image/webp'::text])
  ),
  CONSTRAINT seguimiento_fichas_tamano_check CHECK (tamano_bytes > 0 AND tamano_bytes <= 5242880),
  CONSTRAINT seguimiento_fichas_tamano_real CHECK (octet_length(contenido) = tamano_bytes)
);

CREATE INDEX IF NOT EXISTS seguimiento_fichas_lead_idx
  ON public.seguimiento_fichas (seguimiento_id, created_at DESC) WHERE seguimiento_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS seguimiento_fichas_negocio_idx
  ON public.seguimiento_fichas (negocio_id, created_at DESC) WHERE negocio_id IS NOT NULL;

ALTER TABLE public.seguimiento_fichas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS crm_leer ON public.seguimiento_fichas;
CREATE POLICY crm_leer ON public.seguimiento_fichas
  FOR SELECT TO authenticated USING (public.crm_es_usuario());

DROP POLICY IF EXISTS crm_insertar ON public.seguimiento_fichas;
CREATE POLICY crm_insertar ON public.seguimiento_fichas
  FOR INSERT TO authenticated WITH CHECK (public.crm_puede_editar());

DROP POLICY IF EXISTS crm_borrar ON public.seguimiento_fichas;
CREATE POLICY crm_borrar ON public.seguimiento_fichas
  FOR DELETE TO authenticated USING (public.crm_puede_editar());

-- Grants: nada para anonymous/PUBLIC. authenticated lee, inserta (sin poder fijar subido_por,
-- que siempre sale de crm_email()) y borra. Sin UPDATE.
REVOKE ALL ON public.seguimiento_fichas FROM PUBLIC, anonymous, authenticated;
GRANT SELECT, DELETE ON public.seguimiento_fichas TO authenticated;
GRANT INSERT (seguimiento_id, negocio_id, nombre, nombre_archivo, mime, tamano_bytes, contenido)
  ON public.seguimiento_fichas TO authenticated;

-- Lista liviana: todo menos los bytes.
CREATE OR REPLACE VIEW public.v_fichas WITH (security_invoker = true) AS
SELECT id,
    seguimiento_id,
    negocio_id,
    nombre,
    nombre_archivo,
    mime,
    tamano_bytes,
    subido_por,
    created_at
   FROM public.seguimiento_fichas f;

REVOKE ALL ON public.v_fichas FROM PUBLIC, anonymous, authenticated;
GRANT SELECT ON public.v_fichas TO authenticated;
