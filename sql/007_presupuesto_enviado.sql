-- Etapa "Presupuesto enviado" en el pipeline web y en el seguimiento.
-- Amplía el CHECK de negocios.etapa y reordena las vistas.
-- No toca filas existentes. En v_seguimiento solo cambia grupo_orden:
-- Presupuesto enviado=3, Esperando 3→4, Sin respuesta 4→5, desconocidos 5→6.

ALTER TABLE negocios DROP CONSTRAINT IF EXISTS negocios_etapa_check;
ALTER TABLE negocios ADD CONSTRAINT negocios_etapa_check CHECK (
  etapa = ANY (ARRAY[
    'candidato'::text,
    'elegido'::text,
    'demo_lista'::text,
    'aprobado'::text,
    'contactado'::text,
    'seguimiento'::text,
    'respondio'::text,
    'presupuesto_enviado'::text,
    'descartado'::text,
    'prospecto'::text,
    'interesado'::text,
    'propuesta'::text,
    'ganado'::text,
    'perdido'::text
  ])
);

CREATE OR REPLACE VIEW v_pipeline
  WITH (security_invoker = true)
AS
 SELECT n.id,
    n.nombre,
    n.slug,
    n.rubro,
    n.nicho,
    n.barrio,
    n.direccion,
    n.etapa,
        CASE n.etapa
            WHEN 'prospecto'::text THEN 'candidato'::text
            WHEN 'interesado'::text THEN 'respondio'::text
            WHEN 'propuesta'::text THEN 'respondio'::text
            WHEN 'perdido'::text THEN 'descartado'::text
            ELSE n.etapa
        END AS columna,
        CASE
            CASE n.etapa
                WHEN 'prospecto'::text THEN 'candidato'::text
                WHEN 'interesado'::text THEN 'respondio'::text
                WHEN 'propuesta'::text THEN 'respondio'::text
                WHEN 'perdido'::text THEN 'descartado'::text
                ELSE n.etapa
            END
            WHEN 'candidato'::text THEN 1
            WHEN 'elegido'::text THEN 2
            WHEN 'demo_lista'::text THEN 3
            WHEN 'aprobado'::text THEN 4
            WHEN 'contactado'::text THEN 5
            WHEN 'seguimiento'::text THEN 6
            WHEN 'respondio'::text THEN 7
            WHEN 'presupuesto_enviado'::text THEN 8
            WHEN 'ganado'::text THEN 9
            WHEN 'descartado'::text THEN 10
            ELSE 99
        END AS columna_orden,
    n.etapa = ANY (ARRAY['prospecto'::text, 'interesado'::text, 'propuesta'::text, 'perdido'::text]) AS etapa_legado,
    n.rating_google,
    n.resenas_google,
    n.score,
    n.telefono,
    n.whatsapp,
    n.instagram,
    n.email_general,
    n.url_google_maps,
    n.web_estado,
    n.web_url,
    n.argumento_venta,
    n.web_feedback,
    n.notas,
    n.proxima_accion,
    n.proxima_fecha,
    n.proxima_fecha IS NOT NULL AND n.proxima_fecha < (now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text)::date AND (n.etapa <> ALL (ARRAY['descartado'::text, 'perdido'::text, 'ganado'::text])) AS vencido,
    "dec".nombre AS decisor_nombre,
    "dec".cargo AS decisor_cargo,
    dm.id AS demo_id,
    dm.estado AS demo_estado,
    dm.url_publicada AS demo_url,
    dm.carpeta_box AS demo_carpeta,
    ia.ultima_interaccion_at,
    ia.ultima_interaccion_canal,
    ia.ultima_interaccion_estado,
    COALESCE(ia.interacciones_total, 0::bigint) AS interacciones_total,
    nt.ultima_nota,
    nt.ultima_nota_at,
    GREATEST(n.updated_at, ia.ultima_interaccion_at, nt.ultima_nota_at) AS ultimo_movimiento_at,
    n.editado_por,
    n.editado_web_at,
    n.created_at,
    n.updated_at
   FROM negocios n
     LEFT JOIN LATERAL ( SELECT d.nombre,
            d.cargo
           FROM decisores d
          WHERE d.negocio_id = n.id
          ORDER BY d.created_at
         LIMIT 1) "dec" ON true
     LEFT JOIN LATERAL ( SELECT x.id,
            x.estado,
            x.url_publicada,
            x.carpeta_box
           FROM demos x
          WHERE x.negocio_id = n.id
          ORDER BY x.created_at DESC
         LIMIT 1) dm ON true
     LEFT JOIN LATERAL ( SELECT max(i.fecha) AS ultima_interaccion_at,
            (array_agg(i.canal ORDER BY i.fecha DESC))[1] AS ultima_interaccion_canal,
            (array_agg(i.estado ORDER BY i.fecha DESC))[1] AS ultima_interaccion_estado,
            count(*) AS interacciones_total
           FROM interacciones i
          WHERE i.negocio_id = n.id) ia ON true
     LEFT JOIN LATERAL ( SELECT c.texto AS ultima_nota,
            c.created_at AS ultima_nota_at
           FROM crm_notas c
          WHERE c.negocio_id = n.id
          ORDER BY c.created_at DESC
         LIMIT 1) nt ON true;

CREATE OR REPLACE VIEW v_seguimiento
  WITH (security_invoker = true)
AS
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
            WHEN 'Presupuesto enviado'::text THEN 3
            WHEN 'Esperando'::text THEN 4
            WHEN 'Sin respuesta'::text THEN 5
            WHEN 'Excluido'::text THEN 9
            ELSE 6
        END AS grupo_orden,
    proxima_hecha,
    proxima_hecha_en
   FROM seguimiento_leads s;
