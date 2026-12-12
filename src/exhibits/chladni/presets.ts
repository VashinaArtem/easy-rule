import type { Localized } from '../../i18n/lang';
import { DEFAULT_SOURCE, modeFrequency } from './math';

export interface ChladniPreset {
  id: string;
  name: Localized;
  note: Localized;
  f: number;
  source: [number, number];
  /** Second tone, Hz above the first, with its relative level. */
  second?: { df: number; level: number };
  zeta?: number;
  force?: number;
}

/**
 * Sources were searched on a 0.02 grid: the coinciding modes carry > 90% of the response
 * and share it nearly equally.
 */
export const presets: ChladniPreset[] = [
  {
    id: 'rose',
    name: { ru: 'Роза — 1333 Гц', en: 'Rose — 1333 Hz' },
    note: { ru: 'три формы сразу', en: 'three shapes at once' },
    f: modeFrequency(5, 5),
    source: [0.5, 0.33],
  },
  {
    id: 'four',
    name: { ru: 'Четыре формы — 1733 Гц', en: 'Four shapes — 1733 Hz' },
    note: { ru: 'четыре моды', en: 'four modes' },
    f: modeFrequency(4, 7),
    source: [0.4, 0.6],
  },
  {
    id: 'grid',
    name: { ru: 'Сетка — прямые линии', en: 'Grid — straight lines' },
    note: { ru: 'одна форма', en: 'one shape' },
    f: modeFrequency(4, 4),
    source: [0.375, 0.375],
    // (3,5) and (5,3) lie only 6% higher. Their share grows with the force but not with 1/ζ,
    // so a weak drive on a quieter plate keeps the lines unbroken at the same peak level.
    zeta: 0.003,
    force: 0.06,
  },
  {
    id: 'first',
    name: { ru: 'Первый резонанс — 53 Гц', en: 'First resonance — 53 Hz' },
    note: { ru: 'один горб', en: 'one hump' },
    f: modeFrequency(1, 1),
    source: DEFAULT_SOURCE,
  },
  {
    id: 'between',
    name: { ru: 'Между резонансами', en: 'Between resonances' },
    note: { ru: 'фигуры нет', en: 'no figure' },
    f: Math.sqrt(modeFrequency(3, 6) * modeFrequency(5, 5)),
    source: DEFAULT_SOURCE,
  },
  {
    id: 'beats',
    name: { ru: 'Биение', en: 'Beats' },
    note: { ru: 'рисунок дышит', en: 'the pattern breathes' },
    f: modeFrequency(3, 4),
    source: DEFAULT_SOURCE,
    second: { df: 0.6, level: 1 },
  },
];

export const DEFAULT_PRESET = presets[0];
