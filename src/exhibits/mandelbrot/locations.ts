import type { PlaneView } from '../../gl/view';
import type { Localized } from '../../i18n/lang';

export const HOME: PlaneView = { cx: -0.62, cy: 0, scale: 1.68 };

export interface Location {
  id: string;
  name: Localized;
  view: PlaneView;
}

export const locations: Location[] = [
  { id: 'home', name: { ru: 'Целиком', en: 'Full set' }, view: HOME },
  { id: 'seahorse', name: { ru: 'Морские коньки', en: 'Seahorse valley' }, view: { cx: -0.7453, cy: 0.1127, scale: 0.0065 } },
  { id: 'elephant', name: { ru: 'Долина слонов', en: 'Elephant valley' }, view: { cx: 0.2855, cy: 0.0107, scale: 0.0105 } },
  { id: 'minibrot', name: { ru: 'Маленькая копия', en: 'Mini copy' }, view: { cx: -1.7548776, cy: 0, scale: 0.021 } },
  { id: 'spiral', name: { ru: 'Двойная спираль', en: 'Double spiral' }, view: { cx: -0.743643887037151, cy: 0.13182590420533, scale: 1.3e-5 } },
  { id: 'deep', name: { ru: 'Глубина ×10⁹', en: 'Depth ×10⁹' }, view: { cx: -0.7436438870371587, cy: 0.131825904205312, scale: 1.2e-9 } },
];
