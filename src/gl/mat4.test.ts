import { describe, expect, it } from 'vitest';
import { invert, lookAt, multiply, perspective, transform } from './mat4';

describe('mat4', () => {
  it('invert gives the identity with the original', () => {
    const m = multiply(perspective(0.6, 1.5, 0.1, 10), lookAt([0.3, -2, 1.4], [0, 0.1, 0], [0, 0, 1]));
    const id = multiply(m, invert(m));
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) expect(id[c * 4 + r]).toBeCloseTo(c === r ? 1 : 0, 5);
  });

  it('transform matches column-major multiplication', () => {
    const m = lookAt([1, 2, 3], [0, 0, 0], [0, 0, 1]);
    const v = transform(m, [1, 2, 3, 1]);
    expect(v[0]).toBeCloseTo(0, 6);
    expect(v[1]).toBeCloseTo(0, 6);
    expect(v[2]).toBeCloseTo(0, 6);
  });
});
