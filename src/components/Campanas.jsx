import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { api } from '../api.js';
import {
  BLOQUE, BLOQUES, ESTADO_CAMPANA, ESTADO_CLIENTE, FILTROS_VACIOS, embudoAgregado, filtrarCampanas,
  perfilesDe, totalesCampanas,
} from '../campanas.js';
import { fecha, numero, plural } from '../format.js';
import { Cargando, Icon, Vacio, mensajeError, toast } from './ui.jsx';

const CLAVE_FILTROS = 'crm:filtros-campanas';

function leerFiltros() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_FILTROS) || '{}');
    return {
      ...FILTROS_VACIOS,
      bloque: BLOQUE[g.bloque] ? g.bloque : '',
      verPausadas: !!g.verPausadas,
      verInactivos: !!g.verInactivos,
    };
  } catch {
    return { ...FILTROS_VACIOS };
  }
}

/** Métrica que puede no estar sincronizada: null se muestra como "—" (nunca como 0). */
function Metrica({ v, largo }) {
  if (v === null || v === undefined || v === '') {
    return largo
      ? <span class="sin-sync">Sin sincronizar</span>
      : <span class="sin-sync" title="Sin sincronizar desde Cele.be">—</span>;
  }
  return <span class="num">{numero(v)}</span>;
}

function ChipEstadoCliente({ c }) {
  return (
    <span class="camp-chips">
      <span class={`chip chip-cli-${c.estado}`}>{ESTADO_CLIENTE[c.estado] || c.estado}</span>
      {c.solo_pausadas && <span class="chip chip-camp-pausada">Solo pausadas</span>}
    </span>
  );
}

function Resumen({ t, verPausadas }) {
  const sync = [
    { key: 'respuestas', label: 'Respuestas', v: t.respuestas },
    { key: 'oportunidades', label: 'Oportunidades', v: t.oportunidades },
    { key: 'reuniones', label: 'Reuniones', v: t.reuniones },
  ];
  return (
    <section class="camp-resumen" aria-label="Resumen de lo filtrado">
      <div class="camp-kpi">
        <span class="camp-kpi-label">Clientes activos</span>
        <span class="camp-kpi-num">{numero(t.clientesActivos)}</span>
      </div>
      <div class="camp-kpi">
        <span class="camp-kpi-label">Campañas activas</span>
        <span class="camp-kpi-num">{numero(t.campanasActivas)}</span>
        {verPausadas && t.campanasPausadas > 0 && (
          <span class="camp-kpi-nota">+ {plural(t.campanasPausadas, 'pausada', 'pausadas')}</span>
        )}
      </div>
      <div class="camp-kpi">
        <span class="camp-kpi-label">Leads totales</span>
        <span class="camp-kpi-num">{numero(t.leads)}</span>
      </div>
      <div class="camp-kpi">
        <span class="camp-kpi-label">Correos enviados</span>
        <span class="camp-kpi-num">{numero(t.correos)}</span>
      </div>
      <div class="camp-kpi">
        <span class="camp-kpi-label">Último snapshot</span>
        <span class="camp-kpi-num camp-kpi-fecha">{t.snapshot ? fecha(t.snapshot) : '—'}</span>
      </div>
      <div class="camp-kpi camp-kpi-sync">
        <span class="camp-kpi-label">Embudo de respuestas</span>
        <dl class="camp-sync">
          {sync.map((s) => (
            <div key={s.key}>
              <dt>{s.label}</dt>
              <dd>
                <Metrica v={s.v.valor} largo />
                {s.v.valor !== null && s.v.faltan > 0 && (
                  <span class="camp-kpi-nota"> ({s.v.faltan} sin sincronizar)</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function TablaClientes({ clientes, onElegir, clienteActivo }) {
  if (!clientes.length) return <p class="camp-vacio-chico">Ningún cliente coincide con los filtros.</p>;
  return (
    <div class="tabla-wrap">
      <table class="tabla-camp tabla-camp-clientes">
        <thead>
          <tr>
            <th scope="col">Cliente</th>
            <th scope="col">Estado</th>
            <th scope="col" class="num">Campañas activas</th>
            <th scope="col" class="num">Leads</th>
            <th scope="col" class="num">Correos enviados</th>
            <th scope="col" class="num">Perfiles</th>
          </tr>
        </thead>
        <tbody>
          {clientes.map((c) => (
            <tr key={c.id} class={c.estado !== 'activo' || c.solo_pausadas ? 'es-apagado' : ''}>
              <th scope="row" class="tabla-camp-titulo">
                <button
                  type="button"
                  class="camp-link"
                  aria-pressed={clienteActivo === c.id}
                  title={clienteActivo === c.id ? 'Ver todos los clientes' : `Ver solo las campañas de ${c.nombre}`}
                  onClick={() => onElegir(clienteActivo === c.id ? '' : c.id)}
                >
                  {c.nombre}
                </button>
                {c.notas && <span class="camp-sub">{c.notas}</span>}
              </th>
              <td data-label="Estado"><ChipEstadoCliente c={c} /></td>
              <td data-label="Campañas activas" class="num">
                {numero(c.campanas_activas)}
                {Number(c.campanas_pausadas) > 0 && <span class="camp-sub-num"> · {numero(c.campanas_pausadas)} pausadas</span>}
              </td>
              <td data-label="Leads" class="num">{numero(c.leads_total)}</td>
              <td data-label="Correos enviados" class="num">{numero(c.correos_enviados)}</td>
              <td data-label="Perfiles" class="num">{numero(c.perfiles)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaCampanas({ campanas }) {
  if (!campanas.length) return <p class="camp-vacio-chico">Ninguna campaña coincide con los filtros.</p>;
  return (
    <div class="tabla-wrap">
      <table class="tabla-camp tabla-camp-campanas">
        <thead>
          <tr>
            <th scope="col">Campaña</th>
            <th scope="col">Cliente</th>
            <th scope="col">Perfil</th>
            <th scope="col">Estado</th>
            <th scope="col" class="num">Leads</th>
            <th scope="col" class="num">Correos</th>
            <th scope="col" class="num">Respuestas</th>
            <th scope="col" class="num">Oport.</th>
            <th scope="col" class="num">Reuniones</th>
          </tr>
        </thead>
        <tbody>
          {campanas.map((k) => (
            <tr key={k.id} class={k.estado === 'pausada' ? 'es-apagado' : ''}>
              <th scope="row" class="tabla-camp-titulo">
                <span class="camp-nombre">{k.nombre || 'Sin nombre'}</span>
                {k.notas_ia && String(k.notas_ia).trim() && (
                  <details class="camp-nota-ia">
                    <summary><Icon name="ia" size={13} /> Nota IA</summary>
                    <p>{k.notas_ia}</p>
                  </details>
                )}
              </th>
              <td data-label="Cliente">{k.cliente}</td>
              <td data-label="Perfil">{k.perfil || '—'}</td>
              <td data-label="Estado">
                <span class={`chip chip-camp-${k.estado}`}>{ESTADO_CAMPANA[k.estado] || k.estado}</span>
              </td>
              <td data-label="Leads" class="num">{numero(k.leads_total)}</td>
              <td data-label="Correos" class="num">{numero(k.correos_enviados)}</td>
              <td data-label="Respuestas" class="num"><Metrica v={k.respuestas} /></td>
              <td data-label="Oportunidades" class="num"><Metrica v={k.oportunidades} /></td>
              <td data-label="Reuniones" class="num"><Metrica v={k.reuniones} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Embudo({ filas, error, campanaIds, onReintentar }) {
  const etapas = useMemo(() => embudoAgregado(filas, campanaIds), [filas, campanaIds]);
  const max = Math.max(1, ...etapas.map((e) => e.cantidad));
  return (
    <section class="bloque camp-embudo" aria-labelledby="t-embudo">
      <div class="bloque-cabeza">
        <h2 id="t-embudo"><Icon name="embudo" size={17} /> Embudo por etapas</h2>
        <p class="bloque-nota">Etapas de Cele.be, sobre las campañas filtradas</p>
      </div>
      {error ? (
        <div class="error-inline">
          <p>{mensajeError(error, 'leer el embudo')}</p>
          <button type="button" class="btn btn-fantasma btn-chico" onClick={onReintentar}>Reintentar</button>
        </div>
      ) : !filas?.length ? (
        <div class="camp-embudo-vacio">
          <span class="camp-embudo-icono" aria-hidden="true"><Icon name="embudo" size={22} /></span>
          <p class="vacio-titulo">Embudo todavía sin sincronizar desde Cele.be</p>
          <p class="vacio-texto">
            Cuando llegue el primer corte con etapas (respuestas, oportunidades, reuniones), aparece acá por campaña y etapa.
          </p>
        </div>
      ) : etapas.length === 0 ? (
        <Vacio titulo="Ninguna de las campañas filtradas tiene embudo sincronizado." />
      ) : (
        <ol class="embudo">
          {etapas.map((e, i) => {
            const prev = i > 0 ? etapas[i - 1].cantidad : null;
            const pct = prev ? Math.round((e.cantidad / prev) * 100) : null;
            return (
              <li key={e.etapa} class="embudo-etapa">
                <span class="embudo-label">{e.etapa}</span>
                <span class="embudo-barra" aria-hidden="true">
                  <span style={{ width: `${Math.max(2, (e.cantidad / max) * 100)}%` }} />
                </span>
                <span class="embudo-num">
                  {numero(e.cantidad)}
                  {pct !== null && <span class="embudo-pct">{pct}%</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function Campanas({ recarga = 0 }) {
  const [datos, setDatos] = useState(null); // { clientes, campanas, embudo, embudoError }
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [f, setFState] = useState(leerFiltros);

  const setF = useCallback((patch) => {
    setFState((prev) => {
      const nuevo = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      const { bloque, verPausadas, verInactivos } = nuevo;
      try { localStorage.setItem(CLAVE_FILTROS, JSON.stringify({ bloque, verPausadas, verInactivos })); } catch { /* sin storage */ }
      return nuevo;
    });
  }, []);

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    setCargando(true);
    if (!silencioso) setError(null);
    try {
      const r = await api.cargarCampanas();
      setDatos(r);
      setError(null);
    } catch (e) {
      if (e?.name === 'SesionVencida') return;
      // Si ya había datos en pantalla, no los pisamos con un error: avisamos y seguimos.
      if (silencioso) toast('No pudimos actualizar las campañas. Se mantienen las que ya estaban.', 'error');
      else setError(e);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (recarga > 0) cargar({ silencioso: true }); }, [recarga, cargar]);

  const clientes = datos?.clientes || [];
  const campanas = datos?.campanas || [];

  // Opciones de filtros según bloque y toggles (sin aplicar cliente/perfil/búsqueda, para no quedar sin salida).
  const base = useMemo(
    () => filtrarCampanas(clientes, campanas, { ...f, cliente: '', perfil: '', texto: '' }),
    [clientes, campanas, f.bloque, f.verPausadas, f.verInactivos],
  );
  const opcionesClientes = base.clientes;
  const opcionesPerfiles = useMemo(() => perfilesDe(base.campanas), [base]);

  const vis = useMemo(() => filtrarCampanas(clientes, campanas, f), [clientes, campanas, f]);
  const totales = useMemo(() => totalesCampanas(vis.clientes, vis.campanas), [vis]);
  const idsVisibles = useMemo(() => vis.campanas.map((k) => k.id), [vis]);

  // Cuántas campañas visibles hay por bloque (para las pestañas), con los mismos toggles.
  const porBloque = useMemo(() => {
    const todos = filtrarCampanas(clientes, campanas, { ...f, bloque: '', cliente: '' });
    const m = Object.fromEntries(BLOQUES.map((b) => [b.key, 0]));
    for (const k of todos.campanas) if (m[k.bloque] !== undefined) m[k.bloque]++;
    return { ...m, total: todos.campanas.length };
  }, [clientes, campanas, f]);

  const hayFiltros = !!(f.bloque || f.cliente || f.perfil || f.texto || f.verPausadas || f.verInactivos);
  const limpiar = () => setF({ ...FILTROS_VACIOS });
  const bloquesAMostrar = f.bloque ? BLOQUES.filter((b) => b.key === f.bloque) : BLOQUES;

  // Si el cliente elegido ya no está entre las opciones (cambió bloque o toggles), se suelta.
  useEffect(() => {
    if (f.cliente && datos && !opcionesClientes.some((c) => c.id === f.cliente)) setF({ cliente: '' });
  }, [f.cliente, opcionesClientes, datos, setF]);
  useEffect(() => {
    if (f.perfil && datos && !opcionesPerfiles.includes(f.perfil)) setF({ perfil: '' });
  }, [f.perfil, opcionesPerfiles, datos, setF]);

  return (
    <div class="campanas">
      <div class="barra barra-camp">
        <div class="barra-titulos">
          <h1 class="barra-titulo">Campañas</h1>
          <p class="barra-nota">
            Prospección en LinkedIn y mail, por cliente y perfil. Solo lectura, en vivo desde Neon
            {totales.snapshot ? ` · foto de Cele.be al ${fecha(totales.snapshot)}` : ''}.
          </p>
        </div>
      </div>

      {error && !datos ? (
        <div class="error-carga camp-error" role="alert">
          <p>
            {error?.code === 'CAMPANAS_VACIO'
              ? 'No pudimos leer las campañas: la base devolvió la lista vacía (puede ser la sesión). Probá de nuevo.'
              : mensajeError(error, 'cargar las campañas')}
          </p>
          <button type="button" class="btn btn-primario" onClick={() => cargar()} disabled={cargando}>
            {cargando ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      ) : !datos ? (
        <Cargando texto="Trayendo las campañas…" />
      ) : (
        <>
          <div class="tabs-etapas camp-tabs" role="group" aria-label="Bloque">
            <button type="button" class="tab-etapa" aria-pressed={!f.bloque} onClick={() => setF({ bloque: '', cliente: '' })}>
              Todos <span class="tab-n">{porBloque.total}</span>
            </button>
            {BLOQUES.map((b) => (
              <button
                key={b.key}
                type="button"
                class="tab-etapa"
                aria-pressed={f.bloque === b.key}
                onClick={() => setF({ bloque: b.key, cliente: '' })}
              >
                {b.label} <span class="tab-n">{porBloque[b.key]}</span>
              </button>
            ))}
          </div>

          <div class="camp-filtros">
            <label class="buscador camp-buscador">
              <Icon name="buscar" size={16} />
              <span class="sr-only">Buscar campaña o cliente</span>
              <input
                type="search"
                placeholder="Buscar campaña o cliente"
                value={f.texto}
                onInput={(e) => setF({ texto: e.currentTarget.value })}
              />
            </label>
            <label class="filtro">
              <span class="sr-only">Cliente</span>
              <select value={f.cliente} onChange={(e) => setF({ cliente: e.currentTarget.value })}>
                <option value="">Todos los clientes</option>
                {opcionesClientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
            <label class="filtro">
              <span class="sr-only">Perfil</span>
              <select value={f.perfil} onChange={(e) => setF({ perfil: e.currentTarget.value })}>
                <option value="">Todos los perfiles</option>
                {opcionesPerfiles.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <div class="camp-toggles">
              <label class="check">
                <input type="checkbox" checked={f.verPausadas} onChange={(e) => setF({ verPausadas: e.currentTarget.checked })} />
                <span>Mostrar clientes con solo campañas pausadas</span>
              </label>
              <label class="check">
                <input type="checkbox" checked={f.verInactivos} onChange={(e) => setF({ verInactivos: e.currentTarget.checked })} />
                <span>Mostrar inactivos</span>
              </label>
            </div>
            <div class="camp-filtros-pie">
              <p class="barra-cuenta">
                {plural(vis.clientes.length, 'cliente', 'clientes')} · {plural(vis.campanas.length, 'campaña', 'campañas')}
              </p>
              {hayFiltros && (
                <button type="button" class="btn btn-fantasma btn-chico" onClick={limpiar}>
                  <Icon name="cerrar" size={15} /> Limpiar filtros
                </button>
              )}
            </div>
          </div>

          <Resumen t={totales} verPausadas={f.verPausadas} />

          {bloquesAMostrar.map((b) => {
            const clis = vis.clientes.filter((c) => c.bloque === b.key);
            const camps = vis.campanas.filter((k) => k.bloque === b.key);
            if (!f.bloque && !clis.length && !camps.length) return null;
            const tb = totalesCampanas(clis, camps);
            return (
              <section key={b.key} class={`bloque camp-bloque camp-bloque-${b.key}`} aria-labelledby={`t-camp-${b.key}`}>
                <div class="bloque-cabeza">
                  <h2 id={`t-camp-${b.key}`}>{b.label}</h2>
                  <p class="bloque-nota">
                    {plural(tb.clientesActivos, 'cliente activo', 'clientes activos')} · {plural(tb.campanasActivas, 'campaña activa', 'campañas activas')}
                    {' · '}{numero(tb.leads)} leads · {numero(tb.correos)} correos
                  </p>
                </div>
                <h3 class="camp-sub-titulo">Por cliente</h3>
                <TablaClientes clientes={clis} clienteActivo={f.cliente} onElegir={(id) => setF({ cliente: id })} />
                <h3 class="camp-sub-titulo">Por campaña y perfil</h3>
                <TablaCampanas campanas={camps} />
              </section>
            );
          })}
          {vis.clientes.length === 0 && vis.campanas.length === 0 && (
            <Vacio titulo="Nada coincide con los filtros.">
              {hayFiltros ? 'Probá limpiar los filtros o prender los toggles de pausadas e inactivos.' : ''}
            </Vacio>
          )}
          <p class="camp-leyenda">
            “—” o “Sin sincronizar”: Cele.be todavía no mandó ese dato (no es cero). Leads y correos suman solo campañas activas.
          </p>

          <Embudo
            filas={datos.embudo}
            error={datos.embudoError}
            campanaIds={idsVisibles}
            onReintentar={() => cargar({ silencioso: true })}
          />
        </>
      )}
    </div>
  );
}
