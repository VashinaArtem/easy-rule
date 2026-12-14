import type { Exhibit, Hall, HallId, OpenExhibit } from './types';

export const halls: Hall[] = [
  {
    id: 'infinity',
    numeral: 'I',
    title: { ru: 'Бесконечность', en: 'Infinity' },
    lead: {
      ru: 'Одно действие с числами на плоскости, повторённое снова и снова. Граница между «остаётся» и «улетает» оказывается бесконечно сложной: сколько ни приближай, узор не кончается.',
      en: 'One action with numbers on the plane, repeated again and again. The boundary between "stays" and "escapes" turns out to be infinitely complex: however much you zoom in, the pattern never ends.',
    },
  },
  {
    id: 'chaos',
    numeral: 'II',
    title: { ru: 'Хаос и рождение формы', en: 'Chaos and emergence of form' },
    lead: {
      ru: 'Правила без капли случайности, которые всё равно нельзя предсказать надолго. И правила, по которым из однородной смеси сами собой вырастают пятна, полосы и лабиринты.',
      en: 'Rules with no randomness that still cannot be predicted for long. And rules by which spots, stripes, and mazes grow on their own from a uniform mixture.',
    },
  },
  {
    id: 'harmony',
    numeral: 'III',
    title: { ru: 'Гармония', en: 'Harmony' },
    lead: {
      ru: 'Колебания, вращения и повторения. Звук складывает песок в узоры, сумма круговых движений рисует любую линию, а таблица умножения — кривые, известные со времён Возрождения.',
      en: 'Vibrations, rotations, and repetitions. Sound folds sand into patterns, a sum of circular motions draws any curve, and a multiplication table folds into curves known since the Renaissance.',
    },
  },
  {
    id: 'space',
    numeral: 'IV',
    title: { ru: 'Пространство и форма', en: 'Space and form' },
    lead: {
      ru: 'Поверхности, которые нельзя раскрасить с двух сторон, лабиринты, которые никогда не встречаются, и тела из пространств, где больше трёх направлений. Их можно повернуть, разрезать и пройти насквозь.',
      en: 'Surfaces that cannot be painted on two sides, labyrinths that never meet, and bodies from spaces with more than three directions. You can turn them, cut them, and pass through them.',
    },
  },
  {
    id: 'flows',
    numeral: 'V',
    title: { ru: 'Потоки и свет', en: 'Flows and light' },
    lead: {
      ru: 'Последний зал, в сумерках. Жидкость, которая помнит каждое движение руки, и свет, который волны собирают на дне в яркие линии.',
      en: 'The last hall, at dusk. A fluid that remembers every movement of the hand, and light that waves gather into bright lines on the bottom.',
    },
  },
];

export const exhibits: Exhibit[] = [
  {
    id: 'mandelbrot',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Множество Мандельброта', en: 'The Mandelbrot set' },
    gist: { ru: 'Что прячется на краю чёрной фигуры?', en: 'What hides along the black edge?' },
    author: { ru: 'Бенуа Мандельброт', en: 'Benoit Mandelbrot' },
    year: '1980',
    rule: 'z → z² + c',
    note: [
      {
        ru: 'На краю большого чёрного пятна можно найти крошечное пятно почти той же формы. У него даже есть собственные спутники.',
        en: 'Look along the edge of the big black shape for a tiny version of it. It even has satellites of its own.',
      },
      {
        ru: 'Компьютер снова и снова делает один расчёт для каждой точки. Если числа не улетают в бесконечность, точка остаётся чёрной. Похожие повторы в разных масштабах помогают художникам рисовать горы вплоть до мелких скал.',
        en: 'The computer repeats a calculation for each dot. If the numbers stay bounded, the dot is black. Artists use a similar trick of repeating shapes at different scales to build mountains down to the smallest crags.',
      },
    ],
    howTo: {
      ru: 'Приблизьте впадину между двумя большими долями. Ищите спирали.',
      en: 'Zoom into the valley between the two large lobes. Look for spirals.',
    },
    load: () => import('./mandelbrot/Artwork'),
  },
  {
    id: 'julia',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Множества Жюлиа', en: 'Julia sets' },
    gist: { ru: 'Как целый остров рассыпается в пыль', en: 'An island turns to dust' },
    author: { ru: 'Гастон Жюлиа и Пьер Фату', en: 'Gaston Julia and Pierre Fatou' },
    year: '1918',
    rule: 'z → z² + c,  c = const',
    note: [
      {
        ru: 'На этой карте могут исчезнуть сразу все мосты. Чуть сдвиньте одну точку, и цельный остров распадётся на россыпь крупинок.',
        en: 'Every bridge on this map can vanish at once. Move one dot a fraction and a single island breaks into specks.',
      },
      {
        ru: 'Каждая крупинка начинает путь со своего места, но все движутся по одному правилу. Узор показывает, кто останется поблизости. Так математики изучают, как небольшая поправка к правилу меняет судьбу всей системы.',
        en: 'Each speck sets out from a different place and follows the same rule. The pattern shows which ones stay nearby. Mathematicians use these maps to see how a tiny change to a rule can reshape an entire system.',
      },
    ],
    howTo: {
      ru: 'Меняйте число в формуле медленно. Удастся поймать момент разрыва?',
      en: 'Change a number in the formula slowly. Can you catch the instant the island splits?',
    },
    load: () => import('./julia/Artwork'),
  },
  {
    id: 'newton',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Бассейны Ньютона', en: 'Newton basins' },
    gist: { ru: 'Почему соседи приходят к разным ответам', en: 'Why neighbours find different answers' },
    author: { ru: 'Исаак Ньютон, Артур Кэли', en: 'Isaac Newton, Arthur Cayley' },
    year: '1669, 1879',
    rule: 'z → z − a · p(z) / p′(z)',
    note: [
      {
        ru: 'Представьте игру в «горячо — холодно» с несколькими тайниками. После каждой попытки компьютер уточняет догадку. Цвет точки говорит, какой тайник он в итоге нашёл.',
        en: 'Imagine a game of hot and cold with several prizes. The computer refines its guess after each try. A dot’s colour tells you which prize it found.',
      },
      {
        ru: 'Так инженеры подбирают ответ, когда его трудно вычислить сразу. На пёстрой границе особенно хорошо видно, как многое решает первая догадка.',
        en: 'Engineers refine guesses this way when a problem is hard to solve in one go. Along a colourful border you can see how much the first guess matters.',
      },
    ],
    howTo: {
      ru: 'Потяните цветное кольцо и проследите за границей двух цветов.',
      en: 'Drag a coloured ring and follow the border between two colours.',
    },
    load: () => import('./newton/Artwork'),
  },
  {
    id: 'lorenz',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Аттрактор Лоренца', en: 'The Lorenz attractor' },
    gist: { ru: 'Когда два прогноза погоды расходятся', en: 'When two weather forecasts disagree' },
    author: { ru: 'Эдвард Лоренц', en: 'Edward Lorenz' },
    year: '1963',
    rule: 'ẋ = σ(y − x),  ẏ = x(ρ − z) − y,  ż = xy − βz',
    note: [
      {
        ru: 'Два прогноза обещают одинаковое утро. Через неделю один обещает солнце, другой дождь. А началось всё с крошечной разницы в показаниях термометра.',
        en: 'Two forecasts agree about tomorrow morning. A week out, one predicts sunshine and the other rain. It could all start with a tiny difference in a temperature reading.',
      },
      {
        ru: 'Лоренц изучал, как движется нагретый воздух. В его модели почти одинаковые пути со временем расходятся. Поэтому синоптики запускают сразу несколько прогнозов с чуть разными исходными данными.',
        en: 'Lorenz studied how warm air moves. In his model, almost identical paths eventually drift apart. Weather forecasters run multiple forecasts with slightly different starting conditions for just this reason.',
      },
    ],
    howTo: {
      ru: 'Включите «Две бабочки». Сколько секунд они летят вместе?',
      en: 'Try the two butterflies. How many seconds do they fly together?',
    },
    load: () => import('./lorenz/Artwork'),
  },
  {
    id: 'gray-scott',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Реакция и диффузия', en: 'Reaction and diffusion' },
    gist: { ru: 'Откуда у зверя пятна?', en: 'Where do spots come from?' },
    author: { ru: 'Питер Грей и Стивен Скотт; Джон Пирсон', en: 'Peter Gray and Stephen Scott; John Pearson' },
    year: '1984, 1993',
    rule: 'u̇ = Dᵤ∇²u − uv² + F(1 − u),  v̇ = Dᵥ∇²v + uv² − (F + k)v',
    note: [
      {
        ru: 'Поставьте кляксу и подождите. Она может разделиться надвое, вытянуться в полоску или оставить после себя целый лабиринт.',
        en: 'Make a blot and wait. It might split in two, stretch into a stripe or leave a whole maze behind.',
      },
      {
        ru: 'Здесь смешиваются два вещества. Они реагируют друг с другом и растекаются с разной скоростью. Похожие модели помогают исследовать, как у животных появляются пятна и полосы.',
        en: 'Two substances react as they spread at different speeds. Researchers use similar models to explore how animals develop spots and stripes.',
      },
    ],
    howTo: {
      ru: 'Проведите линию поперёк готового узора. Как он залатает разрыв?',
      en: 'Draw a line across a pattern. How will it mend the gap?',
    },
    load: () => import('./gray-scott/Artwork'),
  },
  {
    id: 'chladni',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Фигуры Хладни', en: 'Chladni figures' },
    gist: { ru: 'Где на звучащей пластине тише всего?', en: 'Where is a ringing plate still?' },
    author: { ru: 'Эрнст Хладни', en: 'Ernst Chladni' },
    year: '1787',
    rule: 'ρh ∂²w/∂t² + D∇⁴w = F',
    note: [
      {
        ru: 'Песчинки выдают самые тихие места на звучащей пластине. Там, где металл сильно дрожит, песок подпрыгивает. Там, где он почти неподвижен, песок собирается в тонкие линии.',
        en: 'Sand reveals the quietest places on a ringing plate. Grains bounce off the shaking parts and settle in fine lines where the metal barely moves.',
      },
      {
        ru: 'Скрипичные мастера так проверяют, как вибрирует деревянная дека. Сняв немного дерева, мастер может увидеть, как изменился рисунок.',
        en: 'Violin makers use this trick to study a wooden soundboard. Shaving off a little wood can change the pattern.',
      },
    ],
    howTo: {
      ru: 'Медленно ведите по шкале частоты. На какой отметке линии станут чёткими?',
      en: 'Move slowly along the frequency scale. Where do the lines sharpen?',
    },
    load: () => import('./chladni/Artwork'),
  },
  {
    id: 'fourier',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Эпициклы Фурье', en: 'Fourier epicycles' },
    gist: { ru: 'Как нарисовать угол кругами', en: 'Drawing a corner with circles' },
    author: { ru: 'Жозеф Фурье', en: 'Joseph Fourier' },
    year: '1807',
    rule: 'z(t) = c₀ + c₁e^{2πit} + c₋₁e^{−2πit} + c₂e^{4πit} + …',
    note: [
      {
        ru: 'Один круг везёт на себе другой, тот везёт следующий. На последнем закреплён карандаш. Вместе они могут обвести даже квадрат.',
        en: 'One spinning circle carries another, which carries the next. A pencil rides on the last one. Together they can even trace a square.',
      },
      {
        ru: 'Большие круги задают общий силуэт, маленькие уточняют детали. Похожим способом звук раскладывают на простые тоны, чтобы в записи можно было приглушить гул.',
        en: 'Large circles sketch the outline. Small ones add detail. Breaking sound into simple tones in much the same way lets you turn down the hum in a recording.',
      },
    ],
    howTo: {
      ru: 'Нарисуйте звезду и добавляйте круги. Следите за кончиками лучей.',
      en: 'Draw a star and add circles. Watch the tips.',
    },
    load: () => import('./fourier/Artwork'),
  },
  {
    id: 'modular',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Таблица умножения на круге', en: 'Multiplication table on a circle' },
    gist: { ru: 'Из прямых нитей получается сердце', en: 'A heart made of straight threads' },
    author: { ru: 'Классический сюжет', en: 'A classic motif' },
    year: '',
    rule: 'i → k · i  (mod n)',
    note: [
      {
        ru: 'Присмотритесь к изгибу сердца. Ни одна нить не изгибается. Глаз сам проводит линию там, где много прямых подходят вплотную друг к другу.',
        en: 'Look closely at the curve of the heart. Every thread is straight. Your eye traces a line where many threads brush past one another.',
      },
      {
        ru: 'Пронумеруем гвоздики по кругу и соединим каждый с номером вдвое больше. Когда номера кончатся, продолжим счёт с начала. Такую картину можно собрать из настоящих гвоздиков и ниток.',
        en: 'Number pins around a circle and connect each pin to twice its number. Wrap around when you run out of numbers. You can make the picture with real pins and thread.',
      },
    ],
    howTo: {
      ru: 'Поменяйте множитель с 2 на 3. Сколько теперь острых кончиков?',
      en: 'Change the multiplier from 2 to 3. How many points do you see now?',
    },
    load: () => import('./modular/Artwork'),
  },
  {
    id: 'domain-coloring',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Комплексные функции', en: 'Complex functions' },
    gist: { ru: 'Как погасить цветной вихрь', en: 'How to cancel a colour swirl' },
    author: { ru: 'Фрэнк Фэррис', en: 'Frank Farris' },
    year: '1998',
    rule: 'f(z) = ∏(z − aᵢ) / ∏(z − bⱼ)',
    note: [
      {
        ru: 'Обойдите взглядом чёрную точку. Вы пройдёте через всю радугу. Вокруг светлого кольца те же цвета идут в обратном порядке.',
        en: 'Trace a circle around a black dot. You pass through the whole rainbow. Around a light ring the same colours run in reverse.',
      },
      {
        ru: 'Цвет работает как стрелка компаса. Он показывает, куда указывает результат вычисления. По таким картам математики сразу замечают места, где ответ обращается в ноль или резко растёт.',
        en: 'Colour acts like a compass needle, showing which way the result of a calculation points. These maps help mathematicians spot where a result reaches zero or grows very large.',
      },
    ],
    howTo: {
      ru: 'Перетащите чёрную точку в кольцо. Что осталось от двух вихрей?',
      en: 'Drag the black dot into the ring. What remains of the two swirls?',
    },
    load: () => import('./domain-coloring/Artwork'),
  },
  {
    id: 'apollonian',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Аполлониева сетка', en: 'Apollonian gasket' },
    gist: { ru: 'Можно ли заполнить все щели?', en: 'Can you fill every gap?' },
    author: { ru: 'Аполлоний Пергский · Рене Декарт', en: 'Apollonius of Perga · René Descartes' },
    year: '200 до н. э. / 1643',
    rule: '(b₁ + b₂ + b₃ + b₄)² = 2(b₁² + b₂² + b₃² + b₄²)',
    note: [
      {
        ru: 'Между тремя касающимися монетами остаётся щель. Вставьте в неё самую большую монетку, какая поместится. Теперь щелей уже три.',
        en: 'Three touching coins leave a gap. Fit the largest possible coin into it. Now you have three gaps.',
      },
      {
        ru: 'Сколько бы кругов вы ни добавили, всегда найдётся место для ещё одного. Это удобная модель для изучения того, как мелкие зёрна заполняют пустоты между крупными.',
        en: 'However many circles you add, there is always room for another. It is a useful model for exploring how small grains fill the spaces between larger ones.',
      },
    ],
    howTo: {
      ru: 'Коснитесь самой узкой щели и посмотрите, что в ней поместилось.',
      en: 'Tap the narrowest gap and see what fits inside.',
    },
    load: () => import('./apollonian/Artwork'),
  },
  {
    id: 'cellular',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Искусственная жизнь', en: 'Artificial life' },
    gist: { ru: 'Кто ведёт существо по экрану?', en: 'Who steers the creature?' },
    author: { ru: 'Джон Конвей · Берт Чан', en: 'John Conway · Bert Chan' },
    year: '1970 / 2019',
    rule: 'A ← clip(A + dt·G(K ∗ A), 0, 1)',
    note: [
      {
        ru: 'Пятно плывёт, почти не меняя очертаний. Но если следить за одной клеткой экрана, она остаётся на месте и лишь меняет яркость.',
        en: 'A blob swims by, keeping its shape. Watch one cell of the screen and it stays put, changing only in brightness.',
      },
      {
        ru: 'Каждая клетка смотрит, что происходит рядом, и решает, светлеть ей или темнеть. Такие модели помогают разобраться, как из действий соседей складывается общее движение, например волна на трибунах.',
        en: 'Each cell checks its neighbours to decide whether to brighten or fade. These models help explain how local actions produce collective motion, like a wave in a stadium.',
      },
    ],
    howTo: {
      ru: 'Коснитесь поля рядом с движущимся пятном. Удастся изменить его курс?',
      en: 'Touch the field near a moving blob. Can you steer it?',
    },
    load: () => import('./cellular/Artwork'),
  },
  {
    id: 'attractors',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Аттракторы Клиффорда и де Йонга', en: 'Clifford and de Jong attractors' },
    gist: { ru: 'Шёлковая ткань из следов одной точки', en: 'Silk woven by a single dot' },
    author: { ru: 'Клиффорд Пиковер · Питер де Йонг', en: 'Clifford Pickover · Peter de Jong' },
    year: '1987',
    rule: 'x′ = sin(ay) + c·cos(ax),  y′ = sin(bx) + d·cos(by)',
    note: [
      {
        ru: 'У этой ткани одна нить. Точка делает шаг, по новому положению вычисляет следующий и так повторяет миллионы раз. Где она бывает чаще, там след гуще.',
        en: 'A single thread makes this fabric. A dot takes a step, uses its new position to work out the next one and repeats millions of times. Frequent visits leave a denser trace.',
      },
      {
        ru: 'Так можно увидеть привычки непредсказуемого движения. Трудно угадать следующий виток, зато сразу видно, какие места точка обходит стороной.',
        en: 'A map like this reveals the habits of unpredictable motion. The next turn can be hard to guess, yet you can see at a glance which places the dot avoids.',
      },
    ],
    howTo: {
      ru: 'Медленно ведите по рисунку. Попробуйте стянуть ткань в несколько точек.',
      en: 'Move slowly across the drawing. Try to pull the fabric into a few dots.',
    },
    load: () => import('./attractors/Artwork'),
  },
  {
    id: 'physarum',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Живая сеть', en: 'A living network' },
    gist: { ru: 'Как проложить дороги без карты', en: 'Building roads without a map' },
    author: { ru: 'Джефф Джонс', en: 'Jeff Jones' },
    year: '2010',
    rule: 'T ← e⁻λ·ᵈᵗ · Blur(T + deposit)',
    note: [
      {
        ru: 'Каждая точка оставляет пахучий след и сворачивает туда, где сильнее пахнет. По оживлённой тропе идёт всё больше точек, а заброшенные тропы исчезают.',
        en: 'Each dot leaves a scent and turns towards the strongest smell. Busy trails attract more travellers while abandoned paths fade.',
      },
      {
        ru: 'Так возникает сеть, похожая на ту, которую строит слизевик в поисках еды. Исследователи сравнивают такие сети с железными дорогами. Как соединить города короткими путями и сохранить объезды?',
        en: 'The network resembles the trails a slime mould builds to find food. Researchers compare these with railways. How can you link cities with short routes and still keep detours?',
      },
    ],
    howTo: {
      ru: 'Поставьте две точки по краям поля. Где пройдёт главная дорога?',
      en: 'Place two dots at opposite edges. Where will the main road run?',
    },
    load: () => import('./physarum/Artwork'),
  },
  {
    id: 'growth',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Дифференциальный рост', en: 'Differential growth' },
    gist: { ru: 'Почему у листа волнистый край', en: 'Why a leaf curls at the edges' },
    author: { ru: 'Энди Ломас · Андерс Хофф', en: 'Andy Lomas · Anders Hoff' },
    year: '2014',
    rule: 'lᵢ ← lᵢ·eᵍ·ᵈᵗ,  ṗ = −∇(Eₛ + E_b + Eᵣ)',
    note: [
      {
        ru: 'Представьте, что к короткому рукаву пришили слишком длинную ленту. Лишней длине нужно куда-то деться. Получится оборка.',
        en: 'Imagine sewing a long ribbon onto a much shorter cuff. The extra length has to go somewhere. You get a ruffle.',
      },
      {
        ru: 'Здесь линия растёт, а её соседние участки отталкиваются. Похожая теснота помогает объяснить, почему край листа капусты идёт волнами, когда растёт быстрее середины.',
        en: 'Here a line grows while nearby folds push apart. Similar crowding helps explain why a cabbage leaf ruffles when its edge grows faster than its centre.',
      },
    ],
    howTo: {
      ru: 'Нарисуйте тесную петлю. Где появится первая складка?',
      en: 'Draw a tight loop. Where does the first fold appear?',
    },
    load: () => import('./growth/Artwork'),
  },
  {
    id: 'lissajous',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Фигуры Лиссажу', en: 'Lissajous figures' },
    gist: { ru: 'Как выглядит созвучие', en: 'The shape of a chord' },
    author: { ru: 'Жюль Антуан Лиссажу', en: 'Jules Antoine Lissajous' },
    year: '1857',
    rule: 'x = A sin(2πfₓt + φ),  y = B sin(2πfᵧt)',
    note: [
      {
        ru: 'Один звук качает точку из стороны в сторону, другой ведёт вверх и вниз. Когда один успевает сделать два колебания за одно колебание другого, можно получить восьмёрку.',
        en: 'One tone moves a dot from side to side. A second moves it up and down. If one swings twice while the other swings once, they can trace a figure eight.',
      },
      {
        ru: 'Так на экране осциллографа сравнивают два сигнала. Даже крошечную расстройку видно по тому, как медленно поворачивается рисунок.',
        en: 'Technicians compare signals this way on an oscilloscope. A tiny tuning error shows up as a slowly turning pattern.',
      },
    ],
    howTo: {
      ru: 'Выберите октаву и чуть измените одну частоту. Следите за петлями.',
      en: 'Choose an octave and nudge one frequency. Watch the loops.',
    },
    load: () => import('./lissajous/Artwork'),
  },
  {
    id: 'penrose',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Мозаика Пенроуза', en: 'Penrose tiling' },
    gist: { ru: 'Узор, который нельзя сдвинуть на шаг', en: 'A pattern that never quite repeats' },
    author: { ru: 'Роджер Пенроуз', en: 'Roger Penrose' },
    year: '1974',
    rule: 'φ = (1 + √5) / 2',
    note: [
      {
        ru: 'У обычных обоев можно найти шаг повтора. Сдвиньте полосу на этот шаг, и все цветы совпадут. Здесь совпадут несколько звёзд, но где-нибудь обязательно обнаружится отличающаяся плитка.',
        en: 'Wallpaper repeats at regular intervals. Slide it by one repeat and every flower lines up. Here a few stars may match, but somewhere a tile will always be out of place.',
      },
      {
        ru: 'Такой порядок встречается и в природе. Внутри некоторых сплавов атомы выстраиваются в похожие узоры без повторяющегося блока. Эти структуры называют квазикристаллами.',
        en: 'Nature does this too. In some alloys, atoms form orderly patterns without a repeating block. These structures are called quasicrystals.',
      },
    ],
    howTo: {
      ru: 'Найдите две одинаковые звезды. Сравните плитки вокруг них.',
      en: 'Find two matching stars. Compare the tiles around them.',
    },
    load: () => import('./penrose/Artwork'),
  },
  {
    id: 'hyperbolic',
    hall: 'space',
    status: 'open',
    title: { ru: 'Гиперболическая плоскость', en: 'The hyperbolic plane' },
    gist: { ru: 'Сколько плиток до края круга?', en: 'How many tiles to the edge?' },
    author: { ru: 'Анри Пуанкаре', en: 'Henri Poincaré' },
    year: '1882',
    rule: 'ds² = 4|dz|² / (1 − |z|²)²,  (p − 2)(q − 2) > 4',
    note: [
      {
        ru: 'Вообразите, что вы идёте по этому полу. Каждая плитка занимает ровно один шаг. Даже самые крошечные у края.',
        en: 'Imagine walking across this floor. Each tile takes exactly one step to cross. Even the tiny ones near the rim.',
      },
      {
        ru: 'Круг вмещает целый бесконечный мир. Чтобы показать его на плоской карте, приходится всё сильнее сжимать дальние части. Художник Эшер использовал этот приём в гравюрах серии «Предел круга».',
        en: 'The disk holds an infinite world. Fitting it on a flat map means squeezing distant parts ever more tightly. Artist M. C. Escher used this trick in his Circle Limit prints.',
      },
    ],
    howTo: {
      ru: 'Коснитесь мелкой плитки у края. Какой она станет в центре?',
      en: 'Tap a tiny tile near the rim. How big is it at the centre?',
    },
    load: () => import('./hyperbolic/Artwork'),
  },
  {
    id: 'gyroid',
    hall: 'space',
    status: 'open',
    title: { ru: 'Гироид', en: 'Gyroid' },
    gist: { ru: 'Два лабиринта за одной стеной', en: 'Two mazes sharing one wall' },
    author: { ru: 'Алан Шён', en: 'Alan Schoen' },
    year: '1970',
    rule: 'sin x cos y + sin y cos z + sin z cos x = t',
    note: [
      {
        ru: 'Представьте две системы тоннелей. Они переплетены так тесно, что у них общая стена на всём пути. И всё же перейти из одной в другую можно только сквозь стену.',
        en: 'Imagine two tunnel networks woven so closely that they share a wall all the way through. To get from one to the other you would have to break through it.',
      },
      {
        ru: 'В теплообменнике такая форма позволяет горячей и холодной воде течь рядом. Через огромную площадь тонкой стенки проходит тепло, а потоки не смешиваются.',
        en: 'In a heat exchanger this shape lets hot and cold water flow side by side. Heat crosses the large area of the thin wall while the streams stay separate.',
      },
    ],
    howTo: {
      ru: 'Включите срез и поверните фигуру. Попробуйте проследить один тоннель.',
      en: 'Turn on the cutaway and rotate the shape. Try to follow one tunnel.',
    },
    load: () => import('./gyroid/Artwork'),
  },
  {
    id: 'boy',
    hall: 'space',
    status: 'open',
    title: { ru: 'Поверхность Боя', en: 'Boy\'s surface' },
    gist: { ru: 'Можно ли попасть на изнанку без края?', en: 'Can you reach the back without crossing an edge?' },
    author: { ru: 'Вернер Бой · Брайант и Куснер', en: 'Werner Boy · Bryant & Kusner' },
    year: '1901 / 1987',
    rule: 'ℝP² = D² / (z ∼ −z)',
    note: [
      {
        ru: 'Поставьте на поверхность крошечную стрелку. После одной прогулки она вернётся в ту же точку и будет смотреть в обратную сторону.',
        en: 'Place a tiny arrow on the surface. After one trip it returns to the same spot pointing the opposite way.',
      },
      {
        ru: 'У этой фигуры всего одна сторона. Математики используют её, чтобы показать, как исчезает разница между лицом и изнанкой. Там, где стенки пересекаются, продолжайте идти по своей стенке.',
        en: 'This shape has just one side. Mathematicians use it to show how the distinction between front and back can disappear. Where walls cross, keep following your original wall.',
      },
    ],
    howTo: {
      ru: 'Включите стрелку и проследите за ней два полных круга.',
      en: 'Switch on the arrow and follow it for two full turns.',
    },
    load: () => import('./boy/Artwork'),
  },
  {
    id: 'e8',
    hall: 'space',
    status: 'open',
    title: { ru: 'Симметрия E₈', en: 'E₈ symmetry' },
    gist: { ru: 'Тень восьмимерной фигуры', en: 'The shadow of an eight-dimensional shape' },
    author: { ru: 'Вильгельм Киллинг · Г. С. М. Кокстер', en: 'Wilhelm Killing · H. S. M. Coxeter' },
    year: '1888 / 1951',
    rule: '|Φ(E₈)| = 240,  h = 30',
    note: [
      {
        ru: 'Куб может отбрасывать шестиугольную тень. А эту кружевную тень отбрасывает фигура из восьми измерений. При повороте меняется весь рисунок, хотя расстояния внутри фигуры остаются прежними.',
        en: 'A cube can cast a six-sided shadow. This lace-like shadow comes from eight dimensions. Turning the shape changes the whole pattern while distances inside it stay the same.',
      },
      {
        ru: 'Представьте одинаковые шары, плотно уложенные вокруг одного шара. На плоскости вокруг монеты помещаются шесть таких же. В восьми измерениях у шара может быть 240 касающихся соседей. Каждая точка здесь отмечает одного из них.',
        en: 'Six coins can touch a matching coin in the middle. How many neighbours can touch a ball in eight dimensions? As many as 240. Each dot marks the centre of one of those neighbours.',
      },
    ],
    howTo: {
      ru: 'Поверните рисунок и выберите точку. Найдите её ближайших соседей.',
      en: 'Turn the pattern and pick a dot to reveal its closest neighbours.',
    },
    load: () => import('./e8/Artwork'),
  },
  {
    id: 'slices-4d',
    hall: 'space',
    status: 'open',
    title: { ru: 'Сечения 4D', en: 'Slices of 4D' },
    gist: { ru: 'Каким будет ломтик четырёхмерного куба?', en: 'What does a slice of a four-dimensional cube look like?' },
    author: { ru: 'Эдвин Эбботт · Людвиг Шлефли', en: 'Edwin A. Abbott · Ludwig Schläfli' },
    year: '1852 / 1884',
    rule: 'w = s,  R ∈ SO(4)',
    note: [
      {
        ru: 'Разрезая апельсин, вы получаете круги разного размера. По ним можно догадаться, какой формы был целый плод.',
        en: 'Slice an orange and you get circles of different sizes. From those slices you can work out the shape of the fruit.',
      },
      {
        ru: 'Томограф тоже показывает предмет слой за слоем. Здесь тот же приём помогает заглянуть в четвёртое измерение. Только каждый ломтик уже сам объёмный, и его можно повернуть.',
        en: 'A scanner shows an object layer by layer. The same trick gives us a glimpse into the fourth dimension. Here each slice is itself a solid you can turn around.',
      },
    ],
    howTo: {
      ru: 'Слегка наклоните куб и двигайте срез. Считайте, как меняется число граней.',
      en: 'Tilt the cube a little and move the slice. Count the faces as they change.',
    },
    load: () => import('./slices-4d/Artwork'),
  },
  {
    id: 'fluid',
    hall: 'flows',
    status: 'open',
    title: { ru: 'Жидкость и эбру', en: 'Fluid and ebru' },
    gist: { ru: 'Как рисовать прямо на воде', en: 'Painting on water' },
    author: { ru: 'Клод Навье · Джордж Стокс', en: 'Claude Navier · George Stokes' },
    year: '1822 / 1845',
    rule: '∂u/∂t + (u·∇)u = −∇p + νΔu,  ∇·u = 0',
    note: [
      {
        ru: 'Капля краски раздвигает соседние пятна. Проведите через них пальцем, и за ним потянутся тонкие цветные перья.',
        en: 'A drop of paint pushes the surrounding patches aside. Draw a finger through them and fine coloured feathers trail behind.',
      },
      {
        ru: 'В технике эбру мастер рисует на поверхности густой жидкости, а затем прикладывает бумагу и снимает отпечаток. В старых книгах такую мраморную бумагу можно встретить под обложкой.',
        en: 'In the art of ebru, a painter works on thickened water, then lays paper on top to lift off a print. Look inside an old book and you might find marbled endpapers made this way.',
      },
    ],
    howTo: {
      ru: 'Добавьте несколько капель и проведите гребнем сначала вниз, потом вверх.',
      en: 'Add a few drops and comb down, then back up.',
    },
    load: () => import('./fluid/Artwork'),
  },
  {
    id: 'caustics',
    hall: 'flows',
    status: 'open',
    title: { ru: 'Вода и каустики', en: 'Water and caustics' },
    gist: { ru: 'Кто рисует сетку на дне бассейна?', en: 'Who draws the net of light in a pool?' },
    author: { ru: 'Виллеброрд Снеллиус', en: 'Willebrord Snellius' },
    year: '1621',
    rule: 'h_tt = c²Δh − γh_t,  sin θ₁ = 1,333 sin θ₂',
    note: [
      {
        ru: 'На дне солнечного бассейна дрожит светлая сетка. Каждая волна работает как подвижная линза. Она отклоняет лучи, и там, где их собирается много, вспыхивает яркая линия.',
        en: 'A web of light dances across the bottom of a sunny pool. Each wave acts like a moving lens. It bends rays of light and a bright line appears where many rays meet.',
      },
      {
        ru: 'Так же возникает светлый серп на дне чашки, когда свет отражается от её стенки. В кино художники рассчитывают пути лучей, чтобы вода и стекло выглядели убедительно.',
        en: 'A bright crescent appears in a cup when light reflects off its curved wall. Film artists trace the paths of rays to make water and glass look convincing.',
      },
    ],
    howTo: {
      ru: 'Нажмите «Две капли». Смотрите на свет там, где встретятся волны.',
      en: 'Try two drops. Watch the light where the ripples meet.',
    },
    load: () => import('./caustics/Artwork'),
  },
];

export const openExhibits = exhibits.filter((e): e is OpenExhibit => e.status === 'open');

/** Works that left the exhibition; their old addresses explain this and point to a hall. */
export const retiredExhibits: Record<string, HallId> = { hopf: 'space' };

/** Old hall addresses that still resolve. */
export const hallAliases: Record<string, HallId> = { dimensions: 'space' };

export function getHall(id: string | undefined): Hall | undefined {
  return halls.find((h) => h.id === id);
}

export function getOpenExhibit(id: string | undefined): OpenExhibit | undefined {
  return openExhibits.find((e) => e.id === id);
}

export function exhibitsInHall(hall: HallId): Exhibit[] {
  return exhibits.filter((e) => e.hall === hall);
}

/** Neighbours along the exhibition route (all open works, in hall order). */
export function neighbours(id: string): { prev?: OpenExhibit; next?: OpenExhibit } {
  const i = openExhibits.findIndex((e) => e.id === id);
  return { prev: openExhibits[i - 1], next: openExhibits[i + 1] };
}
