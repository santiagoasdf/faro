#!/usr/bin/env node
// Genera un SQL que carga fichas técnicas (PDF o imagen) en public.seguimiento_fichas para un lead.
// Node puro, sin dependencias. NO commitear nunca la salida: lleva el contenido de los archivos
// (el repo es público). Guardala fuera del repo o con extensión .seed.sql (ignorada por git).
//
// Uso:
//   node tools/fichas-a-sql.mjs --lead-clave crm:26218 \
//     --archivo ruta/ficha-1.pdf --nombre "Ficha técnica — Producto 1" \
//     --archivo ruta/ficha-2.pdf --nombre "Ficha técnica — Producto 2" \
//     [--subido-por "santi@…"] [--out ../fuera-del-repo/lead.seed.sql]
//   En vez de --lead-clave se puede pasar --seguimiento-id <uuid>.
//
// El SQL es idempotente: no vuelve a insertar una ficha con el mismo nombre en el mismo lead,
// y falla (sin insertar nada) si el lead no existe.

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';

const MAX = 5 * 1024 * 1024;
const MIME = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const FIRMA = {
  'application/pdf': (b) => b.subarray(0, 4).toString('latin1') === '%PDF',
  'image/png': (b) => b[0] === 0x89 && b.subarray(1, 4).toString('latin1') === 'PNG',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function salir(msg) {
  console.error(`fichas-a-sql: ${msg}`);
  process.exit(1);
}

function leerArgs(argv) {
  const o = { archivos: [], subidoPor: 'Carga inicial (SQL)' };
  let pendiente = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valor = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) salir(`falta el valor de ${a}`);
      return v;
    };
    if (a === '--lead-clave') o.clave = valor();
    else if (a === '--seguimiento-id') o.seguimientoId = valor();
    else if (a === '--out') o.out = valor();
    else if (a === '--subido-por') o.subidoPor = valor();
    else if (a === '--archivo') {
      if (pendiente) salir(`a "${pendiente.ruta}" le falta --nombre`);
      pendiente = { ruta: valor() };
    } else if (a === '--nombre') {
      if (!pendiente) salir('--nombre tiene que ir después de su --archivo');
      pendiente.nombre = valor();
      o.archivos.push(pendiente);
      pendiente = null;
    } else if (a === '--help' || a === '-h') {
      console.log('Uso: node tools/fichas-a-sql.mjs --lead-clave <clave> | --seguimiento-id <uuid> '
        + '(--archivo <ruta> --nombre "<nombre visible>")... [--subido-por <texto>] [--out <ruta>]');
      process.exit(0);
    } else salir(`argumento desconocido: ${a}`);
  }
  if (pendiente) salir(`a "${pendiente.ruta}" le falta --nombre`);
  if (!o.clave === !o.seguimientoId) salir('pasá --lead-clave o --seguimiento-id (uno solo)');
  if (o.seguimientoId && !UUID.test(o.seguimientoId)) salir('--seguimiento-id no es un uuid');
  if (!o.archivos.length) salir('pasá al menos un --archivo con su --nombre');
  return o;
}

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

function bloqueBase64(buf) {
  // decode(..., 'base64') ignora los saltos de línea: cortamos para que el archivo sea manejable.
  const b64 = buf.toString('base64');
  const lineas = [];
  for (let i = 0; i < b64.length; i += 100) lineas.push(b64.slice(i, i + 100));
  return lineas.join('\n');
}

function generar(o) {
  const filtro = o.clave ? `s.clave = ${lit(o.clave)}` : `s.id = ${lit(o.seguimientoId)}::uuid`;
  const quien = o.clave ? `clave ${o.clave}` : `id ${o.seguimientoId}`;
  const partes = [
    '-- Fichas técnicas generadas por tools/fichas-a-sql.mjs. NO COMMITEAR: contiene los archivos.',
    `-- Lead: ${quien}. Requiere sql/008_fichas_tecnicas.sql aplicado.`,
    '-- Idempotente: no duplica fichas con el mismo nombre en el mismo lead.',
    'BEGIN;',
    '',
    'DO $chequeo$',
    'BEGIN',
    `  IF (SELECT count(*) FROM public.seguimiento_leads s WHERE ${filtro}) <> 1 THEN`,
    `    RAISE EXCEPTION 'No encontré un único lead con ${quien.replace(/'/g, "''")}';`,
    '  END IF;',
    'END',
    '$chequeo$;',
  ];
  for (const a of o.archivos) {
    const ruta = resolve(a.ruta);
    let buf;
    try {
      buf = readFileSync(ruta);
    } catch (e) {
      salir(`no pude leer ${ruta}: ${e.message}`);
    }
    const mime = MIME[extname(ruta).toLowerCase()];
    if (!mime) salir(`${basename(ruta)}: solo PDF, PNG, JPG o WEBP`);
    if (!FIRMA[mime](buf)) salir(`${basename(ruta)}: el contenido no coincide con ${mime}`);
    if (!buf.length) salir(`${basename(ruta)}: está vacío`);
    if (buf.length > MAX) salir(`${basename(ruta)}: pesa ${buf.length} bytes y el máximo es ${MAX}`);
    const nombre = a.nombre.trim();
    if (!nombre) salir(`${basename(ruta)}: el nombre visible está vacío`);
    partes.push(
      '',
      `-- ${nombre} (${basename(ruta)}, ${buf.length} bytes)`,
      'INSERT INTO public.seguimiento_fichas',
      '  (seguimiento_id, nombre, nombre_archivo, mime, tamano_bytes, subido_por, contenido)',
      `SELECT s.id, ${lit(nombre)}, ${lit(basename(ruta))}, ${lit(mime)}, ${buf.length}, ${lit(o.subidoPor)},`,
      `  decode('${bloqueBase64(buf)}', 'base64')`,
      '  FROM public.seguimiento_leads s',
      ` WHERE ${filtro}`,
      '   AND NOT EXISTS (SELECT 1 FROM public.seguimiento_fichas f',
      `                    WHERE f.seguimiento_id = s.id AND f.nombre = ${lit(nombre)});`,
    );
  }
  partes.push('', 'COMMIT;', '');
  return partes.join('\n');
}

const o = leerArgs(process.argv.slice(2));
const sql = generar(o);
if (o.out) {
  writeFileSync(resolve(o.out), sql, 'utf8');
  console.error(`fichas-a-sql: ${o.archivos.length} ficha(s) → ${resolve(o.out)}`);
} else {
  process.stdout.write(sql);
}
