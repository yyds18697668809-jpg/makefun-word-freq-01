import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";

const name = readdirSync("/input")[0];
const buf = readFileSync("/input/" + name);
const n = buf.length;

// Open-addressing byte table: slots hold offset/length/count/hash of the
// first occurrence; a hit is confirmed by comparing the bytes, so hash
// collisions never merge distinct words. Starts small (cheap to zero and
// to scan for the top 10) and doubles if the load factor passes 0.7.
let cap = 1024;
while (cap < n / 12 && cap < 1 << 19) cap <<= 1;
let mask = cap - 1;
let offs = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let cnts = new Int32Array(cap);
let tags = new Uint32Array(cap);
let distinct = 0;

function grow() {
  const oOffs = offs, oLens = lens, oCnts = cnts, oTags = tags, oCap = cap;
  cap <<= 1; mask = cap - 1;
  offs = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  cnts = new Int32Array(cap);
  tags = new Uint32Array(cap);
  for (let s = 0; s < oCap; s++) {
    const o = oOffs[s];
    if (o === -1) continue;
    let slot = oTags[s] & mask;
    while (offs[slot] !== -1) slot = (slot + 1) & mask;
    offs[slot] = o; lens[slot] = oLens[s]; cnts[slot] = oCnts[s]; tags[slot] = oTags[s];
  }
}

let i = 0;
while (i < n) {
  const c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 2166136261;
  while (i < n) {
    const b = buf[i];
    if (b < 97 || b > 122) break;
    h = Math.imul(h ^ b, 16777619);
    i++;
  }
  const len = i - start;
  h >>>= 0;
  let slot = h & mask;
  for (;;) {
    const o = offs[slot];
    if (o === -1) {
      offs[slot] = start; lens[slot] = len; cnts[slot] = 1; tags[slot] = h;
      if (++distinct > cap * 0.7) grow();
      break;
    }
    if (tags[slot] === h && lens[slot] === len) {
      let same = true;
      for (let k = 0; k < len; k++) {
        if (buf[o + k] !== buf[start + k]) { same = false; break; }
      }
      if (same) { cnts[slot]++; break; }
    }
    slot = (slot + 1) & mask;
  }
}

// Bounded top-10 selection: count descending, then word ascending.
function lexLess(o1, l1, o2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const a = buf[o1 + k], b = buf[o2 + k];
    if (a !== b) return a < b;
  }
  return l1 < l2;
}

const topO = [], topL = [], topC = [];
for (let s = 0; s < cap; s++) {
  const o = offs[s];
  if (o === -1) continue;
  const c = cnts[s], l = lens[s];
  if (topC.length === 10) {
    const lastC = topC[9];
    if (c < lastC) continue;
    if (c === lastC && !lexLess(o, l, topO[9], topL[9])) continue;
  }
  let pos = topC.length;
  while (pos > 0) {
    const pc = topC[pos - 1];
    if (pc > c) break;
    if (pc === c && lexLess(topO[pos - 1], topL[pos - 1], o, l)) break;
    pos--;
  }
  topO.splice(pos, 0, o); topL.splice(pos, 0, l); topC.splice(pos, 0, c);
  if (topC.length > 10) { topO.pop(); topL.pop(); topC.pop(); }
}

let out = "";
for (let k = 0; k < topC.length; k++) {
  out += buf.toString("latin1", topO[k], topO[k] + topL[k]) + " " + topC[k] + "\n";
}
mkdirSync("/output", { recursive: true });
writeFileSync("/output/" + name.replace(/\.in$/, ".out"), out);
