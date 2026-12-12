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
    name: { ru: 'Роза', en: 'Rose' },
    note: { ru: '1333 Гц: три формы на одной частоте', en: '1333 Hz: three shapes at one frequency' },
    f: modeFrequency(5, 5),
    source: [0.5, 0.33],
  },
  {
    id: 'four',
    name: { ru: 'Четыре формы', en: 'Four shapes' },
    note: { ru: '1733 Гц: (1,8), (8,1), (4,7), (7,4)', en: '1733 Hz: (1,8), (8,1), (4,7), (7,4)' },
    f: modeFrequency(4, 7),
    source: [0.4, 0.6],
  },
  {
    id: 'grid',
    name: { ru: 'Сетка', en: 'Grid' },
    note: { ru: 'Одна форма (4,4): прямые линии', en: 'A single shape (4,4): straight lines' },
    f: modeFrequency(4, 4),
    source: [0.375, 0.375],
    // (3,5) and (5,3) lie only 6% higher. Their share grows with the force but not with 1/ζ,
    // so a weak drive on a quieter plate keeps the lines unbroken at the same peak level.
    zeta: 0.003,
    force: 0.06,
  },
  {
    id: 'first',
    name: { ru: 'Первый резонанс', en: 'First resonance' },
    note: { ru: '53 Гц: вся пластина — один горб', en: '53 Hz: the whole plate is one hump' },
    f: modeFrequency(1, 1),
    source: DEFAULT_SOURCE,
  },
  {
    id: 'between',
    name: { ru: 'Между резонансами', en: 'Between resonances' },
    note: { ru: 'Песок дрожит, но фигуры нет', en: 'The sand trembles, but there is no figure' },
    f: Math.sqrt(modeFrequency(3, 6) * modeFrequency(5, 5)),
    source: DEFAULT_SOURCE,
  },
  {
    id: 'beats',
    name: { ru: 'Биения', en: 'Beats' },
    note: { ru: 'Два тона в 0,6 Гц друг от друга: рисунок дышит', en: 'Two tones 0.6 Hz apart: the pattern breathes' },
    f: modeFrequency(3, 4),
    source: DEFAULT_SOURCE,
    second: { df: 0.6, level: 1 },
  },
];

export const DEFAULT_PRESET = presets[0];
