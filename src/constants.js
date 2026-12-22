// Columnas del tablero, en orden. `color` alimenta la escalera y los puntos de etapa.
export const COLUMNAS = [
  { key: 'candidato', label: 'Candidato', color: '#8C96A8' },
  { key: 'elegido', label: 'Elegido', color: '#6F80A6' },
  { key: 'demo_lista', label: 'Demo lista', color: '#5672B4' },
  { key: 'aprobado', label: 'Aprobada por Santi', color: '#3B63C4' },
  { key: 'contactado', label: 'Contactado', color: '#2479B5' },
  { key: 'seguimiento', label: 'En seguimiento', color: '#14868F' },
  { key: 'respondio', label: 'Respondió', color: '#11876A' },
  { key: 'presupuesto_enviado', label: 'Presupuesto enviado', color: '#0D7A58' },
  { key: 'ganado', label: 'Ganado', color: '#0B6E4F' },
  { key: 'descartado', label: 'Descartado', color: '#A0A6B0' },
];
/**
 * Páginas web quedó en pausa (pedido de Santi, 18/12/2026): la sección se ve, pero en solo lectura.
 * Los datos en Neon y las demos publicadas siguen intactos.
 */
export const WEBS_EN_PAUSA = true;
export const WEBS_PAUSA_DESDE = '18/12/2026';
export const WEBS_PAUSA_AVISO = `Páginas web está en pausa desde el ${WEBS_PAUSA_DESDE}`;

export const COLUMNA = Object.fromEntries(COLUMNAS.map((c, i) => [c.key, { ...c, orden: i + 1 }]));
export const ETAPAS_CERRADAS = ['ganado', 'descartado', 'perdido'];

export const GRUPOS = [
  { key: 'Caliente', orden: 1, color: '#c2410c' },
  { key: 'Nos toca', orden: 2, color: '#0b6e4f' },
  { key: 'Presupuesto enviado', orden: 3, color: '#14868f' },
  { key: 'Esperando', orden: 4, color: '#3b63c4' },
  { key: 'Sin respuesta', orden: 5, color: '#7a8597' },
  { key: 'Excluido', orden: 9, color: '#b4bac4' },
];
export const grupoOrden = (g) => GRUPOS.find((x) => x.key === g)?.orden ?? 6;

export const CANALES = [
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'llamada', label: 'Llamada' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'email', label: 'Mail' },
  { key: 'linkedin', label: 'LinkedIn' },
];
export const CANAL_LABEL = Object.fromEntries(CANALES.map((c) => [c.key, c.label]));

// Resultados que se ofrecen al registrar un contacto.
export const RESULTADOS = [
  { key: 'enviado', label: 'Le escribimos' },
  { key: 'respondio', label: 'Respondió' },
  { key: 'sin_respuesta', label: 'Sin respuesta' },
];
export const ESTADO_INTERACCION = {
  enviado: 'Le escribimos',
  respondio: 'Respondió',
  sin_respuesta: 'Sin respuesta',
  borrador: 'Borrador',
  aprobado: 'Aprobado',
};

/** URLs de demos publicadas, por slug. Preferimos demos.url_publicada (demo_url en v_pipeline). */
export const DEMO_URLS = {
  'afinador-pianos-morita': 'https://santiagoasdf.github.io/faro/demos/afinador-pianos-morita/',
  'ahl-service-tecnico': 'https://santiagoasdf.github.io/ahl-service-tecnico/',
  'ramiro-boero': 'https://santiagoasdf.github.io/faro/demos/ramiro-boero/',
  'marqueria-parque-chacabuco-caba': 'https://santiagoasdf.github.io/faro/demos/marqueria-parque-chacabuco-caba/',
};

/** Demos alojadas en Faro que tienen PDF (web 1440 y mobile 390): <slug>/<slug>-desktop.pdf y -mobile.pdf. */
export const DEMOS_CON_PDF = ['afinador-pianos-morita', 'ramiro-boero'];
const BASE_DEMOS = 'https://santiagoasdf.github.io/faro/demos';
export function urlsPdf(n) {
  const s = n?.slug;
  if (!s || !DEMOS_CON_PDF.includes(s)) return null;
  return {
    web: `${BASE_DEMOS}/${s}/${s}-desktop.pdf`,
    mobile: `${BASE_DEMOS}/${s}/${s}-mobile.pdf`,
  };
}

export function urlDemo(n) {
  if (!n) return null;
  const directa = String(n.demo_url || '').trim();
  if (directa) return /^https?:\/\//i.test(directa) ? directa : `https://${directa}`;
  return (n.slug && DEMO_URLS[n.slug]) || null;
}

/** Etiqueta corta del origen de un lead de Seguimiento (su área). */
export function origenLead(l) {
  const a = l?.area || '';
  if (/provaider/i.test(a)) return 'Provaider';
  if (/levelup/i.test(a)) return 'LevelUp';
  return a || 'Seguimiento';
}
