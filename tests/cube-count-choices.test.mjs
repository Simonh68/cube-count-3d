import assert from 'node:assert/strict';
import test from 'node:test';
import { makePuzzle } from '../puzzle.js';

test('each level offers four feasible counts and builds exactly the chosen stack', t => {
  // A repeatable run checks all 16 combinations of answer rank and button position.
  let seed = 417;
  const originalRandom = Math.random;
  t.after(() => { Math.random = originalRandom; });
  Math.random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (const [size, minimum] of [[3, 8], [4, 20], [5, 40], [7, 100]]) {
    const frequencies = Array.from({length: 4}, () => Array(4).fill(0));
    for (let round = 0; round < 1600; round++) {
      const { heights, total, cubes, choices } = makePuzzle(size);
      assert.equal(choices.length, 4);
      assert.equal(new Set(choices).size, 4);
      assert.ok(choices.every(n => Number.isInteger(n) && n >= minimum && n <= size ** 3));
      const sorted = [...choices].sort((a, b) => a - b);
      assert.ok(sorted.slice(1).every((n, i) => n - sorted[i] <= Math.ceil(size / 2)));
      assert.ok(choices.includes(total));
      frequencies[sorted.indexOf(total)][choices.indexOf(total)]++;
      assert.equal(cubes.length, total);
      assert.equal(heights.flat().reduce((a, b) => a + b, 0), total);
      heights.forEach((column, x) => column.forEach((h, z) => {
        assert.ok(Number.isInteger(h) && h >= 0 && h <= size);
        if (x) assert.ok(h <= heights[x - 1][z]);
        if (z) assert.ok(h <= column[z - 1]);
      }));
    }
    for (const count of frequencies.flat()) assert.ok(count >= 60 && count <= 145);
  }
});
