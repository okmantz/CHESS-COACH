// Grandmaster portraits. Every player has original artwork (colours and a signature piece). A photo replaces it when:
//   1. you added one in the app (kept on this device), or
//   2. there is a file at assets/masters/<id>.jpg in the site (shows on every device).
import { h } from './ui.js';

const KEY = 'chesscoach.portraits';
const SIZE = 320;

/** id -> [signature piece, hue]. */
const ART = {
  steinitz: ['r', 28], lasker: ['k', 265], capablanca: ['p', 190], alekhine: ['q', 345], euwe: ['b', 210], botvinnik: ['r', 225],
  smyslov: ['b', 150], tal: ['n', 8], petrosian: ['k', 170], spassky: ['q', 215], fischer: ['b', 45], karpov: ['p', 200],
  kasparov: ['q', 355], kramnik: ['r', 245], anand: ['n', 35], carlsen: ['k', 220], ding: ['b', 0], gukesh: ['n', 130],
  anderssen: ['q', 310], morphy: ['r', 40], tarrasch: ['p', 95], rubinstein: ['r', 180], nimzowitsch: ['p', 275], keres: ['b', 195],
  bronstein: ['n', 290], korchnoi: ['k', 15], larsen: ['p', 320], polgar: ['q', 280], nakamura: ['n', 240], caruana: ['b', 115],
  naroditsky: ['n', 205],
};

const missing = new Set();      // files we already know are not there, so they are asked for only once per visit

const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const writeAll = (all) => localStorage.setItem(KEY, JSON.stringify(all));

export const hasOwnPhoto = (id) => !!readAll()[id];
export function removePhoto(id) { const all = readAll(); delete all[id]; writeAll(all); }

/** A square portrait. `cls` picks the size from CSS. */
export function portrait(master, cls = '') {
  const [piece, hue] = ART[master.id] || ['n', 220];
  const el = h('div.portrait', { class: cls, style: { '--ph': String(hue) }, role: 'img', 'aria-label': master.name },
    h('span.portrait-art', { class: 'p-w' + piece }));
  const own = readAll()[master.id];
  const file = `assets/masters/${master.id}.jpg`;
  const src = own || (missing.has(master.id) ? null : file);
  if (src) {
    const img = h('img.portrait-photo', { alt: '', decoding: 'async', draggable: 'false' });
    img.addEventListener('load', () => el.classList.add('has-photo'));
    img.addEventListener('error', () => { if (!own) missing.add(master.id); img.remove(); });
    img.src = src;
    el.append(img);
  }
  return el;
}

/** Crop to a square (keeping the top, where faces usually are) and shrink, so thirty photos fit in browser storage. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('not an image')); i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * 0.2, side, side, 0, 0, SIZE, SIZE);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

/** @returns {Promise<boolean>} false when the picture could not be read or storage is full */
export async function savePhoto(id, file) {
  try { const data = await shrink(file); const all = readAll(); all[id] = data; writeAll(all); return true; } catch (e) { return false; }
}

const words = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** Which player is this file a picture of? "Mikhail_Tal.jpg", "tal.png" and "GM Tal 1962.webp" all mean Tal. */
export function matchMaster(filename, masters) {
  const w = words(filename.replace(/\.[^.]+$/, ''));
  return masters.find((m) => w.includes(m.id) || w.includes(words(m.name).pop())) || null;
}

/** A hidden file picker. */
export function pickFiles({ multiple = false } = {}, done) {
  const input = h('input', { type: 'file', accept: 'image/*' });
  input.multiple = multiple;
  input.style.display = 'none';
  input.addEventListener('change', () => { const files = [...input.files]; input.remove(); if (files.length) done(files); });
  document.body.append(input);
  input.click();
}
