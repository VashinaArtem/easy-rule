import type { Text } from '../i18n/lang';

export interface ExhibitGuideData {
  /** Short one-shot invitation pill on the canvas; disappears on first interaction. */
  cue: Text;
  /** Glass callout over the main canvas (direct gesture). */
  canvas: Text;
  /** Glass callout near the live formula (bottom-left). */
  formula?: Text;
  /** Glass callout near the collapsible Controls panel (top-right). */
  controls: Text;
  /** Glass callout near the main bottom action button(s). */
  action: Text;
}

export const exhibitGuides: Record<string, ExhibitGuideData> = {
  mandelbrot: {
    cue: { ru: 'Приближайте край фигуры — граница бесконечна', en: 'Zoom into the edge — the boundary never ends' },
    canvas: { ru: 'Тяните и приближайте колесом или щипком прямо на краю чёрного множества', en: 'Pan and zoom with wheel or pinch right along the black boundary' },
    formula: { ru: 'Тяните масштаб влево-вправо, чтобы быстро пролететь вглубь', en: 'Drag the zoom number left-right to dive quickly' },
    controls: { ru: 'Нажимайте на мини-превью красивых мест — камера плавно перелетит туда', en: 'Click any landmark thumbnail to fly straight there' },
    action: { ru: '«О работе» объясняет правило z → z² + c и показывает точные координаты', en: '“About” explains z → z² + c and exact coordinates' },
  },
  julia: {
    cue: { ru: 'Потяните точку на карте Мандельброта справа — узор оживёт', en: 'Drag the dot on the Mandelbrot map to reshape the fractal' },
    canvas: { ru: 'Приближайте и двигайте сам узор Жюлиа колесом или пальцами', en: 'Pan and zoom the Julia fractal directly on the canvas' },
    formula: { ru: 'Числа c можно тянуть влево-вправо или кликнуть для ввода', en: 'Drag c numbers left-right or click to type exact values' },
    controls: { ru: 'Водите точкой по карте Мандельброта: внутри — цельный узор, снаружи — пыль', en: 'Drag across the Mandelbrot map: inside is connected, outside is dust' },
    action: { ru: 'Нажмите «Авто-прогулка», чтобы плавно облететь границу множества', en: 'Press “Auto-walk” to glide along the fractal boundary' },
  },
  newton: {
    cue: { ru: 'Перетащите любой цветной кружок-корень прямо по экрану', en: 'Drag any colored root ring across the canvas' },
    canvas: { ru: 'Хватайте и двигайте цветные кольца — границы фрактала перестроятся на лету', en: 'Grab and drag the colored rings — fractal borders reshape live' },
    formula: { ru: 'Потяните шаг a от 1, чтобы изменить форму фрактальных стыков', en: 'Drag step a away from 1 to warp the fractal boundaries' },
    controls: { ru: 'В панели справа — точная настройка шага a и возврат к классическому a = 1', en: 'Fine-tune step a or snap back to classic a = 1 here' },
    action: { ru: '«+ Корень» добавляет новые цвета и усложняет узор', en: '“+ Root” adds more roots and richer boundaries' },
  },
  'domain-coloring': {
    cue: { ru: 'Подтяните чёрную точку (нуль) к кольцу (полюсу)', en: 'Drag a dark dot (zero) onto an open ring (pole)' },
    canvas: { ru: 'Тяните ● нуль на ○ полюс — цветные вихри взаимно погасятся', en: 'Drag ● zero onto ○ pole to watch the color vortices cancel' },
    formula: { ru: 'Координаты выбранной точки можно точно подкрутить прямо здесь', en: 'Scrub exact coordinates of the selected point right here' },
    controls: { ru: 'Включайте изолинии модуля и фазы, чтобы увидеть сетку прямых углов', en: 'Toggle modulus and phase contours to see orthogonal grids' },
    action: { ru: 'Добавляйте нули/полюса или переключитесь на sin z и exp z в «Пресетах»', en: 'Add zeros/poles or switch to sin z and exp z in Presets' },
  },
  apollonian: {
    cue: { ru: 'Нажмите в щель между кругами, чтобы нырнуть вглубь', en: 'Tap any gap between circles to dive deeper' },
    canvas: { ru: 'Ткните в зазор между кругами или приблизьте колесом — кружево не кончается', en: 'Tap any narrow gap or zoom in — new circles keep appearing' },
    formula: { ru: 'Кнопки «−» и «+» рядом с n добавляют и убирают слои вписанных кругов', en: 'Use “−” and “+” next to n to add or remove circle layers' },
    controls: { ru: 'Переключайте автоглубину и подписи целых кривизн (в пресете −1, 2, 2, 3)', en: 'Toggle auto-depth and integer curvature labels here' },
    action: { ru: 'Выберите другой стартовый пресет или верните общий вид', en: 'Pick another starting triple or reset the view' },
  },
  lorenz: {
    cue: { ru: 'Вращайте фигуру · нажмите «Две бабочки» для эффекта бабочки', en: 'Drag to orbit · press “Two butterflies” to see chaos' },
    canvas: { ru: 'Тяните, чтобы вращать 3D-аттрактор, и приближайте колесом', en: 'Drag to orbit the 3D butterfly and scroll to zoom' },
    formula: { ru: 'Опустите ρ ниже 24,74 — хаос исчезнет, и облако успокоится', en: 'Drag ρ below 24.74 — chaos collapses into calm resting points' },
    controls: { ru: 'Крутите σ, ρ, β, скорость и покажите точки покоя в панели справа', en: 'Adjust σ, ρ, β, speed, and fixed points in this panel' },
    action: { ru: '«Две бабочки» запускают два облака в 0,00001 друг от друга — смотри, как разойдутся', en: '“Two butterflies” launches two clouds 0.00001 apart to show divergence' },
  },
  'gray-scott': {
    cue: { ru: 'Зажмите и проведите по полю — вы рисуете реагент', en: 'Press and drag across the field to paint reagent' },
    canvas: { ru: 'Проведите пальцем или мышью по экрану — из штриха сразу вырастут узоры', en: 'Drag across the canvas to seed chemical patterns with your hand' },
    formula: { ru: 'Тяните подпитку F и распад k прямо в формуле', en: 'Drag feed rate F and kill rate k directly in the formula' },
    controls: { ru: 'Нажмите на точку на карте F–k — сразу пойдёт новый посев; ниже кисть и скорость', en: 'Click anywhere on the F–k map to reseed that pattern; brush & speed below' },
    action: { ru: '«Все узоры» показывает всю карту сразу — кликните в любой участок!', en: '“All patterns” shows the whole atlas — tap any spot to grow it!' },
  },
  cellular: {
    cue: { ru: 'Коснитесь или проведите по полю — вы кормите существо', en: 'Tap or drag on the field to feed the organism' },
    canvas: { ru: 'Нажмите или проведите по полю, чтобы добавить материю или нарисовать клетки', en: 'Tap or drag across the canvas to add matter or draw cells' },
    formula: { ru: 'Тяните μ и σ в формуле — организм начнёт сжиматься или делиться', en: 'Scrub μ and σ to watch the organism shrink or split' },
    controls: { ru: 'Переключайте 3 мира (Lenia, Conway, Частицы), скорость, паузу и кисть/ластик', en: 'Switch between Lenia, Conway, and Particles, plus speed and tools' },
    action: { ru: '«Вернуть существо» быстро перезапускает организм, если он исчез', en: '“Restore” reseeds a healthy organism if it vanished' },
  },
  attractors: {
    cue: { ru: 'Ведите по экрану или нажмите на золотую точку в пэде справа', en: 'Drag the canvas or tap a golden spot on the pad' },
    canvas: { ru: 'Медленно ведите пальцем по холсту — шёлковая ткань гнётся в реальном времени', en: 'Drag slowly across the canvas to fold the silk live' },
    formula: { ru: 'Любой из четырёх коэффициентов a, b, c, d можно тянуть мышью', en: 'Scrub any of a, b, c, d directly in the formula' },
    controls: { ru: 'Золотые точки на пэде — живые красивые узоры! Жмите на них или водите рядом', en: 'Golden dots mark rich attractors — click them or drag nearby' },
    action: { ru: 'Переключите «Бумага / Уголь», чтобы сменить гравюру тушью на тёмный шёлк', en: 'Toggle “Paper / Charcoal” between ink etching and dark silk' },
  },
  physarum: {
    cue: { ru: 'Нарисуйте 2–3 точки — живая сеть сама проложит мосты', en: 'Draw 2–3 spots — the living network bridges them' },
    canvas: { ru: 'Поставьте пару точек или линию — через секунды агенты свяжут их сосудами', en: 'Paint dots or paths — agents weave shortest bridges in seconds' },
    formula: { ru: 'Тяните дальность взгляда, угол поворота и жизнь следа прямо здесь', en: 'Scrub sensor reach, turn angle, and trail life right here' },
    controls: { ru: 'Настройте угол сенсоров, скорость агентов и паузу', en: 'Tune sensor angle, agent speed, and pause here' },
    action: { ru: 'Попробуйте пресеты «Сосуды», «Лабиринт» и «Острова»', en: 'Switch between Vessels, Maze, and Islands presets' },
  },
  growth: {
    cue: { ru: 'Нарисуйте замкнутую петлю на столе — она вырастет в коралл', en: 'Draw any closed loop on the canvas to grow coral' },
    canvas: { ru: 'Нарисуйте свой контур одним движением — он сразу начнёт складываться', en: 'Sketch a closed loop in one stroke to watch it buckle' },
    formula: { ru: 'Тяните рост и жёсткость, чтобы менять размер и форму складок', en: 'Drag growth and stiffness to change fold size and rhythm' },
    controls: { ru: 'Выбирайте форму старта (Круг, Овал, Трилистник), ширину складок и кольца', en: 'Pick starter shapes, fold spacing, and growth rings here' },
    action: { ru: '«С начала» запускает свежий рост, «Пауза» замораживает форму', en: '“Start over” reseeds growth; “Pause” freezes the coral' },
  },
  chladni: {
    cue: { ru: 'Ведите по полосе частот внизу или перетащите шпильку на пластине', en: 'Slide the frequency bar below or drag the brass pin' },
    canvas: { ru: 'Хватайте латунную шпильку на пластине и тяните — узор песка изменится', en: 'Drag the brass pin on the plate to reshape the sand pattern' },
    formula: { ru: 'Ведите по полосе частот к золотым засечкам — там рождаются чёткие фигуры', en: 'Slide the frequency bar to gold resonance ticks for sharp figures' },
    controls: { ru: 'Включите «Показать колебания», второй тон, силу возбуждения и громкость', en: 'Toggle plate vibration view, second tone, drive force, and volume' },
    action: { ru: 'Нажмите «Включить звук», чтобы услышать точную частоту пластины', en: 'Press “Turn on sound” to hear the exact vibrating pitch' },
  },
  fourier: {
    cue: { ru: 'Потяните число кругов N или нажмите «Нарисовать свою»', en: 'Drag circle count N or press “Draw your own”' },
    canvas: { ru: 'В режиме «Нарисовать свою» проведите любую замкнутую линию одним движением', en: 'In “Draw your own” mode, sketch any closed loop in one stroke' },
    formula: { ru: 'Тяните N от 3 до 100 кругов — смотрите, как эскиз превращается в точный контур', en: 'Scrub N from 3 to 100 circles to watch corners sharpen' },
    controls: { ru: 'Регулируйте число кругов, скорость и видимость самих кругов и контура', en: 'Adjust circle count, speed, and visibility of circles/target' },
    action: { ru: 'Нажмите «Нарисовать свою», чтобы круги повторили ваш рисунок!', en: 'Press “Draw your own” to have circles trace your drawing!' },
  },
  modular: {
    cue: { ru: 'Ведите по кругу влево-вправо или нажмите «▶ Плавно менять k»', en: 'Drag across the circle or press “▶ Slowly increase k”' },
    canvas: { ru: 'Тяните по кругу влево-вправо — множитель k плавно переливается между кривыми', en: 'Drag horizontally on the circle to smoothly sweep multiplier k' },
    formula: { ru: 'Меняйте множитель k (2 — кардиоида, 3 — нефроида) и число точек n', en: 'Scrub multiplier k (2 = cardioid, 3 = nephroid) and points n' },
    controls: { ru: 'Точные слайдеры k, n и подсветка огибающей кривой', en: 'Exact sliders for k, n, and envelope highlight' },
    action: { ru: 'Нажмите «▶ Плавно менять k» — прямые хорды оживут в движении!', en: 'Press “▶ Slowly increase k” to watch chords weave live!' },
  },
  lissajous: {
    cue: { ru: 'Ведите по фигуре, чтобы крутить фазу · нажмите «Чуть расстроить»', en: 'Drag the figure to turn phase · press “Gentle spin”' },
    canvas: { ru: 'Тяните по экрану влево-вправо, чтобы повернуть фазу как 3D-фигуру', en: 'Drag across the canvas to rotate phase like a 3D wire' },
    formula: { ru: 'Меняйте частоты X, Y и фазу φ прямо в формуле', en: 'Scrub X/Y frequencies and phase φ right in the formula' },
    controls: { ru: 'Крутите расстройку Y, скорость луча, громкость и сетку осциллографа', en: 'Adjust Y detune, beam speed, volume, and oscilloscope grid' },
    action: { ru: 'Включите звук или «Чуть расстроить», чтобы фигура начала вращаться сама', en: 'Turn on sound or “Gentle spin” to set the knot rotating' },
  },
  penrose: {
    cue: { ru: 'Нажимайте «Ещё уровень» или кликните по любой плитке', en: 'Press “Next level” or click any tile to inspect it' },
    canvas: { ru: 'Кликните на плитку, чтобы подсветить её родню; приближайте и двигайте', en: 'Tap a tile to highlight its parent siblings; pan and zoom freely' },
    formula: { ru: 'Справа от уровня n видно отношение широких и узких ромбов → φ = 1,618', en: 'Watch the thick-to-thin ratio approach the golden ratio φ = 1.618' },
    controls: { ru: 'Ползунок уровня, дуги Конвея и сброс вида', en: 'Level slider, Conway arcs, and view reset' },
    action: { ru: 'Нажимайте «Ещё уровень» и «Показать правило», чтобы увидеть дуги стыковки', en: 'Press “Next level” and “Show rule” to reveal Conway matching arcs' },
  },
  hyperbolic: {
    cue: { ru: 'Нажмите на крошечную плитку у края диска — она приплывёт в центр', en: 'Tap a tiny tile near the rim — it glides to the center' },
    canvas: { ru: 'Тяните диск как бесконечный глобус или кликните по мелкой плитке у края', en: 'Drag the disk endlessly or tap any tiny edge tile' },
    formula: { ru: 'Меняйте p (число сторон) и q (плиток в вершине) прямо в формуле', en: 'Scrub p (polygon sides) and q (tiles per corner)' },
    controls: { ru: 'Включайте подсветку геодезических рёбер в панели справа', en: 'Toggle geodesic edge outlines in this panel' },
    action: { ru: 'Откройте «Мозаики» и сравните {7, 3}, {5, 4} и {4, 5}', en: 'Open “Tilings” to compare {7, 3}, {5, 4}, and {4, 5}' },
  },
  gyroid: {
    cue: { ru: 'Вращайте скульптуру · нажмите «Срез», чтобы заглянуть внутрь', en: 'Orbit the sculpture · press “Slice” to see inside' },
    canvas: { ru: 'Крутите керамику рукой и приближайте колесом или двумя пальцами', en: 'Drag to orbit the ceramic and zoom with wheel or pinch' },
    formula: { ru: 'Тяните уровень t и толщину оболочки δ прямо в формуле', en: 'Scrub level t and shell thickness δ in the formula' },
    controls: { ru: 'Плавно двигайте плоскость среза и масштаб скульптуры', en: 'Slide the cut plane smoothly and adjust zoom here' },
    action: { ru: 'Нажмите «Срез», чтобы увидеть два переплетённых лабиринта изнутри', en: 'Press “Slice” to reveal both non-intersecting labyrinths' },
  },
  boy: {
    cue: { ru: 'Вращайте прозрачный фарфор — следите за стрелкой внутри', en: 'Orbit the translucent porcelain — watch the arrow inside' },
    canvas: { ru: 'Крутите скульптуру и следите, как стрелка за 1 круг приходит вверх ногами', en: 'Orbit the sculpture to watch the arrow flip upside down after 1 loop' },
    formula: { ru: 'Уменьшите ширину w, чтобы раскрыть внутри классическую ленту Мёбиуса', en: 'Lower strip width w to cut open a classic Möbius strip' },
    controls: { ru: 'Вручную двигайте стрелку по петле, ширину ленты и прозрачность фарфора', en: 'Scrub arrow position, strip width, and translucency here' },
    action: { ru: 'Переключайте «Прозрачность» и паузу стрелки в один клик', en: 'Toggle translucency and pause/play the normal arrow' },
  },
  e8: {
    cue: { ru: 'Тяните лист, чтобы вращать 8D-кристалл · нажмите на любую точку', en: 'Drag to rotate in 8D · click any dot for its 56 neighbors' },
    canvas: { ru: 'Тяните чертёж для вращения в 8D; кликните по точке — вспыхнут 56 соседей', en: 'Drag to rotate in 8D; click any root to highlight its 56 neighbors' },
    formula: { ru: '240 корней и 6 720 рёбер восьмимерной решётки в проекции Кокстера', en: '240 roots and 6,720 edges of the 8D lattice on the Coxeter plane' },
    controls: { ru: 'Показать все 6 720 рёбер и выбрать пару 8D-плоскостей вращения', en: 'Show all 6,720 edges or choose 8D rotation planes' },
    action: { ru: '«Кристаллизовать» возвращает идеальную 30-лучевую розетку', en: '“Crystallize” snaps back to the 30-fold Coxeter rosette' },
  },
  'slices-4d': {
    cue: { ru: 'Двигайте ползунок «Сечение w» справа или нажмите «▶ Пройти сквозь»', en: 'Slide “Slice w” on the right or press “▶ Pass through”' },
    canvas: { ru: 'Вращайте 3D-сечение рукой, чтобы рассмотреть все грани многогранника', en: 'Orbit the 3D cross-section to inspect every face' },
    formula: { ru: 'Координата w и угол xw меняются и прямо в формуле', en: 'Slice coordinate w and 4D angle xw also scrub here' },
    controls: { ru: 'Двигайте ползунок w, нажмите «▶ Пройти сквозь» или меняйте 4D-углы поворота', en: 'Slide w, hit “▶ Pass through”, or tweak 4D rotation angles' },
    action: { ru: 'Сравните «Сечение» и «Проекция» (все 32 ребра гиперкуба сразу)', en: 'Compare “Slice” with “Projection” (all 32 edges at once)' },
  },
  fluid: {
    cue: { ru: 'Нажмите — капля краски · проведите — закрутить вихрь', en: 'Tap to drop pigment · drag to swirl the fluid' },
    canvas: { ru: 'Короткий тап роняет каплю, протяжка закручивает поток; попробуйте с гребнем', en: 'Short tap drops pigment; dragging swirls fluid — try with Comb on' },
    formula: { ru: 'Тяните вязкость ν: меньше — живые вихри, больше — густой мёд', en: 'Scrub viscosity ν from lively eddies to thick honey' },
    controls: { ru: 'Выбирайте один из 5 пигментов, режим «Эбру / Вода», размер кисти и очистку', en: 'Pick 5 pigments, Ebru / Water look, brush size, and clear' },
    action: { ru: 'Включите «Гребень» для узора эбру, а «Оттиск» сохранит картину в PNG', en: 'Toggle “Comb” for marbling feathers and “Save PNG” to export' },
  },
  caustics: {
    cue: { ru: 'Коснитесь воды или проведите пальцем — волны соберут свет на дне', en: 'Tap or drag the water — ripples focus sunlight below' },
    canvas: { ru: 'Коснитесь в двух точках или проведите по воде, оставляя световой след', en: 'Tap two spots or glide across the water to cast light webs' },
    formula: { ru: 'Тяните глубину H, чтобы сдвинуть фокус солнечных лучей на дне', en: 'Scrub depth H to shift the focal sharpness of caustics' },
    controls: { ru: 'Крутите направление и наклон солнца, дисперсию и кнопку «Успокоить воду»', en: 'Adjust sun direction, tilt, dispersion, and calm water here' },
    action: { ru: 'Нажмите «Две капли» — два кольца волн сойдутся в яркую сетку света', en: 'Press “Two drops” to collide two wave rings into a light web' },
  },
};
