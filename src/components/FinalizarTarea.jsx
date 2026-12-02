import { useState } from 'preact/hooks';

/** Botón "Finalizar" + formulario opcional de la próxima acción. */
export function FinalizarTarea({ lead, ctx, onEmpezo, onListo }) {
  const [fase, setFase] = useState('idle'); // idle | ocupado | proxima | guardando
  const [accion, setAccion] = useState('');
  const [fecha, setFecha] = useState('');

  if (!ctx.puedeEditar) return null;
  const hayTarea = !lead.proxima_hecha && !!(lead.proxima_accion || lead.proxima_fecha);
  if (fase === 'idle' && !hayTarea) return null;

  async function onFinalizar(e) {
    e.preventDefault();
    e.stopPropagation();
    setFase('ocupado');
    const ok = await ctx.finalizarTarea(lead.id);
    if (ok) {
      setAccion('');
      setFecha('');
      setFase('proxima');
      onEmpezo?.();
    } else {
      setFase('idle');
    }
  }

  async function guardarProxima(proxima_accion, proxima_fecha) {
    if (!proxima_accion && !proxima_fecha) {
      setFase('idle');
      onListo?.();
      return;
    }
    setFase('guardando');
    const ok = await ctx.editarLead(lead.id, { proxima_accion, proxima_fecha }, 'Próxima acción guardada');
    if (ok) {
      setFase('idle');
      setAccion('');
      setFecha('');
      onListo?.();
    } else {
      setFase('proxima');
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    e.stopPropagation();
    guardarProxima(accion.trim() || null, fecha || null);
  }

  if (fase === 'proxima' || fase === 'guardando') {
    return (
      <form class="form-proxima-tarea" onClick={(e) => e.stopPropagation()} onSubmit={onSubmit}>
        <p class="form-proxima-titulo">¿Cuál es la próxima acción? <span>(opcional)</span></p>
        <div class="form-fila">
          <label class="campo campo-crece">
            <span class="campo-label">Próxima acción</span>
            <input
              type="text"
              value={accion}
              placeholder="Ej.: llamarlo la semana que viene"
              disabled={fase === 'guardando'}
              onInput={(e) => setAccion(e.currentTarget.value)}
            />
          </label>
          <label class="campo campo-fecha">
            <span class="campo-label">Fecha</span>
            <input
              type="date"
              value={fecha}
              disabled={fase === 'guardando'}
              onInput={(e) => setFecha(e.currentTarget.value)}
            />
          </label>
        </div>
        <div class="form-acciones">
          <button
            type="button"
            class="btn btn-fantasma"
            disabled={fase === 'guardando'}
            onClick={() => guardarProxima(null, null)}
          >
            Sin próxima
          </button>
          <button type="submit" class="btn btn-primario" disabled={fase === 'guardando'}>
            {fase === 'guardando' ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <button
      type="button"
      class="btn btn-chico btn-secundario btn-finalizar"
      disabled={fase === 'ocupado'}
      onClick={onFinalizar}
    >
      {fase === 'ocupado' ? 'Finalizando…' : 'Finalizar'}
    </button>
  );
}
