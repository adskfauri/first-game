// 게임 데이터: 재료, 조리법, 레시피, 스테이지. 서버/클라이언트가 함께 쓴다.

export type Tool = 'pot' | 'pan' | 'grill';

export const ITEM_NAME: Record<string, string> = {
  lettuce: '양상추', lettuce_c: '썬 양상추', tomato: '토마토', tomato_c: '썬 토마토',
  cucumber: '오이', cucumber_c: '썬 오이', bun: '햄버거 빵', patty: '생패티', patty_k: '구운 패티',
  cheese: '치즈', tteok: '떡', eomuk: '어묵', eomuk_c: '썬 어묵', gochujang: '고추장',
  tteokbokki: '떡볶이', gim: '김', rice: '쌀', rice_k: '밥', danmuji: '단무지', danmuji_c: '썬 단무지',
  egg: '달걀', egg_k: '달걀지단', noodle: '파스타면', noodle_k: '삶은 면', tomato_s: '토마토소스',
  cream: '크림', mushroom: '버섯', mushroom_c: '썬 버섯', cream_s: '크림버섯소스',
  shrimp: '새우', shrimp_k: '구운 새우', pork: '삼겹살', pork_k: '구운 삼겹살',
  sausage: '소시지', sausage_k: '구운 소시지', corn: '옥수수', corn_k: '구운 옥수수',
  beef: '소고기', beef_c: '썬 소고기', pepper: '피망', pepper_c: '썬 피망', skewer_k: '꼬치구이',
  ramen: '라면사리', pa: '대파', pa_c: '썬 대파', ramen_egg: '달걀라면', ramen_tteok: '떡라면',
  chicken: '생닭', chicken_k: '치킨', radish: '치킨무', radish_c: '썬 치킨무',
  salmon: '연어', salmon_c: '썬 연어', dough: '피자 반죽', dough_c: '편 도우',
  pizza_t: '토마토 피자', pizza_m: '버섯 피자', pizza_s: '소시지 피자', pizza_c: '콘치즈 피자',
  tortilla: '토르티야', beef_k: '볶은 소고기', batter: '팬케이크 반죽', pancake: '팬케이크',
  strawberry: '딸기', strawberry_c: '썬 딸기', banana: '바나나', banana_c: '썬 바나나', choco: '초코 시럽', icecream: '아이스크림',
  potato: '감자', potato_c: '썬 감자', fries: '감자튀김', carrot: '당근', carrot_c: '썬 당근',
  curry_p: '카레가루', curry: '카레', stew: '크림스튜', steak_k: '스테이크',
};

/** 도마에서 썰기: 원재료 → 썬 재료 */
export const CHOP: Record<string, string> = {
  lettuce: 'lettuce_c', tomato: 'tomato_c', cucumber: 'cucumber_c', eomuk: 'eomuk_c',
  danmuji: 'danmuji_c', mushroom: 'mushroom_c', beef: 'beef_c', pepper: 'pepper_c',
  pa: 'pa_c', radish: 'radish_c', salmon: 'salmon_c', dough: 'dough_c', strawberry: 'strawberry_c', banana: 'banana_c',
  potato: 'potato_c', carrot: 'carrot_c',
};

export interface Cook { tool: Tool; in: string[]; out: string; time: number }
export const COOKS: Cook[] = [
  { tool: 'pan', in: ['patty'], out: 'patty_k', time: 7 },
  { tool: 'pot', in: ['tteok', 'eomuk_c', 'gochujang'], out: 'tteokbokki', time: 9 },
  { tool: 'pot', in: ['rice'], out: 'rice_k', time: 8 },
  { tool: 'pan', in: ['egg'], out: 'egg_k', time: 5 },
  { tool: 'pot', in: ['noodle'], out: 'noodle_k', time: 7 },
  { tool: 'pan', in: ['tomato_c'], out: 'tomato_s', time: 6 },
  { tool: 'pan', in: ['cream', 'mushroom_c'], out: 'cream_s', time: 7 },
  { tool: 'pan', in: ['shrimp'], out: 'shrimp_k', time: 5 },
  { tool: 'grill', in: ['pork'], out: 'pork_k', time: 6 },
  { tool: 'grill', in: ['sausage'], out: 'sausage_k', time: 6 },
  { tool: 'grill', in: ['corn'], out: 'corn_k', time: 7 },
  { tool: 'grill', in: ['beef_c', 'pepper_c'], out: 'skewer_k', time: 8 },
  { tool: 'pot', in: ['ramen', 'egg', 'pa_c'], out: 'ramen_egg', time: 8 },
  { tool: 'pot', in: ['ramen', 'tteok', 'pa_c'], out: 'ramen_tteok', time: 8 },
  { tool: 'pan', in: ['chicken'], out: 'chicken_k', time: 9 },
  { tool: 'grill', in: ['dough_c', 'cheese', 'tomato_c'], out: 'pizza_t', time: 8 },
  { tool: 'grill', in: ['dough_c', 'cheese', 'mushroom_c'], out: 'pizza_m', time: 8 },
  { tool: 'grill', in: ['dough_c', 'cheese', 'sausage'], out: 'pizza_s', time: 8 },
  { tool: 'grill', in: ['dough_c', 'cheese', 'corn'], out: 'pizza_c', time: 8 },
  { tool: 'pan', in: ['beef_c'], out: 'beef_k', time: 6 },
  { tool: 'pan', in: ['batter'], out: 'pancake', time: 5 },
  { tool: 'pan', in: ['potato_c'], out: 'fries', time: 6 },
  { tool: 'pot', in: ['potato_c', 'carrot_c', 'curry_p'], out: 'curry', time: 9 },
  { tool: 'pot', in: ['potato_c', 'carrot_c', 'cream'], out: 'stew', time: 9 },
  { tool: 'grill', in: ['beef'], out: 'steak_k', time: 7 },
];

export interface Recipe { id: string; name: string; comps: string[]; price: number }
const R = (id: string, name: string, price: number, ...comps: string[]): Recipe => ({ id, name, price, comps });
export const RECIPES: Record<string, Recipe> = Object.fromEntries([
  R('salad1', '양상추 샐러드', 30, 'lettuce_c'),
  R('salad2', '토마토 샐러드', 45, 'lettuce_c', 'tomato_c'),
  R('salad3', '모둠 샐러드', 60, 'lettuce_c', 'tomato_c', 'cucumber_c'),
  R('burger1', '기본 버거', 45, 'bun', 'patty_k'),
  R('burger2', '치즈버거', 55, 'bun', 'patty_k', 'cheese'),
  R('burger3', '디럭스 버거', 80, 'bun', 'patty_k', 'lettuce_c', 'tomato_c'),
  R('tteokbokki', '떡볶이', 70, 'tteokbokki'),
  R('kimbap1', '기본 김밥', 65, 'gim', 'rice_k', 'danmuji_c'),
  R('kimbap2', '달걀 김밥', 85, 'gim', 'rice_k', 'danmuji_c', 'egg_k'),
  R('pasta1', '토마토 파스타', 70, 'noodle_k', 'tomato_s'),
  R('pasta2', '크림버섯 파스타', 85, 'noodle_k', 'cream_s'),
  R('pasta3', '새우 파스타', 95, 'noodle_k', 'tomato_s', 'shrimp_k'),
  R('bbq1', '삼겹살 쌈', 60, 'pork_k', 'lettuce_c'),
  R('bbq2', '소시지 & 옥수수', 65, 'sausage_k', 'corn_k'),
  R('bbq3', '꼬치구이', 75, 'skewer_k'),
  R('bbq4', '캠핑 모둠구이', 95, 'pork_k', 'sausage_k', 'corn_k'),
  R('ramen1', '달걀라면', 80, 'ramen_egg'),
  R('ramen2', '떡라면', 80, 'ramen_tteok'),
  R('chicken', '치킨 한 접시', 65, 'chicken_k', 'radish_c'),
  R('sushi1', '연어초밥', 55, 'rice_k', 'salmon_c'),
  R('sushi2', '달걀초밥', 55, 'rice_k', 'egg_k'),
  R('sushi3', '새우초밥', 60, 'rice_k', 'shrimp_k'),
  R('sushi4', '연어롤', 90, 'gim', 'rice_k', 'salmon_c', 'cucumber_c'),
  R('pizza1', '토마토 피자', 80, 'pizza_t'),
  R('pizza2', '버섯 피자', 80, 'pizza_m'),
  R('pizza3', '소시지 피자', 75, 'pizza_s'),
  R('pizza4', '콘치즈 피자', 75, 'pizza_c'),
  R('taco1', '새우 타코', 65, 'tortilla', 'shrimp_k', 'lettuce_c'),
  R('taco2', '소고기 타코', 75, 'tortilla', 'beef_k', 'lettuce_c'),
  R('taco3', '디럭스 타코', 95, 'tortilla', 'beef_k', 'lettuce_c', 'tomato_c'),
  R('corn1', '해변 옥수수구이', 40, 'corn_k'),
  R('pancake1', '딸기 팬케이크', 55, 'pancake', 'strawberry_c'),
  R('pancake2', '초코바나나 팬케이크', 65, 'pancake', 'banana_c', 'choco'),
  R('pancake3', '아이스크림 팬케이크', 75, 'pancake', 'strawberry_c', 'icecream'),
  R('parfait', '과일 파르페', 65, 'icecream', 'strawberry_c', 'banana_c'),
  R('curry1', '카레라이스', 100, 'rice_k', 'curry'),
  R('stew1', '크림스튜', 80, 'stew'),
  R('steak1', '스테이크 정식', 80, 'steak_k', 'fries'),
  R('burger4', '버거 세트', 85, 'bun', 'patty_k', 'fries'),
].map((r) => [r.id, r]));

export type StationType =
  | 'counter' | 'board' | 'pot' | 'pan' | 'grill' | 'sink' | 'rack' | 'return' | 'serve' | 'trash' | 'box';

export interface Theme {
  kind: 'indoor' | 'camp' | 'night';
  floorA: string; floorB: string; top: string; front: string; edge: string; bg: string; bg2: string;
}

export interface Stage {
  name: string; emoji: string; tip: string;
  map: string[];
  boxes: string[]; // 지도 글자 a,b,c… 순서
  recipes: string[]; // 쉬운 순
  time: number; // 라운드 길이(초)
  every: number; // 주문 간격(초)
  limit: number; // 주문 제한(초)
  maxOrders: number;
  plates: number;
  stars: [number, number, number];
  theme: Theme;
}

/*
 지도 글자: # 조리대  . 바닥  K 도마  P 냄비  F 프라이팬  G 그릴  S 싱크대  D 접시 선반
 R 접시 반납구  O 서빙 카운터  T 쓰레기통  a~j 재료 상자  1,2 시작 위치
*/
export const COLS = 13;
export const ROWS = 6;

export const STAGES: Stage[] = [
  {
    name: '싱싱 샐러드 가게', emoji: '🥗', tip: '채소는 도마에 올리고 액션 버튼을 꾹 눌러 썰어요.',
    map: [
      '#a#b#c#K#K#T#',
      'O...........D',
      'O.1..###..2.S',
      'R...........#',
      '#...........#',
      '###K#####K###',
    ],
    boxes: ['lettuce', 'tomato', 'cucumber'],
    recipes: ['salad1', 'salad2', 'salad3'],
    time: 150, every: 13, limit: 70, maxOrders: 4, plates: 4, stars: [220, 460, 720],
    theme: { kind: 'indoor', floorA: '#fdf3dc', floorB: '#f6e6c3', top: '#fffaf0', front: '#8fcf9a', edge: '#5fa870', bg: '#bfe8c6', bg2: '#a5dab0' },
  },
  {
    name: '우리집 버거', emoji: '🍔', tip: '패티가 다 구워지면 타기 전에 꺼내요. 타도 꾹 눌러 살릴 수 있어요!',
    map: [
      '#ab##F#F##cd#',
      'D...........e',
      'S.1.##K##.2.#',
      'R...........T',
      'O...........#',
      '#O###K#K#####',
    ],
    boxes: ['bun', 'patty', 'cheese', 'lettuce', 'tomato'],
    recipes: ['burger1', 'burger2', 'burger3'],
    time: 165, every: 17, limit: 85, maxOrders: 4, plates: 4, stars: [320, 680, 1050],
    theme: { kind: 'indoor', floorA: '#ffe9d1', floorB: '#ffdab4', top: '#fff6ea', front: '#e8735a', edge: '#b94f3b', bg: '#ffd2a8', bg2: '#ffc18a' },
  },
  {
    name: '골목 분식집', emoji: '🌶️', tip: '떡볶이는 떡 + 썬 어묵 + 고추장을 냄비 하나에 모두 넣어요.',
    map: [
      '#P#P#F##a#bc#',
      '#...........D',
      'K.1..#K#..2.S',
      '#....#T#....R',
      '#...........O',
      '#d#e#f#g#K###',
    ],
    boxes: ['tteok', 'eomuk', 'gochujang', 'gim', 'rice', 'danmuji', 'egg'],
    recipes: ['tteokbokki', 'kimbap1', 'kimbap2'],
    time: 180, every: 21, limit: 100, maxOrders: 4, plates: 4, stars: [270, 570, 880],
    theme: { kind: 'indoor', floorA: '#ffe3e0', floorB: '#ffd0cb', top: '#fff5f2', front: '#f2a03d', edge: '#c0761b', bg: '#ffb8ae', bg2: '#ff9f93' },
  },
  {
    name: '기념일 파스타', emoji: '🍝', tip: '면은 냄비, 소스는 프라이팬! 한 명씩 나눠 맡으면 빨라요.',
    map: [
      '##ab#c#d#e###',
      'O.....#.....D',
      'O.1...K...2.S',
      'R...........#',
      '#...........T',
      '#K#P#P#F#F#K#',
    ],
    boxes: ['noodle', 'tomato', 'cream', 'mushroom', 'shrimp'],
    recipes: ['pasta1', 'pasta2', 'pasta3'],
    time: 180, every: 20, limit: 100, maxOrders: 4, plates: 4, stars: [290, 600, 930],
    theme: { kind: 'indoor', floorA: '#e9e4f5', floorB: '#dbd3ee', top: '#fffdf8', front: '#7d6bb5', edge: '#574889', bg: '#cfc4ec', bg2: '#bbade0' },
  },
  {
    name: '별빛 캠핑 바비큐', emoji: '🏕️', tip: '꼬치는 썬 소고기 + 썬 피망을 그릴 하나에 함께 올려요.',
    map: [
      '#a#b#c#d#e#f#',
      '#...........T',
      'S.1.GG#GG.2.O',
      'D...........O',
      'R...........#',
      '##K###K###K##',
    ],
    boxes: ['pork', 'sausage', 'corn', 'lettuce', 'beef', 'pepper'],
    recipes: ['bbq1', 'bbq2', 'bbq3', 'bbq4'],
    time: 180, every: 18, limit: 95, maxOrders: 5, plates: 4, stars: [350, 750, 1150],
    theme: { kind: 'camp', floorA: '#9ccb7a', floorB: '#92c270', top: '#d9a86c', front: '#9a6a3a', edge: '#6f4a25', bg: '#4d8a5b', bg2: '#417a4f' },
  },
  {
    name: '심야 야식 대작전', emoji: '🌙', tip: '라면·떡볶이·치킨 총출동! 말 대신 핑으로 역할을 나눠 보세요.',
    map: [
      '#abc#P#P#def#',
      'g...........D',
      'h.1.#K#K#.2.S',
      '#...........R',
      'i...........O',
      '#j#F#F#F#K#T#',
    ],
    boxes: ['ramen', 'egg', 'pa', 'tteok', 'eomuk', 'gochujang', 'chicken', 'radish', 'bun', 'patty'],
    recipes: ['burger1', 'chicken', 'ramen1', 'tteokbokki', 'ramen2'],
    time: 210, every: 20, limit: 105, maxOrders: 5, plates: 5, stars: [350, 750, 1150],
    theme: { kind: 'night', floorA: '#5a6392', floorB: '#525a86', top: '#e8e4f7', front: '#3d4373', edge: '#282c52', bg: '#2b2f58', bg2: '#232649' },
  },
  {
    name: '벚꽃 초밥집', emoji: '🍣', tip: '밥은 냄비에 미리 지어 두세요. 가운데 움푹한 자리에서도 도마를 쓸 수 있어요.',
    map: [
      '#a#b#c#d#e#f#',
      'D...........O',
      'S.1.#KK#..2.O',
      'R...#..#....#',
      '#...........T',
      '#K#P#P#F#F###',
    ],
    boxes: ['rice', 'salmon', 'egg', 'shrimp', 'gim', 'cucumber'],
    recipes: ['sushi1', 'sushi2', 'sushi3', 'sushi4'],
    time: 180, every: 18, limit: 100, maxOrders: 5, plates: 5, stars: [300, 630, 970],
    theme: { kind: 'indoor', floorA: '#f3e3c0', floorB: '#ead6ab', top: '#fff8ee', front: '#c9566b', edge: '#8c3346', bg: '#ffd3de', bg2: '#ffbccd' },
  },
  {
    name: '화덕 피자집', emoji: '🍕', tip: '반죽을 도마에서 펴고, 치즈와 토핑까지 화덕 하나에 모두 올려요.',
    map: [
      '#a#b#c#d#e#f#',
      'K...........D',
      'O.1..K.K..2.S',
      'O....#.#....R',
      'T...........#',
      '###G#G#G#G#K#',
    ],
    boxes: ['dough', 'tomato', 'cheese', 'mushroom', 'sausage', 'corn'],
    recipes: ['pizza3', 'pizza4', 'pizza1', 'pizza2'],
    time: 180, every: 20, limit: 105, maxOrders: 4, plates: 4, stars: [260, 540, 840],
    theme: { kind: 'indoor', floorA: '#f7e2c4', floorB: '#efd2ab', top: '#fff7ea', front: '#3f9a5c', edge: '#2a6b3f', bg: '#f4d9a4', bg2: '#ecc985' },
  },
  {
    name: '파도 해변 타코', emoji: '🌮', tip: '소고기는 먼저 썰고 프라이팬에 볶아요. 토르티야는 바로 접시에 담으면 돼요.',
    map: [
      '#ab##cd##ef##',
      'T...........#',
      'D.1...K...2.O',
      'S....#K#....O',
      'R...........#',
      '#K#F#F#F#G#G#',
    ],
    boxes: ['tortilla', 'beef', 'shrimp', 'lettuce', 'tomato', 'corn'],
    recipes: ['corn1', 'taco1', 'taco2', 'taco3'],
    time: 180, every: 18, limit: 95, maxOrders: 5, plates: 5, stars: [340, 720, 1110],
    theme: { kind: 'indoor', floorA: '#f7e0a8', floorB: '#f2d797', top: '#e9bd80', front: '#2fb3b8', edge: '#b98545', bg: '#5fd0dd', bg2: '#8be3ea' },
  },
  {
    name: '달콤 디저트 카페', emoji: '🥞', tip: '팬케이크는 금방 익어요! 아이스크림과 초코는 바로 접시에 담아요.',
    map: [
      '#ab#OOO#cd#e#',
      '#...........#',
      'D.1.K###K.2.T',
      'S...........#',
      'R.....#.....#',
      '###F#F#F#F###',
    ],
    boxes: ['batter', 'strawberry', 'banana', 'choco', 'icecream'],
    recipes: ['pancake1', 'parfait', 'pancake2', 'pancake3'],
    time: 180, every: 15, limit: 85, maxOrders: 5, plates: 5, stars: [420, 880, 1370],
    theme: { kind: 'indoor', floorA: '#fff1f5', floorB: '#ffdfe9', top: '#fffaf5', front: '#ff9dbb', edge: '#d9688b', bg: '#c9f0e4', bg2: '#aee4d3' },
  },
  {
    name: '눈 내리는 산장', emoji: '🏔️', tip: '카레와 스튜는 감자·당근을 썰어 냄비 하나에! 고기는 통째로 그릴에 구워요.',
    map: [
      '#a#b#c#d#e#f#',
      'K...........K',
      '#.1..P#P..2.D',
      'O....P#P....S',
      'O...........R',
      '#T#F#F#G#G#K#',
    ],
    boxes: ['potato', 'carrot', 'curry_p', 'cream', 'beef', 'rice'],
    recipes: ['steak1', 'stew1', 'curry1'],
    time: 200, every: 22, limit: 115, maxOrders: 4, plates: 4, stars: [280, 580, 900],
    theme: { kind: 'indoor', floorA: '#d9a878', floorB: '#cf9b69', top: '#fff4e2', front: '#a8583a', edge: '#7a4028', bg: '#e6f1fb', bg2: '#d0e3f4' },
  },
  {
    name: '우주 정거장 뷔페', emoji: '🚀', tip: '온갖 메뉴가 쏟아져요! 한 명은 불, 한 명은 도마와 접시를 맡아 보세요.',
    map: [
      '#abc#K#K#def#',
      'g...........O',
      'h.1..P#P..2.O',
      'i....K#K....R',
      'j...........S',
      '#T#F#F#F#F#D#',
    ],
    boxes: ['bun', 'patty', 'potato', 'rice', 'salmon', 'batter', 'strawberry', 'tortilla', 'shrimp', 'lettuce'],
    recipes: ['pancake1', 'sushi1', 'taco1', 'burger4'],
    time: 210, every: 17, limit: 100, maxOrders: 5, plates: 5, stars: [400, 850, 1310],
    theme: { kind: 'night', floorA: '#6f7a9c', floorB: '#667193', top: '#eef2fb', front: '#4a5f9e', edge: '#2b3357', bg: '#171a38', bg2: '#22264d' },
  },
];

const CHAR_TYPE: Record<string, StationType> = {
  '#': 'counter', K: 'board', P: 'pot', F: 'pan', G: 'grill', S: 'sink', D: 'rack', R: 'return', O: 'serve', T: 'trash',
};

export interface TileDef { x: number; y: number; t: StationType; box: string }
export interface StageMap { tiles: TileDef[]; index: Int16Array; spawns: [number, number][] }

const mapCache = new Map<number, StageMap>();
/** 지도 문자열을 스테이션 목록으로 해석한다. index[y*COLS+x] = 스테이션 번호(-1이면 바닥) */
export function stageMap(stage: number): StageMap {
  const hit = mapCache.get(stage);
  if (hit) return hit;
  const def = STAGES[stage]!;
  const tiles: TileDef[] = [];
  const index = new Int16Array(COLS * ROWS).fill(-1);
  const spawns: [number, number][] = [];
  def.map.forEach((row, y) => {
    for (let x = 0; x < COLS; x++) {
      const ch = row[x]!;
      if (ch === '.') continue;
      if (ch === '1' || ch === '2') { spawns[+ch - 1] = [x + 0.5, y + 0.5]; continue; }
      const t = CHAR_TYPE[ch];
      index[y * COLS + x] = tiles.length;
      tiles.push({ x, y, t: t ?? 'box', box: t ? '' : def.boxes[ch.charCodeAt(0) - 97]! });
    }
  });
  // 셋째·넷째 자리: 먼저 선 사람들에게서 가장 먼 빈칸
  const gap = (x: number, y: number) => Math.min(...spawns.map(([a, b]) => Math.hypot(a - x, b - y)));
  while (spawns.length < 4) {
    let best: [number, number] = spawns[0]!;
    for (let y = 1; y < ROWS - 1; y++) for (let x = 2; x < COLS - 2; x++) {
      if (index[y * COLS + x]! < 0 && gap(x + 0.5, y + 0.5) > gap(...best)) best = [x + 0.5, y + 0.5];
    }
    spawns.push(best);
  }
  const m = { tiles, index, spawns };
  mapCache.set(stage, m);
  return m;
}

/** 스테이지에서 실제로 쓰는 조리법만 골라낸다. */
const cookCache = new Map<number, Cook[]>();
export function stageCooks(stage: number): Cook[] {
  let c = cookCache.get(stage);
  if (!c) {
    const comps = new Set(STAGES[stage]!.recipes.flatMap((r) => RECIPES[r]!.comps));
    c = COOKS.filter((k) => comps.has(k.out));
    cookCache.set(stage, c);
  }
  return c;
}

/** a가 b의 부분집합(중복 고려)인가 */
export function subset(a: string[], b: string[]): boolean {
  const rest = b.slice();
  for (const v of a) {
    const i = rest.indexOf(v);
    if (i < 0) return false;
    rest.splice(i, 1);
  }
  return true;
}
export const same = (a: string[], b: string[]) => a.length === b.length && subset(a, b);

/** 접시에 재료를 더 담을 수 있는가(스테이지 레시피 기준) */
export const plateAccepts = (stage: number, contents: string[], add: string) =>
  STAGES[stage]!.recipes.some((r) => subset([...contents, add], RECIPES[r]!.comps));

/** 접시 내용물과 정확히 일치하는 레시피 */
export const matchRecipe = (stage: number, contents: string[]): Recipe | undefined =>
  STAGES[stage]!.recipes.map((r) => RECIPES[r]!).find((r) => same(contents, r.comps));

export const cookAccepts = (stage: number, tool: Tool, contents: string[], add: string) =>
  stageCooks(stage).some((k) => k.tool === tool && subset([...contents, add], k.in));

export const matchCook = (stage: number, tool: Tool, contents: string[]): Cook | undefined =>
  stageCooks(stage).find((k) => k.tool === tool && same(contents, k.in));

const RAW_OF: Record<string, string> = Object.fromEntries(Object.entries(CHOP).map(([a, b]) => [b, a]));
/** 레시피 카드에 보여 줄 재료 단계 */
export interface CompGuide { comp: string; tool: Tool | null; leaves: { item: string; raw: string; chop: boolean }[] }
export function guide(recipe: Recipe): CompGuide[] {
  return recipe.comps.map((comp) => {
    const k = COOKS.find((c) => c.out === comp);
    const leaves = (k ? k.in : [comp]).map((item) => ({ item, raw: RAW_OF[item] ?? item, chop: item in RAW_OF }));
    return { comp, tool: k?.tool ?? null, leaves };
  });
}
