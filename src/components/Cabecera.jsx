import { WEBS_PAUSA_AVISO } from '../constants.js';
import { Icon, Wordmark } from './ui.jsx';

const NAV = [
  { key: 'inicio', label: 'Inicio' },
  { key: 'campanas', label: 'Campañas' },
  { key: 'seguimiento', label: 'Seguimiento' },
  { key: 'calendario', label: 'Calendario' },
  { key: 'perfil', label: 'Perfil' },
];
// Apartado secundario, al final: Páginas web sigue visible pero en pausa (solo lectura).
const NAV_PAUSA = { key: 'webs-pausa', label: 'Páginas web', corto: 'Webs' };

export function Cabecera({ vista, nombre, ir, onSalir, onActualizar, actualizando }) {
  const link = (n, cls) => (
    <a
      key={n.key}
      href={`#/${n.key}`}
      class={cls}
      aria-current={vista === n.key ? 'page' : undefined}
      onClick={(e) => {
        e.preventDefault();
        ir(n.key);
      }}
    >
      <Icon name={n.key} size={20} />
      <span>{n.label}</span>
    </a>
  );

  const pausa = (cls, texto) => (
    <a
      href={`#/${NAV_PAUSA.key}`}
      class={`${cls} es-secundario`}
      aria-current={vista === NAV_PAUSA.key ? 'page' : undefined}
      title={`${WEBS_PAUSA_AVISO} (solo lectura)`}
      aria-label={`${NAV_PAUSA.label}, en pausa (solo lectura)`}
      onClick={(e) => {
        e.preventDefault();
        ir(NAV_PAUSA.key);
      }}
    >
      <Icon name={NAV_PAUSA.key} size={cls === 'nav-top-link' ? 18 : 20} />
      <span class="nav-pausa-texto">{texto}</span>
      <span class="chip chip-pausa">En pausa</span>
    </a>
  );

  return (
    <>
      <header class="cabecera">
        <div class="cabecera-in">
          <a href="#/inicio" class="cabecera-marca" onClick={(e) => { e.preventDefault(); ir('inicio'); }}>
            <Wordmark />
          </a>
          <nav class="nav-top" aria-label="Secciones">
            {NAV.map((n) => link(n, 'nav-top-link'))}
            <span class="nav-top-sep" aria-hidden="true" />
            {pausa('nav-top-link', NAV_PAUSA.label)}
          </nav>
          <div class="cabecera-usuario">
            <a
              class="nav-monitoreo"
              href="https://campanas.levelupsc.io/"
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir Monitoreo LevelUp en una pestaña nueva"
              aria-label="Monitoreo LevelUp (se abre en otra pestaña)"
            >
              <Icon name="monitoreo" size={18} />
              <span class="nav-monitoreo-texto">Monitoreo<span class="nav-monitoreo-lu"> LevelUp</span></span>
              <Icon name="externo" size={13} class="nav-monitoreo-ext" />
            </a>
            <button
              class="btn-icono"
              onClick={onActualizar}
              disabled={actualizando}
              aria-label="Actualizar datos"
              title="Actualizar datos"
            >
              <Icon name="actualizar" class={actualizando ? 'girando' : ''} />
            </button>
            {nombre && <span class="cabecera-nombre">{nombre}</span>}
            <button class="btn btn-fantasma btn-chico" onClick={onSalir}>
              <Icon name="salir" size={16} />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </header>
      <nav class="nav-abajo" aria-label="Secciones">
        {NAV.map((n) => link(n, 'nav-abajo-link'))}
        {pausa('nav-abajo-link', NAV_PAUSA.corto)}
      </nav>
    </>
  );
}
