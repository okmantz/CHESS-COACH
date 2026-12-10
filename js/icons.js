// Clean line icons that replace every emoji in the interface. DOM-free data + one tiny renderer.
//
// How it works: ui.js's h() passes every text child through renderGlyphs(). Any emoji (or chess glyph) that has an entry
// in EMOJI is swapped for an inline SVG that inherits the surrounding text colour; everything else stays text. So course
// data can keep writing icon: '🛡️' and the screen still shows a crisp vector shield. Chess piece glyphs become real piece
// silhouettes (CSS masks over assets/pieces, see css/polish.css).

/** 24x24, stroke icons (drawn with currentColor, 2px round strokes) */
export const EXTRA = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z"/>',
  castle: '<path d="M4 21V9l2 1V6h2v2h2V6h4v2h2V6h2v4l2-1v12z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>',
  wall: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9.3h18M3 14.7h18M9 4v5.3M15 9.3v5.4M9 14.7V20"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>',
  handshake: '<path d="M2 12l4-4 4 1 3-2 4 3 5-1v6l-4 3-3-1-3 2-3-2-3 1-4-3z"/><path d="M9 14l2 1.5M12 12.5l2.500 1.5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18.200v.1"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8c-1-3-5-4-5-1.500S10 8 12 8zM12 8c1-3 5-4 5-1.500S14 8 12 8z"/>',
  city: '<path d="M4 21V9h5v12M9 21V4h6v17M15 21V11h5v10M3 21h18"/><path d="M11 8h2M11 12h2M11 16h2"/>',
  snowflake: '<path d="M12 2v20M3.300 7l17.400 10M3.300 17L20.700 7"/><path d="M9.500 3.800L12 6l2.500-2.200M9.500 20.200L12 18l2.500 2.200"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/><path d="M12 14v4M8 21h8M9.500 18h5"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4a3 3 0 0 0-3 0z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
  library: '<path d="M4 4v16M9 4v16"/><rect x="13" y="5" width="4" height="15" rx=".5" transform="rotate(-8 15 12)"/><path d="M20 20H3"/>',
  hand: '<path d="M8 12V5.500a1.500 1.500 0 0 1 3 0V11M11 10V4a1.500 1.500 0 0 1 3 0v6M14 10V5.500a1.500 1.500 0 0 1 3 0V13"/><path d="M8 12l-1.500-1.500a1.500 1.500 0 0 0-2.200 2L8 17a6 6 0 0 0 5 3h1a6 6 0 0 0 6-6v-3"/>',
  scale: '<path d="M12 3v18M6 21h12M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  burst: '<path d="M12 2l2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z"/>',
  dagger: '<path d="M12 2l2 11h-4z"/><path d="M8 13h8M12 13v6M10 21h4"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.500l9 5 9-5M3 17l9 5 9-5"/>',
  puzzle: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4z"/>',
  rocket: '<path d="M12 3c4 2 6 6 5 11l-2 2H9l-2-2C6 9 8 5 12 3z"/><circle cx="12" cy="10" r="1.500"/><path d="M9 16l-2 4 4-1.500M15 16l2 4-4-1.500"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  signal: '<path d="M4.500 9a11 11 0 0 1 15 0M7.500 12.500a7 7 0 0 1 9 0"/><circle cx="12" cy="17" r="1.200"/>',
  mask: '<path d="M4 5h16v6a8 8 0 0 1-16 0z"/><path d="M8 10h2M14 10h2M9 15c1.500 1.500 4.500 1.500 6 0"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l3 6 3-6M12 9v12"/>',
  tool: '<path d="M14.500 6.500a4 4 0 0 0-5 5L3 18l3 3 6.500-6.500a4 4 0 0 0 5-5l-2.500 2.500-2.500-.5-.5-2.500z"/>',
  ladder: '<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>',
  door: '<path d="M6 21V4h12v17M3 21h18"/><circle cx="15" cy="12.500" r=".8"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  pin: '<path d="M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
  ruler: '<rect x="2" y="8" width="20" height="8" rx="1" transform="rotate(-35 12 12)"/><path d="M8 14l1.500-1.500M11 11.500l1.500-1.500M14 9l1.500-1.500" />',
  lifebuoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.500"/><path d="M5.600 5.600l3.900 3.900M14.500 14.500l3.900 3.900M18.400 5.600l-3.900 3.900M9.500 14.500l-3.900 3.900"/>',
  satellite: '<path d="M4 20l5-2 9-9-3-3-9 9z"/><path d="M13 5l2-2 6 6-2 2M5 14l-2 2 6 6 2-2"/>',
  rewind: '<path d="M3 12a9 9 0 1 0 3-6.700L3 8"/><path d="M3 3v5h5"/>',
  wand: '<path d="M4 20L16 8"/><path d="M14 4l1-2 1 2 2 1-2 1-1 2-1-2-2-1zM19 11l.7-1.500L21 9l-1.300-.5L19 7l-.7 1.500L17 9l1.300.5z"/>',
  keystar: '<path d="M12 2.500l2.900 5.900 6.500.9-4.700 4.600 1.100 6.500L12 17.300l-5.800 3.100 1.100-6.500L2.600 9.300l6.500-.9z" fill="currentColor"/>',
  flagTr: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  checklist: '<path d="M4 6l1.500 1.500L8 5M4 13l1.500 1.500L8 12M4 20l1.500 1.500L8 19"/><path d="M12 6.500h8M12 13.500h8M12 20.500h8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  flask: '<path d="M9 3h6M10 3v6L4.500 19a2 2 0 0 0 1.800 3h11.400a2 2 0 0 0 1.800-3L14 9V3"/><path d="M7.500 15h9"/>',
  mountain: '<path d="M2 20l7-12 4 7 3-5 6 10z"/>',
  moveRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};

/** pc-* = a chess piece silhouette (rendered by CSS). Others point at an icon name (ui.js ICONS or EXTRA above). */
const PIECE = (t) => `pc:${t}`;
export const EMOJI = {
  '🎯': 'target', '🛡': 'shield', '🧭': 'compass', '🔥': 'flame', '🏁': 'flagTr', '🏰': 'castle', '💡': 'bulb', '🎓': 'graduation',
  '🧱': 'wall', '⚔': 'swords', '👑': 'crown', '🤝': 'handshake', '⚠': 'alert', '📖': 'book', '🎁': 'gift', '🏙': 'city',
  '🧊': 'snowflake', '❄': 'snowflake', '⚡': 'zap', '🏆': 'trophy', '🧠': 'brain', '📚': 'library', '✋': 'hand', '⚖': 'scale',
  '💥': 'burst', '🗡': 'dagger', '🥖': 'layers', '🥐': 'layers', '🦎': 'wand', '🎲': 'puzzle', '🎭': 'mask', '🐉': 'flame',
  '🦁': 'crown', '🐺': 'target', '👍': 'check', '✍': 'list', '🚀': 'rocket', '🔗': 'link', '📡': 'signal', '🥷': 'mask',
  '🏛': 'library', '🐘': PIECE('r'), '🧩': 'puzzle', '🐎': PIECE('n'), '🐴': PIECE('n'), '🔧': 'tool', '🪤': 'alert',
  '🏋': 'trend', '🪜': 'ladder', '🧗': 'mountain', '🛰': 'satellite', '🛣': 'moveRight', '🛟': 'lifebuoy', '🚪': 'door',
  '🗺': 'map', '🕳': 'target', '🔁': 'repeat', '📐': 'ruler', '📌': 'pin', '💎': 'gem', '🏯': 'castle', '🏴': 'flagTr',
  '🇬🇧': 'flagTr', '🏗': 'tool', '🦅': PIECE('b'), '🌷': 'sparkle', '🎻': 'sparkle', '🔄': 'repeat', '✨': 'sparkle',
  '🌀': 'repeat', '🏃': 'moveRight', '🌉': 'link', '⬜': 'grid', '🍴': 'swords', '🍢': 'swords', '🎉': 'sparkle', '👥': 'users', '🔬': 'search', '🏠': 'home', '💪': 'zap', '✖': 'x',
  '📈': 'trend', '📊': 'chart', '🔒': 'lock', '⏱': 'clock', '⏰': 'clock', '🧪': 'flask', '🪄': 'wand', '🥇': 'trophy', '⭐': 'star', '🌟': 'star',
  '✓': 'check', '✔': 'check', '✅': 'check', '✗': 'x', '✕': 'x', '✘': 'x', '❌': 'x', '★': 'keystar', '✦': 'sparkle', '▶': 'play',
  '♔': PIECE('k'), '♚': PIECE('k'), '♕': PIECE('q'), '♛': PIECE('q'), '♖': PIECE('r'), '♜': PIECE('r'),
  '♗': PIECE('b'), '♝': PIECE('b'), '♘': PIECE('n'), '♞': PIECE('n'), '♙': PIECE('p'), '♟': PIECE('p'),
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const keys = Object.keys(EMOJI).sort((a, b) => b.length - a.length);
/** Matches an emoji from the table, with its optional variation selector / emoji-presentation marks. */
export const EMOJI_RE = new RegExp(`(${keys.map(esc).join('|')})[\\uFE0E\\uFE0F]?\\u20E3?`, 'g');
export const hasGlyph = (str) => typeof str === 'string' && new RegExp(EMOJI_RE.source).test(str);

/** Split a string into plain text and {name} / {piece} tokens. Pure, so it can be unit-tested without a DOM. */
export function glyphParts(str) {
  const out = []; let last = 0;
  for (const m of String(str).matchAll(EMOJI_RE)) {
    if (m.index > last) out.push(str.slice(last, m.index));
    const v = EMOJI[m[1]];
    out.push(v.startsWith('pc:') ? { piece: v.slice(3) } : { name: v });
    last = m.index + m[0].length;
  }
  if (last < str.length) out.push(str.slice(last));
  return out;
}
