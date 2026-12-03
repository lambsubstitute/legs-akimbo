// High score rules. No page code, so Node can test it.
export const MAX_NAME = 12, MAX_ROWS = 10;

export function cleanName(s) {
  return [...String(s ?? '').normalize('NFC').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME).join('').trim();
}
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
// Further is better. Between finishers, faster is better.
export function better(a, b) {
  if (a.time !== null && b.time !== null) return b.time - a.time;
  if ((a.time !== null) !== (b.time !== null)) return a.time !== null ? 1 : -1;
  return a.dist - b.dist;
}
const sorted = rows => [...rows].sort((a, b) => better(b, a)).slice(0, MAX_ROWS);

export function parse(text) {
  let rows; try { rows = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  let out = [];
  for (const r of rows) {
    const name = cleanName(r?.name);
    if (name && Number.isFinite(r.dist) && r.dist > 0) out = add(out, { name, dist: r.dist, time: Number.isFinite(r.time) && r.time > 0 ? r.time : null }).rows;
  }
  return out;
}
// Keeps each person's best run. rank is 1-based, or 0 when this run did not change the table.
export function add(rows, run) {
  const old = rows.find(r => same(r.name, run.name));
  if (!(run.dist > 0.05) || (old && better(run, old) <= 0)) return { rows, rank: 0 };
  const next = sorted([...rows.filter(r => r !== old), run]);
  return { rows: next, rank: next.indexOf(run) + 1 };
}
export const label = r => r.time !== null ? `${r.time.toFixed(1)} s` : `${r.dist.toFixed(1)} m`;
export const escape = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
