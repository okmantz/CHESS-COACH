// Interactive chessboard: tap-to-move + drag-and-drop, highlights, arrows, badges, animations, promotion picker.
import { h } from './ui.js';
import { premoveTargets, applyPremoves } from './premove.js';

const FILES = 'abcdefgh';

// fetch every piece picture up front, so the first move of a game never appears late
let preloaded = null;
function preloadPieces() {
  if (preloaded || typeof Image !== 'function') return;
  preloaded = ['w', 'b'].flatMap((c) => ['p', 'n', 'b', 'r', 'q', 'k'].map((p) => { const i = new Image(); i.src = `assets/pieces/${c}${p}.svg`; return i; }));
}

export class Board {
  /**
   * @param {HTMLElement} mount
   * @param {object} opts
   *   orientation: 'w'|'b'
   *   interactive: boolean
   *   canSelect(sq) -> bool       can the user pick up the piece on sq?
   *   legalTargets(sq) -> [{to, capture, promotion}]
   *   onMove({from,to,promotion}) -> bool|Promise<bool>   return false to reject
   *   coords: bool, legalDots: bool, autoQueen: bool, animate: bool
   *   premove: { color: 'w'|'b', active() -> bool }   let the player line up moves while the opponent is to move
   *   onPremoveChange(count)
   */
  constructor(mount, opts = {}) {
    this.o = { orientation: 'w', interactive: true, coords: true, legalDots: true, autoQueen: false, animate: true, ...opts };
    this.orientation = this.o.orientation;
    this.pieces = {};
    this.selected = null;
    this.lastMove = null;
    this.checkSq = null;
    this.marks = {};
    this.badges = {};
    this.arrows = [];
    this.hints = {};
    this.flash = {};
    this._drag = null;
    this.premoves = [];        // queued moves, oldest first
    this.pieceMap = {};        // the real position
    this.viewMap = {};         // what is drawn (real position + queued premoves)

    this.el = h('div.board');
    this.sqLayer = h('div.sq-layer');
    this.pieceLayer = h('div.piece-layer');
    this.dotLayer = h('div.dot-layer');
    this.arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrowSvg.setAttribute('class', 'arrow-layer');
    this.arrowSvg.setAttribute('viewBox', '0 0 8 8');
    this.badgeLayer = h('div.badge-layer');
    this.coordLayer = h('div.coord-layer');
    this.el.append(this.sqLayer, this.dotLayer, this.arrowSvg, this.pieceLayer, this.badgeLayer, this.coordLayer);
    this.ghost = h('div.piece.ghost');
    this.ghost.style.display = 'none';
    this.el.append(this.ghost);
    mount.append(this.el);
    preloadPieces();

    this._buildSquares();
    this._bind();
    this.setCoords(this.o.coords !== false);
    this.el.dataset.theme = document.documentElement.dataset.board || 'classic';
  }

  /* ------------------------------------------------ geometry */
  _pos(sq) {
    let f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
    if (this.orientation === 'w') return { x: f, y: 7 - r };
    return { x: 7 - f, y: r };
  }
  _sqAt(x, y) {
    let f, r;
    if (this.orientation === 'w') { f = x; r = 7 - y; } else { f = 7 - x; r = y; }
    return FILES[f] + (r + 1);
  }
  _sqFromEvent(e) {
    const rect = this.el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this._sqAt(x, y);
  }
  _place(el, sq) { const { x, y } = this._pos(sq); el.style.left = x * 12.5 + '%'; el.style.top = y * 12.5 + '%'; }

  _buildSquares() {
    this.sqLayer.replaceChildren();
    this.sqEls = {};
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const sq = FILES[f] + (r + 1);
      const el = h('div.sq', { class: (f + r) % 2 === 0 ? 'dark' : 'light' });
      el.dataset.sq = sq;
      this._place(el, sq);
      this.sqLayer.append(el);
      this.sqEls[sq] = el;
    }
  }

  /**
   * Coordinates: file letters (a-h) along the bottom edge, rank numbers (1-8) down the left edge. The colour of each
   * label is the colour of the OTHER square type so it is always readable (a1 is dark, so its label is light).
   */
  setCoords(on) {
    this.o.coords = on !== false;
    this.coordLayer.replaceChildren();
    if (!this.o.coords) return;
    for (let i = 0; i < 8; i++) {
      const fileSq = this._sqAt(i, 7), rankSq = this._sqAt(0, i);
      const dark = (sq) => (FILES.indexOf(sq[0]) + (+sq[1] - 1)) % 2 === 0;
      const f = h('span.coord.file', { class: dark(fileSq) ? 'on-dark' : 'on-light' }, fileSq[0]);
      f.style.left = i * 12.5 + '%'; f.style.top = '87.5%';
      const r = h('span.coord.rank', { class: dark(rankSq) ? 'on-dark' : 'on-light' }, rankSq[1]);
      r.style.top = i * 12.5 + '%'; r.style.left = '0';
      this.coordLayer.append(f, r);
    }
  }

  /** Square-picking mode for lessons: while set, taps report the square instead of moving pieces. */
  setSquareMode(fn) { this.squareMode = fn || null; if (!fn) { this.selected = null; } }

  /* ------------------------------------------------ rendering */
  /** @param fen position; @param opts {lastMove:{from,to}, animate:[{from,to}], check:sq} */
  setPosition(fen, opts = {}) {
    this.fen = fen;
    const rows = fen.split(' ')[0].split('/');
    const map = {};
    rows.forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else { map[FILES[f] + (8 - i)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; }
      }
    });
    this.pieceMap = map;
    // a piece picked for a premove stays picked when the opponent's move lands, so the second tap still works
    const keep = this.o.premove && this.selected && map[this.selected] && map[this.selected][0] === this.o.premove.color ? this.selected : null;
    this.lastMove = opts.lastMove || null;
    this.checkSq = opts.check || null;
    this.selected = null;
    this.hints = {};
    this.dotLayer.replaceChildren();
    this._render((this.o.animate && opts.animate) ? opts.animate : []);
    this._dropped = null;
    if (keep && this.viewMap[keep]) { this.selected = keep; this._showDots(keep); }
    // a drag in progress carries on with the freshly drawn piece
    if (this._drag) {
      if (this.pieces[this._drag.from]) { this._drag.el = this.pieces[this._drag.from]; if (this._drag.moved) this._drag.el.classList.add('dragging'); }
      else this._cancelDrag();
    }
    this._refresh();
  }

  /** Draw the real position plus any queued premoves, reusing pieces that stay put. */
  _render(anims = []) {
    const map = this.premoves.length ? applyPremoves(this.pieceMap, this.premoves) : this.pieceMap;
    this.viewMap = map;
    const prev = this.pieces;
    const next = {};
    for (const sq of Object.keys(map)) {
      if (prev[sq] && prev[sq].dataset.p === map[sq]) { next[sq] = prev[sq]; delete prev[sq]; }
    }
    for (const sq of Object.keys(prev)) prev[sq].remove();
    for (const sq of Object.keys(map)) {
      if (next[sq]) continue;
      const el = h('div.piece', { class: 'p-' + map[sq] });
      el.dataset.p = map[sq]; el.dataset.sq = sq;
      this._place(el, sq);
      this.pieceLayer.append(el);
      next[sq] = el;
      const a = anims.find((x) => x.to === sq && x.from + x.to !== this._dropped);
      if (a) this._slide(el, a.from, a.to);
    }
    this.pieces = next;
  }

  /* ------------------------------------------------ premoves */
  _premoving() { const p = this.o.premove; return !!(p && p.active()); }
  _notifyPremoves() { if (this.o.onPremoveChange) this.o.onPremoveChange(this.premoves.length); }
  _deselect() { this.selected = null; this.dotLayer.replaceChildren(); this._refresh(); }

  _queuePremove(from, to) {
    const piece = this.viewMap[from];
    if (!piece) return;
    const promotion = piece[1] === 'p' && (to[1] === '8' || to[1] === '1') ? 'q' : undefined;   // premoved pawns become queens
    this.premoves.push({ from, to, promotion });
    this.selected = null; this.dotLayer.replaceChildren();
    this._render(); this._refresh(); this._notifyPremoves();
  }

  clearPremoves() {
    clearTimeout(this._premoveT);
    if (!this.premoves.length && !this._premoving()) return;
    const had = this.premoves.length;
    this.premoves = [];
    this._cancelDrag();
    this.selected = null; this.dotLayer.replaceChildren();
    this._render(); this._refresh();
    if (had) this._notifyPremoves();
  }

  /** Call when it becomes the player's turn: plays the oldest premove if it is still legal, otherwise drops them all. */
  playPremove(delay = 120) {
    clearTimeout(this._premoveT);
    if (!this.premoves.length) return;
    this._premoveT = setTimeout(async () => {
      if (!this.premoves.length || !this.el.isConnected || this._premoving()) return;
      const m = this.premoves[0];
      const ok = this.o.canSelect && this.o.canSelect(m.from);
      const t = ok && this.o.legalTargets && this.o.legalTargets(m.from).find((x) => x.to === m.to);
      if (!t) { this.clearPremoves(); return; }
      this.premoves.shift();
      this._notifyPremoves();
      const accepted = this.o.onMove ? await this.o.onMove({ from: m.from, to: m.to, promotion: t.promotion ? (m.promotion || 'q') : undefined }) : false;
      if (accepted === false) this.clearPremoves();
    }, delay);
  }

  _slide(el, from, to) {
    const a = this._pos(from), b = this._pos(to);
    el.style.transition = 'none';
    el.style.transform = `translate(${(a.x - b.x) * 100}%, ${(a.y - b.y) * 100}%)`;
    el.style.zIndex = 5;
    void el.offsetWidth;
    el.style.transition = 'transform .16s cubic-bezier(.3,.8,.4,1)';
    el.style.transform = 'translate(0,0)';
    setTimeout(() => { el.style.zIndex = ''; el.style.transition = ''; }, 200);
  }

  flip(v) {
    this.orientation = v || (this.orientation === 'w' ? 'b' : 'w');
    this._buildSquares();
    for (const sq of Object.keys(this.pieces)) this._place(this.pieces[sq], sq);
    this.setCoords(this.o.coords !== false);
    this._refresh();
  }

  _refresh() {
    for (const sq in this.sqEls) {
      const el = this.sqEls[sq];
      el.className = 'sq ' + (((FILES.indexOf(sq[0]) + (+sq[1] - 1)) % 2 === 0) ? 'dark' : 'light');
      if (this.lastMove && (sq === this.lastMove.from || sq === this.lastMove.to)) el.classList.add('last');
      if (this.selected === sq) el.classList.add('selected');
      if (this.checkSq === sq) el.classList.add('check');
      if (this.marks[sq]) el.classList.add('mark-' + this.marks[sq]);
      if (this.hints[sq]) el.classList.add('hint');
      if (this.flash[sq]) el.classList.add('flash');
    }
    for (const m of this.premoves) { this.sqEls[m.from].classList.add('premove'); this.sqEls[m.to].classList.add('premove', 'premove-to'); }
    this.badgeLayer.replaceChildren();
    for (const [sq, b] of Object.entries(this.badges)) {
      const el = h('div.badge', { style: { background: b.color } }, b.text);
      const { x, y } = this._pos(sq);
      el.style.left = (x + 1) * 12.5 + '%'; el.style.top = y * 12.5 + '%';
      this.badgeLayer.append(el);
    }
    this._drawArrows();
  }

  /* ------------------------------------------------ overlays */
  setMarks(marks) { this.marks = marks || {}; this._refresh(); }          // {sq: 'good'|'bad'|'warn'}
  setBadges(badges) { this.badges = badges || {}; this._refresh(); }      // {sq: {text,color}}
  setHint(sqs) { this.hints = {}; (sqs || []).forEach((s) => { this.hints[s] = true; }); this._refresh(); }
  setArrows(arrows) { this.arrows = arrows || []; this._drawArrows(); }   // [{from,to,color,opacity}]
  clearOverlays() { this.marks = {}; this.badges = {}; this.arrows = []; this.hints = {}; this._refresh(); }
  /** Replace arrows, marks and badges in one go (a single redraw). Any key may be left out to clear it. */
  setOverlay({ arrows, marks, badges } = {}) { this.arrows = arrows || []; this.marks = marks || {}; this.badges = badges || {}; this.hints = {}; this._refresh(); }
  /** Briefly pulse some squares (used when the coach mentions a square in its explanation). */
  flashSquares(sqs, ms = 1700) {
    clearTimeout(this._flashT);
    this.flash = {}; (sqs || []).forEach((q) => { if (q) this.flash[q] = true; });
    this._refresh();
    this._flashT = setTimeout(() => { this.flash = {}; this._refresh(); }, ms);
  }
  setCheck(sq) { this.checkSq = sq; this._refresh(); }

  _drawArrows() {
    const svg = this.arrowSvg;
    svg.replaceChildren();
    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    const idOf = (c) => 'ah' + String(c).replace(/[^a-z0-9]/gi, '');
    const colors = new Set(this.arrows.map((a) => a.color || '#7fb855'));
    colors.forEach((c) => {
      const m = document.createElementNS(ns, 'marker');
      m.setAttribute('id', idOf(c)); m.setAttribute('viewBox', '0 0 10 10'); m.setAttribute('refX', '6'); m.setAttribute('refY', '5');
      m.setAttribute('markerWidth', '3.2'); m.setAttribute('markerHeight', '3.2'); m.setAttribute('orient', 'auto');
      const p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M0,0 L10,5 L0,10 z'); p.setAttribute('fill', c);
      m.append(p); defs.append(m);
    });
    svg.append(defs);
    for (const a of this.arrows) {
      if (!a || !a.from || !a.to || a.from === a.to) continue;
      const c = a.color || '#7fb855';
      const f = this._pos(a.from), t = this._pos(a.to);
      const x1 = f.x + 0.5, y1 = f.y + 0.5;
      let x2 = t.x + 0.5, y2 = t.y + 0.5;
      const adx = Math.abs(t.x - f.x), ady = Math.abs(t.y - f.y);
      const knight = (adx === 1 && ady === 2) || (adx === 2 && ady === 1);
      // knights travel in an L (along the long side first) so the arrow never cuts through the pieces in between
      let pts = [[x1, y1], [x2, y2]];
      if (knight) pts = adx === 2 ? [[x1, y1], [x2, y1], [x2, y2]] : [[x1, y1], [x1, y2], [x2, y2]];
      // shorten the last leg so the head touches the target square instead of overshooting it
      const [px, py] = pts[pts.length - 2];
      const dx = x2 - px, dy = y2 - py, len = Math.hypot(dx, dy) || 1;
      const sh = 0.32;
      pts[pts.length - 1] = [x2 - (dx / len) * sh, y2 - (dy / len) * sh];
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M' + pts.map((q) => `${q[0].toFixed(3)},${q[1].toFixed(3)}`).join(' L'));
      path.setAttribute('fill', 'none'); path.setAttribute('stroke', c); path.setAttribute('stroke-width', a.width || 0.16);
      path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('opacity', a.opacity || 0.85); path.setAttribute('marker-end', `url(#${idOf(c)})`);
      if (a.dash) path.setAttribute('stroke-dasharray', '0.22 0.2');
      path.setAttribute('class', 'arrow-path');
      svg.append(path);
    }
  }

  _showDots(sq) {
    this.dotLayer.replaceChildren();
    if (!sq || !this.o.legalDots) return;
    if (this._premoving()) {
      for (const to of premoveTargets(this.viewMap, sq)) {
        const d = h('div.dot.pre', { class: this.viewMap[to] ? 'cap' : '' });
        this._place(d, to);
        this.dotLayer.append(d);
      }
      return;
    }
    if (!this.o.legalTargets) return;
    for (const t of this.o.legalTargets(sq)) {
      if (t.hidden) continue;
      const d = h('div.dot', { class: t.capture ? 'cap' : '' });
      this._place(d, t.to);
      this.dotLayer.append(d);
    }
  }

  /* ------------------------------------------------ interaction */
  setInteractive(v) { this.o.interactive = v; if (!v && !this._premoving()) { this.selected = null; this.dotLayer.replaceChildren(); this._refresh(); } }

  _bind() {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => this._down(e));
    window.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    window.addEventListener('pointercancel', () => this._cancelDrag());
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); this.clearPremoves(); });
    this._onEsc = (e) => { if (e.key === 'Escape' && this.premoves.length) this.clearPremoves(); };
    window.addEventListener('keydown', this._onEsc);
  }

  _down(e) {
    if (e.button > 0) return;
    if (this.squareMode) { const q = this._sqFromEvent(e); if (q) { e.preventDefault(); this.squareMode(q); } return; }
    if (this.promoEl) return;
    const sq = this._sqFromEvent(e);
    if (!sq) return;
    if (this._premoving()) { this._downPremove(e, sq); return; }
    if (!this.o.interactive) return;
    if (this.premoves.length) this.clearPremoves();   // the player is moving by hand: forget anything still queued
    const piece = this.pieceMap && this.pieceMap[sq];
    // second tap on a target square completes a move
    if (this.selected && this.selected !== sq) {
      const t = this.o.legalTargets && this.o.legalTargets(this.selected).find((x) => x.to === sq);
      if (t) { this._attempt(this.selected, sq, t); return; }
    }
    if (piece && this.o.canSelect && this.o.canSelect(sq)) {
      const wasSelected = this.selected === sq;
      this.selected = sq;
      this._showDots(sq);
      this._refresh();
      this._drag = { from: sq, startX: e.clientX, startY: e.clientY, moved: false, wasSelected, el: this.pieces[sq], pid: e.pointerId };
      e.preventDefault();
    } else {
      this.selected = null; this.dotLayer.replaceChildren(); this._refresh();
    }
  }

  _downPremove(e, sq) {
    if (this.selected && this.selected !== sq && premoveTargets(this.viewMap, this.selected).includes(sq)) {
      e.preventDefault(); this._queuePremove(this.selected, sq); return;
    }
    const piece = this.viewMap[sq];
    if (piece && piece[0] === this.o.premove.color) {
      const wasSelected = this.selected === sq;
      this.selected = sq;
      this._showDots(sq);
      this._refresh();
      this._drag = { from: sq, startX: e.clientX, startY: e.clientY, moved: false, wasSelected, el: this.pieces[sq], pid: e.pointerId, pre: true };
      e.preventDefault();
    } else if (this.premoves.length) {
      this.clearPremoves();   // tapping empty space cancels
    } else {
      this._deselect();
    }
  }

  _move(e) {
    const d = this._drag;
    if (!d) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved && dist > 6) {
      d.moved = true;
      d.el.classList.add('dragging');
      this.ghost.className = 'piece ghost p-' + this.viewMap[d.from];
      this.ghost.style.display = 'block';
    }
    if (d.moved) {
      const rect = this.el.getBoundingClientRect();
      const size = rect.width / 8;
      this.ghost.style.width = size * 1.15 + 'px'; this.ghost.style.height = size * 1.15 + 'px';
      this.ghost.style.left = (e.clientX - rect.left - size * 0.575) + 'px';
      this.ghost.style.top = (e.clientY - rect.top - size * 0.7) + 'px';
      const over = this._sqFromEvent(e);
      for (const s in this.sqEls) this.sqEls[s].classList.toggle('over', s === over);
    }
  }

  _up(e) {
    const d = this._drag;
    if (!d) return;
    this._drag = null;
    d.el.classList.remove('dragging');
    this.ghost.style.display = 'none';
    for (const s in this.sqEls) this.sqEls[s].classList.remove('over');
    if (d.moved) {
      const to = this._sqFromEvent(e);
      // dragged while the opponent was to move (their reply may have landed mid-drag: then it is an ordinary move)
      if (d.pre && this._premoving()) {
        if (to && to !== d.from && premoveTargets(this.viewMap, d.from).includes(to)) this._queuePremove(d.from, to);
        else this._deselect();
        return;
      }
      if (to && to !== d.from) {
        const t = this.o.legalTargets && this.o.legalTargets(d.from).find((x) => x.to === to);
        if (t) { this._dropped = d.from + to; this._attempt(d.from, to, t); return; }
      }
      this.selected = null; this.dotLayer.replaceChildren(); this._refresh();
    } else if (d.wasSelected) {
      this.selected = null; this.dotLayer.replaceChildren(); this._refresh();
    }
  }
  _cancelDrag() { if (this._drag) { this._drag.el.classList.remove('dragging'); this._drag = null; this.ghost.style.display = 'none'; } }

  async _attempt(from, to, t) {
    let promotion;
    if (t.promotion) promotion = this.o.autoQueen ? 'q' : await this._askPromotion(to, this.pieceMap[from][0]);
    if (t.promotion && !promotion) { this.selected = null; this.dotLayer.replaceChildren(); this._refresh(); return; }
    this.selected = null; this.dotLayer.replaceChildren();
    let ok = true;
    if (this.o.onMove) ok = await this.o.onMove({ from, to, promotion });
    if (ok === false) { this._refresh(); this._shake(); }
  }

  _shake() { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
  shake() { this._shake(); }

  _askPromotion(to, color) {
    return new Promise((resolve) => {
      const { x, y } = this._pos(to);
      const down = y === 0;       // menu grows away from the edge
      const menu = h('div.promo');
      const opts = ['q', 'n', 'r', 'b'];
      opts.forEach((p, i) => {
        const b = h('button.promo-btn', { 'aria-label': p, onclick: (ev) => { ev.stopPropagation(); close(p); } }, h('div.piece', { class: 'p-' + color + p }));
        b.style.left = x * 12.5 + '%';
        b.style.top = (down ? y + i : y - i) * 12.5 + '%';
        menu.append(b);
      });
      const shade = h('div.promo-shade', { onclick: () => close(null) });
      const close = (v) => { shade.remove(); menu.remove(); this.promoEl = null; resolve(v); };
      this.promoEl = menu;
      this.el.append(shade, menu);
    });
  }

  destroy() { clearTimeout(this._premoveT); this.premoves = []; window.removeEventListener('keydown', this._onEsc); this.el.remove(); }
}

/** A small "cancel premove" button for a game's status line. */
export function premoveChip(board) {
  const n = board.premoves.length;
  return h('button.premove-chip', { type: 'button', onclick: () => board.clearPremoves() }, n > 1 ? `${n} premoves · cancel` : 'Premove set · cancel');
}

/** Vertical evaluation bar. update(whitePct 0..100, label) */
export class EvalBar {
  constructor(flipped = false) {
    this.fill = h('div.eval-fill');
    this.label = h('span.eval-label', '0.0');
    this.el = h('div.eval-bar', this.fill, this.label);
    this.flipped = flipped;
    this.update(50, '0.0');
  }
  setFlipped(f) { this.flipped = f; this.el.classList.toggle('flipped', f); }
  update(whitePct, label) {
    this.fill.style.height = whitePct + '%';
    this.label.textContent = label;
    this.label.classList.toggle('top', whitePct < 50);
    this.el.classList.toggle('flipped', this.flipped);
  }
}
