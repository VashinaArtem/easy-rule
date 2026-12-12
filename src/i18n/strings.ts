import type { Localized } from './lang';

/** Shell strings. Exhibit-specific strings live next to each exhibit. */
export const S = {
  site: { ru: 'Простое правило', en: 'Easy Rule' },
  hall: { ru: 'Зал', en: 'Hall' },
  youAreHere: { ru: 'Вы здесь', en: 'You are here' },
  route: { ru: 'Маршрут выставки', en: 'Exhibition route' },
  back: { ru: 'Назад', en: 'Back' },
  next: { ru: 'Дальше', en: 'Next' },
  toLobby: { ru: 'В фойе', en: 'To lobby' },
  endOfRoute: { ru: 'Конец маршрута', en: 'End of route' },
  loading: { ru: 'Работа загружается…', en: 'Loading work…' },
  aboutWork: { ru: 'Об этой работе', en: 'About this work' },
  collapse: { ru: 'Свернуть', en: 'Collapse' },
  understand: { ru: 'Понять', en: 'Understand' },
  explore: { ru: 'Исследовать', en: 'Explore' },
  close: { ru: 'Закрыть', en: 'Close' },
  howTo: { ru: 'Как трогать', en: 'How to touch' },
  language: { ru: 'Язык', en: 'Language' },
  skip: { ru: 'К содержанию', en: 'Skip to content' },
  creatorRole: { ru: 'Концепция и реализация', en: 'Concept and implementation' },
  retiredTitle: { ru: 'Этот экспонат больше не входит в выставку', en: 'This work is no longer part of the exhibition' },
  retiredLink: { ru: 'Перейти в зал', en: 'Go to hall' },
  cannotRun: { ru: 'Эта работа не может работать в вашем браузере.', en: 'This work cannot run in your browser.' },
  cannotRunHint: {
    ru: 'Попробуйте свежий Chrome, Safari, Firefox или Edge с включённым аппаратным ускорением.',
    en: 'Try a recent Chrome, Safari, Firefox, or Edge with hardware acceleration enabled.',
  },
} satisfies Record<string, Localized>;
