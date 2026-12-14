import type { Localized } from '../../i18n/lang';
import { themes } from '../../theme/halls';

export interface EscapePalette {
  id: string;
  name: Localized;
  /** 'print' renders engraving-style ink on paper with a distance-estimated halo (Hall I default). */
  mode?: 'bands' | 'print';
  /** Cyclic gradient; the first stop is the colour far from the set (paper in 'print' mode). */
  stops: string[];
  inside: string;
  edge: string;
  edgeAmount: number;
  halo?: string;
  gold?: string;
}

const inf = themes.infinity;

export const palettes: EscapePalette[] = [
  {
    id: 'print',
    name: { ru: 'Оттиск', en: 'Print' },
    mode: 'print',
    stops: [inf.wall, '#E4E7EE', '#C8D0F5', inf.materials.halo, '#B4BFE8'],
    inside: inf.ink,
    edge: inf.ink,
    edgeAmount: 0.94,
    halo: inf.materials.halo,
    gold: inf.materials.gold,
  },
  {
    id: 'cobalt',
    name: { ru: 'Классика', en: 'Classic' },
    stops: ['#0b1024', '#16236e', '#2e47f5', '#a9b6ff', '#f4e6bd', '#c58d3f', '#43202a'],
    inside: '#04060d',
    edge: '#fff6dc',
    edgeAmount: 0.55,
  },
  {
    id: 'pearl',
    name: { ru: 'Жемчуг', en: 'Pearl' },
    stops: ['#0d0f20', '#3a2e69', '#9c78c4', '#f0c9d9', '#dff3ec', '#71b5b5', '#1a3949'],
    inside: '#06060c',
    edge: '#ffffff',
    edgeAmount: 0.45,
  },
  {
    id: 'ember',
    name: { ru: 'Угли', en: 'Ember' },
    stops: ['#0a0a12', '#3b0f1c', '#a3261e', '#f08a24', '#ffe3a1', '#6a5a8c', '#141329'],
    inside: '#020203',
    edge: '#ffe9c4',
    edgeAmount: 0.5,
  },
  {
    id: 'ink',
    name: { ru: 'Тушь', en: 'Ink' },
    stops: [themes.lobby.wall, '#f1ead6', '#e3decb', '#c4c6bc', '#efeadb'],
    inside: themes.lobby.ink,
    edge: themes.lobby.ink,
    edgeAmount: 0.92,
  },
];

export const hallPalettes = palettes.filter((p) => p.id !== 'ink');
export const paletteIds = palettes.map((p) => p.id);

export function getPalette(id: string): EscapePalette {
  return palettes.find((p) => p.id === id) ?? palettes[0];
}
