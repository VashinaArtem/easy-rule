import type { Text } from '../i18n/lang';

export type GuideDemoKind =
  | 'draw-loop'
  | 'drag-handle'
  | 'paint-trail'
  | 'drag-orbit'
  | 'pinch-zoom'
  | 'scrub-x';

export interface ExhibitGuideData {
  /** Short one-shot invitation pill on the canvas; disappears on first interaction. */
  cue: Text;
  /** Animated ghost-cursor gesture demo shown when the user clicks "? Гид". */
  demo: GuideDemoKind;
  /** Short caption right next to the ghost cursor demo. */
  demoLabel: Text;
  /** Glass callout near the live formula (bottom-left). */
  formula?: Text;
  /** Glass callout near the collapsible Controls panel (top-right). */
  controls: Text;
  /** Glass callout near the single primary bottom action button. */
  action: Text;
}

export const exhibitGuides: Record<string, ExhibitGuideData> = {
  mandelbrot: {
    cue: { ru: 'Приближайте край фигуры — граница бесконечна', en: 'Zoom into the edge — the boundary never ends' },
    demo: 'pinch-zoom',
    demoLabel: { ru: 'Приближайте и тяните край множества', en: 'Zoom & pan along the boundary' },
    formula: { ru: 'Тяните масштаб влево-вправо, чтобы быстро пролететь вглубь', en: 'Drag the zoom number to dive quickly' },
    controls: { ru: 'Нажимайте на мини-превью красивых мест — камера плавно перелетит туда', en: 'Tap any landmark thumbnail to fly there' },
    action: { ru: '«Следующее место» — автополёт по главным чудесам Мандельброта', en: '“Next landmark” flies to the next highlight' },
  },
  julia: {
    cue: { ru: 'Двигайте точку на карте Мандельброта — узор оживёт', en: 'Drag the dot on the Mandelbrot map to reshape the pattern' },
    demo: 'pinch-zoom',
    demoLabel: { ru: 'Приближайте и двигайте узор Жюлиа', en: 'Zoom & pan the Julia pattern' },
    formula: { ru: 'Числа c можно тянуть влево-вправо или вписать вручную', en: 'Drag or type c directly here' },
    controls: { ru: 'Водите точкой по карте Мандельброта, выбирайте пресеты и палитры', en: 'Drag across the Mandelbrot map & pick presets here' },
    action: { ru: '«Авто-прогулка» плавно ведёт c вдоль границы — узор переливается сам', en: '“Auto-walk” glides c along the boundary live' },
  },
  newton: {
    cue: { ru: 'Схватите любой цветной шарик-корень и перетащите по экрану', en: 'Grab any colored root ring and drag it across the screen' },
    demo: 'drag-handle',
    demoLabel: { ru: 'Возьмите цветной кружок и потяните его', en: 'Grab a colored ring and drag it' },
    formula: { ru: 'Потяните шаг a от 1, чтобы искривить границы бассейнов', en: 'Scrub step a away from 1 to warp borders' },
    controls: { ru: 'Здесь можно убрать корень, выровнять симметрично и крутить шаг a', en: 'Remove roots, reset symmetry, and tune step a here' },
    action: { ru: '«Добавить корень» сразу добавляет новый цвет и усложняет узор', en: '“Add root” adds a new color & richer boundary' },
  },
  'domain-coloring': {
    cue: { ru: 'Подтяните чёрный кружок (нуль) к кольцу (полюсу)', en: 'Drag a dark dot (zero) onto an open ring (pole)' },
    demo: 'drag-handle',
    demoLabel: { ru: 'Потяните кружок-нуль к кольцу-полюсу', en: 'Drag a zero dot toward a pole ring' },
    formula: { ru: 'Координаты точки можно точно подкрутить прямо здесь', en: 'Fine-tune coordinates directly here' },
    controls: { ru: 'Выбор функции, добавление нулей/полюсов и линии уровня', en: 'Switch functions, add zeros/poles, and toggle contours' },
    action: { ru: 'Листайте известные комплексные функции в один клик', en: 'Cycle iconic complex functions in one click' },
  },
  apollonian: {
    cue: { ru: 'Нажмите в щель между кругами, чтобы нырнуть вглубь', en: 'Tap any gap between circles to dive deeper' },
    demo: 'pinch-zoom',
    demoLabel: { ru: 'Кликните в щель или приблизьте колесом', en: 'Tap a gap or zoom into the lace' },
    formula: { ru: 'Кнопки «−» и «+» рядом с n добавляют и убирают слои кругов', en: 'Use “−” and “+” next to n to add or remove layers' },
    controls: { ru: 'Пресеты, автоглубина, подписи целых кривизн и сброс вида', en: 'Presets, auto-depth, curvature labels, and reset view' },
    action: { ru: 'Переключите стартовую тройку кругов в один клик', en: 'Switch the starting triple of circles in one click' },
  },
  lorenz: {
    cue: { ru: 'Вращайте фигуру · нажмите «Две бабочки» для эффекта бабочки', en: 'Orbit the sculpture · press “Two butterflies” for chaos' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Тяните экран, чтобы вращать 3D-аттрактор', en: 'Drag to orbit the 3D attractor' },
    formula: { ru: 'Опустите ρ ниже 24,74 — хаос исчезнет, и облако успокоится', en: 'Drag ρ below 24.74 — chaos collapses to calm points' },
    controls: { ru: 'Пауза, заново, параметры σ, ρ, β, скорость и точки покоя', en: 'Pause, restart, σ, ρ, β, speed, and fixed points' },
    action: { ru: '«Две бабочки» запускают два облака в 0,00001 друг от друга — смотри, как разойдутся!', en: '“Two butterflies” shows two nearly identical paths diverge!' },
  },
  'gray-scott': {
    cue: { ru: 'Зажмите и проведите по экрану — вы рисуете реагент', en: 'Press and drag across the screen to paint reagent' },
    demo: 'paint-trail',
    demoLabel: { ru: 'Проведите пальцем или мышью прямо по полю', en: 'Paint across the field with your cursor' },
    formula: { ru: 'Тяните подпитку F и распад k прямо в формуле', en: 'Scrub feed F and kill k right in the formula' },
    controls: { ru: 'Карта узоров F–k, «Новый посев», готовые пресеты, кисть и пауза', en: 'F–k pattern map, Reseed, presets, brush, and pause' },
    action: { ru: '«Следующий узор» мгновенно засевает новый живой тип реакции', en: '“Next pattern” reseeds a fresh reaction pattern right away' },
  },
  cellular: {
    cue: { ru: 'Проведите по экрану — вы кормите организм или рисуете клетки', en: 'Drag across the field to feed the organism or draw cells' },
    demo: 'paint-trail',
    demoLabel: { ru: 'Проведите по полю, чтобы добавить материю', en: 'Drag across the field to add living matter' },
    formula: { ru: 'Тяните μ и σ — организм начнёт сжиматься, плыть или делиться', en: 'Scrub μ and σ to see the organism morph' },
    controls: { ru: 'Переключение 3 миров (Lenia, Conway, Частицы), пауза, кисть и сохранение', en: 'Switch 3 worlds (Lenia, Conway, Particles), pause & tools' },
    action: { ru: '«Следующий мир» переключает между Lenia, Conway и частицами', en: '“Next world” cycles Lenia, Conway, and Particle Lenia' },
  },
  attractors: {
    cue: { ru: 'Ведите по холсту или жмите на золотую точку справа', en: 'Drag the canvas or tap a gold dot on the right' },
    demo: 'scrub-x',
    demoLabel: { ru: 'Плавно ведите по холсту, чтобы гнуть шёлк', en: 'Drag slowly across the canvas to fold the silk' },
    formula: { ru: 'Любой из коэффициентов a, b, c, d меняется прямо здесь', en: 'Scrub any of a, b, c, d directly here' },
    controls: { ru: 'Золотые точки на карте — живые узоры! Также смена Бумага/Уголь и семейство', en: 'Gold dots mark rich attractors, plus Paper/Charcoal look' },
    action: { ru: '«Следующий узор» мгновенно перекладывает новый шёлковый аттрактор', en: '“Next pattern” jumps straight to the next silk attractor' },
  },
  physarum: {
    cue: { ru: 'Нарисуйте 2–3 точки — живая сеть сама проложит мосты', en: 'Draw 2–3 dots — the living network bridges them' },
    demo: 'paint-trail',
    demoLabel: { ru: 'Поставьте точки или линию — сеть свяжет их', en: 'Paint spots or lines — agents weave bridges' },
    formula: { ru: 'Тяните дальность взгляда, поворот и время жизни следа', en: 'Scrub sensor reach, turn angle, and trail life' },
    controls: { ru: 'Пресеты, новый посев, пауза, угол сенсоров и скорость', en: 'Presets, reseed, pause, sensor angle, and speed' },
    action: { ru: '«Следующий узор» переключает Сосуды, Лабиринт и Острова', en: '“Next pattern” cycles Vessels, Maze, and Islands' },
  },
  growth: {
    cue: { ru: 'Нарисуйте замкнутую петлю на экране — она вырастет в коралл', en: 'Draw any closed loop on screen — it grows into coral' },
    demo: 'draw-loop',
    demoLabel: { ru: 'Нарисуйте замкнутую фигуру одним движением!', en: 'Draw any closed shape in one stroke!' },
    formula: { ru: 'Тяните скорость роста и жёсткость, чтобы менять форму складок', en: 'Scrub growth rate and stiffness to shape the folds' },
    controls: { ru: 'Пауза, стартовые фигуры (Круг, Овал, Трилистник), кольца и ширина складок', en: 'Pause, starter shapes, growth rings, and fold spacing' },
    action: { ru: '«С начала» сразу запускает рост с чистого контура', en: '“Start over” immediately starts fresh growth' },
  },
  chladni: {
    cue: { ru: 'Двигайте латунную шпильку на пластине или ползунок частот внизу', en: 'Drag the brass pin on the plate or the frequency bar below' },
    demo: 'drag-handle',
    demoLabel: { ru: 'Схватите латунную шпильку и передвиньте её', en: 'Grab the brass pin and drag it' },
    formula: { ru: 'Ведите по полосе частот к золотым засечкам — там чёткие резонансы', en: 'Slide the frequency bar to gold ticks for crisp modes' },
    controls: { ru: 'Вкладки «Пластина» и «Звук»: пресеты, песок, колебания, второй тон, сила', en: 'Plate & Sound tabs: presets, fresh sand, vibration, 2nd tone' },
    action: { ru: '«Включить звук» — услышите ту же частоту, на которой дрожит пластина', en: '“Turn on sound” plays the exact frequency vibrating the plate' },
  },
  fourier: {
    cue: { ru: 'Нажмите «Нарисовать свою» и проведите замкнутую линию', en: 'Press “Draw your own” and sketch any closed shape' },
    demo: 'draw-loop',
    demoLabel: { ru: 'В режиме рисования начертите любой контур', en: 'In draw mode, sketch any closed loop' },
    formula: { ru: 'Тяните число кругов N от 3 до 100 — контур становится идеально точным', en: 'Scrub circle count N to watch corners sharpen' },
    controls: { ru: 'Выбор готовой фигуры, пауза, число кругов, скорость и показ кругов', en: 'Pick preset shapes, pause, circle count, speed & overlays' },
    action: { ru: '«Нарисовать свою» — круги мгновенно повторят ваш рисунок!', en: '“Draw your own” lets circles trace your own sketch!' },
  },
  modular: {
    cue: { ru: 'Ведите по кругу влево-вправо или нажмите «▶ Плавно менять k»', en: 'Drag across the circle or press “▶ Animate k”' },
    demo: 'scrub-x',
    demoLabel: { ru: 'Ведите влево-вправо — множитель k плавно меняется', en: 'Drag left-right to sweep multiplier k' },
    formula: { ru: 'Меняйте множитель k (2 — кардиоида) и число точек n', en: 'Scrub multiplier k and point count n' },
    controls: { ru: 'Знаменитые кривые, точные слайдеры k, n и подсветка огибающей', en: 'Famous curves, exact k & n sliders, and envelope toggle' },
    action: { ru: '«▶ Плавно менять k» — хорды сами перетекают в кружево!', en: '“▶ Animate k” weaves chords continuously!' },
  },
  lissajous: {
    cue: { ru: 'Ведите по фигуре для поворота фазы или нажмите «▶ Листать интервалы»', en: 'Drag to turn phase or press “▶ Cycle intervals”' },
    demo: 'scrub-x',
    demoLabel: { ru: 'Тяните влево-вправо, чтобы вращать фазу φ', en: 'Drag left-right to rotate phase φ' },
    formula: { ru: 'Меняйте частоты fₓ : fᵧ и фазу φ прямо в формуле', en: 'Scrub frequency ratio fₓ : fᵧ and phase φ' },
    controls: { ru: 'Выбор интервала, звук, пауза, расстройка Y, скорость и сетка', en: 'Pick intervals, audio, pause, detune, speed, and grid' },
    action: { ru: '«▶ Листать интервалы» сама перебирает созвучия — фигура оживает!', en: '“▶ Cycle intervals” glides through musical intervals live!' },
  },
  penrose: {
    cue: { ru: 'Нажимайте «Следующий шаг» или кликните по любой плитке', en: 'Press “Next step” or tap any tile to inspect it' },
    demo: 'pinch-zoom',
    demoLabel: { ru: 'Приближайте и кликайте по плиткам мозаики', en: 'Zoom and tap tiles to inspect their parents' },
    formula: { ru: 'Отношение широких и узких ромбов стремится к золотому сечению φ ≈ 1,618', en: 'Thick-to-thin ratio approaches the golden ratio φ ≈ 1.618' },
    controls: { ru: 'Показать дуги правила стыковки, ползунок уровня и сброс вида', en: 'Toggle Conway matching arcs, level slider, and reset view' },
    action: { ru: '«Следующий шаг» дробит каждый ромб на ещё более тонкий узор', en: '“Next step” subdivides every tile into the next generation' },
  },
  hyperbolic: {
    cue: { ru: 'Тяните диск или кликните по крошечной плитке у края', en: 'Drag the disk or tap a tiny tile near the rim' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Тяните диск — все плитки на самом деле одинаковые!', en: 'Drag the disk — every tile is truly the same size!' },
    formula: { ru: 'Меняйте число сторон p и плиток в вершине q прямо в формуле', en: 'Scrub polygon sides p and corners q right here' },
    controls: { ru: 'Мозаики {7,3}, {5,4}, {4,5}, возврат в центр и показ рёбер', en: 'Tilings {7,3}, {5,4}, {4,5}, recenter, and edge lines' },
    action: { ru: '«Следующий паркет» переключает неевклидовы мозаики', en: '“Next tiling” switches hyperbolic tilings' },
  },
  gyroid: {
    cue: { ru: 'Вращайте скульптуру рукой · нажмите «Срез» для взгляда внутрь', en: 'Orbit the sculpture · press “Slice” to see inside' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Вращайте керамику, чтобы увидеть два канала', en: 'Orbit the ceramic to see both labyrinth channels' },
    formula: { ru: 'Тяните уровень t и толщину оболочки δ прямо в формуле', en: 'Scrub level t and shell thickness δ' },
    controls: { ru: 'Пресеты, плавный срез и масштаб скульптуры', en: 'Presets, smooth cut plane, and zoom' },
    action: { ru: '«Срез» вскрывает гироид и показывает два непересекающихся лабиринта', en: '“Slice” cuts open the gyroid to reveal two labyrinths' },
  },
  boy: {
    cue: { ru: 'Вращайте фарфор и следите за латунной стрелкой внутри', en: 'Orbit the porcelain and follow the brass arrow inside' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Крутите фарфор — за 1 круг стрелка перевернётся!', en: 'Orbit the porcelain — 1 loop flips the arrow!' },
    formula: { ru: 'Уменьшите ширину w, чтобы раскрыть внутри ленту Мёбиуса', en: 'Lower strip width w to cut open a Möbius strip' },
    controls: { ru: 'Пауза стрелки, пресеты (Бой / Мёбиус / Плотный), прозрачность и ширина', en: 'Arrow pause, presets (Boy / Möbius / Solid), translucency & width' },
    action: { ru: '«Следующий вид» переключает прозрачный Бой, Мёбиус и плотный фарфор', en: '“Next view” cycles translucent Boy, Möbius, and solid porcelain' },
  },
  e8: {
    cue: { ru: 'Тяните чертёж для вращения в 8D · кликните по любой точке', en: 'Drag to rotate in 8D · click any point for 56 neighbors' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Тяните чертёж, чтобы вращать 8D-кристалл', en: 'Drag to rotate the 8D crystal projection' },
    formula: { ru: '240 корней и 6 720 рёбер восьмимерной решётки E₈', en: '240 roots and 6,720 edges of the 8D lattice E₈' },
    controls: { ru: 'Отражение Вейля, все 6 720 рёбер и выбор 8D-плоскостей вращения', en: 'Weyl reflection, all 6,720 edges, and 8D rotation planes' },
    action: { ru: '«Кристаллизовать» собирает точки обратно в идеальную 30-лучевую розетку', en: '“Crystallize” snaps back to the 30-fold Coxeter rosette' },
  },
  'slices-4d': {
    cue: { ru: 'Вращайте 3D-сечение рукой · нажмите «▶ Пройти сквозь»', en: 'Orbit the 3D slice · press “▶ Pass through”' },
    demo: 'drag-orbit',
    demoLabel: { ru: 'Вращайте 3D-сечение гипертела рукой', en: 'Drag to orbit the 3D cross-section' },
    formula: { ru: 'Координата w и угол xw меняются и прямо здесь', en: 'Slice coordinate w and angle xw scrub here too' },
    controls: { ru: 'Вкладки «Сечение» и «Форма и 4D»: ползунок w, гиперкуб/гиперсфера, углы', en: 'Slice & 4D Shape tabs: w slider, cube/sphere, 4D angles' },
    action: { ru: '«▶ Пройти сквозь» плавно проносит 4D-тело сквозь наше 3D-пространство', en: '“▶ Pass through” glides the 4D body through 3D space' },
  },
  fluid: {
    cue: { ru: 'Тап — капля краски · протяжка — вихрь или гребень эбру', en: 'Tap to drop pigment · drag to swirl or comb' },
    demo: 'paint-trail',
    demoLabel: { ru: 'Проведите по воде, чтобы закрутить поток', en: 'Swipe across the water to swirl pigment' },
    formula: { ru: 'Тяните вязкость ν: меньше — живые вихри, больше — густой мёд', en: 'Scrub viscosity ν from eddies to honey' },
    controls: { ru: '5 пигментов, пресеты, Эбру/Вода, кисть, очистка и снятие оттиска PNG', en: '5 pigments, presets, Ebru/Water, brush, clear & PNG print' },
    action: { ru: '«Гребень» включает 7 зубьев эбру — проведите через капли для узора!', en: '“Comb” toggles the 7-tooth marbling comb!' },
  },
  caustics: {
    cue: { ru: 'Коснитесь воды или проведите пальцем — волны соберут свет на дне', en: 'Tap or drag across the water to focus light webs' },
    demo: 'paint-trail',
    demoLabel: { ru: 'Проведите пальцем по глади воды', en: 'Glide across the water surface' },
    formula: { ru: 'Тяните глубину H — фокус солнечных лучей на дне сместится', en: 'Scrub depth H to shift caustic focus' },
    controls: { ru: 'Пресеты, направление и наклон солнца, дисперсия и успокоить воду', en: 'Presets, sun direction & tilt, dispersion, and calm water' },
    action: { ru: '«Две капли» роняет два кольца волн — смотри на сетку света на дне!', en: '“Two drops” drops two wave rings into a light lattice!' },
  },
};
