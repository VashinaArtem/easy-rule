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
    gist: { ru: 'Бесконечная граница из одной строки', en: 'An infinite boundary from one line of code' },
    author: { ru: 'Бенуа Мандельброт', en: 'Benoit Mandelbrot' },
    year: '1980',
    rule: 'z → z² + c',
    note: [
      {
        ru: 'Возьмите точку c на плоскости, начните с нуля и много раз повторите одно действие: возвести в квадрат и прибавить c. Если число остаётся рядом, точка принадлежит множеству, и она тёмная. Если оно уносится в бесконечность, цвет показывает, как быстро.',
        en: 'Pick a point c on the plane, start at zero, and repeat one action many times: square and add c. If the number stays nearby, the point belongs to the set and is dark. If it flies off to infinity, color shows how fast.',
      },
      {
        ru: 'Граница множества бесконечно сложна. При любом увеличении в ней появляются новые спирали, «морские коньки» и крошечные копии целого. Первый грубый набросок напечатали Роберт Брукс и Питер Мательски в 1978 году; Мандельброт увидел в нём новую геометрию.',
        en: 'The set boundary is infinitely complex. At any magnification new spirals, "seahorses," and tiny copies of the whole appear. Robert Brooks and Peter Matelski printed the first rough sketch in 1978; Mandelbrot saw a new geometry in it.',
      },
    ],
    howTo: {
      ru: 'Тяните, чтобы двигаться; колесо мыши или два пальца приближают. Двойной щелчок увеличивает вдвое. С клавиатуры: стрелки, «+» и «−». В разделе «Понять» виден узор Жюлиа для точки в центре прицела.',
      en: 'Drag to move; the mouse wheel or two fingers zoom in. Double-click doubles the zoom. From the keyboard: arrow keys, "+" and "−". Under "Understand" you can see the Julia set for the point at the crosshair center.',
    },
    load: () => import('./mandelbrot/Artwork'),
  },
  {
    id: 'julia',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Множества Жюлиа', en: 'Julia sets' },
    gist: { ru: 'Каждой точке своя вселенная', en: 'Each point its own universe' },
    author: { ru: 'Гастон Жюлиа и Пьер Фату', en: 'Gaston Julia and Pierre Fatou' },
    year: '1918',
    rule: 'z → z² + c,  c = const',
    note: [
      {
        ru: 'То же правило, но теперь c одно на всю картину, а меняется начальная точка. Каждой точке c соответствует своё множество Жюлиа.',
        en: 'The same rule, but now c is fixed for the whole picture while the starting point varies. Each c has its own Julia set.',
      },
      {
        ru: 'Если c лежит внутри множества Мандельброта, узор Жюлиа связный, это цельная фигура. Если снаружи, он рассыпается в пыль из бесконечного числа точек. Жюлиа и Фату изучали эти множества в 1910-х годах, не увидев ни одного: компьютеров ещё не было.',
        en: 'If c lies inside the Mandelbrot set, the Julia pattern is connected, a single shape. If outside, it breaks into dust of infinitely many points. Julia and Fatou studied these sets in the 1910s without ever seeing one: there were no computers yet.',
      },
    ],
    howTo: {
      ru: 'Тяните числа в формуле или ведите точку по маленькой карте Мандельброта в разделе «Понять», чтобы выбрать c. Большую картину можно двигать и приближать так же, как в предыдущей работе.',
      en: 'Drag the numbers in the formula or move the point on the small Mandelbrot map under "Understand" to choose c. You can pan and zoom the large picture the same way as in the previous work.',
    },
    load: () => import('./julia/Artwork'),
  },
  {
    id: 'newton',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Бассейны Ньютона', en: 'Newton basins' },
    gist: { ru: 'Куда приведёт поиск корня', en: 'Where root-finding leads' },
    author: { ru: 'Исаак Ньютон, Артур Кэли', en: 'Isaac Newton, Arthur Cayley' },
    year: '1669, 1879',
    rule: 'z → z − a · p(z) / p′(z)',
    note: [
      {
        ru: 'Метод Ньютона ищет решения уравнения p(z) = 0: из любой точки он шагает по касательной туда, где, как ему кажется, лежит ответ. Покрасим каждую точку плоскости в цвет корня, к которому она в итоге придёт.',
        en: 'Newton\'s method finds solutions of p(z) = 0: from any point it steps along the tangent toward where it thinks the answer lies. Color each point of the plane by the root it eventually reaches.',
      },
      {
        ru: 'В 1879 году Артур Кэли заметил, что при трёх корнях задача становится загадочной. Ответ — эта картина: границы бассейнов фрактальны, и там, где встречаются два цвета, всегда рядом есть все остальные.',
        en: 'In 1879 Arthur Cayley noticed that with three roots the problem becomes mysterious. The answer is this picture: basin boundaries are fractal, and wherever two colors meet, all the others are nearby too.',
      },
    ],
    howTo: {
      ru: 'Перетаскивайте цветные кольца, это корни многочлена. Клавишей Tab можно выбрать корень и двигать его стрелками. Параметр a в формуле меняет длину шага: при a = 1 это классический метод.',
      en: 'Drag the colored rings; they are the polynomial roots. Tab selects a root and arrow keys move it. Parameter a in the formula changes step length: at a = 1 this is the classic method.',
    },
    load: () => import('./newton/Artwork'),
  },
  {
    id: 'lorenz',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Аттрактор Лоренца', en: 'The Lorenz attractor' },
    gist: { ru: 'Порядок внутри хаоса', en: 'Order inside chaos' },
    author: { ru: 'Эдвард Лоренц', en: 'Edward Lorenz' },
    year: '1963',
    rule: 'ẋ = σ(y − x),  ẏ = x(ρ − z) − y,  ż = xy − βz',
    note: [
      {
        ru: 'Три уравнения — грубая модель движения воздуха, нагреваемого снизу. Никакой случайности, и всё же путь точки нельзя предсказать надолго: две траектории, начавшиеся на расстоянии в стотысячную, примерно за два десятка оборотов расходятся полностью.',
        en: 'Three equations—a rough model of air heated from below. No randomness, yet a point\'s path cannot be predicted for long: two trajectories starting one hundred-thousandth apart fully diverge after about twenty turns.',
      },
      {
        ru: 'При этом все траектории ложатся на одну и ту же фигуру, странный аттрактор. Лоренц назвал это явление эффектом бабочки.',
        en: 'Yet all trajectories lie on the same figure, a strange attractor. Lorenz called this the butterfly effect.',
      },
    ],
    howTo: {
      ru: 'Тяните, чтобы повернуть фигуру, колесо приближает. Режим «Две бабочки» запускает два облака точек, начальные положения которых отличаются на 0,00001. Если уменьшить ρ ниже 24,74, появляются устойчивые точки покоя, и траектории начинают оседать в них.',
      en: 'Drag to rotate the figure; the wheel zooms. "Two butterflies" mode runs two clouds of points whose starting positions differ by 0.00001. Below ρ ≈ 24.74 stable fixed points appear and trajectories settle into them.',
    },
    load: () => import('./lorenz/Artwork'),
  },
  {
    id: 'gray-scott',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Реакция и диффузия', en: 'Reaction and diffusion' },
    gist: { ru: 'Как растут пятна и полосы', en: 'How spots and stripes grow' },
    author: { ru: 'Питер Грей и Стивен Скотт; Джон Пирсон', en: 'Peter Gray and Stephen Scott; John Pearson' },
    year: '1984, 1993',
    rule: 'u̇ = Dᵤ∇²u − uv² + F(1 − u),  v̇ = Dᵥ∇²v + uv² − (F + k)v',
    note: [
      {
        ru: 'Два вещества растекаются по плоскости и реагируют: вещество v превращает u в себя и постепенно распадается. Подпитка F и распад k — всего два числа — решают, будут ли пятна делиться, как клетки, вытянутся ли полосы или зарастёт лабиринт.',
        en: 'Two substances spread on a plane and react: substance v converts u into itself and slowly decays. Feed F and decay k—just two numbers—decide whether spots divide like cells, stripes stretch out, or a maze fills in.',
      },
      {
        ru: 'В 1952 году Алан Тьюринг предположил, что похожие реакции рисуют узоры на шкурах животных.',
        en: 'In 1952 Alan Turing suggested that similar reactions draw patterns on animal skins.',
      },
    ],
    howTo: {
      ru: 'Рисуйте пальцем или мышью, чтобы добавить вещество v. Выберите узор из списка, тяните F и k в формуле или двигайте точку на карте в разделе «Понять». Режим «Атлас» показывает все узоры сразу.',
      en: 'Draw with finger or mouse to add substance v. Pick a pattern from the list, drag F and k in the formula, or move the point on the map under "Understand". "Atlas" mode shows all patterns at once.',
    },
    load: () => import('./gray-scott/Artwork'),
  },
  {
    id: 'chladni',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Фигуры Хладни', en: 'Chladni figures' },
    gist: { ru: 'Увидеть звук', en: 'Seeing sound' },
    author: { ru: 'Эрнст Хладни', en: 'Ernst Chladni' },
    year: '1787',
    rule: 'ρh ∂²w/∂t² + D∇⁴w = F',
    note: [
      {
        ru: 'Стальная пластина дрожит со звуковой частотой. На большей её части песок подбрасывает, и он пересыпается туда, где пластина почти неподвижна. Так видна форма колебания: светлые линии — места, где пластина стоит.',
        en: 'A steel plate vibrates at the frequency of a sound. Over most of it the sand is thrown up and it drifts to where the plate barely moves. That makes the shape of the vibration visible: the light lines are where the plate stands still.',
      },
      {
        ru: 'Чёткая фигура появляется только на резонансе. Самые сложные узоры получаются, когда на одной частоте совпадают несколько форм колебания: тогда точка возбуждения решает, как они сложатся. Края здесь опёрты, а у Хладни были свободны, поэтому фигуры отличаются от исторических.',
        en: 'A clear figure appears only at a resonance. The richest patterns come when several vibration shapes share one frequency: then the point where the plate is driven decides how they combine. The edges here are supported, while Chladni\'s were free, so the figures differ from the historical ones.',
      },
    ],
    howTo: {
      ru: 'Ведите по полосе частоты внизу или тяните число в формуле. Латунные засечки — резонансы, длинные — совпадения нескольких форм. Шпильку на пластине можно перетащить.',
      en: 'Slide along the frequency strip at the bottom or drag the number in the formula. Brass ticks are resonances; long ones are where several shapes coincide. You can drag the pin on the plate.',
    },
    load: () => import('./chladni/Artwork'),
  },
  {
    id: 'fourier',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Эпициклы Фурье', en: 'Fourier epicycles' },
    gist: { ru: 'Любая линия — это сумма кругов', en: 'Any curve is a sum of circles' },
    author: { ru: 'Жозеф Фурье', en: 'Joseph Fourier' },
    year: '1807',
    rule: 'z(t) = c₀ + c₁e^{2πit} + c₋₁e^{−2πit} + c₂e^{4πit} + …',
    note: [
      {
        ru: 'Любую замкнутую линию можно нарисовать, сложив вращения кругов: каждый следующий круг закреплён на краю предыдущего и крутится со своей целой скоростью. Размеры и начальные углы кругов даёт преобразование Фурье.',
        en: 'Any closed curve can be drawn by adding rotating circles: each circle is pinned to the rim of the previous one and spins at its own whole-number rate. The Fourier transform gives the sizes and starting angles.',
      },
      {
        ru: 'Несколько кругов набрасывают грубый контур, сотни повторяют каждую деталь. Острые углы даются труднее всего: у них ряд сходится медленно, и углы долго остаются скруглёнными. Древние астрономы похожими эпициклами описывали движение планет.',
        en: 'A few circles sketch a rough outline; hundreds match every detail. Sharp corners are hardest: their series converges slowly and corners stay rounded for a long time. Ancient astronomers described planets with similar epicycles.',
      },
    ],
    howTo: {
      ru: 'Выберите фигуру или нарисуйте свою одной линией. Тяните N в формуле, чтобы менять число кругов.',
      en: 'Choose a shape or draw your own in one stroke. Drag N in the formula to change how many circles take part.',
    },
    load: () => import('./fourier/Artwork'),
  },
  {
    id: 'modular',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Таблица умножения на круге', en: 'Multiplication table on a circle' },
    gist: { ru: 'Кардиоида из прямых линий', en: 'A cardioid from straight lines' },
    author: { ru: 'Классический сюжет', en: 'A classic motif' },
    year: '',
    rule: 'i → k · i  (mod n)',
    note: [
      {
        ru: 'Расставьте n точек по кругу и соедините каждую точку i с точкой k · i, считая по кругу. При k = 2 из прямых отрезков сама собой возникает кардиоида, при k = 3 — нефроида, при k = 4 — кривая с тремя остриями.',
        en: 'Place n points on a circle and connect each point i to point k · i, counting around the circle. At k = 2 straight segments form a cardioid on their own; at k = 3 a nephroid; at k = 4 a curve with three cusps.',
      },
      {
        ru: 'Каждая хорда прямая, но вместе они огибают изогнутую линию: эпициклоиду с k − 1 остриями. Дробные k плавно переводят одну фигуру в другую.',
        en: 'Each chord is straight, but together they wrap a curved line: an epicycloid with k − 1 cusps. Fractional k smoothly morphs one shape into another.',
      },
    ],
    howTo: {
      ru: 'Тяните множитель k и число точек n в формуле. Кнопка воспроизведения медленно увеличивает k.',
      en: 'Drag multiplier k and point count n in the formula. Play slowly increases k.',
    },
    load: () => import('./modular/Artwork'),
  },
  {
    id: 'domain-coloring',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Комплексные функции', en: 'Complex functions' },
    gist: { ru: 'Нули и полюса как цветные вихри', en: 'Zeros and poles as color whirlpools' },
    author: { ru: 'Фрэнк Фэррис', en: 'Frank Farris' },
    year: '1998',
    rule: 'f(z) = ∏(z − aᵢ) / ∏(z − bⱼ)',
    note: [
      {
        ru: 'У комплексного числа два измерения — длина и угол. Чтобы увидеть функцию f(z) целиком, каждому углу назначают свой оттенок в перцептивно ровном круге OKLCH, а логарифму длины — светлоту. Изолинии модуля и фазы пересекаются под прямым углом всюду, где функция гладкая.',
        en: 'A complex number has two parts — magnitude and angle. To see f(z) all at once, each angle maps to a hue on a perceptually uniform OKLCH wheel, and log magnitude maps to lightness. Modulus and phase contours meet at right angles wherever the function is smooth.',
      },
      {
        ru: 'Вокруг нуля все оттенки пробегают полный круг против часовой стрелки, вокруг полюса — в обратную сторону. Если подтянуть нуль прямо к полюсу, множители сократятся и вихри взаимно погасятся.',
        en: 'Around a zero the hues wind counter-clockwise; around a pole they wind the opposite way. Drag a zero right onto a pole and the factors cancel, unwinding both vortices at once.',
      },
    ],
    howTo: {
      ru: 'Тяните чёрную точку (нуль) к кольцу (полюсу), чтобы увидеть сокращение вихрей; добавляйте новые точки или выберите sin z и exp z в меню.',
      en: 'Drag the ink dot (zero) onto an ink ring (pole) to watch the vortices cancel; add more roots or switch to sin z and exp z from the menu.',
    },
    load: () => import('./domain-coloring/Artwork'),
  },
  {
    id: 'apollonian',
    hall: 'infinity',
    status: 'open',
    title: { ru: 'Аполлониева сетка', en: 'Apollonian gasket' },
    gist: { ru: 'Круги, вписанные без конца', en: 'Circles inscribed without end' },
    author: { ru: 'Аполлоний Пергский · Рене Декарт', en: 'Apollonius of Perga · René Descartes' },
    year: '200 до н. э. / 1643',
    rule: '(b₁ + b₂ + b₃ + b₄)² = 2(b₁² + b₂² + b₃² + b₄²)',
    note: [
      {
        ru: 'В каждый криволинейный треугольник между тремя касающимися окружностями можно вписать единственную новую окружность. Повторяя этот шаг без конца, получаем кружево, где граница уходит в бесконечность.',
        en: 'Every curvilinear gap between three mutually tangent circles holds a unique inscribed circle. Repeating the step without end produces a lacework whose boundary never terminates.',
      },
      {
        ru: 'Теорема Декарта связывает кривизны b = 1/r квадратным уравнением — а переход к двойнику окружности вообще линеен: b′ = 2(b₁+b₂+b₃) − b. Поэтому, если первые четыре кривизны целые, как (−1, 2, 2, 3), целой окажется каждая окружность до бесконечности.',
        en: 'Descartes’ theorem links curvatures b = 1/r quadratically, while flipping one circle across the other three is purely linear: b′ = 2(b₁+b₂+b₃) − b. Start with four integers like (−1, 2, 2, 3) and every circle down to infinity carries an integer curvature.',
      },
    ],
    howTo: {
      ru: 'Нажмите в щель между кругами, чтобы уйти вглубь; «Следующий слой» зажигает новое поколение золотом, а пресет (−1, 2, 2, 3) показывает целые кривизны.',
      en: 'Tap any gap between circles to zoom in; “Next layer” sparks a new generation in gold, and (−1, 2, 2, 3) prints integer curvatures inside the circles.',
    },
    load: () => import('./apollonian/Artwork'),
  },
  {
    id: 'cellular',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Искусственная жизнь', en: 'Artificial life' },
    gist: { ru: 'Жизнь из правила соседей', en: 'Life from a neighbor rule' },
    author: { ru: 'Джон Конвей · Берт Чан', en: 'John Conway · Bert Chan' },
    year: '1970 / 2019',
    rule: 'A ← clip(A + dt·G(K ∗ A), 0, 1)',
    note: [
      {
        ru: 'Три разные модели на одной карточке: классическая двоичная «Жизнь» Конвея (B3/S23), непрерывный клеточный автомат Lenia с кольцевым ядром свёртки и частичная система Particle Lenia (где 200 бусин движутся по градиенту поля без сетки).',
        en: 'Three distinct models under one roof: Conway’s binary Game of Life (B3/S23), the continuous cellular automaton Lenia with a ring convolution kernel, and Particle Lenia (a mesh-free particle system of 200 beads following a potential gradient).',
      },
      {
        ru: 'В Lenia плавный организм Orbium (из каталога Берта Чана) сам сохраняет форму и плывёт сквозь поле, как медуза, — хотя правило в каждой точке одинаково и не знает о целом.',
        en: 'In Lenia, Bert Chan’s Orbium glider maintains its own body and swims like a jellyfish — even though every pixel obeys the exact same local rule with no awareness of the whole.',
      },
    ],
    howTo: {
      ru: 'Переключайте режимы Lenia, Conway и Particle Lenia в консоли; нажимайте и удерживайте, чтобы добавить материю или направить существо.',
      en: 'Switch between Lenia, Conway, and Particle Lenia from the bar; tap to feed matter or hold to guide the organism.',
    },
    load: () => import('./cellular/Artwork'),
  },
  {
    id: 'attractors',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Аттракторы Клиффорда и де Йонга', en: 'Clifford and de Jong attractors' },
    gist: { ru: 'Шёлк из четырёх синусов', en: 'Silk from four sines' },
    author: { ru: 'Клиффорд Пиковер · Питер де Йонг', en: 'Clifford Pickover · Peter de Jong' },
    year: '1987',
    rule: 'x′ = sin(ay) + c·cos(ax),  y′ = sin(bx) + d·cos(by)',
    note: [
      {
        ru: 'Одна точка прыгает по плоскости миллионы раз по правилу из четырёх синусов и косинусов. Там, где её траектория проходит чаще, скапливается свет — из сухих формул складывается невесомая шёлковая ткань со складками и каустиками.',
        en: 'A single point hops across the plane millions of times under four sines and cosines. Where the orbit visits most often, density gathers — turning bare trigonometry into weightless folded silk.',
      },
      {
        ru: 'При большинстве значений параметров орбита уходит в странный аттрактор с положительным показателем Ляпунова, но стоит сдвинуть a или b в узкое окно устойчивости — и вся ткань мгновенно схлопывается в несколько точек.',
        en: 'For many parameter settings the orbit traces a strange attractor with a positive Lyapunov exponent; nudge a or b into a narrow periodic window and the entire fabric collapses to a handful of points.',
      },
    ],
    howTo: {
      ru: 'Ведите по холсту, чтобы плавно менять a и b; переключите «Тушь» ради гравюры на бумаге или выберите пресеты Клиффорда и де Йонга.',
      en: 'Drag across the canvas to steer a and b; toggle “Ink” for an etching on paper, or explore Clifford and de Jong presets.',
    },
    load: () => import('./attractors/Artwork'),
  },
  {
    id: 'physarum',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Живая сеть', en: 'A living network' },
    gist: { ru: 'Миллионы агентов прокладывают пути', en: 'A million agents lay down paths' },
    author: { ru: 'Джефф Джонс', en: 'Jeff Jones' },
    year: '2010',
    rule: 'T ← e⁻λ·ᵈᵗ · Blur(T + deposit)',
    note: [
      {
        ru: 'Сотня тысяч простейших агентов не имеет ни карты, ни цели. Каждый лишь щупает след впереди и чуть по бокам, поворачивает туда, где след сильнее, и оставляет крошечную каплю за собой.',
        en: 'Over a hundred thousand simple agents carry neither a map nor a plan. Each senses the trail ahead and to either side, turns toward the stronger signal, and deposits a trace as it moves.',
      },
      {
        ru: 'Без единого центра управления случайная толпа сама стягивается в разветвлённую сосудистую сеть, напоминающую слизевик Physarum polycephalum — и за несколько секунд прокладывает кратчайшие мосты между нарисованными точками.',
        en: 'With no central coordinator, the crowd knits itself into a branching vascular transport network reminiscent of Physarum polycephalum — finding short bridges between drawn points in seconds.',
      },
    ],
    howTo: {
      ru: 'Нарисуйте две точки или дорожку на холсте — сеть сама переложит русла к ним. Дальность взгляда, угол поворота и жизнь следа меняются прямо в формуле.',
      en: 'Draw two spots or a path on the canvas to watch the network reroute between them. Scrub sensor reach, turn angle, and trail life in the rule.',
    },
    load: () => import('./physarum/Artwork'),
  },
  {
    id: 'growth',
    hall: 'chaos',
    status: 'open',
    title: { ru: 'Дифференциальный рост', en: 'Differential growth' },
    gist: { ru: 'Линия, которой тесно', en: 'A line that runs out of room' },
    author: { ru: 'Энди Ломас · Андерс Хофф', en: 'Andy Lomas · Anders Hoff' },
    year: '2014',
    rule: 'lᵢ ← lᵢ·eᵍ·ᵈᵗ,  ṗ = −∇(Eₛ + E_b + Eᵣ)',
    note: [
      {
        ru: 'Замкнутая линия непрерывно удлиняется, но её участки не хотят сталкиваться и сопротивляются резким изломам. Когда длины становится больше, чем помещается по окружности, линия вынуждена закладываться в складки — так рождаются формы, напоминающие кораллы, лишайники и кору мозга.',
        en: 'A closed curve grows steadily longer while its points repel non-neighbors and resist sharp kinks. Once there is more perimeter than fits around the circle, the curve must buckle into folds — echoing coral, lichen, and cortex.',
      },
      {
        ru: 'Это художественная модель передемпфированной механики, не биология: всего три слагаемых энергии — пружины, сглаживание и отталкивание — и деление длинных рёбер пополам.',
        en: 'This is an artistic overdamped mechanical model, not biology: three energy terms — springs, bending, and repulsion — plus splitting long edges in half.',
      },
    ],
    howTo: {
      ru: 'Нарисуйте любой замкнутый контур прямо на столе — он сам разрастётся в складки; меняйте рост и жёсткость прямо в формуле.',
      en: 'Draw any closed loop right on the table to watch it fold; scrub growth and stiffness directly in the formula.',
    },
    load: () => import('./growth/Artwork'),
  },
  {
    id: 'lissajous',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Фигуры Лиссажу', en: 'Lissajous figures' },
    gist: { ru: 'Два колебания под прямым углом', en: 'Two oscillations at right angles' },
    author: { ru: 'Жюль Антуан Лиссажу', en: 'Jules Antoine Lissajous' },
    year: '1857',
    rule: 'x = A sin(2πfₓt + φ),  y = B sin(2πfᵧt)',
    note: [
      {
        ru: 'Луч на экране качается одновременно по горизонтали и по вертикали. Когда отношение частот — простая дробь, вроде 2 к 3 или 3 к 4, след замыкается в неподвижный узел.',
        en: 'A beam oscillates horizontally and vertically at the same time. When the frequency ratio is a simple fraction like 2:3 or 3:4, the trace closes into a still knot.',
      },
      {
        ru: 'Стоит сдвинуть частоту на сотую долю — фаза начинает медленно плыть, и плоская фигура выглядит как вращающееся трёхмерное тело. В XIX веке Лиссажу сравнивал так камертоны с помощью зеркал и луча света.',
        en: 'Nudge one frequency by a hundredth and the phase slowly drifts, making the flat curve look like a turning 3D shape. In the 19th century Lissajous compared tuning forks this way using mirrors and a beam of light.',
      },
    ],
    howTo: {
      ru: 'Включите звук и выберите музыкальный интервал. Тяните числа частот и фазы в формуле или слегка расстройте Y в разделе «Исследовать».',
      en: 'Turn on sound and pick a musical interval. Drag the frequency and phase numbers in the formula, or add a tiny detune under "Explore".',
    },
    load: () => import('./lissajous/Artwork'),
  },
  {
    id: 'penrose',
    hall: 'harmony',
    status: 'open',
    title: { ru: 'Мозаика Пенроуза', en: 'Penrose tiling' },
    gist: { ru: 'Порядок, который не повторяется', en: 'Order that never repeats' },
    author: { ru: 'Роджер Пенроуз', en: 'Roger Penrose' },
    year: '1974',
    rule: 'φ = (1 + √5) / 2',
    note: [
      {
        ru: 'Всего два вида ромбов — широкий и узкий — способны замостить всю плоскость без щелей так, что узор никогда не повторится при сдвиге. При этом в нём царит строгая пятикратная симметрия, а отношение числа широких ромбов к узким стремится к золотому сечению φ.',
        en: 'Just two rhombus shapes—thick and thin—can tile the entire plane with no gaps so that the pattern never repeats under translation. Yet fivefold symmetry pervades it, and the ratio of thick to thin tiles approaches the golden ratio φ.',
      },
      {
        ru: 'До 1982 года кристаллографы считали пятикратную симметрию невозможной в природе, пока Дан Шехтман не открыл квазикристаллы. Дуги Конвея на плитках показывают локальное правило стыковки, которое и запрещает периодичность.',
        en: 'Until 1982 crystallographers thought fivefold symmetry impossible in solids, until Dan Shechtman discovered quasicrystals. Conway arcs on the tiles reveal the local matching rule that forbids periodicity.',
      },
    ],
    howTo: {
      ru: 'Нажимайте «Ещё уровень», чтобы дробить плитки по правилу Робинсона. Включите «Показать правило», чтобы увидеть непрерывные дуги Конвея. Нажмите на плитку, чтобы подсветить потомков одного треугольника.',
      en: 'Press "Next level" to subdivide tiles by Robinson\'s rule. Turn on "Show rule" to reveal continuous Conway arcs. Click a tile to highlight siblings from the same parent.',
    },
    load: () => import('./penrose/Artwork'),
  },
  {
    id: 'hyperbolic',
    hall: 'space',
    status: 'open',
    title: { ru: 'Гиперболическая плоскость', en: 'The hyperbolic plane' },
    gist: { ru: 'Бесконечность внутри круга', en: 'Infinity inside a disk' },
    author: { ru: 'Анри Пуанкаре', en: 'Henri Poincaré' },
    year: '1882',
    rule: 'ds² = 4|dz|² / (1 − |z|²)²,  (p − 2)(q − 2) > 4',
    note: [
      {
        ru: 'Вся бесконечная плоскость Лобачевского умещается внутри единичного круга, если расстояния у его края считать бесконечно длинными. Прямыми здесь служат дуги окружностей, подходящие к границе диска строго под прямым углом.',
        en: 'The entire infinite hyperbolic plane fits inside the unit disk when distances near the rim stretch to infinity. Straight lines here are circular arcs meeting the boundary at right angles.',
      },
      {
        ru: 'Все белые и кобальтовые плитки на этой тарелке одинаковы в гиперболической метрике — мелкие у края кажутся маленькими лишь нашему евклидову глазу. Нажмите на любую крошечную плитку, и изометрия Мёбиуса принесёт её в центр в полный рост.',
        en: 'Every porcelain and cobalt tile on this plate is identical in the hyperbolic metric — the tiny ones near the rim only look small to our Euclidean eyes. Tap any peripheral tile and a Möbius isometry brings it to the center at full size.',
      },
    ],
    howTo: {
      ru: 'Тяните тарелку в любую сторону или нажмите на крошечную плитку у края — она приплывёт в центр. Меняйте p и q прямо в формуле.',
      en: 'Drag the plate in any direction or tap a tiny tile near the rim to glide it to the center. Scrub p and q right in the formula.',
    },
    load: () => import('./hyperbolic/Artwork'),
  },
  {
    id: 'gyroid',
    hall: 'space',
    status: 'open',
    title: { ru: 'Гироид', en: 'Gyroid' },
    gist: { ru: 'Два лабиринта, которые не встречаются', en: 'Two labyrinths that never meet' },
    author: { ru: 'Алан Шён', en: 'Alan Schoen' },
    year: '1970',
    rule: 'sin x cos y + sin y cos z + sin z cos x = t',
    note: [
      {
        ru: 'Трижды периодическая поверхность Шёна делит всё пространство на два одинаковых хиральных лабиринта — белый фарфоровый и синий кобальтовый. Они бесконечно переплетаются, но не пересекаются ни в одной точке и не содержат ни единого прямого отрезка.',
        en: 'Alan Schoen’s triply periodic surface divides all of space into two congruent chiral labyrinths — porcelain white and cobalt blue. They intertwine infinitely without ever meeting and contain not a single straight line segment.',
      },
      {
        ru: 'На срезе виден матовый неглазурованный бисквит: перед нами тригонометрическое приближение гироида (не точная минимальная поверхность нулевой средней кривизны), которое природа воспроизводит в чешуйках крыльев бабочек и мембранах клеток.',
        en: 'The cut reveals matte unglazed biscuit: this is the trigonometric approximation of the gyroid (not the exact zero-mean-curvature minimal surface), a geometry nature builds inside butterfly wing scales and cell membranes.',
      },
    ],
    howTo: {
      ru: 'Вращайте скульптуру рукой, меняйте уровень t и оболочку δ в формуле или включите «Срез», чтобы заглянуть в оба лабиринта сразу.',
      en: 'Drag to orbit the ceramic, scrub level t and shell δ in the formula, or toggle “Slice” to peer inside both labyrinths.',
    },
    load: () => import('./gyroid/Artwork'),
  },
  {
    id: 'boy',
    hall: 'space',
    status: 'open',
    title: { ru: 'Поверхность Боя', en: 'Boy\'s surface' },
    gist: { ru: 'Проективная плоскость в нашем пространстве', en: 'The projective plane in our space' },
    author: { ru: 'Вернер Бой · Брайант и Куснер', en: 'Werner Boy · Bryant & Kusner' },
    year: '1901 / 1987',
    rule: 'ℝP² = D² / (z ∼ −z)',
    note: [
      {
        ru: 'Вещественная проективная плоскость получается, если склеить диаметрально противоположные точки края круга. В трёхмерном пространстве сделать это без самопересечений нельзя, но в 1901 году студент Вернер Бой удивил Гильберта, построив гладкое погружение без единого ребра и острой складки.',
        en: 'The real projective plane is formed by gluing opposite points on the boundary of a disk. In 3D space this requires self-intersection, yet in 1901 student Werner Boy surprised Hilbert with a smooth immersion having no creases or pinch points.',
      },
      {
        ru: 'У поверхности Боя только одна сторона — поэтому она покрыта однородным атласным фарфором. Если вырезать середину (уменьшить ширину w), останется знакомая лента Мёбиуса; а латунная стрелка нормали, обойдя петлю один раз, возвращается в ту же точку вверх ногами.',
        en: 'Boy’s surface has only one side, so it is glazed in uniform satin porcelain. Reducing width w cuts open a classic Möbius strip; send the brass normal arrow around one circuit and it returns to the very same point upside down.',
      },
    ],
    howTo: {
      ru: 'Вращайте фарфор, нажмите «Стрелка», чтобы увидеть переворот нормали за один круг, или уменьшите ширину w до ленты Мёбиуса.',
      en: 'Orbit the porcelain, press “Walk normal” to watch the arrow flip after one loop, or lower width w down to a Möbius strip.',
    },
    load: () => import('./boy/Artwork'),
  },
  {
    id: 'e8',
    hall: 'space',
    status: 'open',
    title: { ru: 'Симметрия E₈', en: 'E₈ symmetry' },
    gist: { ru: '240 корней в восьми измерениях', en: '240 roots in eight dimensions' },
    author: { ru: 'Вильгельм Киллинг · Г. С. М. Кокстер', en: 'Wilhelm Killing · H. S. M. Coxeter' },
    year: '1888 / 1951',
    rule: '|Φ(E₈)| = 240,  h = 30',
    note: [
      {
        ru: 'Исключительная система корней E₈ — самая симметричная решётка в восьми измерениях: 240 векторов длины √2, каждый из которых касается ровно 56 соседей. Группа её симметрий насчитывает почти 700 миллионов отражений.',
        en: 'The exceptional root system E₈ is the most symmetric lattice in eight dimensions: 240 vectors of length √2, each touching exactly 56 nearest neighbors, with nearly 700 million symmetries.',
      },
      {
        ru: 'Если спроецировать эти 240 вершин на единственную двумерную плоскость Кокстера, восьмимерный кристалл складывается в безупречную 30-лучевую розетку из восьми концентрических колец. Потяните лист — и вы повернёте кристалл прямо в восьмом измерении.',
        en: 'Projected onto its unique 2D Coxeter plane, the 8D crystal aligns into a flawless 30-fold rosette of eight concentric rings. Drag across the sheet to rotate the lattice directly in eight dimensions.',
      },
    ],
    howTo: {
      ru: 'Тяните чертёж, чтобы вращать 240 корней в 8D; нажмите на любую точку — вспыхнут все 56 её кобальтовых соседей. «Кристаллизовать» вернёт розетку Кокстера.',
      en: 'Drag to rotate the 240 roots in 8D; click any dot to light up its 56 cobalt neighbors. Press “Crystallize” to snap back into the Coxeter rosette.',
    },
    load: () => import('./e8/Artwork'),
  },
  {
    id: 'slices-4d',
    hall: 'space',
    status: 'open',
    title: { ru: 'Сечения 4D', en: 'Slices of 4D' },
    gist: { ru: 'Пройти сквозь гиперкуб', en: 'Passing through a hypercube' },
    author: { ru: 'Эдвин Эбботт · Людвиг Шлефли', en: 'Edwin A. Abbott · Ludwig Schläfli' },
    year: '1852 / 1884',
    rule: 'w = s,  R ∈ SO(4)',
    note: [
      {
        ru: 'Когда трёхмерный шар проходит сквозь плоский лист, житель плоскости видит круг, который появляется из точки, растёт и исчезает. Точно так же четырёхмерное тело, проходя сквозь наше трёхмерное пространство w = s, оставляет в нём меняющийся трёхмерный многогранник.',
        en: 'When a 3D sphere passes through a flat sheet, a flatlander sees a circle appear from a point, swell, and vanish. In the same way, a 4D solid passing through our 3D hyperplane w = s leaves behind a morphing 3D polyhedron.',
      },
      {
        ru: 'Без поворота гиперкуб [−1, 1]⁴ режется на обычный куб. Но стоит повернуть его в плоскости xw и yw, и плоское сечение превращается в шестиугольную призму, октаэдр или тетраэдр — а режим «Проекция» показывает тень всех 32 рёбер сразу.',
        en: 'Unrotated, the hypercube [−1, 1]⁴ slices into an ordinary cube. Rotate it in the xw and yw planes and its cross-section morphs into a hexagonal prism, octahedron, or tetrahedron — while “Projection” shows the shadow of all 32 edges at once.',
      },
    ],
    howTo: {
      ru: 'Вращайте фигуру рукой; тяните s и угол θ в формуле, чтобы пройти сквозь гиперкуб или сравнить сечение с проекцией.',
      en: 'Drag to orbit the sculpture; scrub s and θ in the formula to pass through the hypercube or compare slices with projection.',
    },
    load: () => import('./slices-4d/Artwork'),
  },
  {
    id: 'fluid',
    hall: 'flows',
    status: 'open',
    title: { ru: 'Жидкость и эбру', en: 'Fluid and ebru' },
    gist: { ru: 'Краска, которая помнит руку', en: 'Paint that remembers the hand' },
    author: { ru: 'Клод Навье · Джордж Стокс', en: 'Claude Navier · George Stokes' },
    year: '1822 / 1845',
    rule: '∂u/∂t + (u·∇)u = −∇p + νΔu,  ∇·u = 0',
    note: [
      {
        ru: 'Несжимаемая жидкость не умеет сжиматься и разрываться: куда бы вы ни толкнули воду пальцем или зубьями гребня, она тут же закручивается в встречные вихри. Плавающий на поверхности пигмент эбру просто переносится этим течением, вытягиваясь в бритвенно тонкие слои.',
        en: 'An incompressible fluid cannot compress or tear: wherever a finger or comb pushes the water, return vortices instantly curl around it. Floating ebru pigment simply rides this velocity field, stretching into razor-thin ribbons.',
      },
      {
        ru: 'В режиме «Эбру» короткое касание роняет круглую каплю, физически раздвигающую соседние кольца, а «Гребень» тянет семь тонких струй разом, складывая капли в традиционный узор «павлиний хвост». Нажмите «Снять оттиск», чтобы сохранить узор на память, как это делает мастер.',
        en: 'In “Ebru” mode a short tap drops a circular bead that radially displaces surrounding rings, while “Comb” draws seven fine jets at once to pull drops into a classic peacock feather. Press “Pull print” to save your marbled sheet as a PNG postcard.',
      },
    ],
    howTo: {
      ru: 'Нажмите на лист, чтобы уронить каплю пигмента, или проведите рукой — включите «Гребень» для классического узора эбру. Вязкость ν меняется прямо в формуле.',
      en: 'Tap to drop a bead of pigment or drag to stir the fluid — toggle “Comb” for classic marbling feathers. Scrub viscosity ν right in the formula.',
    },
    load: () => import('./fluid/Artwork'),
  },
  {
    id: 'caustics',
    hall: 'flows',
    status: 'open',
    title: { ru: 'Вода и каустики', en: 'Water and caustics' },
    gist: { ru: 'Свет, собранный волнами', en: 'Light gathered by waves' },
    author: { ru: 'Виллеброрд Снеллиус', en: 'Willebrord Snellius' },
    year: '1621',
    rule: 'h_tt = c²Δh − γh_t,  sin θ₁ = 1,333 sin θ₂',
    note: [
      {
        ru: 'Каждая рябь на поверхности воды работает как крошечная подвижная линза: гребни волн преломляют солнечные лучи по закону Снеллиуса и собирают их в ослепительные подвижные сети на известняковом дне — каустики.',
        en: 'Every ripple on the water surface acts as a shifting lens: wave crests refract sunlight by Snell’s law and focus it into bright moving webs across the limestone floor — caustics.',
      },
      {
        ru: 'Это не наложенная текстура, а честный расчёт тысяч преломлённых лучей в реальном времени: гладкая вода даёт идеально ровный свет, глубина H меняет фокус и окрашивает толщу воды по закону Бера–Ламберта, а лёгкая дисперсия разлагает самые яркие гребни в тончайший солнечный спектр.',
        en: 'This is not a painted texture, but thousands of refracted rays splatted in real time: calm water casts completely even light, depth H shifts the focal distance and tints the water by Beer–Lambert absorption, and subtle dispersion fringes the brightest crests.',
      },
    ],
    howTo: {
      ru: 'Коснитесь воды или нажмите «Две капли», чтобы пересечь два кольца волн и зажечь сетку света. Меняйте глубину H прямо в формуле.',
      en: 'Touch the water or press “Two drops” to collide two wave rings into a glowing light lattice. Scrub depth H right in the formula.',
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
