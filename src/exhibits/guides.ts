import type { Text } from '../i18n/lang';

export interface GuideControl {
  label: Text;
  desc: Text;
}

export interface ExhibitGuideData {
  /** 1–2 plain sentences explaining what the visitor is looking at. */
  summary: Text;
  /** Short first-touch invitation pill on the canvas; disappears on first interaction. */
  cue?: Text;
  /** 3 concrete hands-on things to try. */
  steps: readonly Text[];
  /** Plain-language explanation of the on-screen buttons and controls. */
  controls: readonly GuideControl[];
}

export const exhibitGuides: Record<string, ExhibitGuideData> = {
  mandelbrot: {
    summary: {
      ru: 'Карта всех чисел c, при которых повторение правила z → z² + c не улетает в бесконечность. На границе чёрного тела прячутся бесконечные спирали и крошечные копии целого.',
      en: 'A map of every number c for which repeating z → z² + c stays bounded. Along the black boundary live endless spirals and miniature copies of the whole shape.',
    },
    cue: {
      ru: 'Приблизьте край множества — граница не кончается',
      en: 'Zoom into the boundary — the pattern never ends',
    },
    steps: [
      {
        ru: 'Покрутите колесо мыши или разведите два пальца прямо на границе чёрной фигуры — появятся спирали и «морские коньки».',
        en: 'Scroll or pinch right on the edge of the dark shape to uncover spirals and seahorses.',
      },
      {
        ru: 'Наведите центральный крестик на край множества и посмотрите на мини-окно «Узор Жюлиа» в углу — оно перестраивается в реальном времени.',
        en: 'Place the center crosshair on the boundary and watch the live Julia preview widget change in real time.',
      },
      {
        ru: 'Откройте меню «Красивые места», чтобы сразу перелететь в знаменитые глубинные точки.',
        en: 'Open “Landmarks” to fly straight into famous deep-zoom spots.',
      },
    ],
    controls: [
      {
        label: { ru: 'Узор Жюлиа (окно в углу)', en: 'Julia preview (corner widget)' },
        desc: { ru: 'Показывает узор Жюлиа для точки c в центре крестика; нажмите ссылку, чтобы открыть его во весь экран.', en: 'Shows the Julia set for the crosshair point c; click the link to open it full screen.' },
      },
      {
        label: { ru: 'Красивые места', en: 'Landmarks' },
        desc: { ru: 'Готовые маршруты к долинам, спиралям и мини-копиям множества.', en: 'Preset flights to valleys, spirals, and miniature copies.' },
      },
      {
        label: { ru: 'О работе', en: 'About' },
        desc: { ru: 'Математика, смена цветовой палитры и детализации.', en: 'Math background, color palettes, and detail level.' },
      },
    ],
  },

  julia: {
    summary: {
      ru: 'То же правило z → z² + c, но теперь число c фиксировано, а проверяется каждая точка экрана. Одно маленькое смещение c полностью перестраивает всю вселенную узора.',
      en: 'The same rule z → z² + c, now with c fixed while every pixel is tested. Nudging c slightly reshapes the entire fractal universe.',
    },
    cue: {
      ru: 'Потяните точку на карте Мандельброта — узор оживёт',
      en: 'Drag the dot on the Mandelbrot map to reshape the pattern',
    },
    steps: [
      {
        ru: 'Водите точкой по мини-карте Мандельброта в углу (на телефоне — кнопка «Карта c»): внутри чёрной области узор цельный, снаружи рассыпается в пыль.',
        en: 'Drag the point across the Mandelbrot mini-map (tap “Map c” on phones): inside the dark body the set is connected; outside it breaks into dust.',
      },
      {
        ru: 'Проведите точку вдоль самой границы чёрной области — там рождаются самые тонкие кружева и спирали.',
        en: 'Trace right along the dark boundary — that is where the richest lace and spirals appear.',
      },
      {
        ru: 'Приближайте сам большой узор колесом или двумя пальцами, либо нажмите «Авто-прогулка».',
        en: 'Zoom into the main fractal with wheel or pinch, or press “Auto-walk”.',
      },
    ],
    controls: [
      {
        label: { ru: 'Карта c (окно в углу)', en: 'Map c (corner widget)' },
        desc: { ru: 'Интерактивная карта выбора параметра c в реальном времени.', en: 'Live picker for parameter c on the Mandelbrot plane.' },
      },
      {
        label: { ru: 'Авто-прогулка', en: 'Auto-walk' },
        desc: { ru: 'Плавно ведёт точку c вдоль границы множества Мандельброта.', en: 'Smoothly glides c around the Mandelbrot boundary.' },
      },
      {
        label: { ru: 'Узоры', en: 'Patterns' },
        desc: { ru: 'Классические значения c: кролик Дуади, дендрит, спираль.', en: 'Classic c presets: Douady rabbit, dendrite, spiral.' },
      },
    ],
  },

  newton: {
    summary: {
      ru: 'Каждая точка плоскости покрашена в цвет того корня многочлена, к которому приводит метод Ньютона. Там, где сходятся два цвета, между ними всегда втиснуты все остальные.',
      en: 'Every pixel is colored by which polynomial root Newton’s method reaches from there. Wherever two colors meet, every other color squeezes in between.',
    },
    cue: {
      ru: 'Перетащите любой цветной кружок-корень по экрану',
      en: 'Drag any colored root ring across the canvas',
    },
    steps: [
      {
        ru: 'Схватите цветное кольцо на холсте и перетащите его — фрактальные границы перестроятся мгновенно.',
        en: 'Grab a colored ring on the canvas and drag it to watch the fractal basins reshape live.',
      },
      {
        ru: 'Нажмите «+ Корень», чтобы добавить четвёртый или пятый корень и усложнить стыки.',
        en: 'Press “+ Root” to add a 4th or 5th root and watch the boundaries grow richer.',
      },
      {
        ru: 'Потяните число a в формуле влево-вправо (от классического a = 1) — длина шага меняет характер фрактала.',
        en: 'Drag parameter a in the formula away from 1 to change the Newton step size.',
      },
    ],
    controls: [
      {
        label: { ru: 'Цветные кольца', en: 'Colored rings' },
        desc: { ru: 'Корни многочлена прямо на плоскости — их можно тянуть рукой.', en: 'The polynomial roots — drag them directly on the canvas.' },
      },
      {
        label: { ru: '+ Корень / − Корень / По кругу', en: '+ Root / − Root / Symmetric' },
        desc: { ru: 'Меняют число корней или расставляют их симметрично.', en: 'Add/remove roots or arrange them evenly on a circle.' },
      },
    ],
  },

  'domain-coloring': {
    summary: {
      ru: 'Способ увидеть комплексную функцию целиком: оттенок показывает угол числа, яркость — его величину. Вокруг нулей и полюсов цвета закручиваются в противоположные вихри.',
      en: 'A way to see a complex function all at once: hue encodes angle, lightness encodes magnitude. Colors swirl in opposite directions around zeros and poles.',
    },
    cue: {
      ru: 'Подтяните чёрную точку (нуль) прямо к кольцу (полюсу)',
      en: 'Drag a solid dot (zero) onto an open ring (pole)',
    },
    steps: [
      {
        ru: 'Потяните чёрную точку (нуль) к кольцу (полюсу) — при сближении вихри начнут взаимно гаситься.',
        en: 'Drag a dark dot (zero) right onto an open ring (pole) to watch both color vortices cancel out.',
      },
      {
        ru: 'Нажмите «+ Нуль» или «+ Полюс», чтобы построить свою рациональную функцию.',
        en: 'Press “+ Zero” or “+ Pole” to sculpt your own rational function.',
      },
      {
        ru: 'Откройте меню «Пресеты» и сравните картину с sin(z) и exp(z).',
        en: 'Open “Presets” to compare with sin(z) and exp(z).',
      },
    ],
    controls: [
      {
        label: { ru: '● Нуль / ○ Полюс', en: '● Zero / ○ Pole' },
        desc: { ru: 'Чёрная точка — где f(z) = 0; кольцо — где f(z) уходит в бесконечность.', en: 'Solid dot is where f(z) = 0; ring is where f(z) blows up to infinity.' },
      },
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Переключение между конструктором нулей/полюсов и классическими функциями.', en: 'Switch between editable zeros/poles and classic functions.' },
      },
    ],
  },

  apollonian: {
    summary: {
      ru: 'В каждый криволинейный зазор между тремя касающимися кругами вписывается ровно один новый круг — и так до бесконечности.',
      en: 'Every curved gap between three touching circles holds one unique inscribed circle — repeated forever.',
    },
    cue: {
      ru: 'Нажмите в щель между кругами, чтобы нырнуть внутрь',
      en: 'Tap any gap between circles to zoom deeper inside',
    },
    steps: [
      {
        ru: 'Нажмите «Следующий слой», чтобы увидеть, как золотом зажигается новое поколение вписанных кругов.',
        en: 'Press “Next layer” to watch a new generation of inscribed circles ignite in gold.',
      },
      {
        ru: 'Нажмите в любую узкую щель между кругами или приблизьте колесом — узор будет достраиваться вглубь.',
        en: 'Tap any narrow gap or scroll to zoom in — the lacework keeps subdividing.',
      },
      {
        ru: 'Выберите в пресетах «Целочисленная (−1, 2, 2, 3)»: кривизна каждого круга окажется точным целым числом.',
        en: 'Choose the “(−1, 2, 2, 3)” preset to see integer curvatures inside every circle.',
      },
    ],
    controls: [
      {
        label: { ru: 'Следующий слой', en: 'Next layer' },
        desc: { ru: 'Добавляет очередное поколение вписанных окружностей.', en: 'Adds one more generation of inscribed circles.' },
      },
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Разные стартовые тройки кругов, включая знаменитую целочисленную.', en: 'Different starting triples, including the famous integer gasket.' },
      },
    ],
  },

  lorenz: {
    summary: {
      ru: 'Модель движения воздуха в атмосфере из трёх уравнений без случайности. Все траектории ложатся на крылья «бабочки», но предсказать путь точки надолго невозможно.',
      en: 'A three-equation model of heated air with zero randomness. Every trajectory traces the butterfly wings, yet long-term prediction is impossible.',
    },
    cue: {
      ru: 'Поверните бабочку рукой или нажмите «Две бабочки»',
      en: 'Drag to rotate · press “Two butterflies” to see chaos',
    },
    steps: [
      {
        ru: 'Покрутите фигуру мышью или пальцем, чтобы рассмотреть оба крыла в объёме.',
        en: 'Drag to orbit the 3D attractor and inspect both wings.',
      },
      {
        ru: 'Нажмите «Две бабочки»: два облака стартуют в 0,00001 друг от друга и через несколько оборотов полностью расходятся.',
        en: 'Press “Two butterflies”: two clouds start 0.00001 apart and completely diverge after a few loops.',
      },
      {
        ru: 'Потяните число ρ в формуле ниже 24,74 — хаос исчезнет, и траектории успокоятся в двух точках.',
        en: 'Drag ρ in the formula below 24.74 — chaos vanishes and trajectories spiral to rest.',
      },
    ],
    controls: [
      {
        label: { ru: 'Две бабочки', en: 'Two butterflies' },
        desc: { ru: 'Сравнивает две почти идентичные траектории (эффект бабочки).', en: 'Compares two nearly identical starting states (the butterfly effect).' },
      },
      {
        label: { ru: 'Число ρ в формуле', en: 'ρ in the formula' },
        desc: { ru: 'Уровень нагрева: ниже 24,74 система спокойна, выше — хаотична.', en: 'Heating parameter: calm below 24.74, chaotic above.' },
      },
    ],
  },

  'gray-scott': {
    summary: {
      ru: 'Два химических вещества растекаются по плоскости и реагируют друг с другом. Всего два числа — подпитка F и распад k — решают, вырастут ли пятна, полосы, кораллы или лабиринт.',
      en: 'Two chemicals spread and react across a flat sheet. Just two numbers — feed rate F and kill rate k — decide whether spots, stripes, coral, or a maze grow.',
    },
    cue: {
      ru: 'Проведите пальцем по полю — вы рисуете реагент',
      en: 'Drag across the field to paint chemical substance',
    },
    steps: [
      {
        ru: 'Зажмите и проведите мышью или пальцем прямо по холсту — вы подливаете вещество, из которого тут же начинают расти новые складки и пятна.',
        en: 'Press and drag directly on the canvas to pour reagent and watch fresh patterns bud from your stroke.',
      },
      {
        ru: 'Двигайте точку на мини-карте «Карта F–k» в углу (на телефоне — кнопка «Карта F–k») — посмотрите, как пятна вытягиваются в полосы и лабиринт.',
        en: 'Move the dot on the “F–k map” widget (tap “F–k map” on phones) to morph spots into stripes and mazes.',
      },
      {
        ru: 'Нажмите «Все узоры», чтобы увидеть всю карту узоров сразу, и кликните по любому понравившемуся участку — он развернётся во весь экран.',
        en: 'Press “All patterns” to see the full atlas at once, then tap any region you like to grow it full screen.',
      },
    ],
    controls: [
      {
        label: { ru: 'Карта F–k (окно в углу)', en: 'F–k map (corner widget)' },
        desc: { ru: 'Переключает тип узора (пятна, полосы, лабиринт, кораллы) одним движением точки.', en: 'Drag the dot across zones (spots, stripes, maze, coral) to reshape the reaction.' },
      },
      {
        label: { ru: 'Готовые узоры', en: 'Presets' },
        desc: { ru: 'Подборка самых выразительных пар (F, k): митоз, коралл, лабиринт, волны.', en: 'Curated (F, k) pairs: mitosis, coral, maze, pulsing waves.' },
      },
      {
        label: { ru: 'Все узоры', en: 'All patterns' },
        desc: { ru: 'Показывает одновременно всю плоскость (F, k): нажмите в любую точку, чтобы выбрать её.', en: 'Displays the whole (F, k) parameter atlas at once; tap anywhere to pick that pattern.' },
      },
      {
        label: { ru: 'Новый посев', en: 'Reseed' },
        desc: { ru: 'Очищает поле и бросает в центр свежую каплю вещества для нового роста.', en: 'Resets the dish with a fresh central seed.' },
      },
    ],
  },

  cellular: {
    summary: {
      ru: 'Три модели искусственной жизни: плавный организм Lenia, классическая «Жизнь» Конвея и живые бусины без сетки. Везде работает одно короткое правило соседей.',
      en: 'Three models of artificial life: continuous Lenia gliders, Conway’s classic Game of Life, and mesh-free particle creatures — all from one local rule.',
    },
    cue: {
      ru: 'Коснитесь поля, чтобы покормить существо или нарисовать клетки',
      en: 'Tap or drag on the field to feed the organism',
    },
    steps: [
      {
        ru: 'Нажмите или проведите по полю — вы добавляете материю или мягко подталкиваете организм.',
        en: 'Tap or drag across the canvas to feed matter or nudge the creature.',
      },
      {
        ru: 'Откройте меню «Lenia / Conway / Particle», чтобы сравнить три разных мира искусственной жизни.',
        en: 'Switch modes in the menu to compare Lenia, Conway’s Game of Life, and Particle Lenia.',
      },
      {
        ru: 'Потяните числа μ и σ в формуле — организм начнёт сжиматься, делиться или растворяться.',
        en: 'Scrub μ and σ in the formula to watch the glider split, shrink, or dissolve.',
      },
    ],
    controls: [
      {
        label: { ru: 'Меню режимов', en: 'Mode menu' },
        desc: { ru: 'Переключает между Lenia, «Жизнью» Конвея и Particle Lenia.', en: 'Switches between Lenia, Conway’s Life, and Particle Lenia.' },
      },
      {
        label: { ru: 'Вернуть существо', en: 'Restore' },
        desc: { ru: 'Перезапускает устойчивый организм, если он распался.', en: 'Reseeds a stable organism if it vanished.' },
      },
    ],
  },

  attractors: {
    summary: {
      ru: 'Одна точка прыгает по плоскости миллионы раз по формуле из четырёх синусов и косинусов. Там, где она бывает чаще, складывается невесомая шёлковая ткань.',
      en: 'A single point leaps millions of times under four sines and cosines. Wherever its orbit gathers, folded silk appears.',
    },
    cue: {
      ru: 'Медленно проведите по холсту, чтобы гнуть ткань формулы',
      en: 'Drag slowly across the canvas to sculpt the silk',
    },
    steps: [
      {
        ru: 'Ведите пальцем или мышью прямо по экрану (или по 2D-пэду в углу) — меняются коэффициенты a и b, и складки перетекают на глазах.',
        en: 'Drag across the canvas (or on the corner 2D pad) to steer a and b and watch the folds ripple.',
      },
      {
        ru: 'Если ткань внезапно исчезла и осталось несколько точек — вы попали в редкое «окно устойчивости». Чуть сдвиньте палец или нажмите «Вернуть узор».',
        en: 'If the silk suddenly collapses to a few dots, you hit a periodic window — nudge slightly or press “Restore pattern”.',
      },
      {
        ru: 'Нажмите «Бумага / Уголь», чтобы сменить светлую гравюру тушью на тёмный светящийся шёлк.',
        en: 'Toggle “Paper / Charcoal” to switch between ink etching and dark luminous silk.',
      },
    ],
    controls: [
      {
        label: { ru: 'Пэд a, b (окно в углу)', en: 'a, b pad (corner widget)' },
        desc: { ru: 'Точная настройка пары параметров (a, b) и выбор семейства Клиффорда или де Йонга.', en: '2D pad for (a, b) plus Clifford / de Jong family switch.' },
      },
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Самые выразительные складки и каустики из обоих семейств.', en: 'Curated folds from both Clifford and de Jong families.' },
      },
      {
        label: { ru: 'Бумага / Уголь', en: 'Paper / Charcoal' },
        desc: { ru: 'Меняет подачу: тёмный шёлк или светлая гравюра тушью.', en: 'Switches between dark luminous silk and ink on paper.' },
      },
    ],
  },

  physarum: {
    summary: {
      ru: 'Сто тысяч простейших агентов без карты и цели просто идут на запах чужого следа — и сами собой сплетаются в живую сосудистую сеть, похожую на слизевик.',
      en: 'Over a hundred thousand simple agents follow nearby trails with no map — self-organizing into a branching living transport network.',
    },
    cue: {
      ru: 'Нарисуйте 2–3 точки на холсте — сеть сама соединит их мостами',
      en: 'Draw 2–3 spots — the network will bridge them',
    },
    steps: [
      {
        ru: 'Поставьте пару точек или проведите линию по холсту — через несколько секунд агенты проложат кратчайшие русла между ними.',
        en: 'Draw a few spots or a path — within seconds agents weave shortest bridges between them.',
      },
      {
        ru: 'Потяните «угол поворота» или «дальность» прямо в формуле: маленькие сдвиги меняют сеть от паутины до лабиринта.',
        en: 'Scrub turn angle or sensor reach in the formula to shift from webs to mazes.',
      },
      {
        ru: 'Попробуйте пресеты «Сосуды», «Лабиринт» и «Острова».',
        en: 'Try the “Vessels”, “Maze”, and “Islands” presets.',
      },
    ],
    controls: [
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Три характера поведения агентов: жилки, лабиринт, острова.', en: 'Three behavioral regimes: vessels, maze, and islands.' },
      },
      {
        label: { ru: 'Заново', en: 'Reseed' },
        desc: { ru: 'Распределяет агентов заново из центра.', en: 'Reseeds all agents cleanly.' },
      },
    ],
  },

  growth: {
    summary: {
      ru: 'Замкнутая линия непрерывно удлиняется, но её участки отталкиваются друг от друга. Когда места перестаёт хватать, линия закладывается в складки, как коралл или лишайник.',
      en: 'A closed curve grows steadily longer while repelling itself. Running out of space, it buckles into coral-like folds.',
    },
    cue: {
      ru: 'Нарисуйте замкнутую петлю на холсте — она начнёт расти',
      en: 'Draw any closed loop on the canvas to grow it',
    },
    steps: [
      {
        ru: 'Нарисуйте на холсте любую замкнутую форму одним движением — она станет новым семенем роста.',
        en: 'Sketch any closed loop in one stroke to use it as the new growth seed.',
      },
      {
        ru: 'Потяните «рост» и «жёсткость» в формуле: высокая жёсткость даёт плавные лопасти, низкая — мелкую рябь.',
        en: 'Scrub growth and stiffness in the formula: stiffer ribbons form broad lobes, softer ones ruffle tightly.',
      },
      {
        ru: 'Откройте «О работе», чтобы включить годичные кольца истории роста или выбрать форму старта.',
        en: 'Open “About” to show growth-history rings or switch starter shapes.',
      },
    ],
    controls: [
      {
        label: { ru: 'Заново / Пауза', en: 'Restart / Pause' },
        desc: { ru: 'Начинает рост с нуля или замораживает форму.', en: 'Restarts growth from the seed or freezes the current shape.' },
      },
    ],
  },

  chladni: {
    summary: {
      ru: 'Стальная пластина вибрирует со звуковой частотой. Песок подбрасывает там, где пластина дрожит, и он собирается в светлые узоры вдоль неподвижных узловых линий.',
      en: 'A steel plate vibrates at an audible pitch. Sand bounces away from moving areas and settles into crisp patterns along still nodal lines.',
    },
    cue: {
      ru: 'Ведите по шкале частот внизу или перетащите шпильку на пластине',
      en: 'Slide the frequency bar below or drag the brass pin',
    },
    steps: [
      {
        ru: 'Ведите пальцем по полосе частот в самом низу и остановитесь на золотой засечке — на резонансе песок мгновенно сложится в чёткую геометрическую фигуру.',
        en: 'Drag along the bottom frequency strip and pause on a gold resonance tick — the sand snaps into a crisp figure.',
      },
      {
        ru: 'Нажмите «Включить звук», чтобы услышать ту самую частоту, на которой сейчас дрожит пластина.',
        en: 'Press “Turn on sound” to hear the exact pitch driving the plate.',
      },
      {
        ru: 'Схватите латунную шпильку прямо на пластине и перетащите её в сторону — особенно на длинных золотых засечках узор перестроится.',
        en: 'Drag the brass drive pin directly on the plate — especially on tall gold ticks, the pattern reshapes.',
      },
    ],
    controls: [
      {
        label: { ru: 'Полоса частот и «К резонансу»', en: 'Frequency strip & “Next resonance”' },
        desc: { ru: 'Меняет частоту; длинные золотые засечки — самые богатые кратные резонансы.', en: 'Tunes the pitch; tall gold ticks mark rich multi-mode resonances.' },
      },
      {
        label: { ru: 'Включить звук', en: 'Turn on sound' },
        desc: { ru: 'Воспроизводит живой тон пластины (можно регулировать громкость).', en: 'Plays the live plate pitch with volume control.' },
      },
      {
        label: { ru: 'Рассыпать песок', en: 'Pour fresh sand' },
        desc: { ru: 'Равномерно рассыпает песок по пластине заново.', en: 'Scatters fresh sand evenly across the plate.' },
      },
    ],
  },

  fourier: {
    summary: {
      ru: 'Любую замкнутую линию можно нарисовать суммой вращающихся кругов, закреплённых друг на друге (эпициклов). Чем больше кругов N, тем точнее контур.',
      en: 'Any closed curve can be traced by chained rotating circles (epicycles). More circles N mean a sharper match.',
    },
    cue: {
      ru: 'Потяните число кругов N в формуле или нажмите «Нарисовать»',
      en: 'Drag N in the formula or press “Draw” to sketch your own',
    },
    steps: [
      {
        ru: 'Потяните число N в формуле вниз до 3–5 кругов — увидите грубый эскиз, потом поднимите до 60+, чтобы проявились острые углы.',
        en: 'Drag N down to 3–5 circles for a rough sketch, then raise it past 60 to sharpen the corners.',
      },
      {
        ru: 'Нажмите «Нарисовать» и проведите на экране любой свой силуэт одним движением — круги тут же начнут его воспроизводить.',
        en: 'Press “Draw” and trace any closed shape in one stroke — the circles will immediately recreate it.',
      },
      {
        ru: 'Сравните разные контуры в меню «Фигура».',
        en: 'Compare preset silhouettes in the “Shape” menu.',
      },
    ],
    controls: [
      {
        label: { ru: 'Фигура', en: 'Shape' },
        desc: { ru: 'Готовые контуры для разложения на круги.', en: 'Built-in silhouettes to decompose into circles.' },
      },
      {
        label: { ru: 'Нарисовать', en: 'Draw' },
        desc: { ru: 'Режим рисования собственной линии одним штрихом.', en: 'Lets you sketch your own single-stroke curve.' },
      },
    ],
  },

  modular: {
    summary: {
      ru: 'На круге стоят n точек, и каждая точка i соединена прямой с точкой k·i по кругу. Из одних только прямых хорд сами собой проступают плавные огибающие кривые.',
      en: 'n points around a circle each connect to point k·i (mod n). Straight chords alone weave smooth curved envelopes.',
    },
    cue: {
      ru: 'Потяните k в формуле или нажмите «Плавно менять k»',
      en: 'Drag k in the formula or press “Slowly increase k”',
    },
    steps: [
      {
        ru: 'Откройте меню «Кривые» и посмотрите кардиоиду (k = 2) и нефроиду (k = 3).',
        en: 'Open “Curves” to compare the cardioid (k = 2) and nephroid (k = 3).',
      },
      {
        ru: 'Нажмите «Плавно менять k» — между целыми числами хорды сплетаются в подвижное кружево.',
        en: 'Press “Slowly increase k” to watch fractional multipliers weave shimmering lace.',
      },
      {
        ru: 'Потяните число точек n вниз до 30, чтобы увидеть отдельные прямые отрезки.',
        en: 'Lower n down to ~30 to clearly see the individual straight chords.',
      },
    ],
    controls: [
      {
        label: { ru: 'Кривые', en: 'Curves' },
        desc: { ru: 'Знаменитые целые множители k и их огибающие.', en: 'Famous integer multipliers and their envelopes.' },
      },
      {
        label: { ru: 'Плавно менять k', en: 'Slowly increase k' },
        desc: { ru: 'Запускает непрерывную анимацию множителя k.', en: 'Continuously animates multiplier k.' },
      },
    ],
  },

  lissajous: {
    summary: {
      ru: 'Точка одновременно колеблется по горизонтали и по вертикали. Простые дроби частот (2:3, 3:4) дают неподвижный узел, а крошечный сдвиг заставляет фигуру «вращаться в 3D».',
      en: 'A beam oscillates horizontally and vertically at once. Simple frequency ratios lock into a still knot; a tiny detune makes it appear to spin in 3D.',
    },
    cue: {
      ru: 'Включите звук и выберите интервал или потяните фазу φ',
      en: 'Turn on sound, pick an interval, or drag phase φ',
    },
    steps: [
      {
        ru: 'Нажмите «Включить звук» и выберите в «Интервалах» квинту (3:2) или кварту (4:3) — вы одновременно услышите и увидите гармонию.',
        en: 'Turn on sound and pick a musical interval (3:2, 4:3) to hear and see harmony together.',
      },
      {
        ru: 'Потяните угол фазы φ в формуле — плоский узор начнёт поворачиваться, как объёмная проволока.',
        en: 'Drag phase φ in the formula to turn the flat knot like a 3D wire.',
      },
      {
        ru: 'Откройте «О работе → Исследовать» и чуть сдвиньте «Расстройку Y» — фигура закрутится сама.',
        en: 'Open “About → Explore” and add a tiny Y detune to set the knot spinning.',
      },
    ],
    controls: [
      {
        label: { ru: 'Включить звук', en: 'Turn on sound' },
        desc: { ru: 'Звучат два чистых тона в выбранном отношении частот.', en: 'Plays two pure tones at the chosen frequency ratio.' },
      },
      {
        label: { ru: 'Интервалы', en: 'Intervals' },
        desc: { ru: 'Музыкальные соотношения частот (унисон, октава, квинта, терция).', en: 'Musical frequency ratios (unison, octave, fifth, third).' },
      },
    ],
  },

  penrose: {
    summary: {
      ru: 'Два вида ромбов полностью покрывают плоскость, но узор никогда не повторяется при сдвиге. Отношение широких ромбов к узким стремится к золотому сечению φ.',
      en: 'Two rhombus tiles cover the whole plane without ever repeating under translation, in the golden ratio φ.',
    },
    cue: {
      ru: 'Нажимайте «Ещё уровень» или кликните по любой плитке',
      en: 'Press “Next level” or tap any tile to inspect it',
    },
    steps: [
      {
        ru: 'Нажмите «Ещё уровень» несколько раз — каждый ромб дробится на более мелкие по правилу Робинсона.',
        en: 'Press “Next level” several times to subdivide tiles by Robinson’s rule.',
      },
      {
        ru: 'Включите «Показать правило»: непрерывные цветные дуги показывают, как плитки обязаны стыковаться.',
        en: 'Toggle “Show rule” to reveal continuous Conway arcs enforcing non-periodicity.',
      },
      {
        ru: 'Нажмите на любую плитку — подсветятся все её «братья» из одного родительского треугольника.',
        en: 'Tap any tile to highlight siblings born from the same parent triangle.',
      },
    ],
    controls: [
      {
        label: { ru: 'Ещё уровень', en: 'Next level' },
        desc: { ru: 'Увеличивает глубину разбиения мозаики.', en: 'Subdivides the tiling one level deeper.' },
      },
      {
        label: { ru: 'Показать правило', en: 'Show rule' },
        desc: { ru: 'Отображает дуги Конвея — локальное правило стыковки.', en: 'Shows Conway matching arcs.' },
      },
    ],
  },

  hyperbolic: {
    summary: {
      ru: 'Вся бесконечная плоскость Лобачевского умещена внутри круга: все плитки на тарелке на самом деле одинакового размера, а к краю просто сжимаются перспективой.',
      en: 'The infinite hyperbolic plane fits inside one disk: every tile is actually the exact same hyperbolic size, just foreshortened near the rim.',
    },
    cue: {
      ru: 'Тяните диск рукой или нажмите на крошечную плитку у самого края',
      en: 'Drag the disk or tap a tiny tile near the rim',
    },
    steps: [
      {
        ru: 'Нажмите на самую маленькую плитку у края диска — она плавно приплывёт в центр и окажется в полный рост.',
        en: 'Tap a tiny peripheral tile — it smoothly glides to the center at full size.',
      },
      {
        ru: 'Потяните тарелку в любую сторону, как глобус без конца.',
        en: 'Drag across the plate in any direction to glide endlessly.',
      },
      {
        ru: 'Откройте меню «Мозаики» и сравните {7, 3}, {5, 4} и {4, 5}.',
        en: 'Open “Tilings” to compare {7, 3}, {5, 4}, and {4, 5}.',
      },
    ],
    controls: [
      {
        label: { ru: 'Мозаики', en: 'Tilings' },
        desc: { ru: 'Выбор числа сторон плитки p и сколько их сходится в вершине q.', en: 'Choose polygon sides p and how many meet at a corner q.' },
      },
      {
        label: { ru: 'В центр', en: 'Center' },
        desc: { ru: 'Возвращает симметричный вид в начало координат.', en: 'Returns the disk to its symmetric origin.' },
      },
    ],
  },

  gyroid: {
    summary: {
      ru: 'Бесконечная изогнутая поверхность делит пространство на два переплетённых лабиринта — белый и синий. Они проходят вплотную друг к другу, но нигде не встречаются.',
      en: 'A triply periodic curved surface splits space into two intertwined labyrinths — porcelain white and cobalt blue — that never touch.',
    },
    cue: {
      ru: 'Вращайте скульптуру рукой · нажмите «Срез», чтобы заглянуть внутрь',
      en: 'Drag to orbit · press “Slice” to peer inside both labyrinths',
    },
    steps: [
      {
        ru: 'Повращайте керамику мышью или пальцем, приближая колесом или щипком.',
        en: 'Drag to orbit the ceramic and scroll or pinch to zoom.',
      },
      {
        ru: 'Нажмите «Срез», чтобы разрезать скульптуру и увидеть оба канала изнутри.',
        en: 'Press “Slice” to cut through the sculpture and inspect both channels.',
      },
      {
        ru: 'Потяните числа t и δ в формуле — стенка будет истончаться или перетекать в один из лабиринтов.',
        en: 'Drag t and δ in the formula to vary shell thickness and channel balance.',
      },
    ],
    controls: [
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Ячейка, плотный лабиринт или открытый срез.', en: 'Unit cell, dense labyrinth, or cutaway slice.' },
      },
      {
        label: { ru: 'Срез', en: 'Slice' },
        desc: { ru: 'Переключает плоский срез, открывающий внутренние туннели.', en: 'Toggles a flat cutaway revealing the interior tunnels.' },
      },
    ],
  },

  boy: {
    summary: {
      ru: 'Односторонняя поверхность без краёв (погружение проективной плоскости в 3D). Из-за самопересечения у неё нет «внутри» и «снаружи» — это видно по полупрозрачному фарфору и движению стрелки.',
      en: 'A closed one-sided surface (the real projective plane immersed in 3D). Through translucent porcelain you can watch its self-intersection and flipping normal arrow.',
    },
    cue: {
      ru: 'Вращайте прозрачный фарфор — следите за стрелкой внутри',
      en: 'Orbit the translucent porcelain and follow the brass arrow inside',
    },
    steps: [
      {
        ru: 'Повращайте полупрозрачную скульптуру и проследите за латунной стрелкой: пройдя ровно 1 круг, она приходит в ту же точку перевёрнутой вверх ногами!',
        en: 'Orbit the translucent sculpture and watch the brass arrow: after 1 loop it returns to the exact same spot upside down!',
      },
      {
        ru: 'Дождитесь второго круга — только после двух полных обходов стрелка возвращается в исходное положение.',
        en: 'Watch a second circuit — only after 2 full loops does the arrow return to its original direction.',
      },
      {
        ru: 'Выберите в пресетах «Лента Мёбиуса» (или уменьшите ширину w в формуле), чтобы увидеть, как внутри поверхности Боя прячется классическая лента Мёбиуса.',
        en: 'Select “Möbius strip” in Presets (or lower w in the formula) to reveal the classic Möbius strip inside Boy’s surface.',
      },
    ],
    controls: [
      {
        label: { ru: 'Стрелка / Пауза', en: 'Walk normal / Pause' },
        desc: { ru: 'Запускает или останавливает обход латунной стрелки нормали по петле.', en: 'Starts or pauses the brass normal arrow along the loop.' },
      },
      {
        label: { ru: 'Прозрачность', en: 'Translucent' },
        desc: { ru: 'Переключает между прозрачным фарфором (видно внутри) и плотной глазурью.', en: 'Toggles see-through porcelain vs. opaque satin glaze.' },
      },
      {
        label: { ru: 'Пресеты', en: 'Presets' },
        desc: { ru: 'Полная поверхность Боя, лента Мёбиуса или плотный фарфор.', en: 'Full Boy’s surface, Möbius strip, or opaque porcelain.' },
      },
    ],
  },

  e8: {
    summary: {
      ru: 'Самый симметричный кристалл в восьми измерениях: 240 вершин, и каждая касается ровно 56 соседей. На двумерном чертеже он складывается в 30-лучевую розетку Кокстера.',
      en: 'The most symmetric crystal in 8 dimensions: 240 roots, each touching exactly 56 neighbors, projected onto a 30-fold Coxeter rosette.',
    },
    cue: {
      ru: 'Тяните лист, чтобы вращать кристалл в 8D · нажмите на любую точку',
      en: 'Drag to rotate in 8D · tap any dot to see its 56 neighbors',
    },
    steps: [
      {
        ru: 'Потяните по экрану — вы поворачиваете восьмимерный кристалл и видите, как 240 точек рассыпаются и снова выстраиваются.',
        en: 'Drag across the sheet to rotate the 8D crystal and watch its 240 roots sweep across the plane.',
      },
      {
        ru: 'Нажмите на любую точку — вспыхнут кобальтом ровно 56 её ближайших соседей.',
        en: 'Tap any root to light up all 56 of its nearest cobalt neighbors.',
      },
      {
        ru: 'Нажмите «Кристаллизовать», чтобы плавно вернуть идеальную розетку Кокстера, или «Отразить» для 8D-симметрии.',
        en: 'Press “Crystallize” to snap back to the Coxeter rosette, or “Reflect” for an 8D mirror symmetry.',
      },
    ],
    controls: [
      {
        label: { ru: 'Кристаллизовать', en: 'Crystallize' },
        desc: { ru: 'Возвращает 8D-решётку в симметричную проекцию Кокстера.', en: 'Snaps the 8D lattice back into the Coxeter projection.' },
      },
      {
        label: { ru: 'Отразить', en: 'Reflect' },
        desc: { ru: 'Выполняет отражение кристалла в восьми измерениях.', en: 'Applies an 8D reflection symmetry.' },
      },
    ],
  },

  'slices-4d': {
    summary: {
      ru: 'Как трёхмерный шар оставляет на плоском листе растущий и тающий круг, так четырёхмерный гиперкуб, проходя сквозь наш 3D-мир (w = s), превращается в меняющийся многогранник.',
      en: 'Just as a 3D sphere slices a flat page into a growing and shrinking circle, a 4D hypercube passing through our 3D space (w = s) morphs through 3D polyhedra.',
    },
    cue: {
      ru: 'Двигайте ползунок «Сечение w» в углу или вращайте фигуру',
      en: 'Slide “Slice w” in the corner widget or drag to orbit',
    },
    steps: [
      {
        ru: 'Подвигайте ползунок «Сечение w» в виджете (или нажмите «Пройти сквозь») — 3D-сечение появится из точки, вырастет в многогранник и снова исчезнет.',
        en: 'Drag the “Slice w” slider (or press “Pass through”) to watch the 3D cross-section emerge, morph, and vanish.',
      },
      {
        ru: 'Переключайте углы 4D-поворота прямо в виджете («Куб», «Призма», «Октаэдр») — один и тот же гиперкуб режется совершенно разными фигурами.',
        en: 'Switch 4D angle presets (“Cube”, “Prism”, “Octahedron”) to see the exact same hypercube slice into totally different solids.',
      },
      {
        ru: 'Нажмите «Проекция» внизу, чтобы увидеть тень всех 32 рёбер гиперкуба сразу.',
        en: 'Press “Projection” below to see the shadow of all 32 hypercube edges at once.',
      },
    ],
    controls: [
      {
        label: { ru: 'Виджет «Сечение w»', en: '“Slice w” widget' },
        desc: { ru: 'Ползунок 4-й координаты, авто-пролёт и быстрые 4D-углы (куб, призма, октаэдр).', en: '4th-dimension slider, auto pass-through, and quick 4D rotation angles.' },
      },
      {
        label: { ru: 'Гиперкуб / Гиперсфера', en: 'Hypercube / Hypersphere' },
        desc: { ru: 'Переключает 4D-тело, проходящее сквозь наш мир.', en: 'Switches the 4D solid passing through 3D space.' },
      },
      {
        label: { ru: 'Проекция / Сечение', en: 'Projection / Slice' },
        desc: { ru: 'Сравнивает плоское 3D-сечение с проволочной проекцией всех рёбер.', en: 'Compares a 3D cross-section with a full wireframe projection.' },
      },
    ],
  },

  fluid: {
    summary: {
      ru: 'Живая 2D-симуляция уравнений Навье–Стокса и традиционной техники эбру: плавающий пигмент переносится несжимаемой жидкостью, закручиваясь в тонкие вихри.',
      en: 'A live 2D Navier–Stokes fluid and traditional Ebru marbling tray: floating pigment rides incompressible vortices into razor-thin ribbons.',
    },
    cue: {
      ru: 'Нажмите — капля краски · проведите — закрутить поток',
      en: 'Tap to drop pigment · drag to swirl the fluid',
    },
    steps: [
      {
        ru: 'Коротко нажмите на лист — упадёт круглая капля краски, мягко раздвигающая соседние кольца. Выберите другой цвет в палитре в углу и капните рядом.',
        en: 'Tap the sheet to drop a round bead of pigment; pick another color from the corner palette and drop nearby.',
      },
      {
        ru: 'Включите «Гребень» и проведите поперёк капель — семь зубьев вытянут их в классический узор «павлиний хвост».',
        en: 'Toggle “Comb” and sweep across the drops — seven teeth pull them into a classic peacock feather.',
      },
      {
        ru: 'Когда узор понравится, нажмите «Оттиск», чтобы сохранить свою открытку эбру в PNG.',
        en: 'When you like your marbling, press “Pull print” to save a PNG postcard.',
      },
    ],
    controls: [
      {
        label: { ru: 'Палитра (окно в углу)', en: 'Palette (corner widget)' },
        desc: { ru: 'Выбор цвета пигмента, переключение «Эбру / Чернила в воде» и очистка листа.', en: 'Pick pigment color, switch Ebru / Ink in water, or clear the basin.' },
      },
      {
        label: { ru: 'Гребень', en: 'Comb' },
        desc: { ru: 'Превращает кисть в 7 тонких зубьев для традиционного мраморирования.', en: 'Turns your pointer into 7 fine marbling teeth.' },
      },
      {
        label: { ru: 'Оттиск', en: 'Pull print' },
        desc: { ru: 'Сохраняет получившийся лист на устройство как картинку PNG.', en: 'Downloads your marbled sheet as a PNG postcard.' },
      },
    ],
  },

  caustics: {
    summary: {
      ru: 'Рябь на воде работает как сотни подвижных линз: по закону Снеллиуса гребни волн фокусируют солнечные лучи в яркие переливающиеся сети на каменном дне.',
      en: 'Water ripples act like shifting lenses: by Snell’s law, wave crests focus sunlight into glowing moving webs on the stone floor.',
    },
    cue: {
      ru: 'Коснитесь воды или проведите пальцем — волны соберут свет на дне',
      en: 'Tap or drag across the water to cast light webs below',
    },
    steps: [
      {
        ru: 'Коснитесь воды в двух местах или нажмите «Две капли» — пересекающиеся круги волн зажгут яркую сетку каустик на дне.',
        en: 'Tap two spots or press “Two drops” — colliding wave rings ignite a bright lattice of caustics.',
      },
      {
        ru: 'Медленно проведите пальцем по воде, как веслом, оставляя светящийся кильватерный след.',
        en: 'Drag slowly across the water like an oar to leave a luminous wake.',
      },
      {
        ru: 'Потяните глубину H в формуле или покрутите угол солнца в виджете «Солнце» в углу — фокус и оттенки воды изменятся.',
        en: 'Drag depth H in the formula or adjust the sun angle in the corner “Sun” widget to shift the focus.',
      },
    ],
    controls: [
      {
        label: { ru: 'Виджет «Солнце» (в углу)', en: '“Sun” widget (corner)' },
        desc: { ru: 'Направление и наклон солнечных лучей + кнопка «Успокоить воду».', en: 'Sunlight direction and tilt plus a “Calm water” button.' },
      },
      {
        label: { ru: 'Две капли', en: 'Two drops' },
        desc: { ru: 'Одновременно бросает две капли, чтобы увидеть интерференцию света.', en: 'Drops two simultaneous ripples to show light interference.' },
      },
      {
        label: { ru: 'Глубина H в формуле', en: 'Depth H in formula' },
        desc: { ru: 'Меняет расстояние до дна и фокусировку световых линий.', en: 'Changes water depth, focal sharpness, and tint.' },
      },
    ],
  },
};
