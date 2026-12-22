import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../api.js';
import { fechaHora } from '../format.js';
import {
  FICHA_ACCEPT, firmaValida, formatoTamano, mimeDe, nombreSugerido, validarArchivo,
} from '../fichas.js';
import { Cargando, Icon, mensajeError, toast } from './ui.jsx';

const EXT = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

function nombreDescarga(f) {
  if (f.nombre_archivo) return f.nombre_archivo;
  const base = String(f.nombre || 'ficha').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'ficha';
  return `${base}.${EXT[f.mime] || 'pdf'}`;
}

function errorDeSubida(e) {
  if (e?.code === 'FICHAS_NO_HABILITADO') return e.message;
  if (e?.status === 413) return 'El archivo es demasiado grande para subirlo. Probá con uno más liviano.';
  if (e?.code === '23514') return 'La base no aceptó el archivo: revisá que sea PDF o imagen y que pese menos de 5 MB.';
  return mensajeError(e, 'subir la ficha');
}

/** Formulario para subir una ficha: archivo + nombre visible. */
function FormFicha({ onSubir, onCancelar }) {
  const [archivo, setArchivo] = useState(null);
  const [nombre, setNombre] = useState('');
  const [problema, setProblema] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const inputRef = useRef(null);

  function elegir(e) {
    const f = e.currentTarget.files?.[0] || null;
    setArchivo(f);
    setProblema(f ? validarArchivo(f) : '');
    if (f && !nombre.trim()) setNombre(nombreSugerido(f.name));
  }

  async function enviar(e) {
    e.preventDefault();
    const malo = validarArchivo(archivo) || (!nombre.trim() ? 'Poné un nombre para la ficha.' : '');
    if (malo) {
      setProblema(malo);
      return;
    }
    setOcupado(true);
    try {
      const mime = mimeDe(archivo);
      const bytes = new Uint8Array(await archivo.arrayBuffer());
      if (!firmaValida(bytes, mime)) {
        setProblema(mime === 'application/pdf'
          ? 'El archivo no parece un PDF válido. Abrilo en tu compu y volvé a exportarlo.'
          : 'La imagen parece dañada o no es del tipo que dice su extensión.');
        return;
      }
      const ok = await onSubir({ nombre: nombre.trim(), nombre_archivo: archivo.name, mime, bytes });
      if (!ok) return;
      setArchivo(null);
      setNombre('');
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      setProblema(errorDeSubida(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form class="form-inline form-ficha" onSubmit={enviar}>
      <label class="campo">
        <span class="campo-label">Archivo (PDF o imagen, hasta 5 MB)</span>
        <input ref={inputRef} type="file" accept={FICHA_ACCEPT} onChange={elegir} />
      </label>
      {archivo && !validarArchivo(archivo) && (
        <p class="ficha-elegida">{archivo.name} · {formatoTamano(archivo.size)}</p>
      )}
      <label class="campo">
        <span class="campo-label">Nombre visible</span>
        <input type="text" value={nombre} maxLength={200} placeholder="Ej.: Ficha técnica — Azúcar cristal"
          onInput={(e) => { setNombre(e.currentTarget.value); if (problema && archivo && !validarArchivo(archivo)) setProblema(''); }} />
      </label>
      {problema && (
        <p class="ficha-problema" role="alert"><Icon name="alerta" size={16} />{problema}</p>
      )}
      <div class="form-acciones">
        <button type="button" class="btn btn-fantasma" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
        <button type="submit" class="btn btn-primario" disabled={ocupado || !archivo}>
          {ocupado ? 'Subiendo…' : 'Subir ficha'}
        </button>
      </div>
    </form>
  );
}

/**
 * Sección "Fichas técnicas" de un lead (seguimientoId) o de un negocio (negocioId).
 * Lista con nombre, fecha, tamaño y quién la subió; abrir, descargar y, para editores, subir y borrar.
 */
export function Fichas({ seguimientoId, negocioId, puedeEditar = false, nombreDe = (x) => x }) {
  const [fichas, setFichas] = useState(null);
  const [error, setError] = useState(null); // null | { noHabilitado } | { texto }
  const [form, setForm] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  const [ocupado, setOcupado] = useState(null); // id de la ficha que se está abriendo o borrando
  const dueño = seguimientoId ? { seguimiento_id: seguimientoId } : { negocio_id: negocioId };

  const cargar = () => {
    setError(null);
    setFichas(null);
    api.fichas({ seguimientoId, negocioId })
      .then((filas) => setFichas(filas || []))
      .catch((e) => setError(e?.code === 'FICHAS_NO_HABILITADO'
        ? { noHabilitado: true }
        : { texto: mensajeError(e, 'cargar las fichas técnicas') }));
  };
  useEffect(() => {
    setForm(false);
    setConfirmar(null);
    cargar();
  }, [seguimientoId, negocioId]);

  async function subir(datos) {
    try {
      const fila = await api.subirFicha({ ...dueño, ...datos });
      setFichas((l) => [fila, ...(l || [])]);
      setForm(false);
      toast('Ficha subida');
      return true;
    } catch (e) {
      if (e?.code === 'FICHAS_NO_HABILITADO') setError({ noHabilitado: true });
      throw e;
    }
  }

  async function abrir(f, descargar = false) {
    // La pestaña se abre en el clic (si no, el navegador la bloquea) y se llena cuando llegan los bytes.
    let w = null;
    if (!descargar) {
      w = window.open('', '_blank');
      if (w) {
        try {
          w.opener = null;
          w.document.title = f.nombre;
          w.document.body.style.font = '16px system-ui, sans-serif';
          w.document.body.textContent = 'Abriendo la ficha…';
        } catch { /* sin acceso al documento: igual le cambiamos la ubicación */ }
      }
    }
    setOcupado(f.id);
    try {
      const r = await api.abrirFicha(f.id);
      const url = URL.createObjectURL(new Blob([r.bytes], { type: r.mime || f.mime }));
      if (w && !w.closed) {
        w.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000); // le damos tiempo al visor
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = nombreDescarga(r);
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30 * 1000);
      }
    } catch (e) {
      if (w && !w.closed) w.close();
      toast(e?.code === 'SIN_FILAS' ? 'La ficha ya no existe. Actualizá la lista.' : mensajeError(e, 'abrir la ficha'), 'error');
    } finally {
      setOcupado(null);
    }
  }

  async function borrar(f) {
    setConfirmar(null);
    setOcupado(f.id);
    try {
      await api.borrarFicha(f.id);
      setFichas((l) => (l || []).filter((x) => x.id !== f.id));
      toast('Ficha borrada');
    } catch (e) {
      toast(mensajeError(e, 'borrar la ficha'), 'error');
    } finally {
      setOcupado(null);
    }
  }

  const habilitado = !error?.noHabilitado;

  return (
    <section class="detalle-sec fichas" aria-labelledby="sec-fichas">
      <div class="sec-cabeza">
        <h3 id="sec-fichas">Fichas técnicas</h3>
        {fichas?.length > 0 && <span class="sec-nota">{fichas.length === 1 ? '1 archivo' : `${fichas.length} archivos`}</span>}
      </div>

      {puedeEditar && habilitado && !form && (
        <div class="fichas-acciones">
          <button class="btn btn-secundario" onClick={() => setForm(true)}>
            <Icon name="subir" size={16} /> Subir ficha
          </button>
        </div>
      )}
      {form && habilitado && <FormFicha onSubir={subir} onCancelar={() => setForm(false)} />}

      {error?.noHabilitado ? (
        <p class="historial-vacio">Fichas técnicas todavía no está habilitado.</p>
      ) : error ? (
        <div class="error-inline">
          <p>{error.texto}</p>
          <button class="btn btn-fantasma btn-chico" onClick={cargar}>Reintentar</button>
        </div>
      ) : !fichas ? (
        <Cargando texto="Cargando fichas…" />
      ) : fichas.length === 0 ? (
        <p class="historial-vacio">Todavía no hay fichas técnicas.</p>
      ) : (
        <ul class="fichas-lista">
          {fichas.map((f) => {
            const quien = nombreDe(f.subido_por) || f.subido_por;
            const enUso = ocupado === f.id;
            return (
              <li key={f.id} class="ficha">
                <span class="ficha-icono" aria-hidden="true"><Icon name="ficha" size={16} /></span>
                <div class="ficha-cuerpo">
                  <button type="button" class="ficha-nombre" onClick={() => abrir(f)} disabled={enUso}
                    title={`Abrir ${f.nombre} en otra pestaña`}>
                    {f.nombre}
                    <Icon name="externo" size={14} />
                  </button>
                  <p class="hito-meta">
                    <time dateTime={f.created_at}>{fechaHora(f.created_at)}</time>
                    <span>{EXT[f.mime]?.toUpperCase() || 'Archivo'} · {formatoTamano(f.tamano_bytes)}</span>
                    {quien && <span>por {quien}</span>}
                    {enUso && <span class="ficha-estado">Un momento…</span>}
                  </p>
                </div>
                <div class="ficha-botones">
                  <button class="btn-icono" onClick={() => abrir(f, true)} disabled={enUso}
                    aria-label={`Descargar ${f.nombre}`} title="Descargar">
                    <Icon name="descargar" size={18} />
                  </button>
                  {puedeEditar && (
                    <button class="btn-icono ficha-borrar" onClick={() => setConfirmar(f.id)} disabled={enUso}
                      aria-label={`Borrar ${f.nombre}`} title="Borrar">
                      <Icon name="borrar" size={18} />
                    </button>
                  )}
                </div>
                {confirmar === f.id && (
                  <div class="ficha-confirmar" role="alertdialog" aria-label="Confirmar borrado">
                    <p>¿Borrar «{f.nombre}»? No se puede deshacer.</p>
                    <span class="hito-confirmar">
                      <button class="btn btn-peligro btn-chico" onClick={() => borrar(f)}>Borrar</button>
                      <button class="btn btn-fantasma btn-chico" onClick={() => setConfirmar(null)}>Cancelar</button>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
