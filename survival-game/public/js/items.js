// 아이템·제작·루팅 정의
// kind: food | med | melee | gun | ammo | mat | bag | tool | wear | fun
// 마음에 주는 영향(sad, stress, bored, panic, wet, numb)은 moods.js가 읽는다
export const ITEMS = {
  tuna: { name: '참치캔', kind: 'food', w: 0.3, food: 28, icon: 'can', c: '#7b8fa1', desc: '기름지고 든든하다.' },
  spam: { name: '햄 통조림', kind: 'food', w: 0.4, food: 36, water: -4, icon: 'can', c: '#9a4a3c', desc: '짜지만 열량이 높다.' },
  corn: { name: '옥수수캔', kind: 'food', w: 0.4, food: 24, water: 4, icon: 'can', c: '#b99a3a', desc: '국물까지 마신다.' },
  ramen: { name: '봉지라면', kind: 'food', w: 0.2, food: 20, water: -6, icon: 'pack', c: '#a8492e', desc: '생으로 부숴 먹는다. 목이 마르다.' },
  snack: { name: '과자', kind: 'food', w: 0.1, food: 12, water: -2, sad: -6, bored: -5, icon: 'pack', c: '#8a7a3a', desc: '바스락거린다.' },
  choco: { name: '초코바', kind: 'food', w: 0.1, food: 14, stamina: 30, sad: -12, stress: -5, icon: 'bar', c: '#5b3a28', desc: '기력이 조금 돌아오고 기분이 나아진다.' },
  apple: { name: '시든 사과', kind: 'food', w: 0.2, food: 9, water: 6, bad: 0.12, rot: 110, icon: 'apple', c: '#8c3b30', desc: '아직은 먹을 만하다. 가끔 상한 것도 있다.' },
  water: { name: '생수', kind: 'food', w: 0.5, water: 40, gives: 'bottle', icon: 'bottle', c: '#6d9bb0', desc: '깨끗한 물.' },
  soda: { name: '탄산음료', kind: 'food', w: 0.4, water: 22, food: 5, sad: -5, icon: 'soda', c: '#8f3b34', desc: '미지근하다.' },
  energy: { name: '에너지 음료', kind: 'food', w: 0.3, water: 12, fatigue: -22, stamina: 60, icon: 'soda', c: '#4c7a53', desc: '잠시 피로를 잊는다.' },
  potato: { name: '감자', kind: 'food', w: 0.2, food: 16, water: 2, rot: 260, icon: 'apple', c: '#8f7448', desc: '텃밭에서 거뒀다.' },
  bread: { name: '식빵', kind: 'food', w: 0.3, food: 24, water: -3, rot: 72, icon: 'bread', c: '#b08a52', desc: '사흘이면 곰팡이가 핀다.' },
  meat: { name: '생고기', kind: 'food', w: 0.4, food: 18, rot: 30, raw: 0.6, icon: 'meat', c: '#a34a42', desc: '날로 먹으면 탈이 난다. 하루면 상한다.' },
  egg: { name: '달걀', kind: 'food', w: 0.1, food: 9, rot: 160, raw: 0.25, icon: 'egg', c: '#d8c3a0', desc: '날로도 먹지만 익히는 편이 낫다.' },
  steak: { name: '구운 고기', kind: 'food', w: 0.4, food: 42, sad: -12, bored: -6, rot: 48, icon: 'meat', c: '#6b4128', desc: '따뜻한 고기. 마음까지 든든하다.' },
  friedegg: { name: '달걀 부침', kind: 'food', w: 0.2, food: 24, sad: -7, bored: -4, rot: 36, icon: 'egg', c: '#e0b04a', desc: '노릇하게 익었다.' },
  noodle: { name: '끓인 라면', kind: 'food', w: 0.6, food: 38, water: 16, sad: -14, bored: -8, rot: 20, icon: 'pot', c: '#a8492e', desc: '국물까지 뜨끈하다.' },
  baked: { name: '구운 감자', kind: 'food', w: 0.2, food: 26, sad: -6, rot: 60, icon: 'apple', c: '#a57a3c', desc: '껍질째 구웠다.' },
  stew: { name: '깡통 스튜', kind: 'food', w: 0.8, food: 74, water: 14, sad: -16, bored: -8, rot: 40, icon: 'pot', c: '#8a5a34', desc: '있는 것을 다 넣고 끓였다.' },
  rawwater: { name: '빗물 (오염)', kind: 'food', w: 0.5, water: 40, taint: 0.55, gives: 'bottle', icon: 'bottle', c: '#7c7f55', desc: '그냥 마시면 탈이 나기 쉽다. 끓이면 깨끗하다.' },
  part: { name: '무전기 부품', kind: 'mat', w: 0.2, icon: 'battery', c: '#57646b', desc: '세 개를 모으면 무전기를 고칠 수 있다.' },
  bottle: { name: '빈 물병', kind: 'mat', w: 0.1, icon: 'bottle', c: '#8b9296', desc: '싱크대에서 채울 수 있다.' },

  cloth: { name: '천 조각', kind: 'mat', w: 0.1, icon: 'cloth', c: '#8d8576', desc: '급할 때 상처에 감는다. 금방 더러워진다.' },
  bandage: { name: '붕대', kind: 'med', w: 0.1, heal: 6, icon: 'bandage', c: '#b9b2a0', desc: '출혈을 멈춘다. 하루쯤이면 더러워진다.' },
  sterile: { name: '소독 붕대', kind: 'med', w: 0.1, heal: 14, icon: 'bandage', c: '#cfd6d2', desc: '출혈을 멈추고 상처도 소독한다.' },
  antiseptic: { name: '소독약', kind: 'med', w: 0.2, icon: 'bottle', c: '#8a5a34', desc: '상처 하나를 소독한다. 하루 동안 곪지 않는다.' },
  pills: { name: '진통제', kind: 'med', w: 0.1, heal: 16, numb: 5, panic: -35, icon: 'pill', c: '#9aa6ad', desc: '5시간 동안 통증을 줄이고 체력을 조금 회복한다.' },
  antibiotic: { name: '항생제', kind: 'med', w: 0.1, icon: 'pill', c: '#b8823c', desc: '곪은 상처를 모두 가라앉힌다.' },
  medkit: { name: '구급상자', kind: 'med', w: 0.9, heal: 55, all: 1, icon: 'medkit', c: '#8f2f2b', desc: '모든 상처를 한 번에 소독하고 붕대를 감는다.' },

  knife: { name: '식칼', kind: 'melee', w: 0.3, dmg: 36, reach: 1.15, time: 0.68, stam: 7, kb: 1.4, style: 'stab', dur: 38, arc: 0.7, icon: 'knife', c: '#a9b0b3', desc: '빠르고 조용하다. 사거리가 짧다.' },
  hammer: { name: '망치', kind: 'melee', w: 0.9, dmg: 46, reach: 1.25, time: 0.88, stam: 11, kb: 3.4, style: 'over', dur: 90, arc: 0.7, icon: 'hammer', c: '#7f868a', desc: '바리케이드를 빨리 친다.' },
  baton: { name: '경찰봉', kind: 'melee', w: 0.6, dmg: 40, reach: 1.4, time: 0.76, stam: 9, kb: 3.8, dur: 130, arc: 0.85, icon: 'baton', c: '#3c4248', desc: '가볍고 튼튼하다.' },
  bat: { name: '야구방망이', kind: 'melee', w: 1.1, dmg: 54, reach: 1.6, time: 1.02, stam: 13, kb: 5.6, dur: 75, arc: 1.05, hits: 2, two: 1, icon: 'bat', c: '#8a673f', desc: '여럿을 밀어낸다.' },
  nailbat: { name: '못 박은 방망이', kind: 'melee', w: 1.2, dmg: 76, reach: 1.6, time: 1.05, stam: 14, kb: 5.2, dur: 70, arc: 1.05, hits: 2, two: 1, icon: 'bat', c: '#6e4a33', desc: '못이 살을 찢는다.' },
  crowbar: { name: '쇠지렛대', kind: 'melee', w: 1.5, dmg: 60, reach: 1.45, time: 1.02, stam: 13, kb: 4.8, dur: 200, arc: 0.9, two: 1, icon: 'crowbar', c: '#7a3a30', desc: '잘 부러지지 않는다.' },
  axe: { name: '손도끼', kind: 'melee', w: 1.4, dmg: 92, reach: 1.45, time: 1.18, stam: 16, kb: 4.6, style: 'over', dur: 85, arc: 0.85, two: 1, icon: 'axe', c: '#8d9498', desc: '무겁지만 한 방이 크다.' },
  spear: { name: '급조한 창', kind: 'melee', w: 1.0, dmg: 54, reach: 2.1, time: 0.92, stam: 11, kb: 3.6, style: 'stab', dur: 40, arc: 0.4, two: 1, icon: 'spear', c: '#8b7a5c', desc: '거리를 두고 찌른다.' },
  pistol: { name: '권총', kind: 'gun', w: 0.9, dmg: 62, mag: 8, ammo: 'ammo9', time: 0.28, reload: 1.5, spread: 0.045, noise: 32, range: 20, pellets: 1, kb: 3, icon: 'pistol', c: '#4a5055', desc: '총소리는 온 동네에 들린다.' },
  shotgun: { name: '산탄총', kind: 'gun', w: 3.2, dmg: 34, mag: 5, ammo: 'shell', time: 0.85, reload: 2.4, spread: 0.17, noise: 44, range: 13, pellets: 7, kb: 7, two: 1, icon: 'shotgun', c: '#5b4634', desc: '문 앞에 몰린 무리에 쓴다.' },
  ammo9: { name: '9mm 탄약', kind: 'ammo', w: 0.015, icon: 'ammo', c: '#a08643', desc: '권총용.' },
  shell: { name: '산탄', kind: 'ammo', w: 0.04, icon: 'shell', c: '#8f3630', desc: '산탄총용.' },

  plank: { name: '판자', kind: 'mat', w: 1.2, icon: 'plank', c: '#8a6b45', desc: '문을 막는 데 쓴다. (못 2개 필요)' },
  nail: { name: '못', kind: 'mat', w: 0.01, icon: 'nail', c: '#8c9397', desc: '판자를 고정한다.' },
  genset: { name: '휴대 발전기', kind: 'mat', w: 11, icon: 'genset', c: '#a5522e', desc: '아주 무겁다. 우리 집에 설치하면 전기를 만든다 (제작 탭).' },
  fuel: { name: '휘발유 통', kind: 'mat', w: 3, icon: 'fuel', c: '#9c3a2c', desc: '발전기를 10시간 돌린다.' },
  tape: { name: '덕트 테이프', kind: 'mat', w: 0.2, icon: 'tape', c: '#777d80', desc: '무엇이든 고친다.' },
  stick: { name: '긴 막대', kind: 'mat', w: 0.6, icon: 'stick', c: '#6e5a3e', desc: '빗자루 자루나 나뭇가지.' },
  flashlight: { name: '손전등', kind: 'tool', w: 0.3, icon: 'torch', c: '#4a4f54', desc: 'F 또는 손전등 버튼으로 켠다. 밤에는 좀비 눈에도 띈다.' },
  battery: { name: '건전지', kind: 'tool', w: 0.1, charge: 60, icon: 'battery', c: '#5e6b4a', desc: '손전등을 60% 충전한다.' },
  radio: { name: '휴대 라디오', kind: 'tool', w: 0.4, icon: 'radio', c: '#6a5f4a', desc: '손으로 감아 켠다. 단수·단전·헬리콥터 같은 긴급방송을 이틀 앞까지 듣는다.' },
  comic: { name: '만화책', kind: 'fun', w: 0.2, once: 1, time: 5, doing: '만화책 보는 중', done: '잠깐 다른 세상에 다녀왔다', bored: -45, stress: -18, sad: -10, icon: 'book', c: '#7a4b58', desc: '지루함과 스트레스를 덜어 준다. 한 번 보면 다 본다.' },
  towel: { name: '수건', kind: 'fun', w: 0.3, time: 2.2, doing: '몸 닦는 중', done: '물기를 닦아 냈다', wet: -55, icon: 'cloth', c: '#7d9aa3', desc: '젖은 몸을 닦는다. 여러 번 쓴다.' },
  backpack: { name: '배낭', kind: 'bag', w: 0.8, cap: 14, ease: 0.75, slots: 8, icon: 'bag', c: '#4f5a48', desc: '14kg까지 75% 가볍게 든다. 칸 +8.' },
  hikebag: { name: '등산 가방', kind: 'bag', w: 1.4, cap: 26, ease: 0.8, slots: 16, icon: 'bag', c: '#5a4636', desc: '26kg까지 80% 가볍게 든다. 칸 +16.' },
  // 옷: 입으면 parts 부위의 상처를 막는다 (scratch 긁힘·찢김, bite 물림을 막을 확률)
  scarf: { name: '두꺼운 목도리', kind: 'wear', slot: 'neck', parts: ['head'], w: 0.3, scratch: 0.25, bite: 0.15, warm: 0.1, dur: 100, icon: 'scarf', c: '#7a4a3c', desc: '' },
  helmet: { name: '오토바이 헬멧', kind: 'wear', slot: 'head', parts: ['head'], w: 1.5, scratch: 0.7, bite: 0.6, warm: 0.05, dry: 0.15, dur: 100, icon: 'helmet', c: '#454b52', desc: '' },
  jumper: { name: '솜 점퍼', kind: 'wear', slot: 'top', parts: ['body', 'arm'], w: 1.4, scratch: 0.35, bite: 0.18, warm: 0.25, dry: 0.1, dur: 100, icon: 'coat', c: '#5b6650', desc: '' },
  leather: { name: '가죽 재킷', kind: 'wear', slot: 'top', parts: ['body', 'arm'], w: 2.4, scratch: 0.6, bite: 0.38, warm: 0.15, dry: 0.35, dur: 100, icon: 'coat', c: '#4a3427', desc: '' },
  vest: { name: '방검 조끼', kind: 'wear', slot: 'vest', parts: ['body'], w: 2.2, scratch: 0.6, bite: 0.5, warm: 0.05, dur: 100, icon: 'vest', c: '#39424a', desc: '' },
  gloves: { name: '작업 장갑', kind: 'wear', slot: 'hand', parts: ['hand'], w: 0.2, scratch: 0.5, bite: 0.35, warm: 0.05, dur: 100, icon: 'glove', c: '#8a6a3c', desc: '' },
  pants: { name: '작업 바지', kind: 'wear', slot: 'leg', parts: ['leg'], w: 1.0, scratch: 0.45, bite: 0.25, warm: 0.1, dur: 100, icon: 'pants', c: '#4d5866', desc: '' },
};
export const FIST = { name: '맨손', kind: 'melee', dmg: 18, reach: 1.05, time: 0.62, stam: 5, kb: 3.4, arc: 0.7, style: 'fist' };

export const RECIPES = [
  // 불 앞에서만 할 수 있는 요리
  { id: 'boil', heat: 1, out: 'water', n: 1, need: { rawwater: 1 }, time: 2.2, name: '물 끓이기' },
  { id: 'steak', heat: 1, out: 'steak', n: 1, need: { meat: 1 }, time: 3 },
  { id: 'friedegg', heat: 1, out: 'friedegg', n: 1, need: { egg: 2 }, time: 2 },
  { id: 'noodle', heat: 1, out: 'noodle', n: 1, need: { ramen: 1, water: 1 }, time: 3, back: 'bottle' },
  { id: 'baked', heat: 1, out: 'baked', n: 1, need: { potato: 1 }, time: 2.5 },
  { id: 'stew', heat: 1, out: 'stew', n: 1, need: { spam: 1, corn: 1, water: 1 }, time: 4, back: 'bottle' },
  { id: 'bandage', out: 'bandage', n: 1, need: { cloth: 2 }, time: 1.2 },
  { id: 'sterile', out: 'sterile', n: 2, need: { bandage: 2, antiseptic: 1 }, time: 1.5 },
  { id: 'nailbat', out: 'nailbat', n: 1, need: { bat: 1, nail: 6 }, time: 2.5 },
  { id: 'spear', out: 'spear', n: 1, need: { stick: 1, knife: 1, tape: 1 }, time: 2.5 },
  { id: 'plank', out: 'plank', n: 1, need: { stick: 2, nail: 1 }, time: 1.8 },
  { id: 'repair', out: null, n: 0, need: { tape: 1 }, time: 1.5, name: '장착 무기 수리', desc: '내구도 +50%' },
];

// [아이템, 가중치, 최소, 최대]
const T = {
  kitchen: [['tuna', 5, 1, 2], ['spam', 3, 1, 1], ['corn', 4, 1, 2], ['ramen', 6, 1, 3], ['snack', 3, 1, 2], ['knife', 3, 1, 1], ['bottle', 2, 1, 1], ['water', 3, 1, 1], ['cloth', 2, 1, 2]],
  fridge: [['bread', 3, 1, 1], ['meat', 3, 1, 2], ['egg', 4, 2, 4], ['water', 6, 1, 2], ['soda', 5, 1, 2], ['apple', 5, 1, 3], ['spam', 2, 1, 1], ['energy', 1, 1, 1]],
  clothes: [['cloth', 10, 1, 4], ['backpack', 2.2, 1, 1], ['jumper', 2.4, 1, 1], ['leather', 0.7, 1, 1], ['pants', 2.4, 1, 1], ['scarf', 1.5, 1, 1], ['gloves', 0.8, 1, 1], ['bat', 1.4, 1, 1], ['battery', 1, 1, 1], ['stick', 2, 1, 1]],
  drawer: [['battery', 4, 1, 1], ['cloth', 4, 1, 2], ['pills', 2, 1, 1], ['tape', 2, 1, 1], ['choco', 2, 1, 2], ['nail', 3, 2, 6], ['comic', 2, 1, 1], ['ammo9', 0.4, 2, 5]],
  bath: [['bandage', 4, 1, 2], ['pills', 4, 1, 1], ['antiseptic', 3, 1, 1], ['cloth', 4, 1, 2], ['towel', 2.5, 1, 1], ['antibiotic', 0.5, 1, 1]],
  living: [['snack', 3, 1, 2], ['battery', 3, 1, 1], ['choco', 2, 1, 1], ['tape', 1, 1, 1], ['bat', 0.8, 1, 1], ['comic', 3, 1, 1], ['radio', 1, 1, 1], ['cloth', 2, 1, 1]],
  store: [['bread', 3, 1, 2], ['ramen', 6, 1, 4], ['tuna', 5, 1, 3], ['spam', 4, 1, 2], ['corn', 4, 1, 3], ['snack', 6, 1, 4], ['choco', 5, 1, 3], ['battery', 1.5, 1, 2]],
  cooler: [['water', 8, 1, 3], ['soda', 6, 1, 3], ['energy', 3, 1, 2]],
  register: [['choco', 3, 1, 2], ['battery', 4, 1, 2], ['bat', 1, 1, 1], ['pills', 1, 1, 1]],
  pharmacy: [['bandage', 7, 1, 3], ['sterile', 2, 1, 2], ['antiseptic', 6, 1, 2], ['pills', 7, 1, 2], ['antibiotic', 4, 1, 2], ['medkit', 1.6, 1, 1]],
  police: [['ammo9', 6, 4, 10], ['vest', 1.6, 1, 1], ['baton', 4, 1, 1], ['battery', 3, 1, 2], ['bandage', 2, 1, 1], ['energy', 2, 1, 1]],
  armory: [['pistol', 5, 1, 1], ['shotgun', 2.6, 1, 1], ['ammo9', 7, 8, 18], ['shell', 5, 4, 10], ['baton', 2, 1, 1]],
  hardware: [['genset', 0.8, 1, 1], ['fuel', 2, 1, 1], ['nail', 9, 6, 16], ['gloves', 3, 1, 1], ['pants', 1.5, 1, 1], ['tape', 4, 1, 2], ['hammer', 3, 1, 1], ['crowbar', 2, 1, 1], ['axe', 1.5, 1, 1], ['battery', 2, 1, 2], ['stick', 3, 1, 2]],
  lumber: [['plank', 10, 2, 5], ['nail', 3, 4, 10], ['stick', 3, 1, 3]],
  crate: [['plank', 5, 1, 3], ['nail', 4, 4, 10], ['tape', 2, 1, 1], ['corn', 2, 1, 4], ['water', 2, 1, 3], ['crowbar', 0.8, 1, 1], ['cloth', 2, 1, 3], ['hikebag', 0.5, 1, 1]],
  car: [['fuel', 1.8, 1, 1], ['water', 3, 1, 1], ['cloth', 3, 1, 2], ['crowbar', 1.4, 1, 1], ['tape', 2, 1, 1], ['battery', 2, 1, 1], ['snack', 2, 1, 1], ['medkit', 0.5, 1, 1], ['hikebag', 0.8, 1, 1], ['bat', 0.8, 1, 1], ['helmet', 0.9, 1, 1], ['gloves', 0.8, 1, 1]],
  trash: [['bottle', 4, 1, 2], ['cloth', 3, 1, 1], ['stick', 4, 1, 1], ['snack', 1, 1, 1], ['nail', 1, 1, 3]],
  camp: [['hikebag', 4, 1, 1], ['corn', 4, 1, 3], ['water', 4, 1, 2], ['axe', 2, 1, 1], ['battery', 2, 1, 1], ['shell', 1, 2, 5]],
  zombie: [['cloth', 5, 1, 2], ['jumper', 0.4, 1, 1], ['pants', 0.4, 1, 1], ['battery', 1, 1, 1], ['choco', 2, 1, 1], ['pills', 0.8, 1, 1], ['water', 1, 1, 1], ['knife', 0.5, 1, 1], ['nail', 1, 1, 4]],
  zcop: [['ammo9', 7, 3, 8], ['vest', 1.4, 1, 1], ['baton', 3, 1, 1], ['pistol', 1.2, 1, 1], ['bandage', 2, 1, 1]],
};
// 상자당 굴림 횟수 [최소, 최대]
const ROLLS = { store: [2, 4], cooler: [2, 3], pharmacy: [2, 3], armory: [2, 3], hardware: [2, 3], lumber: [1, 2], crate: [1, 3], zombie: [0, 1], zcop: [1, 2], trash: [0, 1], camp: [2, 3], car: [0, 2] };
export const LOOT = T;

export function rollLoot(table, r) {
  const t = T[table];
  const [a, b] = ROLLS[table] ?? [0, 2];
  const out = [];
  const total = t.reduce((s, e) => s + e[1], 0);
  for (let i = r.int(a, b); i > 0; i--) {
    let v = r() * total, e = t[0];
    for (const c of t) { v -= c[1]; if (v <= 0) { e = c; break; } }
    const have = out.find((o) => o.id === e[0]);
    const n = r.int(e[2], e[3]);
    if (have && stackable(e[0])) have.n += n; else out.push(makeItem(e[0], n, r));
  }
  return out;
}
export const stackable = (id) => !['melee', 'gun', 'bag', 'wear'].includes(ITEMS[id].kind);
export function makeItem(id, n = 1, r = Math.random) {
  const d = ITEMS[id], it = { id, n: stackable(id) ? n : 1 };
  if (d.kind === 'melee') it.dur = Math.ceil(d.dur * (0.55 + 0.45 * r()));
  if (d.kind === 'wear') it.dur = Math.ceil(d.dur * (0.6 + 0.4 * r()));
  if (d.rot) it.a = 0;
  if (d.kind === 'gun') it.mag = Math.floor(r() * (d.mag + 1));
  return it;
}

// ── 아이콘: 24x24 SVG. {c}는 아이템 색 ──
const I = {
  book: '<path d="M5 4l12-1.500 2 17L7 21z" fill="{c}"/><path d="M7 21l-2-17 1.500-.2 2 17z" fill="#0005"/><path d="M9.500 7l6-.8.4 4-6 .8zM10.300 14l5.500-.7" stroke="#fff6" stroke-width="1.300" fill="#fff2"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="1.500" fill="{c}"/><circle cx="8.500" cy="14" r="3.600" fill="#0007"/><path d="M14 11.500h5M14 14h5" stroke="#e6d9a8" stroke-width="1.300"/><circle cx="15.500" cy="17" r="1.100" fill="#ddd"/><path d="M6 8L16 2.500" stroke="#aaa" stroke-width="1.300"/>',
  genset: '<path d="M3 8h18v11H3z" fill="{c}"/><path d="M2 6h20v2H2zM4 19h3v2H4zM17 19h3v2h-3z" fill="#555c60"/><circle cx="9" cy="13.500" r="3.500" fill="#0007"/><path d="M15 11h4M15 13.500h4M15 16h4" stroke="#0008" stroke-width="1.300"/>',
  fuel: '<path d="M5 7l3-3h11v17H5z" fill="{c}"/><path d="M10 6h6v2h-6z" fill="#0006"/><path d="M8 11l8 7M16 11l-8 7" stroke="#0005" stroke-width="1.600"/><path d="M4 4l3 1-2 3z" fill="#888"/>',
  bread: '<path d="M4 9c-1-4 4-5 8-5s9 1 8 5l-1 2v8H5v-8z" fill="{c}"/><path d="M6.500 10c-1-3 3-3.800 5.500-3.800s6.500.8 5.500 3.800l-.7 1v6.200H7.200V11z" fill="#e2cb9b"/>',
  meat: '<path d="M4 12c0-5 6-8 11-7s7 5 4 9-6 6-10 6-5-4-5-8z" fill="{c}"/><path d="M6 12c1-4 5-6 9-5s4 4 2 6M9 17c3 1 6-1 8-3" stroke="#e6c0b0" stroke-width="1.600" fill="none"/><circle cx="9.500" cy="12.500" r="1.900" fill="#e8dcc8"/>',
  egg: '<path d="M12 3c4 0 7 6 7 10.500S16 21 12 21s-7-3-7-7.500S8 3 12 3z" fill="{c}"/><path d="M9 7c-1.500 2-2 4-2 6" stroke="#fff7" stroke-width="1.500" fill="none"/>',
  pot: '<path d="M4 10h16v6c0 3-3 5-8 5s-8-2-8-5z" fill="#6d757a"/><ellipse cx="12" cy="10" rx="8" ry="2.800" fill="{c}"/><path d="M2 11h3M19 11h3" stroke="#444" stroke-width="2.400"/><path d="M9 6c-1-1.500 1-2 0-4M14 6c-1-1.500 1-2 0-4" stroke="#fff6" stroke-width="1.300" fill="none"/>',
  can: '<ellipse cx="12" cy="6" rx="6" ry="2.2" fill="#aab0b2"/><path d="M6 6v12c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3V6c0 1.2-2.7 2.2-6 2.2S6 7.2 6 6z" fill="{c}"/><path d="M6 11c2 1.5 10 1.5 12 0v4c-2 1.5-10 1.5-12 0z" fill="#0004"/>',
  pack: '<path d="M6 4l12 1-1 15-11-1z" fill="{c}"/><path d="M6 4l12 1v2L6 6zM6 17l11 1v2L6 19z" fill="#fff3"/><path d="M8 9l7 1-1 5-6-1z" fill="#0005"/>',
  bar: '<path d="M3 14L17 5l4 5L7 19z" fill="{c}"/><path d="M3 14l4-2.5 4 5L7 19z" fill="#b9a16d"/>',
  apple: '<path d="M12 8c3-3 8-1 7 5-1 5-4 8-7 7-3 1-6-2-7-7-1-6 4-8 7-5z" fill="{c}"/><path d="M12 8c0-2 1-4 3-5" stroke="#5a4a30" stroke-width="1.6" fill="none"/><path d="M8 11c-1 2 0 5 1 6" stroke="#fff3" fill="none"/>',
  bottle: '<path d="M10 2h4v4l2 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3z" fill="{c}"/><path d="M10 2h4v2.5h-4z" fill="#ddd9"/><path d="M8 12h8v5H8z" fill="#fff3"/>',
  soda: '<path d="M8 4h8l1 2v13l-1 2H8l-1-2V6z" fill="{c}"/><path d="M8 4h8l1 2H7z" fill="#b9bec0"/><path d="M7 14L17 9v3L7 17z" fill="#fff4"/>',
  coat: '<path d="M8 3h8l5 4-1 7-3-1v8H7v-8l-3 1-1-7z" fill="{c}"/><path d="M12 4v17M8 3l4 4 4-4M9 15h2M13 15h2" stroke="#0006" fill="none"/>',
  vest: '<path d="M7 3h3l2 3 2-3h3v6l2 2v10H5V11l2-2z" fill="{c}"/><path d="M7 12h4v3H7zM13 12h4v3h-4zM7 17h10v2H7z" fill="#0005"/>',
  glove: '<path d="M7 11V5h2.4v5V3h2.4v7-6h2.4v7-4H17v9l-1 6H8l-4-8 1.6-1z" fill="{c}"/><path d="M8 18h8v2H8z" fill="#0005"/>',
  pants: '<path d="M7 3h10l1 18h-4.5L12 9l-1.5 12H6z" fill="{c}"/><path d="M7 3h10v2.5H7z" fill="#0005"/>',
  scarf: '<path d="M5 7c4-4 10-4 14 0l-1 5c-4 2-8 2-12 0z" fill="{c}"/><path d="M13 12l4-1 1 10h-4z" fill="{c}"/><path d="M6 9c4 2 8 2 12 0M14 18h4" stroke="#0005" fill="none"/>',
  helmet: '<path d="M3 14C3 7 7 3 12 3s9 4 9 10v6H9l-1-4z" fill="{c}"/><path d="M10 9h10.5v5H11z" fill="#9fb0b8"/>',
  cloth: '<path d="M4 7l7-3 9 4-1 9-8 4-8-5z" fill="{c}"/><path d="M4 7l8 4 8-3M12 11l-1 10" stroke="#0005" fill="none"/>',
  bandage: '<ellipse cx="9" cy="12" rx="5" ry="7" fill="{c}"/><path d="M9 5h7c3 0 4 14 0 14H9" fill="{c}"/><ellipse cx="9" cy="12" rx="2" ry="3" fill="#0006"/><path d="M13 5.5c2 4 2 9 0 13" stroke="#0003" fill="none"/>',
  pill: '<rect x="7" y="7" width="10" height="14" rx="1.5" fill="{c}"/><rect x="6.5" y="3" width="11" height="4.5" rx="1" fill="#d6d6d0"/><rect x="7" y="11" width="10" height="6" fill="#e8e6dc99"/>',
  medkit: '<rect x="3" y="7" width="18" height="13" rx="2" fill="{c}"/><path d="M9 7V5h6v2" stroke="#999" stroke-width="1.5" fill="none"/><path d="M10.5 10h3v2.5H16v3h-2.5V18h-3v-2.5H8v-3h2.5z" fill="#ddd"/>',
  knife: '<path d="M4 20l5-5 2 2-4 5z" fill="#4a3526"/><path d="M9 15L19 3c2 4-1 9-8 14z" fill="{c}"/>',
  hammer: '<path d="M5 21l9-12 2 1.5L7 22z" fill="#7a5a38"/><path d="M10 6l5-3 6 5-2 3-3-1-3 1z" fill="{c}"/>',
  baton: '<path d="M4 20L18 4l2 2L6 22z" fill="{c}"/><path d="M9 14l4 4" stroke="{c}" stroke-width="2.5"/>',
  bat: '<path d="M4 21l-1-1L14 7c2-3 5-4 6-3s0 4-3 6z" fill="{c}"/><path d="M4 21l-1-1 4-5 1.5 1.5z" fill="#2a2420"/>',
  crowbar: '<path d="M4 21L16 7c1-2 3-2 4 0" stroke="{c}" stroke-width="2.6" fill="none"/>',
  axe: '<path d="M5 21L15 6l2 1L7 22z" fill="#7a5a38"/><path d="M12 4l5-2c1 4 3 6 5 7-3 3-6 3-8 2z" fill="{c}"/>',
  spear: '<path d="M3 21L16 8" stroke="{c}" stroke-width="2"/><path d="M15 6l7-4-4 7-2 1z" fill="#a9b0b3"/><path d="M13 9l2 2" stroke="#777" stroke-width="3"/>',
  pistol: '<path d="M3 7h17v4h-8l-1 3H9l-2 7H3l2-9H3z" fill="{c}"/><path d="M4 8h15" stroke="#fff3"/>',
  shotgun: '<path d="M2 17l6-5 14-6 .6 1.8L11 13l-6 6z" fill="{c}"/><path d="M9 11.5L22 6" stroke="#6a7074" stroke-width="1.8"/>',
  ammo: '<g fill="{c}"><path d="M5 10h3v10H5zM10.5 10h3v10h-3zM16 10h3v10h-3z"/><path d="M5 10c0-4 3-4 3 0zM10.5 10c0-4 3-4 3 0zM16 10c0-4 3-4 3 0z" fill="#8a5a3a"/></g>',
  shell: '<path d="M6 5h5v10H6zM13 5h5v10h-5z" fill="{c}"/><path d="M6 15h5v4H6zM13 15h5v4h-5z" fill="#b0904a"/>',
  plank: '<path d="M2 16L18 4l4 3L6 20z" fill="{c}"/><path d="M6 15L18 6M8 16l11-8" stroke="#0004"/>',
  nail: '<path d="M5 4l3 1 7 14-9-13zM14 3l3 1 3 13-5-12z" fill="{c}"/><path d="M4 5l4-2M13 4l4-2" stroke="{c}" stroke-width="2"/>',
  tape: '<circle cx="12" cy="12" r="6.5" fill="none" stroke="{c}" stroke-width="5"/><path d="M17 15l4 5-6-1z" fill="{c}"/>',
  stick: '<path d="M4 21L19 3" stroke="{c}" stroke-width="2.6"/><path d="M12 11l4 0" stroke="{c}" stroke-width="1.5"/>',
  battery: '<rect x="7" y="5" width="10" height="16" rx="1" fill="{c}"/><rect x="10" y="3" width="4" height="2" fill="#aaa"/><path d="M7 9h10" stroke="#c9a24a" stroke-width="3"/>',
  torch: '<path d="M3 18L13 9l3 3L6 21z" fill="{c}"/><path d="M12 8l5-4 4 4-4 5z" fill="#8b9094"/><path d="M17 4l4 4" stroke="#e8dca8" stroke-width="2"/>',
  bag: '<path d="M9 5c0-3 6-3 6 0" stroke="#888" fill="none" stroke-width="1.5"/><path d="M6 8c0-4 12-4 12 0l1 12H5z" fill="{c}"/><path d="M8 13h8v5H8z" fill="#0004"/><path d="M8 13h8" stroke="#fff3"/>',
};
export const iconSvg = (id) => {
  const d = ITEMS[id];
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${I[d.icon].replaceAll('{c}', d.c)}</svg>`;
};
