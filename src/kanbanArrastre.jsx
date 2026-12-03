import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

const LONG_PRESS_MS = 400;
const TOLERANCIA_TOUCH = 12;
const TOLERANCIA_MOUSE = 5;
const BORDE = 64;

function esControl(nodo) {
  return !!nodo?.closest?.(
    'a, select, option, input, textarea, label.select-etapa, label.select-grupo, .btn, .btn-icono, .btn-finalizar, .enlace-demo',
  );
}

function armar(s, setArrastrando, setFantasma, setSobre) {
  if (!s || s.armado) return;
  if (s.timer) {
    clearTimeout(s.timer);
    s.timer = null;
  }
  s.armado = true;
  document.body.classList.add('kanban-arrastrando');
  setArrastrando({ id: s.id, label: s.label });
  setFantasma({ x: s.x ?? s.sx, y: s.y ?? s.sy, label: s.label });
  s.sobre = s.origen;
  setSobre(s.origen);
  try { s.el.setPointerCapture(s.pointerId); } catch { /* */ }
  try { navigator.vibrate?.(12); } catch { /* */ }
  if (!s.scrollTimer) {
    s.scrollTimer = setInterval(() => {
      if (!s.armado || !s.tablero || !s.scrollDir) return;
      s.tablero.scrollLeft += s.scrollDir * 36;
    }, 16);
  }
}

/** Arrastre por puntero: en el mouse, al mover un poco; en el teléfono, con una pulsación larga. */
export function usarArrastreKanban({ habilitado = true, onSoltar }) {
  const [arrastrando, setArrastrando] = useState(null);
  const [sobre, setSobre] = useState(null);
  const [fantasma, setFantasma] = useState(null);
  const st = useRef({});
  const bloquearClick = useRef(false);
  const onSoltarRef = useRef(onSoltar);
  onSoltarRef.current = onSoltar;

  const limpiar = useCallback((soltar) => {
    const s = st.current;
    if (s.timer) clearTimeout(s.timer);
    if (s.scrollTimer) clearInterval(s.scrollTimer);
    if (s.el && s.pointerId != null) {
      try { s.el.releasePointerCapture(s.pointerId); } catch { /* */ }
    }
    const id = s.id;
    const dest = s.sobre;
    const origen = s.origen;
    const armado = s.armado;
    st.current = {};
    setArrastrando(null);
    setSobre(null);
    setFantasma(null);
    document.body.classList.remove('kanban-arrastrando');
    if (soltar && armado && id && dest && dest !== origen) {
      bloquearClick.current = true;
      queueMicrotask(() => { bloquearClick.current = false; });
      onSoltarRef.current?.(id, dest);
    }
  }, []);

  useEffect(() => {
    const mover = (e) => {
      const s = st.current;
      if (!s.id || s.pointerId !== e.pointerId) return;
      const dx = e.clientX - s.sx;
      const dy = e.clientY - s.sy;
      if (!s.armado) {
        if (s.touch && Math.hypot(dx, dy) > TOLERANCIA_TOUCH) {
          if (s.timer) clearTimeout(s.timer);
          st.current = {};
          return;
        }
        if (!s.touch && Math.hypot(dx, dy) > TOLERANCIA_MOUSE) {
          armar(s, setArrastrando, setFantasma, setSobre);
        } else {
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      s.x = e.clientX;
      s.y = e.clientY;
      setFantasma({ x: e.clientX, y: e.clientY, label: s.label });
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const col = el?.closest?.('[data-columna]');
      const key = col?.getAttribute('data-columna') || null;
      if (key !== s.sobre) {
        s.sobre = key;
        setSobre(key);
      }
      const tablero = s.tablero;
      if (tablero) {
        const r = tablero.getBoundingClientRect();
        if (e.clientX < r.left + BORDE) s.scrollDir = -1;
        else if (e.clientX > r.right - BORDE) s.scrollDir = 1;
        else s.scrollDir = 0;
        if (s.scrollDir) tablero.scrollLeft += s.scrollDir * 48;
      }
    };
    const arriba = (e) => {
      const s = st.current;
      if (!s.id || (e.pointerId != null && s.pointerId !== e.pointerId)) return;
      limpiar(true);
    };
    window.addEventListener('pointermove', mover, { passive: false });
    window.addEventListener('pointerup', arriba);
    window.addEventListener('pointercancel', arriba);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', arriba);
      window.removeEventListener('pointercancel', arriba);
    };
  }, [limpiar]);

  const propsTarjeta = useCallback((item) => {
    if (!habilitado) return {};
    return {
      onPointerDown: (e) => {
        if (e.button != null && e.button !== 0) return;
        if (esControl(e.target)) return;
        if (st.current.id) limpiar(false);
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
          touch,
          tablero: e.currentTarget.closest('[data-tablero]'),
        };
        st.current = s;
        if (touch) {
          s.timer = setTimeout(() => {
            if (st.current === s && !s.armado) armar(s, setArrastrando, setFantasma, setSobre);
          }, LONG_PRESS_MS);
        }
      },
      onClickCapture: (e) => {
        if (bloquearClick.current || st.current.armado) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
    };
  }, [habilitado, limpiar]);

  return { arrastrando, sobre, fantasma, propsTarjeta };
}

export function FantasmaKanban({ fantasma }) {
  if (!fantasma) return null;
  return (
    <div
      class="kanban-fantasma"
      style={{ left: `${fantasma.x}px`, top: `${fantasma.y}px` }}
    >
      {fantasma.label}
    </div>
  );
}
