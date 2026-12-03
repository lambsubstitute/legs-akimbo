import test from 'node:test';
import assert from 'node:assert/strict';
import { add, parse, cleanName, escape, label } from '../scores.js';
const run = (name, dist, time = null) => ({ name, dist, time });

test('sorts by distance, finishers first, fastest finisher top', () => {
  let rows = [];
  for (const r of [run('A', 5), run('B', 9), run('C', 100, 70), run('D', 100, 60)]) rows = add(rows, r).rows;
  assert.deepEqual(rows.map(r => r.name), ['D', 'C', 'B', 'A']);
  assert.equal(label(rows[0]), '60.0 s'); assert.equal(label(rows[3]), '5.0 m');
});
test('keeps one best run per person, ignoring capitals', () => {
  let { rows } = add([], run('Keith', 8));
  assert.equal(add(rows, run('keith', 3)).rank, 0);
  const r = add(rows, run('keith', 10));
  assert.equal(r.rank, 1); assert.equal(r.rows.length, 1);
});
test('keeps ten rows, and zero or backwards runs never count', () => {
  let rows = [];
  for (let i = 1; i <= 12; i++) rows = add(rows, run('P' + i, i)).rows;
  assert.equal(rows.length, 10); assert.equal(rows[9].dist, 3);
  assert.equal(add(rows, run('low', 1)).rank, 0);
  assert.equal(add([], run('back', -2)).rank, 0);
});
test('bad saved data is ignored', () => {
  for (const t of [null, '', '{', '{}', '[null,1,{"name":"x"}]']) assert.deepEqual(parse(t), []);
  assert.equal(parse('[{"name":"Al","dist":4,"time":"x"}]')[0].time, null);
});
test('names are tidied and made safe', () => {
  assert.equal(cleanName('  Big   Dan  '), 'Big Dan');
  assert.equal(cleanName('abcdefghijklmnop').length, 12);
  assert.equal(cleanName('   '), '');
  assert.equal(escape('<b>&"'), '&#60;b&#62;&#38;&#34;');
});
