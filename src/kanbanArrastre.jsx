import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

const LONG_PRESS_MS = 400;
const TOLERANCIA_TOUCH = 12;
const TOLERANCIA_MOUSE = 5;
/** Con el dedo, cuánto hay que mover después de la pulsación larga para poder cambiar de columna. */
const UMBRAL_DESTINO_TOUCH = 24;
const BORDE = 64;
const VELOCIDAD_MAX = 1500; // px por segundo del autoscroll, pegado al borde
const BLOQUEO_CLICK_MS = 300;

function esControl(nodo) {
  return !!nodo?.closest?.(
    'a, select, option, input, textarea, label.select-etapa, label.select-grupo, .btn, .btn-icono, .btn-finalizar, .enlace-demo',
  );
}

const columnasDe = (tablero) => [...tablero.querySelectorAll('[data-columna]')];

/** Columna que está de verdad bajo el punto, según el DOM de este instante. null = fuera del tablero. */
function columnaEn(tablero, x, y) {
  if (!tablero) return null;
  const r = tablero.getBoundingClientRect();
  // Si el puntero se pasa por el costado, cuenta como el borde del tablero.
  const xx = Math.min(Math.max(x, Math.max(r.left, 0) + 1), Math.min(r.right, window.innerWidth) - 1);
  const el = document.elementFromPoint(xx, y);
  if (!el || !tablero.contains(el)) return null;
  const col = el.closest('.columna');
  if (col) return col.getAttribute('data-columna');
  // Separación entre columnas o margen del tablero: la columna más cercana.
  let mejor = null;
  let distancia = Infinity;
  for (const c of columnasDe(tablero)) {
    const b = c.getBoundingClientRect();
    const d = Math.max(b.left - xx, xx - b.right, 0);
    if (d < distancia) {
      distancia = d;
      mejor = c;
    }
  }
  return mejor?.getAttribute('data-columna') ?? null;
}

/** -1…1: hacia dónde y con qué fuerza desplazar el tablero. */
function empuje(tablero, x) {
  const r = tablero.getBoundingClientRect();
  const izq = Math.max(r.left, 0);
  const der = Math.min(r.right, window.innerWidth);
  const borde = Math.min(BORDE, (der - izq) * 0.16);
  if (x < izq + borde) return -Math.min(1, (izq + borde - x) / borde);
  if (x > der - borde) return Math.min(1, (x - (der - borde)) / borde);
  return 0;
}

/** Arrastre por puntero: en el mouse, al mover un poco; en el teléfono, con una pulsación larga. */
export function usarArrastreKanban({ habilitado = true, onSoltar }) {
  const [arrastrando, setArrastrando] = useState(null);
  const [sobre, setSobre] = useState(null);
  const [fantasma, setFantasma] = useState(null);
  const st = useRef({});
  const nodoFantasma = useRef(null);
  const bloquearClick = useRef(0);
  const onSoltarRef = useRef(onSoltar);
  onSoltarRef.current = onSoltar;

  /** Recalcula el destino con la posición actual del puntero y del scroll. */
  const apuntar = useCallback((s) => {
    const key = s.touch && !s.movido ? s.origen : columnaEn(s.tablero, s.x, s.y);
    if (key !== s.sobre) {
      s.sobre = key;
      setSobre(key);
    }
    return key;
  }, []);

  const armar = useCallback((s) => {
    if (!s || s.armado) return;
    clearTimeout(s.timer);
    s.armado = true;
    s.sobre = s.origen;
    document.body.classList.add('kanban-arrastrando');
    setArrastrando({ id: s.id, label: s.label });
    setFantasma({ x: s.x, y: s.y, label: s.label, nodo: nodoFantasma });
    setSobre(s.origen);
    try { s.el.setPointerCapture(s.pointerId); } catch { /* */ }
    try { navigator.vibrate?.(12); } catch { /* */ }
    // Un solo lugar mueve el tablero, y en cada cuadro vuelve a mirar qué columna quedó bajo
    // el puntero: con el puntero quieto en el borde no hay pointermove, pero el tablero se mueve.
    let antes = performance.now();
    const cuadro = (ahora) => {
      if (st.current !== s) return;
      const dt = Math.min(ahora - antes, 50) / 1000;
      antes = ahora;
      if (s.tablero && (!s.touch || s.movido)) {
        const f = empuje(s.tablero, s.x);
        if (f) s.tablero.scrollLeft += Math.sign(f) * Math.max(1, Math.abs(f) * VELOCIDAD_MAX * dt);
      }
      apuntar(s);
      s.raf = requestAnimationFrame(cuadro);
    };
    s.raf = requestAnimationFrame(cuadro);
  }, [apuntar]);

  const limpiar = useCallback((soltar) => {
    const s = st.current;
    if (!s.id) return;
    clearTimeout(s.timer);
    cancelAnimationFrame(s.raf);
    // El destino es lo que hay bajo el puntero al soltar, no el último estado guardado.
    const dest = soltar && s.armado ? apuntar(s) : null;
    st.current = {};
    if (!s.armado) return;
    try { s.el.releasePointerCapture(s.pointerId); } catch { /* */ }
    document.body.classList.remove('kanban-arrastrando');
    setArrastrando(null);
    setSobre(null);
    setFantasma(null);
    // El click llega después del pointerup: que no abra la ficha.
    bloquearClick.current = performance.now() + BLOQUEO_CLICK_MS;
    if (dest && dest !== s.origen) onSoltarRef.current?.(s.id, dest);
  }, [apuntar]);

  // En el teléfono, al armar pasamos de una columna a todo el tablero:
  // la columna de origen tiene que quedar bajo el dedo.
  useLayoutEffect(() => {
    const s = st.current;
    if (!arrastrando || !s.armado || !s.tablero) return;
    const col = columnasDe(s.tablero).find((c) => c.getAttribute('data-columna') === s.origen);
    if (!col) return;
    const r = col.getBoundingClientRect();
    if (s.x < r.left || s.x > r.right) s.tablero.scrollLeft += r.left + r.width / 2 - s.x;
  }, [arrastrando]);

  useEffect(() => {
    const mover = (e) => {
      const s = st.current;
      if (!s.id || s.pointerId !== e.pointerId) return;
      // Se soltó el botón fuera de la ventana y nunca llegó el pointerup.
      if (!s.touch && e.buttons === 0) {
        limpiar(false);
        return;
      }
      const lejos = Math.hypot(e.clientX - s.sx, e.clientY - s.sy);
      if (!s.armado) {
        if (s.touch) {
          // Se movió antes de los 0,4 s: es scroll, no arrastre.
          if (lejos > TOLERANCIA_TOUCH) limpiar(false);
          return;
        }
        if (lejos <= TOLERANCIA_MOUSE) return;
      }
      s.x = e.clientX;
      s.y = e.clientY;
      if (lejos > UMBRAL_DESTINO_TOUCH) s.movido = true;
      armar(s);
      if (e.cancelable) e.preventDefault();
      // Directo al DOM: pasar por el estado re-renderiza el tablero entero en cada movimiento.
      const f = nodoFantasma.current;
      if (f) {
        f.style.left = `${s.x}px`;
        f.style.top = `${s.y}px`;
      }
      apuntar(s);
    };
    const arriba = (e) => {
      const s = st.current;
      if (!s.id || s.pointerId !== e.pointerId) return;
      if (s.armado) {
        s.x = e.clientX;
        s.y = e.clientY;
      }
      limpiar(true);
    };
    // Un gesto cancelado por el sistema no es una decisión de la persona: no mueve nada.
    const cancelar = (e) => {
      const s = st.current;
      if (s.id && s.pointerId === e.pointerId) limpiar(false);
    };
    const abandonar = () => limpiar(false);
    const tecla = (e) => {
      if (e.key !== 'Escape' || !st.current.armado) return;
      e.preventDefault();
      limpiar(false);
    };
    // Sin esto el navegador toma el gesto como scroll y manda pointercancel.
    const touchMover = (e) => {
      if (st.current.armado && e.cancelable) e.preventDefault();
    };
    // El arrastre nativo (p. ej. con texto seleccionado) manda pointercancel y cortaría el nuestro.
    const nativo = (e) => {
      if (st.current.id) e.preventDefault();
    };
    const menu = (e) => {
      if (st.current.touch) e.preventDefault();
    };
    const click = (e) => {
      if (performance.now() >= bloquearClick.current) return;
      bloquearClick.current = 0;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('pointermove', mover, { passive: false });
    window.addEventListener('pointerup', arriba);
    window.addEventListener('pointercancel', cancelar);
    window.addEventListener('touchmove', touchMover, { passive: false });
    window.addEventListener('dragstart', nativo);
    window.addEventListener('contextmenu', menu);
    window.addEventListener('click', click, true);
    window.addEventListener('keydown', tecla);
    window.addEventListener('blur', abandonar);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', arriba);
      window.removeEventListener('pointercancel', cancelar);
      window.removeEventListener('touchmove', touchMover);
      window.removeEventListener('dragstart', nativo);
      window.removeEventListener('contextmenu', menu);
      window.removeEventListener('click', click, true);
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('blur', abandonar);
      limpiar(false);
    };
  }, [limpiar, armar, apuntar]);

  const propsTarjeta = useCallback((item) => {
    if (!habilitado) return {};
    return {
      onPointerDown: (e) => {
        // Segundo dedo durante un arrastre: se cancela.
        if (st.current.id) {
          const eraArrastre = st.current.armado;
          limpiar(false);
          if (eraArrastre) return;
        }
        if (e.button != null && e.button !== 0) return;
        if (esControl(e.target)) return;
        const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
        const s = {
          id: item.id,
          label: item.label,
          origen: item.origen,
          el: e.currentTarget,
          pointerId: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          x: e.clientX,
          y: e.clientY,
          armado: false,
          movido: false,
          touch,
          tablero: e.currentTarget.closest('[data-tablero]'),
        };
        st.current = s;
        if (touch) {
          s.timer = setTimeout(() => {
            if (st.current === s) armar(s);
          }, LONG_PRESS_MS);
        }
      },
    };
  }, [habilitado, limpiar, armar]);

  return { arrastrando, sobre, fantasma, propsTarjeta };
}

export function FantasmaKanban({ fantasma }) {
  if (!fantasma) return null;
  return (
    <div
      ref={fantasma.nodo}
      class="kanban-fantasma"
      aria-hidden="true"
      style={{ left: `${fantasma.x}px`, top: `${fantasma.y}px` }}
    >
      {fantasma.label}
    </div>
  );
}
