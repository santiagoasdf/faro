// Columnas del tablero, en orden. `color` alimenta la escalera y los puntos de etapa.
export const COLUMNAS = [
  { key: 'candidato', label: 'Candidato', color: '#8C96A8' },
  { key: 'elegido', label: 'Elegido', color: '#6F80A6' },
  { key: 'demo_lista', label: 'Demo lista', color: '#5672B4' },
  { key: 'aprobado', label: 'Aprobada por Santi', color: '#3B63C4' },
  { key: 'contactado', label: 'Contactado', color: '#2479B5' },
  { key: 'seguimiento', label: 'En seguimiento', color: '#14868F' },
  { key: 'respondio', label: 'Respondió', color: '#11876A' },
  { key: 'ganado', label: 'Ganado', color: '#0B6E4F' },
  { key: 'descartado', label: 'Descartado', color: '#A0A6B0' },
];
export const COLUMNA = Object.fromEntries(COLUMNAS.map((c, i) => [c.key, { ...c, orden: i + 1 }]));
export const ETAPAS_CERRADAS = ['ganado', 'descartado', 'perdido'];

export const GRUPOS = [
  { key: 'Caliente', orden: 1 },
  { key: 'Nos toca', orden: 2 },
  { key: 'Esperando', orden: 3 },
  { key: 'Sin respuesta', orden: 4 },
  { key: 'Excluido', orden: 9 },
];
export const grupoOrden = (g) => GRUPOS.find((x) => x.key === g)?.orden ?? 5;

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
  'kinesio-urquiza': 'https://santiagoasdf.github.io/faro/demos/kinesio-urquiza/',
  'afinador-pianos-morita': 'https://santiagoasdf.github.io/faro/demos/afinador-pianos-morita/',
  'leonardo-gonzalez-reparaciones': 'https://santiagoasdf.github.io/faro/demos/leonardo-gonzalez-reparaciones/',
  'podologa-rosalia-olszak': 'https://santiagoasdf.github.io/faro/demos/podologa-rosalia-olszak/',
  'ahl-service-tecnico': 'https://santiagoasdf.github.io/ahl-service-tecnico/',
  'ramiro-boero': 'https://santiagoasdf.github.io/faro/demos/ramiro-boero/',
  'marqueria-parque-chacabuco-caba': 'https://santiagoasdf.github.io/faro/demos/marqueria-parque-chacabuco-caba/',
};

/** Demos alojadas en Faro que tienen PDF (web 1440 y mobile 390): <slug>/<slug>-desktop.pdf y -mobile.pdf. */
export const DEMOS_CON_PDF = ['kinesio-urquiza', 'afinador-pianos-morita', 'leonardo-gonzalez-reparaciones', 'podologa-rosalia-olszak', 'ramiro-boero'];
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
