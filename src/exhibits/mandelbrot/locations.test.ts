import { describe, expect, it } from 'vitest';
import { FLOAT_LIMIT } from '../escape-time/renderer';
import { HOME, locations } from './locations';

describe('Mandelbrot landmarks', () => {
  it('keeps the spiral and deep view distinct even on float32 devices', () => {
    const spiral = locations.find((loc) => loc.id === 'spiral')!.view;
    const deep = locations.find((loc) => loc.id === 'deep')!.view;
    expect(spiral.scale).toBeGreaterThanOrEqual(FLOAT_LIMIT);
    expect(Math.hypot(spiral.cx - deep.cx, spiral.cy - deep.cy)).toBeGreaterThan(spiral.scale + FLOAT_LIMIT);
    expect(HOME.scale / deep.scale).toBeCloseTo(1e9);
  });
});
