// Lógica pura de la sección Campañas (sin UI): bloques, filtros, totales y embudo.
import { norm } from './format.js';

export const BLOQUES = [
  { key: 'provaider', label: 'Provaider', orden: 1 },
  { key: 'levelup', label: 'LevelUp', orden: 2 },
  { key: 'cliente', label: 'Clientes', orden: 3 },
];
export const BLOQUE = Object.fromEntries(BLOQUES.map((b) => [b.key, b]));

export const ESTADO_CLIENTE = { activo: 'Activo', pausado: 'Pausado', inactivo: 'Inactivo' };
export const ESTADO_CAMPANA = { activa: 'Activa', pausada: 'Pausada' };

export const FILTROS_VACIOS = {
  bloque: '', // '' = todos los bloques
  cliente: '', // id del cliente
  perfil: '',
  texto: '',
  verPausadas: false,
  verInactivos: false,
};

/** Un cliente se ve si está activo con campañas activas, o si el toggle correspondiente lo habilita. */
export function clienteVisible(c, { verPausadas, verInactivos }) {
  if (c.estado === 'inactivo') return !!verInactivos;
  if (c.solo_pausadas || c.estado === 'pausado') return !!verPausadas;
  return true;
}

/** Las campañas pausadas solo se ven con el toggle de pausadas. */
export function campanaVisible(k, { verPausadas }) {
  return k.estado !== 'pausada' || !!verPausadas;
}

/**
 * Aplica bloque, toggles, cliente, perfil y búsqueda.
 * Devuelve { clientes, campanas } ya filtrados. La búsqueda mira nombre de campaña y cliente.
 */
export function filtrarCampanas(clientes, campanas, f) {
  const t = norm((f.texto || '').trim());
  const porId = Object.fromEntries((clientes || []).map((c) => [c.id, c]));
  const cliOk = (c) => c && (!f.bloque || c.bloque === f.bloque) && clienteVisible(c, f) && (!f.cliente || c.id === f.cliente);

  const camps = (campanas || []).filter((k) => {
    const c = porId[k.cliente_id] || {
      id: k.cliente_id, bloque: k.bloque, estado: k.cliente_estado, solo_pausadas: k.solo_pausadas,
    };
    if (!cliOk(c)) return false;
    if (!campanaVisible(k, f)) return false;
    if (f.perfil && k.perfil !== f.perfil) return false;
    if (t && !norm(`${k.nombre || ''} ${k.cliente || ''}`).includes(t)) return false;
    return true;
  });

  const conCampana = new Set(camps.map((k) => k.cliente_id));
  const filtrandoCampanas = !!(f.perfil || t);
  const clis = (clientes || []).filter((c) => {
    if (!cliOk(c)) return false;
    // Con perfil o búsqueda, solo quedan los clientes que tienen alguna campaña que coincide
    // (o cuyo nombre coincide con la búsqueda).
    if (filtrandoCampanas) {
      if (conCampana.has(c.id)) return true;
      return !f.perfil && t && norm(c.nombre || '').includes(t);
    }
    return true;
  });
  return { clientes: clis, campanas: camps };
}

/** Suma que respeta "sin sincronizar": si todos son null, devuelve null (nunca 0 inventado). */
export function sumaSincronizada(filas, campo) {
  let total = 0;
  let conDato = 0;
  for (const x of filas || []) {
    const v = x?.[campo];
    if (v === null || v === undefined || v === '') continue;
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    total += n;
    conDato++;
  }
  if (conDato === 0) return { valor: null, faltan: (filas || []).length };
  return { valor: total, faltan: (filas || []).length - conDato };
}

const sumar = (filas, campo) => (filas || []).reduce((a, x) => a + (Number(x?.[campo]) || 0), 0);

/** Fecha 'aaaa-mm-dd' más nueva de una lista (o null). */
export function ultimaFecha(filas, campo = 'fecha_snapshot') {
  let max = null;
  for (const x of filas || []) {
    const v = x?.[campo] ? String(x[campo]).slice(0, 10) : null;
    if (v && (!max || v > max)) max = v;
  }
  return max;
}

/** Totales de las tarjetas resumen sobre lo filtrado. Leads y correos: solo campañas activas. */
export function totalesCampanas(clientes, campanas) {
  const activas = (campanas || []).filter((k) => k.estado === 'activa');
  return {
    clientesActivos: (clientes || []).filter((c) => c.estado === 'activo' && Number(c.campanas_activas) > 0).length,
    campanasActivas: activas.length,
    campanasPausadas: (campanas || []).length - activas.length,
    leads: sumar(activas, 'leads_total'),
    correos: sumar(activas, 'correos_enviados'),
    respuestas: sumaSincronizada(activas, 'respuestas'),
    oportunidades: sumaSincronizada(activas, 'oportunidades'),
    reuniones: sumaSincronizada(activas, 'reuniones'),
    snapshot: ultimaFecha([...(campanas || []), ...(clientes || [])]),
  };
}

/** Perfiles distintos (para el filtro), ordenados. */
export function perfilesDe(campanas) {
  return [...new Set((campanas || []).map((k) => k.perfil).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Embudo agregado: por cada campaña se queda con su foto más nueva y suma `cantidad` por etapa.
 * Devuelve [{ etapa, orden, cantidad }] ordenado por `orden`.
 */
export function embudoAgregado(filas, campanaIds) {
  const ids = campanaIds ? new Set(campanaIds) : null;
  const ultima = {};
  for (const r of filas || []) {
    if (ids && !ids.has(r.campana_id)) continue;
    const f = String(r.fecha_snapshot || '').slice(0, 10);
    if (!ultima[r.campana_id] || f > ultima[r.campana_id]) ultima[r.campana_id] = f;
  }
  const etapas = {};
  for (const r of filas || []) {
    if (ids && !ids.has(r.campana_id)) continue;
    if (String(r.fecha_snapshot || '').slice(0, 10) !== ultima[r.campana_id]) continue;
    const k = r.etapa || 'Sin etapa';
    const e = etapas[k] || (etapas[k] = { etapa: k, orden: Number(r.orden) || 999, cantidad: 0 });
    e.cantidad += Number(r.cantidad) || 0;
    e.orden = Math.min(e.orden, Number(r.orden) || 999);
  }
  return Object.values(etapas).sort((a, b) => a.orden - b.orden || a.etapa.localeCompare(b.etapa, 'es'));
}
