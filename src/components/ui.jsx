import { useEffect, useRef, useState } from 'preact/hooks';
import {
  Activity, ArrowRight, Briefcase, CalendarDays, Camera, Check, ChevronLeft, ChevronRight, CircleAlert, CirclePause,
  CircleUser, Clock, Columns3, Download, ExternalLink, Eye, EyeOff, FileText, Flame, Funnel, Globe, House, List,
  ListChecks, LogOut, Mail, MapPin, Megaphone, MessageCircle, Phone, Plus, RefreshCw, Search, Sparkles, SquareKanban,
  Star, StickyNote, Trash2, Upload, X,
} from 'lucide';

const ICONOS = {
  flecha: ArrowRight, linkedin: Briefcase, instagram: Camera, ok: Check, volver: ChevronLeft,
  adelante: ChevronRight, alerta: CircleAlert, reloj: Clock, externo: ExternalLink, urgente: Flame,
  webs: Globe, web: Globe, inicio: House, seguimiento: ListChecks, salir: LogOut, email: Mail, mapa: MapPin,
  whatsapp: MessageCircle, llamada: Phone, mas: Plus, actualizar: RefreshCw, buscar: Search,
  pipeline: SquareKanban, estrella: Star, nota: StickyNote, borrar: Trash2, cerrar: X,
  perfil: CircleUser, ver: Eye, ocultar: EyeOff, calendario: CalendarDays, lista: List, kanban: Columns3,
  monitoreo: Activity, ficha: FileText, descargar: Download, subir: Upload,
  campanas: Megaphone, 'webs-pausa': Globe, pausa: CirclePause, embudo: Funnel, ia: Sparkles,
};

/** Ícono de lucide renderizado como SVG inline (trazo uniforme). */
export function Icon({ name, size = 18, class: cls = '', fill }) {
  const node = ICONOS[name];
  if (!node) return null;
  return (
    <svg
      class={`icon ${cls}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill || 'none'}
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {node.map(([tag, attrs], i) => {
        const T = tag;
        return <T key={i} {...attrs} />;
      })}
    </svg>
  );
}

/** Marca: tres escalones. */
export function Marca({ size = 28 }) {
  return (
    <svg class="marca" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--ink)" />
      <path d="M7 24h6v-5h6v-5h6V8" fill="none" stroke="var(--mint)" stroke-width="3"
        stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span class="wordmark">
      <Marca />
      <span class="wordmark-text">
        Faro
      </span>
    </span>
  );
}

/**
 * Campo de contraseña con botón para mostrarla u ocultarla.
 * El resto de las props van directo al <input>.
 */
export function CampoClave({ label, inputRef, id, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <label class="campo">
      <span class="campo-label">{label}</span>
      <span class="campo-clave">
        <input
          ref={inputRef}
          id={id}
          type={visible ? 'text' : 'password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellcheck={false}
          {...props}
        />
        <button
          type="button"
          class="btn-ver-clave"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <Icon name={visible ? 'ocultar' : 'ver'} size={18} />
        </button>
      </span>
    </label>
  );
}

/* ---------- Toasts ---------- */
let toastId = 0;
const oyentes = new Set();
let toasts = [];
function emitir() {
  oyentes.forEach((fn) => fn(toasts));
}
/** toast('Guardado') · toast('No se pudo guardar', 'error') */
export function toast(texto, tipo = 'ok') {
  const id = ++toastId;
  toasts = [...toasts.slice(-2), { id, texto, tipo }];
  emitir();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emitir();
  }, tipo === 'error' ? 5200 : 2600);
}

export function Toaster() {
  const [lista, setLista] = useState(toasts);
  const ref = useRef(null);
  useEffect(() => {
    oyentes.add(setLista);
    return () => oyentes.delete(setLista);
  }, []);
  // Popover manual: así queda en la capa superior incluso sobre un <dialog> modal abierto.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
      if (lista.length) el.showPopover();
    } catch {
      /* navegador sin popover: queda como capa fija normal */
    }
  }, [lista]);
  return (
    <div ref={ref} popover="manual" class="toaster" role="status" aria-live="polite">
      {lista.map((t) => (
        <div key={t.id} class={`toast toast-${t.tipo}`}>
          <Icon name={t.tipo === 'error' ? 'alerta' : 'ok'} size={16} />
          <span>{t.texto}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- Panel de detalle (dialog nativo: foco atrapado + Escape) ---------- */
export function Panel({ abierto, onCerrar, titulo, children, pie }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      class="panel"
      aria-label={titulo}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      onClick={(e) => {
        // clic en el fondo (fuera de la hoja) cierra
        if (e.target === ref.current) onCerrar();
      }}
    >
      <div class="panel-hoja">
        {abierto && children}
        {abierto && pie}
      </div>
    </dialog>
  );
}

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div class="cargando" role="status">
      <span class="spinner" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

export function Vacio({ titulo, children }) {
  return (
    <div class="vacio">
      <p class="vacio-titulo">{titulo}</p>
      {children && <p class="vacio-texto">{children}</p>}
    </div>
  );
}

/** Mensaje de error de la base, en criollo. */
export function mensajeError(e, accion = 'guardar') {
  if (!navigator.onLine || e?.code === 'NETWORK' || e instanceof TypeError) {
    return 'Sin conexión. Revisá internet y probá de nuevo.';
  }
  if (e?.code === '42501' || e?.code === 'SIN_FILAS') {
    return `No tenés permiso para ${accion} esto.`;
  }
  if (e?.code === '23505') {
    return 'Ya existe un registro con ese nombre o identificador.';
  }
  if (e?.code === 'SIN_JWT' || e?.code === 'RPC_INVALIDO') {
    return e.message || 'No pudimos abrir tu sesión. Probá de nuevo.';
  }
  return `No se pudo ${accion}. Probá de nuevo.`;
}

export const PAGINA = 10;

/** Carga 10 ítems más en una columna o lista larga. */
export function BotonMas({ vistos, total, onMas, pagina = PAGINA }) {
  if (vistos >= total) return null;
  return (
    <button type="button" class="columna-mas" onClick={onMas}>
      + {Math.min(pagina, total - vistos)} más
    </button>
  );
}

/** Textarea que crece con el contenido (hasta el max-height del CSS, después hace scroll). */
export function TextareaAuto({ value, onInput, minRows = 3, class: cls = '', ...rest }) {
  const ref = useRef(null);
  const ajustar = () => {
    const el = ref.current;
    if (!el || !el.offsetParent) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight + 2}px`;
  };
  useEffect(() => {
    ajustar();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let ancho = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth !== ancho) { ancho = el.offsetWidth; ajustar(); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(ajustar, [value]);
  return <textarea ref={ref} rows={minRows} class={`textarea-auto ${cls}`} value={value} onInput={onInput} {...rest} />;
}
