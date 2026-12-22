// Fichas técnicas: validación de archivos y conversión de bytes para PostgREST (bytea en hex '\x…').

export const FICHA_MAX_BYTES = 5 * 1024 * 1024; // 5 MB, igual que el CHECK de sql/008
export const FICHA_MIMES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
export const FICHA_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp';

const MIME_POR_EXT = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** Mime de un File: el que trae el navegador o, si viene vacío, el de la extensión. */
export function mimeDe(file) {
  const t = String(file?.type || '').toLowerCase();
  if (FICHA_MIMES.includes(t)) return t;
  const ext = String(file?.name || '').toLowerCase().split('.').pop();
  return MIME_POR_EXT[ext] || t;
}

/** Devuelve un mensaje en criollo si el archivo no se puede subir, o '' si está bien. */
export function validarArchivo(file) {
  if (!file) return 'Elegí un archivo.';
  if (!FICHA_MIMES.includes(mimeDe(file))) return 'Solo se pueden subir PDF o imágenes (PNG, JPG o WEBP).';
  if (!file.size) return 'El archivo está vacío.';
  if (file.size > FICHA_MAX_BYTES) {
    return `El archivo pesa ${formatoTamano(file.size)} y el máximo es 5 MB. Comprimilo o subí una versión más liviana.`;
  }
  return '';
}

/** Chequea la firma del archivo: que un .pdf empiece con %PDF, etc. */
export function firmaValida(bytes, mime) {
  const b = bytes;
  const empieza = (...xs) => xs.every((x, i) => b[i] === x);
  if (mime === 'application/pdf') return empieza(0x25, 0x50, 0x44, 0x46); // %PDF
  if (mime === 'image/png') return empieza(0x89, 0x50, 0x4e, 0x47);
  if (mime === 'image/jpeg') return empieza(0xff, 0xd8, 0xff);
  if (mime === 'image/webp') return empieza(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45; // RIFF…WE
  return false;
}

/** Nombre visible sugerido a partir del nombre del archivo. */
export function nombreSugerido(nombreArchivo) {
  return String(nombreArchivo || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_]+/g, ' ')
    .trim();
}

export function formatoTamano(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** Uint8Array → '\x…' (formato de entrada de bytea que acepta PostgREST). */
export function bytesAHex(bytes) {
  const partes = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) partes[i] = HEX[bytes[i]];
  return `\\x${partes.join('')}`;
}

/** '\x…' (como devuelve PostgREST un bytea) → Uint8Array. */
export function hexABytes(texto) {
  const s = String(texto ?? '');
  if (!s.startsWith('\\x')) throw new Error('El archivo vino en un formato inesperado.');
  const hex = s.slice(2);
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) throw new Error('El archivo vino dañado.');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** true si el error es "la tabla/vista todavía no existe" (migración 008 sin aplicar). */
export function esTablaInexistente(e) {
  const code = String(e?.code || '');
  return (
    code === 'PGRST205' || code === '42P01' || e?.status === 404 ||
    /does not exist|could not find the table|schema cache/i.test(String(e?.message || ''))
  );
}
