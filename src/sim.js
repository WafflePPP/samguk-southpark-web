'use strict';
// 퍼스트퀸4 식 실시간 전투 시뮬레이션 (DOM 없음 → node 에서도 돌려 테스트한다).
// 군단(최대 12명, 부대 1개)의 캐릭터를 하나씩 지휘한다: 이동·공격·돌격·정지·이동불가·후퇴·특수기·마법.
// 이동은 정사각형 타일 격자: 한 칸에는 한 명만 설 수 있고, 한 번에 한 칸씩(8방향) 걸어간다. 이동 중에는 출발·도착 두 칸을 모두 점유한다.
// 유닛은 명령이 없으면 시야 안의 적과 알아서 싸운다. 피로도·레벨업·방패 방어·번개 잠금·대장 전사 시 도주를 갖는다.
const Sim = (() => {
const TILE = 32, MW = 40, MH = 64, WW = MW * TILE, WH = MH * TILE;
const GRASS = 0, FOREST = 1, ROCK = 2, WATER = 3, ROAD = 4;
const SOLDIER_HP = 1.25;   // 일반 병사 HP 누적 배율 정리: 물리 교전이 20~45초 안에 끝나도록 조정
const FRONTLINE_HP = 1.5;  // 보병·방패병은 같은 HP, 방패병 생존력은 DF·AD·정면 방패로 확보
const SIZE = 0.6;   // 캐릭터 크기 배율 (몸·무기·체력바·피격 판정 반지름에 모두 적용)
const HP_X = 1.5;   // 명세 110 → 115: 모든 장수·병사(적·수비대 포함)의 최대 체력 배율. 3배로 올렸다가 절반으로 내렸다 (경험치·피로 보정은 BATTLE_X)
const HERO_X = 2;   // 명세 114: 모든 장수(적·적 장수·적 군사 포함)의 공격·방어 2배. 병사·장비·궁방·술방은 그대로
const BATTLE_X = HP_X / HERO_X;   // 한 판에서 주고받는 대수가 v0.1.467 의 약 몇 배인가 (체력으로 늘고 장수 공격으로 준다). 한 대마다의 경험치·피로를 이 값으로 나눠 한 판이 남기는 양을 비슷하게 둔다
const HP_SCALE = 0.7;   // v0.1.259: 전 세력 장수·병사 최대 HP만 30% 감소
const HP_MUL = 2.5;   // v0.1.216: 모든 장수·병사 체력 2배 (1.25→2.5, 고정 회복량도 동일 비율)
const DMG = 0.45;   // 물리 피해 배율. 적도 아군과 같은 능력치 기준 — 강도는 군단 수·레벨·AI로 맞춘다
const DEF_EFF = 1.3;   // 모든 장수·병사의 DF·AD·MD 방어 효율
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 병종/영웅 표 ----------
// cls: warrior 전사 · cavalry 기마 · archer 궁병 · shield 방패병 · mage 법사 · cleric 성직자
// df 물리방어 · ad 화살방어 · md 마법방어 · aa 화살 회피율(%) · hr 체력 회복률(서 있으면 초당 최대체력의 hr/1000) · sp 속도(px/s, 32px = 1칸 → 180 = 5.6칸/초) · range 사거리(px, 없으면 근접=인접 칸) · cd 공격간격(s)
const U = {
  guan: { name: '관우', cls: 'warrior', aa: 15, hr: 10, sp: 180, hp: 520, atk: 66, df: 40, ad: 32, md: 20, cd: 1.0, r: 14, style: 'guan', special: 'spin' },
  dian: { name: '전위', cls: 'warrior', aa: 10, hr: 12, sp: 173, hp: 440, atk: 66, df: 55, ad: 40, md: 20, cd: 1.0, r: 14, style: 'dian', special: 'spin' },
  zhao: { name: '조운', cls: 'cavalry', aa: 14, hr: 10, sp: 270, hp: 520, atk: 84, df: 42, ad: 21, md: 20, cd: 0.8, r: 14, style: 'zhao', special: 'dash' },
  huang: { name: '황충', cls: 'archer', aa: 25, hr: 8, sp: 166, hp: 260, atk: 68, df: 12, ad: 12, md: 16, cd: 0.9, range: 270, r: 13, style: 'huang', special: 'volley' },
  diao: { name: '초선', cls: 'cleric', mp: 999, aa: 20, hr: 12, sp: 180, hp: 400, atk: 66, df: 30, ad: 24, md: 24, cd: 1.0, r: 12, style: 'diao', spells: ['heal'], special: 'bless' },
  kong: { name: '제갈량', cls: 'mage', mp: 999, aa: 18, hr: 8, sp: 166, hp: 300, atk: 30, df: 18, ad: 18, md: 30, cd: 1.4, range: 200, r: 12, style: 'kong', spells: ['bolt', 'phoenix', 'fireball', 'thunder', 'web'] },
  sword: { name: '보병', cls: 'warrior', hp: 120, atk: 15, df: 8, ad: 5, md: 4, aa: 12, hr: 5, sp: 180, cd: 1.0, r: 11, style: 'ally_sword', generic: true },
  spear: { name: '보병(창)', cls: 'warrior', hp: 120, atk: 17, df: 8, ad: 5, md: 4, aa: 12, hr: 5, sp: 180, cd: 1.0, r: 11, style: 'ally_sword', generic: true },
  shield: { name: '방패병', cls: 'shield', hp: 120, atk: 13, df: 14, ad: 14, md: 5, aa: 6, hr: 5, sp: 153, cd: 1.1, r: 12, style: 'ally_shield', shield: true, generic: true },
  archer: { name: '궁병', cls: 'archer', hp: 128, atk: 30, df: 4, ad: 3, md: 4, aa: 16, hr: 5, sp: 173, cd: 0.9, range: 250, r: 11, style: 'ally_archer', generic: true },
  cav: { name: '기마병', cls: 'cavalry', hp: 144, atk: 21, df: 8, ad: 4, md: 4, aa: 4, hr: 5, sp: 270, cd: 1.0, r: 13, style: 'ally_cav', generic: true },
  mage: { name: '법사', cls: 'mage', hp: 70, mp: 999, atk: 8, df: 2, ad: 2, md: 10, aa: 12, hr: 5, sp: 166, cd: 1.5, range: 190, r: 11, style: 'mage', spells: ['bolt', 'fireball', 'ice'], generic: true },
  lubu: { name: '여포', cls: 'cavalry', aa: 14, hr: 12, sp: 252, hp: 760, atk: 84, df: 48, ad: 32, md: 24, cd: 0.8, r: 15, style: 'lubu', special: 'dash', fanatic: true },
  ecap: { name: '적 장수', cls: 'warrior', aa: 12, hr: 10, sp: 173, hp: 400, atk: 64, df: 40, ad: 24, md: 20, cd: 1.0, r: 14, style: 'captain', special: 'spin' },
  esword: { name: '적 보병', cls: 'warrior', hp: 120, atk: 14, df: 8, ad: 5, md: 4, aa: 12, hr: 5, sp: 180, cd: 1.0, r: 11, style: 'soldier', generic: true },
  eshield: { name: '적 방패', cls: 'shield', hp: 120, atk: 16, df: 14, ad: 14, md: 5, aa: 6, hr: 5, sp: 153, cd: 1.1, r: 12, style: 'shield', shield: true, generic: true },
  earcher: { name: '적 궁병', cls: 'archer', hp: 128, atk: 29, df: 4, ad: 3, md: 4, aa: 16, hr: 5, sp: 173, cd: 0.9, range: 250, r: 11, style: 'archer', generic: true },
  ecav: { name: '적 기마', cls: 'cavalry', hp: 144, atk: 20, df: 8, ad: 4, md: 4, aa: 4, hr: 5, sp: 270, cd: 1.0, r: 13, style: 'cav', generic: true },
  hua: { name: '화웅', cls: 'warrior', sp: 173, cd: 1.0, r: 14, aa: 10, hr: 10, style: 'hua', special: 'spin', fanatic: true },
  jang: { name: '장료', cls: 'cavalry', sp: 252, cd: 0.8, r: 15, aa: 14, hr: 10, style: 'jang', special: 'dash' },
  xun: { name: '순욱', cls: 'mage', mp: 999, sp: 166, cd: 1.4, range: 200, r: 12, aa: 18, hr: 8, style: 'xun', spells: ['bolt', 'phoenix', 'fireball', 'thunder'], fanatic: true },
  emage: { name: '적 법사', cls: 'mage', hp: 70, mp: 999, atk: 8, df: 2, ad: 2, md: 10, aa: 12, hr: 5, sp: 166, cd: 1.5, range: 190, r: 11, style: 'emage', spells: ['bolt', 'roll', 'tornado'], generic: true },
  esage: { name: '적 군사', cls: 'mage', mp: 999, aa: 18, hr: 8, sp: 166, hp: 300, atk: 30, df: 18, ad: 18, md: 30, cd: 1.4, range: 200, r: 12, style: 'emage', spells: ['bolt', 'phoenix', 'thunder', 'quake', 'web'], fanatic: true },
};
const CATEGORY = { warrior: 'sword', shield: 'spear', cavalry: 'cavalry', archer: 'archer', mage: 'military', cleric: 'military' };
// 이름 있는 검병 51명 중 장병기 성격의 26명을 창병으로 분배한다. 전위는 사용자 지정대로 검병을 유지한다.
const UNIT_CATEGORY = { yangfeng: 'spear', yangang: 'spear', zhangnan_yuan: 'spear', wenpin: 'spear', guan: 'spear', hua: 'spear', gao: 'spear', zhanghe: 'spear', lijue: 'spear', zhangfei: 'spear', yuantan: 'spear', weiyan: 'spear', yujin: 'spear', yuejin: 'spear', zangba: 'spear', gaolan: 'spear', songxian: 'spear', weixu: 'spear', hanmeng: 'spear', jiangyiqu: 'spear', zhangchao: 'spear', xuelan: 'spear', lifeng_lu: 'spear', lvweihuang: 'spear', mayan: 'spear', zhangyi_yuan: 'spear', guanping: 'spear', zhoucang: 'spear', f_ji: 'spear', dian: 'sword', sword: 'sword', shield: 'sword', xia: 'sword', spear: 'spear', esword: 'sword', eshield: 'spear', f_xian: 'spear', f_bai: 'spear' };
const unitCategory = key => UNIT_CATEGORY[key] || CATEGORY[U[key].cls];
// 장수 등급. 일반 대장(적 장수·적 군사)은 병종별 기준 능력치 [hp, atk, df, ad, md]. 이름 있는 장수는 같은 병종 일반 대장 × SS~D 등급 배율.
// 세력 고유 병종 8종(명세 53 §3): 일반 병사, 팀 무관 한 키. 특수기 없음 — 능력치·속도·사거리만 다르다.
const FU = { generic: true, hr: 5, md: 4 };
Object.assign(U, {
  f_xian: { ...FU, name: '함진병', cls: 'shield', hp: 126, atk: 12, df: 15, ad: 14, md: 5, aa: 6, sp: 153, cd: 1.1, r: 12, style: 'f_xian', shield: true },
  f_bing: { ...FU, name: '병주 기병', cls: 'cavalry', hp: 132, atk: 23, df: 8, ad: 4, aa: 4, sp: 285, cd: 1.0, r: 13, style: 'f_bing' },
  f_nu: { ...FU, name: '선등강노병', cls: 'archer', hp: 128, atk: 33, df: 4, ad: 3, aa: 16, sp: 166, cd: 1.1, range: 265, r: 11, style: 'f_nu' },
  f_ji: { ...FU, name: '대극사', cls: 'warrior', hp: 114, atk: 17, df: 8, ad: 5, aa: 12, sp: 166, cd: 1.0, r: 11, style: 'f_ji' },
  f_qing: { ...FU, name: '청주병', cls: 'warrior', hp: 132, atk: 13, df: 8, ad: 5, aa: 12, sp: 180, cd: 1.0, r: 11, style: 'f_qing' },
  f_hubao: { ...FU, name: '호표기', cls: 'cavalry', hp: 144, atk: 21, df: 9, ad: 4, aa: 4, sp: 245, cd: 1.0, r: 13, style: 'f_hubao' },
  f_bai: { ...FU, name: '백이병', cls: 'warrior', hp: 126, atk: 16, df: 9, ad: 5, aa: 12, sp: 173, cd: 1.0, r: 11, style: 'f_bai' },
  f_dan: { ...FU, name: '단양병', cls: 'warrior', hp: 114, atk: 16, df: 8, ad: 5, aa: 12, sp: 188, cd: 1.0, r: 11, style: 'f_dan' },
});
U.healer = { ...U.mage, name: '회복병', cls: 'cleric', range: 0, spells: ['heal'] };
// 병종 역할(명세 51): 능력치·성장·보조 능력치를 역할 한 곳에서 만든다. 기준 ROLE_REF(검) × 가중치 ROLE_W = 장수 기준값 [hp, atk, df, ad, md].
const ROLE_REF = [400, 64, 40, 24, 20];
const ROLE_W = {
  '검': [1, 1, 1, 1, 1], '창': [1.05, 0.94, 1.15, 1.08, 1], '방패': [1.10, 0.86, 1.70, 2.65, 1.2], '기병': [1, 1.09, 0.80, 0.83, 0.90],
  '궁병': [0.70, 1.34, 0.25, 0.42, 0.80], '군사': [0.75, 0.47, 0.40, 0.58, 1.8], '치유': [1.05, 0.56, 0.75, 1.08, 1.8],
};
const ROLE_CAPTAIN = Object.fromEntries(Object.entries(ROLE_W).map(([r, w]) => [r, ROLE_REF.map((v, i) => Math.round(v * w[i]))]));   // 군단장급 병사(= 가상 대장·적 장수·적 군사)의 역할별 기준값
const CAPTAIN = { warrior: ROLE_CAPTAIN['검'], cavalry: ROLE_CAPTAIN['기병'], archer: ROLE_CAPTAIN['궁병'], mage: ROLE_CAPTAIN['군사'], cleric: ROLE_CAPTAIN['치유'] };   // 호환용 별칭
const HERO_ROLE = { dian: '방패' };   // 방패 역할(개별 지정)
const CLS_ROLE = { shield: '방패', cavalry: '기병', archer: '궁병', mage: '군사', cleric: '치유' };
const roleOf = key => HERO_ROLE[key] || CLS_ROLE[U[key].cls] || (unitCategory(key) === 'spear' ? '창' : '검');
// 레벨업 성장 가중 [AT, DF, AR 단계, DR 단계] (AR+DR=4). 이름 있는 장수만 — 일반 병사는 검 기준 그대로(명세 42 균형 유지)
const ROLE_GROWTH = { '검': [1, 1, 2, 2], '창': [0.9, 1.1, 2, 2], '방패': [0.7, 1.3, 1, 3], '기병': [1.2, 0.8, 3, 1], '궁병': [1.3, 0.7, 3, 1], '군사': [0.6, 0.8, 3, 1], '치유': [0.6, 0.9, 1, 3] };
// 이름 있는 장수(삼국지 정사·연의 인물)의 등급 = 연의에서의 비중. 군단장급 병사(CAPTAIN) 능력치 × SS~D 등급 배율. 기획 명세 17.
const GRADE_MUL = { SS: 4.3, S: 4, A: 3, B: 2, C: 1.5, D: 1.25 };
const GRADE = {
  lubu: 'SS', guan: 'SS', cao: 'SS', kong: 'SS',
  zhao: 'S', yan: 'S', wen: 'S', zhangfei: 'S', machao: 'S', huang: 'S', jang: 'S', guo: 'S', sima: 'S', xun: 'S', pangtong: 'S',
  gao: 'A', chengong: 'A', fazheng: 'A', xia: 'A', xiahouyuan: 'A', dian: 'A', xuchu: 'A', caoren: 'A', xuhuang: 'A', zhanghe: 'A', hua: 'A', yuan: 'A', liubei: 'A', weiyan: 'A', gong: 'A', tianfeng: 'A',
  diao: 'B', mizhu: 'B', lady_mi: 'B', haomeng: 'B', yujin: 'B', lulingqi: 'B', caopi: 'B', yuejin: 'B', caohong: 'B', caozhen: 'B', caoxiu: 'B', yanyan: 'B', zangba: 'B', gaolan: 'B', quyi: 'B', jushou: 'B', shenpei: 'B', jiangwei: 'B', zhangmiao: 'B', zhangchao: 'B', zhangyang: 'B', yuanshang: 'B', gaogan: 'B', xinping: 'B', chenlin: 'B', lvweihuang: 'B', lidian: 'B', chengyu: 'B', xunyou: 'B', manchong: 'B', guanping: 'B', zhoucang: 'B',
  caoxing: 'C', yuantan: 'C', yuanxi: 'C', chenglian: 'C', songxian: 'C', weixu: 'C', houcheng: 'C', chunyuqiong: 'C', hanmeng: 'C', jiangyiqu: 'C', guotu: 'C', fengji: 'C', dong: 'C', xuelan: 'C', lifeng_lu: 'C', wangkai: 'C', yinli: 'C', xusi: 'C', lvkuang: 'C', lvxiang: 'C', mayan: 'C', zhangyi_yuan: 'C', jiaochu: 'C', lvyang: 'C', guoyuan: 'C', liuye: 'C', lvqian: 'C', sunqian: 'C', jianyong: 'C',
  liushan: 'D', mifang: 'D', lijue: 'D',   // gong(공손찬) D→B 상향 (명세 71: 군주 군단장이 D 등급이면 공손찬 선택 시 약함)
  // 100명 세력 편성용 보강 장수. 등급은 기존 B·C급 중심의 설계값이다.
  yangchou: 'C', dongzhao: 'B', yangfeng: 'B', tiankai: 'C', yangang: 'C', gongsunxu: 'C', guanjing: 'B', gongsunfan: 'C', gongsundu: 'B', gongsunkang: 'C', gongsungong: 'C', gongsunyuan: 'C',   // 명세 71 신규 12명(장양·공손찬·공손도 세력, 등급은 설계값)
  xuyou: 'B', xunchen: 'B', xinpi: 'B', chenzhen: 'C', gaorou: 'C', qianzhao: 'B', hanjuzi: 'C', suiyuanjin: 'C', zhaorui: 'C', zhangnan_yuan: 'C', lifu: 'C', yinkui: 'C', shenrong: 'C', jiaxu: 'A', caoang: 'B', caozhi: 'C', simalang: 'C', haozhao: 'B', wenpin: 'B',
};
const ELITE = Object.fromEntries(Object.entries(GRADE).map(([k, g]) => [k, GRADE_MUL[g]]));
const STAT5 = ['hp', 'atk', 'df', 'ad', 'md'];
const CLONES = {
  yan: ['hua', '안량'], wen: ['hua', '문추'], gao: ['hua', '고순'], xia: ['hua', '하후돈'], guo: ['xun', '곽가'],
  gong: ['jang', '공손찬'], yuan: ['hua', '원소'], cao: ['hua', '조조'], dong: ['hua', '동탁'], zhanghe: ['hua', '장합'],
  xuhuang: ['hua', '서황'], xuchu: ['hua', '허저'], sima: ['xun', '사마의'], lijue: ['hua', '이각'],
  chengong: ['xun', '진궁'], lulingqi: ['jang', '여령기'], liubei: ['hua', '유비'], zhangfei: ['hua', '장비'], caopi: ['huang', '조비'], liushan: ['hua', '유선'], yuantan: ['hua', '원담'],
  machao: ['jang', '마초'], pangtong: ['xun', '방통'], jiangwei: ['jang', '강유'], weiyan: ['hua', '위연'],
  fazheng: ['xun', '법정'], xiahouyuan: ['huang', '하후연'], caoren: ['hua', '조인'], mizhu: ['xun', '미축'], lady_mi: ['diao', '미씨'], haomeng: ['hua', '학맹'], yujin: ['hua', '우금'],
  yuejin: ['hua', '악진'], caohong: ['huang', '조홍'], caozhen: ['hua', '조진'], caoxiu: ['jang', '조휴'], yanyan: ['huang', '엄안'], zangba: ['hua', '장패'], gaolan: ['hua', '고람'], quyi: ['huang', '국의'],
  jushou: ['xun', '저수'], tianfeng: ['xun', '전풍'], shenpei: ['huang', '심배'], caoxing: ['huang', '조성'], yuanxi: ['hua', '원희'], chenglian: ['jang', '성렴'], songxian: ['hua', '송헌'],
  weixu: ['hua', '위속'], houcheng: ['hua', '후성'], chunyuqiong: ['hua', '순우경'], hanmeng: ['hua', '한맹'], jiangyiqu: ['hua', '장의거'], guotu: ['xun', '곽도'], fengji: ['xun', '봉기'], mifang: ['hua', '미방'],
  zhangmiao: ['huang', '장막'], zhangchao: ['hua', '장초'], zhangyang: ['jang', '장양'], xuelan: ['hua', '설란'], lifeng_lu: ['hua', '이봉'], wangkai: ['xun', '왕해'], yinli: ['hua', '윤례'], xusi: ['xun', '허사'],
  yuanshang: ['hua', '원상'], gaogan: ['jang', '고간'], xinping: ['xun', '신평'], chenlin: ['xun', '진림'], lvweihuang: ['hua', '여위황'], lvkuang: ['hua', '여광'], lvxiang: ['hua', '여상'], mayan: ['hua', '마연'], zhangyi_yuan: ['hua', '장의'], jiaochu: ['huang', '초촉'], lvyang: ['hua', '여양'], guoyuan: ['huang', '곽원'],
  lidian: ['huang', '이전'], chengyu: ['xun', '정욱'], xunyou: ['xun', '순유'], manchong: ['huang', '만총'], liuye: ['xun', '유엽'], lvqian: ['huang', '여건'], guanping: ['hua', '관평'], zhoucang: ['hua', '주창'], sunqian: ['xun', '손건'], jianyong: ['xun', '간옹'],
  yangchou: ['hua', '양추'], dongzhao: ['xun', '동소'], yangfeng: ['hua', '양봉'], tiankai: ['hua', '전해'], yangang: ['hua', '엄강'], gongsunxu: ['huang', '공손속'], guanjing: ['xun', '관정'], gongsunfan: ['jang', '공손범'],
  gongsundu: ['jang', '공손도'], gongsunkang: ['jang', '공손강'], gongsungong: ['hua', '공손공'], gongsunyuan: ['jang', '공손연'],   // 명세 71: 외형은 기존 모델 공유(전용 외형 없음)
  xuyou: ['xun', '허유'], xunchen: ['xun', '순심'], xinpi: ['huang', '신비'], chenzhen: ['xun', '진진'], gaorou: ['xun', '고유'], qianzhao: ['jang', '견초'], hanjuzi: ['jang', '한거자'], suiyuanjin: ['hua', '수원진'], zhaorui: ['huang', '조예'], zhangnan_yuan: ['hua', '장남'], lifu: ['xun', '이부'], yinkui: ['xun', '음기'], shenrong: ['hua', '심영'], jiaxu: ['xun', '가후'], caoang: ['jang', '조앙'], caozhi: ['xun', '조식'], simalang: ['xun', '사마랑'], haozhao: ['huang', '학소'], wenpin: ['hua', '문빙'],
};   // 이름만 다른 고유 장수를 스테이지 제2군단장으로 사용
for (const [k, [src, name]] of Object.entries(CLONES)) U[k] = { ...U[src], name };   // 복제 장수: 외형·병종은 원본, 능력치는 GRADE 로 따로
for (const k of ['gao', 'lulingqi', 'cao', 'xia', 'xiahouyuan', 'liubei', 'zhangfei', 'machao', 'xuhuang', 'yuan', 'yan', 'wen', 'sima', 'xuchu', 'dong', 'guo', 'gong']) U[k].style = k;
U.liushan.style = 'ally_sword';
for (const k of ['liubei', 'liushan', 'yangfeng', 'yangang', 'gongsunkang']) delete U[k].fanatic;   // 관우 외형은 관우 전용: 기반을 hua 로 바꾸되 예전(guan 기반) 동작인 퇴각 가능을 유지
U.jang.style = 'zhangliao';
for (const k of ['xiahouyuan', 'xuhuang', 'yan', 'wen', 'gong']) Object.assign(U[k], { cls: 'cavalry', sp: 252, cd: 0.8, r: 15, aa: 8, special: 'dash', range: 0 });   // 참조 디자인에서 말에 탑승한 장수는 기병
for (const k of ['xiahouyuan', 'gong']) Object.assign(U[k], { range: 270, movingShot: true });   // 기마궁병은 이동 중에도 원거리 공격
for (const k of ['ecap', 'esage']) STAT5.forEach((f, i) => { U[k][f] = ROLE_CAPTAIN[roleOf(k)][i]; });
// 조조는 SS 등급을 유지하되 다섯 기본 능력치 배율은 A(3)와 S(4) 사이 3.8 (명세 52: A 배율이면 S·A 검병장보다 약했고, 3.9 이상이면 SS 창병장을 완파).
const CAO_MUL = 3.8;
for (const [k, x] of Object.entries(ELITE)) STAT5.forEach((f, i) => { U[k][f] = Math.round(ROLE_CAPTAIN[roleOf(k)][i] * (k === 'cao' ? CAO_MUL : x)); });
const ROLE_AUX = {   // 보조 능력치는 등급과 무관한 역할 고정값(명세 17·51). 장수 개별 값이 없을 때만 쓴다
  '검': { aa: 12, hr: 10, sp: 173, cd: 1, r: 14, mp: 0, range: 0 }, '기병': { aa: 8, hr: 10, sp: 252, cd: 0.8, r: 15, mp: 0, range: 0 },
  '궁병': { aa: 20, hr: 8, sp: 166, cd: 0.9, r: 13, mp: 0, range: 270 }, '군사': { aa: 18, hr: 8, sp: 166, cd: 1.4, r: 12, mp: 999, range: 200 },
  '치유': { aa: 20, hr: 12, sp: 180, cd: 1, r: 12, mp: 999, range: 0 }, '방패': { aa: 8, hr: 10, sp: 153, cd: 1.1, r: 14, mp: 0, range: 0 },
};
ROLE_AUX['창'] = ROLE_AUX['검'];
const HERO_STATS = [...STAT5, 'aa', 'hr', 'sp', 'cd', 'r', 'mp', 'range'];
for (const [k, u] of Object.entries(U)) if (!u.generic) {
  STAT5.forEach((f, i) => { if (!Number.isFinite(u[f])) u[f] = ROLE_CAPTAIN[roleOf(k)][i]; });
  for (const [f, value] of Object.entries(ROLE_AUX[roleOf(k)])) if (!Number.isFinite(u[f])) u[f] = value;
  u.atk *= HERO_X; u.df *= HERO_X;   // 레벨 성장·마일스톤은 이 값의 비율이라 모든 레벨에서 2배가 된다
  if (HERO_STATS.some(f => !Number.isFinite(u[f]))) throw new Error(u.name + ': 누락된 능력치가 있습니다.');
}
// 일반 병사만 현재 전투 능력치의 2.5배. 이동·사거리·공격 간격·MP와 장수 등급은 유지한다.
for (const u of Object.values(U)) if (u.generic) for (const f of [...STAT5, 'aa', 'hr']) u[f] *= 2.5;
// named: 이름 있는 장수(관우·여포·화웅 …)는 필드에 항상 이름을 표기 (적 장수·적 군사 같은 직함·병사는 제외)
const CLS_NAME = { warrior: '전사', cavalry: '기마', archer: '궁병', shield: '방패', mage: '법사', cleric: '성직' };
const CATEGORY_NAME = { cavalry: '기병', sword: '검병', spear: '창병', archer: '궁병', military: '군사' };
const TARGET_PRIORITY = {
  spear: { spear: 4, cavalry: 3, archer: 2, military: 2, sword: 1 },
  sword: { sword: 4, spear: 3, archer: 2, military: 2, cavalry: 1 },
  archer: { archer: 2, spear: 2, sword: 2, cavalry: 1, military: 1 },
  cavalry: { cavalry: 3, sword: 3, archer: 2, military: 2, spear: 1 }
};
const SUBCLASS = { sword: '보병(검)', shield: '방패병(검)', mage: '공격', emage: '공격', healer: '회복', spear: '보병(창)', esword: '보병(검)', eshield: '방패병(창)', archer: '궁병', earcher: '궁병', cav: '기병', ecav: '기병', f_xian: '함진병', f_bing: '병주기병', f_nu: '선등강노', f_ji: '대극사', f_qing: '청주병', f_hubao: '호표기', f_bai: '백이병', f_dan: '단양병' };   // 병사의 세부 병과 이름 (장수의 칭호는 명세 116 에서 없앴다)
// 표에 적힌 공격 병과별 최종 피해 배율.
const CLASS_DAMAGE = { cavalry: { cavalry: 1, sword: 1.2, archer: 1, military: 1, spear: 0.8 }, sword: { sword: 1, spear: 1.2, archer: 1, military: 1, cavalry: 0.8 }, spear: { spear: 1, sword: 0.8, archer: 1, military: 1, cavalry: 1.2 }, archer: { archer: 1, sword: 1, spear: 1, cavalry: 1, military: 1 }, military: { military: 1, sword: 1, spear: 1, cavalry: 1, archer: 1 } };   // 상성: 기병>검병>창병>기병 (우위 ×1.2·열세 ×0.8), 궁병·군사는 우위·열세 없음 (사용자 지정, v0.1.363)
// CLASS_DAMAGE 가 최종 피해 배율이다. 별도 우세 보너스를 겹치지 않는다.
const MATCHUP_BONUS = 1;
const DASH_PUSH_BONUS = 0.15, DASH_PUSH_CAP = 6;   // 한 번의 돌진 안에서 적을 밀칠 때마다 다음 피해가 +15% 씩 누적된다(최대 6회 = ×1.9)
const dashPushMul = n => 1 + DASH_PUSH_BONUS * Math.min(n, DASH_PUSH_CAP);
const DASH_BASE = 1, DASH_EXTRA = 0.5;   // 돌진 충격 피해 = 기본 1배 + 추가분(1 + 밀친 칸×0.5) × 0.5 — 추가 피해 효율 50% 감소 (이전: 2 + 밀친 칸×0.5)
const classMultiplier = (attacker, defender) => CLASS_DAMAGE[attacker]?.[defender] ?? 1;
// ITEM: 이름 있는 장수만 장착. owner가 있는 고유 장비는 해당 장수 전용이다.
const ITEMS = {
  ironsword: { name: '철검', atk: 12 }, armor: { name: '철갑', df: 12 }, bowguard: { name: '궁갑', ad: 12 }, charm: { name: '술법 부적', md: 12 }, seal_ar: { name: '공격율 인장', ar: 10 }, seal_dr: { name: '방어율 인장', dr: 10 },
  green_dragon: { name: '청룡언월도', atk: 18, ar: 5, owner: 'guan', unique: true }, twin_halberd: { name: '쌍철극', atk: 12, df: 8, owner: 'dian', unique: true }, sky_halberd: { name: '방천화극', atk: 18, ar: 5, owner: 'lubu', unique: true },
  // 명세 97 §10: 피로·군단장 장비 (원작 엑스칼리버·나팔·롱의 창·금갑옷·카라르호름류, 수치는 설계값). fx: 피로 배율 / lead: 군단장일 때 군단원 능력치 %
  warsword: { name: '보검', atk: 8, fx: { ftGain: 0.5 }, desc: '피로 쌓임 ½' }, wardrum: { name: '전고', fx: { armyFt: 0.7 }, desc: '군단원 피로 쌓임 −30%' },
  banner: { name: '수기', lead: { atk: 5 }, desc: '군단장일 때 군단원 공격 +5%' }, goldmail: { name: '금갑', df: 6, lead: { df: 5 }, desc: '군단장일 때 군단원 방어 +5%' }, tally: { name: '병부', lead: { ar: 4, dr: 4 }, desc: '군단장일 때 군단원 공격율·방어율 +4%' },
};
const ITEM_STATS = ['atk', 'df', 'ad', 'md', 'ar', 'dr'];
const itemOf = key => ITEMS[key] || {};
const itemBase = (u, k) => u[k] - (itemOf(u.item)[k] || 0);   // 아이템 보정을 뺀 값 (성장치 저장용)
const itemText = key => { const it = ITEMS[key]; return it ? [...Object.entries(it).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => `${k.toUpperCase()}+${v}`), it.desc || ''].filter(Boolean).join(' ') : ''; };   // 장비 화면 설명 줄
// 명세 97 §6 리더쉽(숨은 값): 군단장 리더쉽 × 0.3% 를 군단원 AT·DF·AR·DR 에 곱한다 (원작 레지프 15 → +5 를 기준점으로, 설계값)
const LEAD_KEYS = { atk: 1, df: 1, ar: 1, dr: 1 }, LEAD_PCT = 0.3, LEAD_BY_GRADE = { SS: 12, S: 10, A: 8, B: 6, C: 4, D: 2 };
const LEADERSHIP = { cao: 15, liubei: 15, kong: 14, guan: 13, yuan: 13, sima: 13, zhangfei: 9, lubu: 7 };
const leadOf = key => LEADERSHIP[key] ?? LEAD_BY_GRADE[GRADE[key]] ?? 4;
const leadPct = (L, key) => leadOf(L.key) * LEAD_PCT + ((itemOf(L.item).lead || {})[key] || 0);
// 명세 97 §5 장수 성향(숨은 값): 돌진형은 빈사 없이 보이는 적에게 뛰어든다, 신중형은 빈사가 빠르다. 표에 없으면 보통
const TEMPER = Object.fromEntries([...['lubu', 'zhangfei', 'xuchu', 'dian', 'machao', 'weiyan', 'wen', 'yan', 'hua', 'xia', 'dong', 'lijue', 'gong', 'lulingqi'].map(k => [k, 'rush']), ...['liushan', 'mifang', 'yuan', 'yuanxi', 'yuanshang', 'songxian', 'weixu', 'houcheng'].map(k => [k, 'timid'])]);
const DYING = { normal: [0.25, 0.5], timid: [0.4, 0.7] }, DYING_REGEN = 3, DYING_FLEE = 4;   // 명세 97 §3 빈사: [진입 HP, 회복 HP] · 빈사 중 HR 회복 배율 · 이 칸 수 안의 적에게서 물러난다
// 명세 97 §8 병종 전환: 기병 하마(회피 +8, 이동 ×0.75, 상성 검병) · 궁병 근접(사거리 0, 공격 ×0.5)
const DISMOUNT = { aa: 8, sp: 0.75 }, MELEE_MODE_ATK = 0.5;
const REDEPLOY_COOL = 15, SHIELD_SIDE = 0.12;
const BATTLE_LIMIT = 720;   // 명세 98 A2 → 110: 교착 전투는 12분에 공격 측이 물러난다 (설계값, 원작 근거 없음. 체력 3배 뒤에도 시간 초과가 예전만큼, 252판에 4판쯤 나오는 값)
// 명세 97 §1 철수 후 재출진 대기(초) · §7 방패 측후방 화살 방어 확률
const unitSubclass = key => SUBCLASS[key] || CLS_NAME[U[key].cls];
const matchup = (attacker, defender) => classMultiplier(attacker, defender) < 1 ? 1 : classMultiplier(attacker, defender) > 1 ? -1 : 0;
const FORMATION_NAME = { block: '기본', line: '횡대', wedge: '쐐기', guard: '호위' };
const ENEMY_FIELD_MAX = 36, ARMY_MAX = 12;   // ARMY_MAX: 군단 정원 (명세 136. 18명 → v0.1.500 에서 6명 → v0.1.504 에서 12명)
// 마법표 (퍼스트퀸4). dmg = [기본, 대상 MD 1당 감소, 최소] — 시전자 능력치와 무관, 대상의 마법방어(MD)만 본다.
//  확인된 것(나무위키): 장풍·불새·얼음칼날·회오리바람 140/4/20, 불꽃탄·불공 35/1/5, 장풍=추적, 불새·얼음칼날·회오리=관통, 번개=아주 넓고 아군도 맞음,
//  지진=약한 피해·아군 안 맞음, 번개·지진·거미줄·마법의 벽·소환은 쓰면 모든 마법이 한동안 잠김(lock), 한 캐릭터 마법 최대 5개.
//  설계값(자료 없음): 범위·속도·MP·쿨·번개/지진 피해·거미줄 효과·lock 7초.
const BOLT = [140, 4, 20], BALL = [35, 1, 5];
const SPELL = {
  bolt: { name: '장풍', kind: 'homing', mp: 8, range: 260, cd: 1.2, dmg: BOLT, col: '#9fe8ff' },
  phoenix: { name: '불새', kind: 'pierce', mp: 14, range: 260, cd: 1.8, dmg: BOLT, col: '#ff8a3a' },
  ice: { name: '얼음칼날', short: '얼음', kind: 'pierce', mp: 12, range: 260, cd: 1.6, dmg: BOLT, col: '#bfe8ff' },
  tornado: { name: '회오리바람', short: '회오리', kind: 'pierce', mp: 12, range: 260, cd: 1.6, dmg: BOLT, col: '#d8ffd0' },
  fireball: { name: '불꽃탄', kind: 'ball', mp: 10, range: 260, cd: 1.5, dmg: BALL, r: 56, col: '#ff7a3a' },
  roll: { name: '불공', kind: 'roll', mp: 8, range: 220, cd: 1.2, dmg: BALL, r: 34, col: '#ff9a4a' },
  thunder: { name: '번개', kind: 'wide', mp: 30, range: 300, cd: 3.0, lock: 7, r: 110, dmg: [120, 3, 20], friendly: true, col: '#fff2a0' },
  quake: { name: '지진', kind: 'quake', mp: 25, range: 0, cd: 3.0, lock: 7, r: 140, dmg: [25, 1, 5], col: '#c9a56a' },
  web: { name: '거미줄', kind: 'web', mp: 20, range: 240, cd: 3.0, lock: 7, r: 70, root: 3, col: '#e8e8e8' },
  heal: { name: '치유', kind: 'heal', mp: 6, range: 130, cd: 1.2 },
};
const RANGE_MUL = 0.8;   // 궁병·군사 사거리 하향 (사용자 지정, v0.1.364): 궁병·법사 계열 기본 사거리와 공격 주문 사거리에 곱한다. 치유·지진·기마궁병은 그대로
for (const u of Object.values(U)) if (u.range > 0 && (u.cls === 'archer' || u.cls === 'mage')) u.range = Math.round(u.range * RANGE_MUL);
for (const [k, sp] of Object.entries(SPELL)) if (k !== 'heal' && sp.range > 0) sp.range = Math.round(sp.range * RANGE_MUL);
const AI_LOCK_GAP = 20;   // AI 가 전체 쿨 마법을 다시 쓰기까지의 간격(초, 설계값)
const MAGIC = 1;
const SOLDIER_SPELL = 0.35, SPELL_GRADE = 1;   // 일반 병사 법사 주문 위력 / 장수 군사 주문 위력 = 1 + SPELL_GRADE × (등급 배율 − 1) (명세 42, 설계값)
const spellPower = u => !u ? 1 : u.generic ? SOLDIER_SPELL : 1 + SPELL_GRADE * ((GRADE_MUL[GRADE[u.key]] || 1) - 1);   // 장풍은 물리 피해 조정 후 일반 궁병 실효 DPS의 약 3~5배 범위, 광역 주문은 다중 타격으로 효율을 얻는다
const magicDmg = (sp, t, from) => Math.max(sp.dmg[2], sp.dmg[0] - sp.dmg[1] * combatStat(cur, t, 'md') * DEF_EFF * combatStat(cur, t, 'dr') / 100 * ftDef(t)) * MAGIC * (from ? spellPower(from) * combatStat(cur, from, 'ar') / 100 * (1 + skillPct(from, 'dmg') / 100) : 1);   // AR·DR 은 마법에도 적용
const SPECIAL = { spin: { name: '회전참', cd: 12 }, thrust: { name: '관통창', cd: 10 }, pike: { name: '찌르기', cd: 14 }, sweep: { name: '베기', cd: 24 }, heavy: { name: '강궁', cd: 18 }, dash: { name: '돌진', cd: 10, range: TILE * 6 }, volley: { name: '다발사격', cd: 12 }, bless: { name: '축복', cd: 25 }, ploy: { name: '계책', cd: 24, range: 208 } };
// 병종별 특수기 (명세 79, 설계값 — 원작 자료 없음). thrust/pike: 칸별 배율 [1칸, 2칸, …] / sweep: 전방 180° 5칸 배율 / volley: 다발 화살 / heavy: 최종 피해 배수
const THRUST_MUL = { thrust: [2.2, 1.8, 1.4, 1.1], pike: [1.6, 1.2] }, SWEEP_MUL = 1.4, HEAVY_MUL = 2, VOLLEY = { n: 5, step: 0.13, mul: 1.3 };
for (const [k, T] of Object.entries(U)) {   // 배정: 창 장수 thrust · 검 장수 spin 유지 · 병사 pike/sweep/heavy · 기병·방패·법사·성직은 변경 없음
  if (T.cls === 'warrior') { const spear = unitCategory(k) === 'spear'; if (T.generic) T.special = spear ? 'pike' : 'sweep'; else if (spear && T.special === 'spin') T.special = 'thrust'; }
  else if (T.cls === 'archer' && T.generic) T.special = 'heavy';
}
const TRAIT_TIME = 5, AURA_RANGE = 195;
const ALL_STATS = ['atk', 'df', 'ad', 'md', 'aa', 'hr', 'sp', 'ar', 'dr'], STAT_NAME = { atk: '공격', df: '방어', ad: '궁방', md: '술방', aa: '회피', hr: '회복', sp: '기동', ar: '공효', dr: '방효' };
const modsText = m => Object.entries(m).map(([s, v]) => STAT_NAME[s] + ' +' + v + '%').join(' ');
// ---------- 병종 성장 (명세 108): 이름 있는 장수만 Lv5 에 1차, Lv15 에 2차를 둘 중 하나씩 고른다. 수치는 모두 이 프로젝트의 설계값 ----------
// 병종마다 [1차, 2차, 3차] 한 줄이고 고르지 않는다. Lv5·10·15 에 저절로 오르며 앞 단계의 효과는 그대로 남는다 (명세 127). 수치는 모두 %. aura 반경 안 아군(cats 가 있으면 그 병종만) · passive 상시 · hp 기준 이하 진입 시 5초 · dash 돌진 뒤(any: 붙어 있어도 돌진해 경로의 적을 민다) · onSpecial 특수기 뒤 · skill 술법 피해·치유·쿨타임 ·
//   power 특수기 위력 · vs/ward 그 병종에게 주는/받는 피해 · finish 약해진 적에게 주는 피해 · far 관통창이 한 칸 멀어질 때마다 위력 · fall 화살 거리 감쇠 완화 · pierce 적 궁방 무시 · corpsFt 군단 피로 쌓임 감소
// 병종의 성격은 바꾸지 않는다: 사거리·이동 속도·공격 간격·특수기 종류와 범위·주문 목록·상성 관계는 이 표에 넣지 않는다 (명세 82 §4 불변 목록).
const GROW_LV = [5, 10, 15], GROW_WEAK = 0.4, GUARD_COL = '#9fdcff';
const GROW = {
  cavalry: [
    { name: '철기병', power: 15, passive: { df: 6 } },
    { name: '파진기병', dash: { self: { atk: 18 } } },
    { name: '중갑기병', dash: { self: { df: 60, ad: 60 }, glyph: 'guard', col: GUARD_COL } },
  ],
  sword: [
    { name: '도부수', power: 10 },
    { name: '파창수', vs: { spear: 30 }, ward: { spear: 20 }, passive: { atk: 3 } },
    { name: '검호', onSpecial: { spin: { self: { atk: 22 } } } },
  ],
  spear: [
    { name: '방진병', passive: { df: 12 }, vs: { cavalry: 15 } },
    { name: '거마병', vs: { cavalry: 25 }, ward: { cavalry: 20 }, passive: { df: 10 } },
    { name: '창벽병', aura: { stats: ['df'], pct: 10, cats: ['sword', 'spear'] }, col: GUARD_COL, glyph: 'guard' },
  ],
  archer: [
    { name: '장궁병', fall: 20 },
    { name: '명궁수', fall: 30 },
    { name: '파갑궁수', pierce: 100 },
  ],
  military: [
    { name: '책사', skill: { dmg: 12, heal: 12 } },
    { name: '신산사', skill: { cd: 18 } },
    { name: '귀모사', skill: { dmg: 15, heal: 15 } },
  ],
};
// ---------- A급 이상 장수 32명의 3단계 (명세 122·127): 공통 표 대신 자기 이름과 효과로 자란다. 이름과 수치는 설계값 ----------
const GUARD = { glyph: 'guard', col: GUARD_COL }, FOOT = ['sword', 'spear'];
const HERO_GROW = {
  // 기병
  lubu: [   // 여포
    { name: '적토철기', dash: { self: { atk: 40 } } }, { name: '비장기', dash: { self: { atk: 20 }, foeFt: 12 } },
    { name: '무쌍중기', dash: { self: { df: 70, ad: 70 }, ...GUARD } }],
  zhao: [   // 조운
    { name: '백룡기', dash: { any: true }, skill: { cd: 20 } }, { name: '장판돌기', dash: { self: { atk: 30 }, foeFt: 8 } },
    { name: '칠진칠출', hp: { below: 0.4, mods: { atk: 30, df: 60 }, ...GUARD } }],
  jang: [   // 장료
    { name: '정로효기', dash: { any: true }, skill: { cd: 18 } }, { name: '위풍기', dash: { foeFt: 25 } },
    { name: '팔백결사', finish: 16, passive: { atk: 3 } }],
  gong: [   // 공손찬
    { name: '백마철기', power: 15, dash: { self: { sp: 15 } } }, { name: '백마의종', dash: { self: { atk: 21 } } },
    { name: '역경중기', dash: { self: { ad: 85, df: 45 }, ...GUARD } }],
  machao: [   // 마초
    { name: '서량철기', dash: { self: { sp: 20, atk: 22 } } }, { name: '금마기', dash: { self: { atk: 24 } } },
    { name: '서량중기', dash: { self: { df: 80, ad: 40 }, ...GUARD } }],
  yan: [   // 안량
    { name: '하북철기', power: 15, passive: { atk: 11 } }, { name: '하북선봉', dash: { self: { atk: 22 } } },
    { name: '하북중기', dash: { self: { df: 60, ad: 60, atk: 5 }, ...GUARD } }],
  wen: [   // 문추
    { name: '쌍창철기', power: 15, passive: { df: 16 } }, { name: '연진돌기', passive: { df: 4 }, dash: { self: { atk: 19 } } },
    { name: '연진중기', passive: { df: 12, ad: 12, md: 12 } }],
  xuhuang: [   // 서황
    { name: '대부철기', power: 15, passive: { df: 14, ad: 8 } }, { name: '장구직입', dash: { self: { atk: 20 } } },
    { name: '주아중기', aura: { stats: ['df'], pct: 8 }, ...GUARD }],
  xiahouyuan: [   // 하후연
    { name: '신속기', skill: { cd: 28 }, passive: { aa: 6 } }, { name: '천리유기', skill: { cd: 5 }, dash: { foeFt: 15 } },
    { name: '정서추기', skill: { cd: 5 }, finish: 12 }],
  // 검병
  cao: [   // 조조
    { name: '위무검사', power: 10, aura: { stats: ALL_STATS, pct: 10 }, col: '#c78bff', glyph: 'all' }, { name: '패왕검호', onSpecial: { spin: { self: { atk: 25 } } } },
    { name: '청주정병', vs: { spear: 32 }, ward: { spear: 20 }, passive: { atk: 4 } }],
  yuan: [   // 원소
    { name: '기주근위', passive: { df: 20, md: 20 }, aura: { stats: ['hr'], pct: 10 }, col: '#7dff9a', glyph: 'heal' }, { name: '맹주친위', aura: { stats: ['df', 'hr'], pct: 8 }, ...GUARD },
    { name: '하북사사', hp: { below: 0.4, mods: { atk: 28, df: 75 }, ...GUARD } }],
  liubei: [   // 유비
    { name: '백이검사', passive: { df: 20, md: 20 }, aura: { stats: ['dr', 'hr'], pct: 10 }, col: '#7dff9a', glyph: 'heal' }, { name: '백이친위', aura: { stats: ['df', 'dr'], pct: 5 }, ...GUARD },
    { name: '도원결사', hp: { below: 0.45, mods: { atk: 28, df: 65 }, ...GUARD } }],
  dian: [   // 전위
    { name: '장막근위', passive: { df: 20, md: 20 }, hp: { below: 0.3, mods: { ad: 60 }, ...GUARD } }, { name: '완성수문', aura: { stats: ['df', 'ad'], pct: 6 }, ...GUARD },
    { name: '악래결사', hp: { below: 0.4, mods: { atk: 32, df: 80 }, ...GUARD } }],
  xia: [   // 하후돈
    { name: '독안도부', power: 10, hp: { below: 0.5, mods: { atk: 32 }, glyph: 'atk', col: '#ffd34d' } }, { name: '발시검호', onSpecial: { spin: { self: { atk: 24, ar: 8 } } } },
    { name: '초현도수', vs: { spear: 34 }, ward: { spear: 18 }, passive: { atk: 4 } }],
  xuchu: [   // 허저
    { name: '호위군', passive: { df: 31, ad: 11, md: 20 } }, { name: '호치친위', aura: { stats: ['df'], pct: 8 }, ...GUARD, passive: { df: 4 } },
    { name: '호치결사', hp: { below: 0.4, mods: { atk: 30, df: 85 }, ...GUARD } }],
  caoren: [   // 조인
    { name: '번성수군', passive: { df: 20, md: 20 }, aura: { stats: ['ad', 'md'], pct: 10 }, ...GUARD }, { name: '번성철벽', aura: { stats: ['df'], pct: 10 }, ...GUARD },
    { name: '번성결사', hp: { below: 0.45, mods: { atk: 25, df: 75 }, ...GUARD } }],
  // 창병
  guan: [   // 관우
    { name: '언월창병', power: 10, aura: { stats: ['atk', 'ad', 'md'], pct: 20 }, col: '#ffb347', glyph: 'atk' }, { name: '청룡극병', far: 17 },
    { name: '참장창병', power: 4, skill: { cd: 17 } }],
  gao: [   // 고순
    { name: '함진방진', vs: { cavalry: 20 }, aura: { stats: ['df'], pct: 11, cats: FOOT }, ...GUARD }, { name: '함진거마', vs: { cavalry: 26 }, ward: { cavalry: 22 }, passive: { df: 14 } },
    { name: '함진영', aura: { stats: ['df', 'dr'], pct: 9, cats: FOOT }, ...GUARD }],
  weiyan: [   // 위연
    { name: '의양창병', power: 10, hp: { below: 0.5, mods: { atk: 20, sp: 10 }, glyph: 'atk', col: '#ffd34d' } }, { name: '자오극병', far: 15, passive: { atk: 2 } },
    { name: '자오기습', skill: { cd: 20 } }],
  hua: [   // 화웅
    { name: '사수창병', power: 10, onSpecial: { thrust: { self: { atk: 20 } } } }, { name: '사수극병', far: 16, passive: { atk: 2 } },
    { name: '관서선봉', power: 5, skill: { cd: 17 } }],
  zhangfei: [   // 장비
    { name: '사모창병', power: 14, onSpecial: { thrust: { foeFt: 11 } } }, { name: '장팔극병', far: 18 },
    { name: '연인선봉', power: 6, skill: { cd: 17 } }],
  zhanghe: [   // 장합
    { name: '교변방진', vs: { cavalry: 15 }, passive: { sp: 10, df: 14 } }, { name: '가정거마', vs: { cavalry: 27 }, ward: { cavalry: 20 }, passive: { aa: 4 } },
    { name: '가정창벽', aura: { stats: ['df', 'aa'], pct: 10, cats: FOOT }, ...GUARD }],
  // 궁병
  huang: [   // 황충
    { name: '남양장궁', fall: 22, onSpecial: { volley: { self: { atk: 30 } } } }, { name: '백보천양', fall: 30, passive: { atk: 3 } },
    { name: '정군파갑', pierce: 100, passive: { atk: 2 } }],
  // 군사
  kong: [   // 제갈량
    { name: '와룡책사', skill: { dmg: 40, cd: 20 } }, { name: '동풍사', skill: { dmg: 24, heal: 24 } },
    { name: '칠성사', skill: { dmg: 11, cd: 24 } }],
  xun: [   // 순욱
    { name: '상서령관', corpsFt: 26, skill: { cd: 17 } }, { name: '왕좌호군', skill: { cd: 5 }, aura: { stats: ['dr'], pct: 10 }, ...GUARD },
    { name: '허도위무', corpsFt: 25, skill: { cd: 5 } }],
  guo: [   // 곽가
    { name: '귀재책사', skill: { dmg: 22, heal: 14 } }, { name: '십승사', skill: { dmg: 18, heal: 16 } },
    { name: '유책사', skill: { dmg: 4, cd: 18 } }],
  sima: [   // 사마의
    { name: '낭고책사', skill: { dmg: 13, heal: 13 }, passive: { md: 15, dr: 10 } }, { name: '총화사', skill: { dmg: 16, heal: 14 } },
    { name: '은인사', skill: { cd: 18 }, passive: { md: 5, dr: 3 } }],
  chengong: [   // 진궁
    { name: '동군책사', skill: { dmg: 22, heal: 12, cd: 10 } }, { name: '기모사', skill: { dmg: 17, heal: 15, cd: 3 } },
    { name: '연주신산', skill: { dmg: 3, cd: 21 } }],
  pangtong: [   // 방통
    { name: '봉추책사', skill: { dmg: 32, heal: 14 } }, { name: '연환사', skill: { dmg: 21, heal: 15 } },
    { name: '봉추신산', skill: { dmg: 6, cd: 18 } }],
  fazheng: [   // 법정
    { name: '촉군책사', skill: { dmg: 13, heal: 13 }, aura: { stats: ['ar'], pct: 6 }, col: '#ffd34d', glyph: 'atk' }, { name: '기책사', skill: { dmg: 17, heal: 13 } },
    { name: '정군신산', skill: { cd: 19 } }],
  tianfeng: [   // 전풍
    { name: '기주군관', corpsFt: 40, passive: { ad: 15, md: 15 } }, { name: '기주호군', corpsFt: 5, aura: { stats: ['dr'], pct: 10 }, ...GUARD },
    { name: '지구전관', corpsFt: 30 }],
  jiaxu: [   // 가후
    { name: '독계책사', finish: 16, skill: { dmg: 13, heal: 13 } }, { name: '난무사', finish: 5, skill: { dmg: 15, heal: 15 } },
    { name: '이간신산', finish: 5, skill: { cd: 18 } }],
};
// ---------- A급 이상 장수 32명의 고유 기술 (명세 144, 이름과 수치는 설계값) ----------
// 바탕 동작은 병종 그대로다: 기병 돌진 · 검병 회전참 · 창병 관통창 · 궁병 다발사격. 특수기가 없던 군사는 계책(ploy)을 얻는다. 배정된 키만 SPECIAL 의 이름·쿨타임·위력을 덮어쓴다.
//   mul 위력 배율 · len 돌진 칸 · chain 이 초 뒤 한 번 더 돌진 · r·hits 회전참 반경·횟수 · lens·wide·star 관통창 칸별 배율·3줄·8방향 · end 마지막에 이어지는 공격(r 반경, line 정면, sweep 앞 5칸, mul 0 이면 효과만)
//   storm 이 초 동안 막아선 적을 뚫고 지나가며 치고, gap 초마다 다시 돌진한다 (쿨타임은 끝난 뒤부터)
//   arrows 화살 n발 · sure 반드시 맞는 조준 사격 · weak 약해진 적 · duel 장수 상대 · rage 잃은 체력만큼 · back 늘 후면 공격 · drain 준 피해만큼 회복(%) · again 쓰러뜨리면 남는 쿨타임
//   foe 맞은 적(장수에게는 stun·root 절반) · self 자신 · ally 반경 안 아군 · 계책: r 반경, dmg 술법 피해, ticks 횟수, leech 피해 일부로 가장 다친 아군 회복, turn 서로 치게 한다
const ARTS = {
  lubu: { name: '천하무쌍', cd: 12, mul: 0.6, storm: 10, gap: 3, end: { r: 95, mul: 1.3 }, col: '#ff6a4a' },
  zhao: { name: '칠진칠출', cd: 13, mul: 0.8, chain: 0.8, self: { df: 30, ad: 30 }, col: '#bfe8ff' },
  yan: { name: '하북일섬', cd: 11, duel: 1.5, col: '#ffd34d' },
  wen: { name: '쌍창연격', cd: 11, end: { line: [1.2, 1, 0.8] }, col: '#c9d8ff' },
  machao: { name: '서량질주', cd: 11, len: 9, mul: 1.25, ally: { mods: { sp: 15, atk: 20 } }, col: '#ffe9a0' },
  jang: { name: '소요진격', cd: 12, end: { r: 110, mul: 0 }, foe: { stun: 1 }, col: '#9fb8ff' },
  xiahouyuan: { name: '천리급습', cd: 7, mul: 0.8, back: true, col: '#ffb347' },
  xuhuang: { name: '대부파진', cd: 12, end: { sweep: 1.2 }, foe: { mods: { df: -25 } }, col: '#e0b070' },
  gong: { name: '백마난사', cd: 12, arrows: { n: 5, mul: 0.8, step: 0.13 }, col: '#ffffff' },
  cao: { name: '위무호령', cd: 14, ally: { mods: { atk: 15, df: 15 } }, col: '#c78bff' },
  xia: { name: '발시탄정', cd: 12, rage: 0.4, drain: 8, col: '#ff654d' },
  dian: { name: '쌍극난무', cd: 13, hits: 3, mul: 0.5, col: '#ff9a4a' },
  xuchu: { name: '호치격진', cd: 12, mul: 1.2, foe: { push: 2, stun: 0.6 }, col: '#ffcf70' },
  caoren: { name: '팔문금쇄', cd: 13, r: 115, foe: { root: 2.5 }, col: '#9fdcff' },
  yuan: { name: '하북궁진', cd: 13, arrows: { n: 8, mul: 0.9, step: Math.PI / 4 }, col: '#ffe08a' },
  liubei: { name: '인덕쌍검', cd: 15, ally: { heal: 10, ft: 10 }, col: '#7dff9a' },
  guan: { name: '청룡언월', cd: 10, lens: [2.8, 2.4, 2, 1.7, 1.4], weak: 1.5, col: '#6fe0a0' },
  zhangfei: { name: '장판일갈', cd: 12, lens: [2.5, 2.1, 1.6, 1.3], end: { r: 130, mul: 0 }, foe: { stun: 1.2 }, col: '#ffb347' },
  gao: { name: '함진돌파', cd: 11, wide: true, lens: [2.1, 1.7, 1.3], col: '#cfd3e6' },
  zhanghe: { name: '팔방교창', cd: 11, star: true, lens: [1.5, 1.1], col: '#9fe8ff' },
  hua: { name: '사수참격', cd: 10, lens: [3.4, 2.2], col: '#ff8a5a' },
  weiyan: { name: '자오기습', cd: 10, lens: [2.6, 2.2, 1.7, 1.3], again: 2, self: { sp: 20 }, col: '#d8b0ff' },
  huang: { name: '백보천양', cd: 13, arrows: { n: 5, mul: 1.1 }, sure: true, col: '#ffe08a' },
  kong: { name: '동남화공', cd: 24, r: 110, dmg: [70, 2, 10], ticks: 3, col: '#ff7a3a' },
  guo: { name: '십승십패', cd: 24, r: 120, dmg: [60, 2, 10], foe: { mods: { df: -25, ad: -25, md: -25 } }, col: '#9fb8ff' },
  sima: { name: '응시낭고', cd: 24, r: 90, dmg: [110, 3, 15], leech: 50, col: '#b070ff' },
  xun: { name: '왕좌지재', cd: 26, ally: { heal: 15, ft: 15, mods: { dr: 15 } }, col: '#7dff9a' },
  pangtong: { name: '연환화계', cd: 26, r: 110, dmg: [60, 2, 8], ticks: 2, foe: { root: 3 }, col: '#ff9a4a' },
  chengong: { name: '복병지계', cd: 24, r: 100, dmg: [60, 2, 8], ticks: 3, foe: { ft: 10 }, col: '#d8ffd0' },
  fazheng: { name: '반객위주', cd: 24, ally: { mods: { atk: 20, sp: 15 } }, col: '#ffd34d' },
  tianfeng: { name: '견벽청야', cd: 24, r: 130, dmg: [40, 1, 5], foe: { ft: 25 }, ally: { mods: { df: 20 } }, col: '#c9a56a' },
  jiaxu: { name: '자중지란', cd: 24, r: 100, dmg: [40, 1, 5], turn: 1.5, foe: { ft: 15 }, col: '#c78bff' },
};
for (const [k, A] of Object.entries(ARTS)) { A.id = 'art:' + k; if (U[k].cls === 'mage') U[k].special = 'ploy'; }
const storming = (S, u) => S.t < (u.stormT || 0) && !!artOf(u);   // 천하무쌍이 이어지는 중 (명세 145)
const artOf = u => u.named && u.special && u.special === U[u.key].special && ARTS[u.key] || null;
const specialOf = u => artOf(u) || SPECIAL[u.special];   // 이 사람이 쓰는 특수기의 이름·쿨타임
function artDesc(key) {   // 고유 기술 설명 (장수 상세). 수치는 위 표에서 그대로 만든다
  const A = ARTS[key], kind = U[key].special, L = [], pc = v => Math.round(v * 100) + '%', mods = m => [...new Set(Object.values(m))].map(v => `${Object.keys(m).filter(s => m[s] === v).map(s => STAT_NAME[s]).join('·')} ${v > 0 ? '+' : '−'}${Math.abs(v)}%`).join('·'), cells = a => '×' + a[0] + '~' + a[a.length - 1];
  if (kind === 'dash') L.push(`최대 ${A.len || 6}칸 돌진${A.mul ? ' (위력 ' + pc(A.mul) + ')' : ''}`);
  if (kind === 'spin') L.push(`${A.r ? '넓은 ' : ''}주변 베기${A.hits ? ' ' + A.hits + '번' : ''}${A.mul ? ' (위력 ' + pc(A.mul) + ')' : ''}`);
  if (kind === 'thrust') L.push(`${A.star ? '8방향' : A.wide ? '정면 3줄' : '정면'} ${(A.lens || THRUST_MUL.thrust).length}칸 관통 ${cells(A.lens || THRUST_MUL.thrust)}`);
  if (A.dmg) L.push(`적이 모인 곳에 술법 피해${A.ticks ? ' ' + A.ticks + '번' : ''}`);
  if (A.turn) L.push('붙어 있는 적끼리 서로 친다');
  if (A.end) L.push(A.end.line ? `멈춘 뒤 정면 ${A.end.line.length}칸 찌르기 ${cells(A.end.line)}` : A.end.sweep ? `멈춘 뒤 앞 5칸 베기 ×${A.end.sweep}` : A.end.mul ? `멈춘 뒤 주변 베기 ×${A.end.mul}` : '주변 적까지 위압');
  if (A.storm) L.push(`${A.storm}초 동안 막아선 적을 치며 뚫고, 가장 먼 적 뒤에서 멈춤 · 그동안 ${A.gap}초마다 다시 돌진`);
  if (A.chain) L.push('곧바로 한 번 더 돌진');
  if (A.arrows) L.push(A.sure ? `가까운 적들에게 조준 화살 ${A.arrows.n}발 · 막거나 피할 수 없고 멀어도 약해지지 않음` : `이어서 ${A.arrows.step > 0.5 ? '사방' : '정면'}으로 화살 ${A.arrows.n}발`);
  if (A.duel) L.push(`장수에게 위력 ${pc(A.duel)}`);
  if (A.weak) L.push(`체력 ${GROW_WEAK * 100}% 이하인 적에게 위력 ${pc(A.weak)}`);
  if (A.rage) L.push(`잃은 체력만큼 위력 최대 +${pc(A.rage)}`);
  if (A.back) L.push('어느 쪽에서든 후면 공격');
  if (A.drain) L.push(`준 피해의 ${A.drain}% 회복`);
  if (A.leech) L.push(`준 피해의 ${A.leech}% 만큼 가장 다친 아군 회복`);
  if (A.again) L.push(`적을 쓰러뜨리면 ${A.again}초 뒤 다시 사용`);
  const f = A.foe || {}, g = A.ally || {};
  if (f.push) L.push(`${f.push}칸 밀침`); if (f.stun) L.push(`기절 ${f.stun}초(장수 절반)`); if (f.root) L.push(`속박 ${f.root}초(장수 절반)`); if (f.ft) L.push(`적 ${TRAIT_TIME}초 피로 +${f.ft}%`); if (f.mods) L.push(`적 ${TRAIT_TIME}초 ${mods(f.mods)}`);
  if (A.self) L.push(`자신 ${TRAIT_TIME}초 ${mods(A.self)}`);
  if (A.ally) L.push(`반경 ${Math.floor(AURA_RANGE / TILE)}칸 아군 ${[g.heal && `체력 ${g.heal}% 회복·피로 −${g.ft}`, g.mods && `${TRAIT_TIME}초 ${mods(g.mods)}`].filter(Boolean).join(', ')}`);
  return L.join(' · ');
}
for (const T of [...Object.values(GROW), ...Object.values(HERO_GROW)]) T.forEach((f, i) => { f.step = i + 1; });
const growTree = key => HERO_GROW[key] || GROW[unitCategory(key)];   // 이 장수의 [1차, 2차, 3차]
const growNodes = (key, lv) => growTree(key).slice(0, GROW_LV.filter(x => (lv || 1) >= x).length);   // 이 레벨까지 오른 성장들 = 장수에게 걸리는 효과 전부
const growSum = (u, k, sub) => { let n = 0; if (u && u.grow) for (const f of u.grow) n += (sub ? f[k] && f[k][sub] : f[k]) || 0; return n; };   // 유닛이 가진 병종 성장 효과 한 항목의 합 (병사는 grow 가 없다)
const growHit = (a, t) => (1 + (growSum(a, 'vs', t.category) + (t.hp <= t.maxHp * GROW_WEAK ? growSum(a, 'finish') : 0)) / 100) * (1 - growSum(t, 'ward', a.category) / 100);
const growDesc = (key, i) => fxDesc(key, growTree(key)[i]);   // i 번째(0~2) 단계의 효과 문구 목록 (장수 상세)
function fxDesc(key, f) {
  const cat = unitCategory(key), sp = cat !== 'military' && ARTS[key] ? ARTS[key].name : { cavalry: '돌진', sword: '회전참', spear: '관통창', archer: '다발사격', military: '술법' }[cat], L = [], join = (m, s = '+') => Object.entries(m).map(([k, v]) => `${STAT_NAME[k]} ${s}${v}%`).join(' · ');
  if (f.power) L.push(`${sp} 위력 +${f.power}%`);
  if (f.far) L.push(`${sp} 먼 칸 위력 한 칸마다 +${f.far}%`);
  if (f.fall) L.push(`멀리 쏠 때 위력 손실 −${f.fall}%`);
  if (f.pierce) L.push(`적 궁방 ${f.pierce}% 무시`);
  if (f.dash && f.dash.any) L.push('붙어 있어도 밀며 돌진');
  if (f.skill) { const { dmg, heal, cd } = f.skill; if (dmg) L.push(`술법 피해${heal === dmg ? '·치유량' : ''} +${dmg}%`); if (heal && heal !== dmg) L.push(`술법 치유량 +${heal}%`); if (cd) L.push(`${sp} 쿨타임 −${cd}%`); }
  for (const [k, v] of Object.entries(f.vs || {})) L.push(`대${CATEGORY_NAME[k]} 피해 +${v}%${f.ward && f.ward[k] ? ` · 받는 피해 −${f.ward[k]}%` : ''}`);
  if (f.finish) L.push(`체력 ${GROW_WEAK * 100}% 이하인 적 피해 +${f.finish}%`);
  const act = f.onSpecial && Object.values(f.onSpecial)[0], own = f.dash && f.dash.self || act && act.self;
  if (own) L.push(`${sp} 뒤 ${TRAIT_TIME}초 ${join(own)}`);
  if (f.dash && f.dash.foeFt) L.push(`${sp}에 맞은 적 ${TRAIT_TIME}초 피로 +${f.dash.foeFt}%`);
  if (act && act.foeFt) L.push(`${sp} 뒤 주변 적 ${TRAIT_TIME}초 피로 +${act.foeFt}%`);
  if (f.hp) L.push(`체력 ${f.hp.below * 100}% 이하 시 ${TRAIT_TIME}초 ${join(f.hp.mods)}`);
  if (f.aura) L.push(`반경 ${Math.floor(AURA_RANGE / TILE)}칸 아군${f.aura.cats ? ' ' + f.aura.cats.map(c => CATEGORY_NAME[c]).join('·') : ''} ${f.aura.stats === ALL_STATS ? '모든 능력치' : f.aura.stats.map(s => STAT_NAME[s]).join('·')} +${f.aura.pct}%`);
  if (f.corpsFt) L.push(`군단 피로 쌓임 −${f.corpsFt}%`);
  if (f.passive) L.push(`상시 ${join(f.passive)}`);
  return L;
}
const dashAny = u => !!u.grow && u.grow.some(f => f.dash && f.dash.any);
const skillPct = (u, k) => Math.min(k === 'cd' ? 60 : 300, growSum(u, 'skill', k));   // 병종 성장, 합계 상한 cd 60%·그 밖 300%

// 군단 편성. 한 군단 = 부대 1개, 최대 ARMY_MAX 명(군단장 1명 + 나머지). 정원은 편성 쪽이 지키고 전투는 받은 대로 만든다.
// at = 진형 중심 타일. 적 군단은 trig 조건(접근·시간·다른 군단 붕괴)이 되면 wait → advance
const ARMIES = [
  { team: 'player', name: '아군', at: [18, 58], leader: 'lubu', units: ['lubu', 'cav', 'cav', 'cav', 'cav', 'cav', 'jang', 'cav', 'cav', 'cav', 'cav', 'cav', 'diao', 'sword', 'shield', 'sword', 'shield', 'mage'] },
  { team: 'enemy', name: '조조군', at: [19, 26], leader: 'cao', units: ['cao', 'ecap', 'esword', 'ecap', 'esword', 'eshield'], trig: { near: 15, t: 25 } },
  { team: 'enemy', name: '전위군', at: [20, 10], leader: 'dian', commander: true, units: ['dian', 'eshield', 'ecap', 'esword', 'eshield'], trig: { near: 13, t: 110, after: 1 } },
  { team: 'enemy', name: '하후돈군', at: [7, 18], leader: 'xia', units: ['xia', 'ecap', 'esword', 'ecap', 'eshield'], trig: { near: 14, t: 70 } },
  { team: 'enemy', name: '유비군', at: [11, 26], leader: 'liubei', units: ['liubei', 'earcher', 'ecap', 'esword', 'eshield'], trig: { near: 15, t: 25 } },
  { team: 'enemy', name: '순욱군', at: [27, 26], leader: 'xun', units: ['xun', 'emage', 'ecap', 'esword', 'eshield'], trig: { near: 15, t: 25 } },
  { team: 'enemy', name: '관우군', at: [14, 18], leader: 'guan', units: ['guan', 'ecap', 'ecap', 'esword', 'eshield'], trig: { near: 14, t: 70 } },
  { team: 'enemy', name: '조운군', at: [27, 18], leader: 'zhao', units: ['zhao'], trig: { near: 14, t: 70 } },
  { team: 'enemy', name: '황충군', at: [13, 10], leader: 'huang', units: ['huang'], trig: { near: 13, t: 110, after: 1 } },
  { team: 'enemy', name: '제갈량군', at: [27, 10], leader: 'kong', units: ['kong'], trig: { near: 13, t: 110, after: 1 } },
];
for (let i = 0; i < 0; i++) ARMIES[2 + i % 9].units.push(['esword', 'eshield', 'earcher'][i % 3]);
// 모든 장수·군단장급 유닛은 등급 HP를 보존하되 같은 병종 일반 병사보다 최소 50% 높다.
function baseHpInfo(key, team) {   // floored: 등급 HP 가 "병사 ×1.5" 바닥보다 낮아 바닥이 적용됨 (등급이 HP 에 반영되지 않은 장수 — 명세 82 마일스톤 HP 계수 판단에 쓴다)
  const T = U[key], frontline = T.generic && (T.cls === 'warrior' || T.cls === 'shield'), ownHp = Math.round(T.hp * HP_MUL * (frontline ? FRONTLINE_HP : T.generic ? SOLDIER_HP : 1));
  if (T.generic) return { hp: Math.round(HP_X * Math.round(ownHp * HP_SCALE)), floored: false };
  const peerKey = (team === 'enemy' ? { warrior: 'esword', shield: 'eshield', cavalry: 'ecav', archer: 'earcher', mage: 'emage', cleric: 'emage' } : { warrior: 'sword', shield: 'shield', cavalry: 'cav', archer: 'archer', mage: 'mage', cleric: 'mage' })[T.cls], peer = peerKey && U[peerKey];
  const peerHp = peer && Math.round(peer.hp * HP_MUL * (['sword', 'shield', 'esword', 'eshield'].includes(peerKey) ? FRONTLINE_HP : SOLDIER_HP)), floor = peer ? Math.round(peerHp * 1.5) : 0;
  return { hp: Math.round(HP_X * Math.round((!peer ? ownHp : Math.max(ownHp, floor)) * HP_SCALE)), floored: !!peer && floor > ownHp };
}
const baseMaxHp = (key, team) => baseHpInfo(key, team).hp;

// ---------- 병사 등급 B·C·D·F (명세 53 §4: 모집 품질, 장수 등급과 별개 축. C = 현행 1.0) ----------
const SOLDIER_GRADE = { B: { name: '정예', hp: 1.12, st: 1.14 }, C: { name: '정규', hp: 1, st: 1 }, D: { name: '신병', hp: 0.87, st: 0.9 }, F: { name: '징집병', hp: 0.77, st: 0.82 } };
const SOLDIER_GRADE_COLOR = { B: '#9fdcff', C: '#cfd3e6', D: '#c9a56a', F: '#8a90a6' };
const GRADE_PATTERN = { low: 'FFDDDDCCCC', mid: 'FDDCCCCCBB', high: 'DCCCCCCBBB', top: 'CCCCCBBBBB', cap: 'CBBBBBBBBB' };   // 인덱스 % 10 · top: 최상 등급 도시 수비병(명세 81) 정예 B 50% · cap: 수도 수비병(명세 62) 정예 B 90%
const soldierTier = level => level >= 5 ? 'high' : level >= 3 ? 'mid' : 'low';
// 군단 안 슬롯 번호(index)와 도시·군단 레벨로 병사 등급을 정한다(결정적). 수도는 한 단계 위.
function soldierGradeAt(level, index, capital = false) { return GRADE_PATTERN[capital ? 'cap' : soldierTier(level)][index * 3 % 10]; }   // 3칸씩 건너 6명만 뽑아도 등급이 고루 섞인다 (명세 135)
const validGrade = sg => SOLDIER_GRADE[sg] ? sg : 'C';
// ---------- 전투력 ----------
// 한 유닛의 능력치를 가중합해 하나의 수로 환산한다 (체력 300당 1, 공격·방어·명중 계열은 반영, 이동 속도는 약하게). 군단 전투력은 소속 유닛 전투력의 합.
// 장수는 일반 병사의 약 3~10배가 되도록 능력치가 설계돼 있으므로 환산값도 그 비율을 따른다.
const POWER_W = { maxHp: 0.01 / HP_X, atk: 1, df: 1, ad: 0.5, md: 1.5, aa: 0.5, hr: 1, sp: 0.1 };
// 군사/치유 보정(명세 52 §7): 이름 있는 군사는 주문 위력(spellPower)이 등급으로 크게 오르는데 능력치 합으로는 안 보이므로 A급(3배) 초과분에 비례해 더하고, 치유는 단독 전투력이 약해(실측 병사 1명) 0.35 로 본다 (명세 114 전 0.5).
const SPELL_POWER_W = 300, HEALER_POWER = 0.35;
const statPower = s => {
  let p = Object.entries(POWER_W).reduce((n, [k, w]) => n + (Number(s[k]) || 0) * w, 0) + ((s.ar ?? 100) - 100 + (s.dr ?? 100) - 100) * 0.25;
  const T = s.key && U[s.key]; if (T && !T.generic) { if (T.cls === 'mage') p += SPELL_POWER_W * Math.max(0, spellPower({ key: s.key }) - 3); else if (T.cls === 'cleric') p *= HEALER_POWER; }
  return Math.round(p);
};
// 전투 전(원정 지도)에도 쓰도록 병종 키와 저장된 성장치(growth)만으로 능력치를 만든다.
function unitStats(key, team = 'player', growth = null, sg = 'C') {   // sg: 병사 등급 — growth 에 값이 없을 때만 적용(저장된 growth 는 이미 곱해져 있다)
  const T = U[key], G = growth || {}, gm = T.generic ? SOLDIER_GRADE[validGrade(sg)] : SOLDIER_GRADE.C, st = v => gm.st === 1 ? v : Math.round(v * gm.st * 10) / 10;
  const s = { key, maxHp: G.maxHp ?? Math.round(baseMaxHp(key, team) * gm.hp), atk: G.atk ?? st(T.atk), df: G.df ?? st(T.df), ad: G.ad ?? st(T.ad), md: G.md ?? st(T.md), aa: G.aa ?? T.aa, hr: G.hr ?? T.hr, sp: G.sp ?? T.sp, ar: G.ar ?? 100, dr: G.dr ?? 100 };
  const item = itemOf(G.item); if (!T.generic && (!item.owner || item.owner === key)) for (const k of ITEM_STATS) s[k] += item[k] || 0;
  return s;
}
const unitPower = (key, team = 'player', growth = null) => statPower(unitStats(key, team, growth));
// keys: 병종 키 배열(빈 칸은 null/undefined), growth: 같은 순서의 성장치 배열(선택)
const corpsPower = (keys, team = 'player', growth = []) => keys.reduce((n, k, i) => n + (k ? unitPower(k, team, growth[i]) : 0), 0);
// 전투 중 군단의 현재 전투력: 살아 있는 유닛의 현재 능력치 기준 (체력은 현재값)
const battlePower = A => A.units.filter(u => !u.dead && !u.fled).reduce((n, u) => n + statPower({ ...u, maxHp: u.hp }), 0);

// ---------- 지형 / 격자 ----------
// 명세 106: 공성전·관문전 전장. 수비하는 쪽(team) 앞에 두께 2칸 벽을 세운다. 벽·절벽 판정은 바위와 같고, 그림용으로 m.walls(칸 → 1 벽·2 성문 탑)와 m.yard(성 안 줄 범위)를 남긴다
const SIEGE_GATES = [[[4, 8], [16, 23], [31, 35]], [[7, 14], [25, 32]], [[2, 8], [17, 22], [29, 34]]];   // 성문이 열린 칸(가로): 정문+옆문 2 / 쌍문 / 정문+무너진 벽 2
// 명세 112: 도시(castle)의 입구는 모두 닫힌 성문이다. 부서질 때까지 칸은 바위라 이동·돌진 판정이 벽과 같다. m.gates(닫힌 칸 → 성문) · m.gateList(전부) · m.fort([벽 윗줄, 아랫줄, 성 밖 쪽 부호])
// hp: 부서질 때까지 맞는 횟수 (능력치와 무관해 초반·후반에 걸리는 시간이 같다) / hero: 이름 있는 장수의 한 번 / shot: 궁병·군사의 위력 / cover: 성 밖에서 성 안을 쏠 때의 피해 배율 / cost: 길찾기에서 닫힌 성문 한 칸이 더 먹는 걸음 / fall: 함께 무너지는 양옆 벽 칸 수 / push: 직접 조작한 장수가 이만큼 밀고 있으면 우리 성문이 열린다(초) / shut: 나간 뒤 문 앞이 이만큼 비면 닫힌다(초) / side: 수비 군단끼리 이 칸보다 가까우면 앞뒤로 선다 (설계값, 측정은 명세 112)
// 명세 141: 도시(castle) 성벽은 두께 deep 칸. 성문은 바깥 두 줄에 서고 그 뒤는 통로다. 성벽 구간마다 안쪽에 너비 stair 칸 계단(m.stairs: 칸 → 1 아래 · 2 위)이 있고 그리로만 오르내린다
const WALL = { deep: 4, stair: 3, top: 3, down: 0.5 };   // top: 성벽 위의 높이 (계단 1 · 2 다음)
const GATE = { hp: 60, hero: 3, shot: 0.5, cover: 0.5, cost: 3, fall: 2, side: 7, push: 0.5, shut: 3, home: 0.04 };   // home: 수성 보너스 (명세 132·133. 사용자 지정으로 v0.1.513 에서 0.4 → 0.04)
// 수성전 (명세 143, 설계값). rock 낙석 · oil 끓는 기름: n 횟수 / dmg 최대 체력 비율(장수는 named 배) / stun 기절 초 / t·tick 기름이 타는 시간·간격 · cool 다시 떨어뜨리기까지 · near 성문에서 이만큼 안의 성벽에 우리 병사가 있어야 한다 · ai 자동으로 쓰는 적 수
// fix 성문 수리: rate 보병 한 명이 초당 고치는 내구 / crew 최대 인원 / cap 여기까지만 고친다 / rest 마지막으로 싸운 뒤 이만큼 지나야 한다 · high 성벽 위 궁병의 사거리 배율 · relief 원군이 닿는 시각(초) · works 방어 시설 한 단계: gate 성문 내구 +, wall 성 밖에서 맞는 피해 -
const FORT = { rock: { n: 4, dmg: 0.35, stun: 1 }, oil: { n: 3, dmg: 0.06, t: 4, tick: 0.5 }, named: 0.4, cool: 6, near: 8, ai: 4, fix: { rate: 0.5, crew: 4, cap: 0.8, rest: 2 }, high: 1.25, relief: 45, works: { gate: 0.25, wall: 0.05, max: 3 } };
function buildWalls(m, field, armies, seed, team, path, castle) {   // path: 성문·길에 까는 칸 — 강변 전장의 ROAD 는 얕은 물로 그려지므로 풀밭을 쓴다
  const flip = y => team === 'enemy' ? y : MH - 1 - y;   // 적 수비 기준으로 계산하고 아군 수비면 위아래를 뒤집는다
  const box = armies.filter(a => !a.support && !a.reserve).map(a => [a.at[0], flip(a.at[1]), a.team]), busy = (x, y) => box.some(([bx, by]) => Math.abs(x - bx) <= 3 && Math.abs(y - by) <= 5);
  const deep = castle ? WALL.deep : 2, back = castle ? 3 : 0, top = Math.min(30 + back, Math.max(castle ? 26 : 24, ...box.filter(b => b[2] === team).map(b => b[1] + 6 + back))), at = (x, y) => flip(y) * MW + x, mid = [13, 20, 26][seed % 3];
  const gates = field === 'siege' ? SIEGE_GATES[seed % 3] : [[mid - 5, mid + 4]];
  for (let y = top - 4 - back; y <= top + 5; y++) for (let x = 0; x < MW; x++) if (m[at(x, y)] === ROCK || m[at(x, y)] === FOREST && gates.some(([a, b]) => x >= a && x <= b)) m[at(x, y)] = GRASS;   // 벽 앞뒤는 비워 성문으로 돌아갈 길을 남긴다
  if (field === 'gate') for (let y = top - 14; y <= top + 15; y++) for (let x = 0; x < MW; x++) {   // 절벽: 관문에서 멀어질수록 벌어진다
    const d = Math.max(0, top - y, y - top - 1), w = Math.max(castle && y >= top - 7 && y <= top + 1 ? 9.5 : 0, 8 + d * 1.3 + Math.sin(y * 1.7 + seed) + (x < mid ? 0 : Math.cos(y * 1.1 + seed))); if (Math.abs(x + 0.5 - mid) > w && !busy(x, y)) m[at(x, y)] = ROCK;
  }
  m.walls = new Map();
  for (let y = top + 2 - deep; y <= top + 1; y++) for (let x = 0; x < MW; x++) {
    if (gates.some(([a, b]) => x >= a && x <= b)) m[at(x, y)] = path;
    else if (field === 'siege' || m[at(x, y)] !== ROCK) { m[at(x, y)] = ROCK; m.walls.set(at(x, y), gates.some(([a, b]) => x === a - 1 || x === b + 1) ? 2 : 1); }
  }
  for (const [a, b] of gates) for (let y = top - 5; y <= top + 8; y++) for (const x of [(a + b) >> 1, ((a + b) >> 1) + 1]) if (m[at(x, y)] !== ROAD) m[at(x, y)] = path;   // 성문을 지나는 길 (강의 여울은 그대로)
  if (field === 'siege') m.yard = team === 'enemy' ? [0, top + 2 - deep] : [MH - top - 2 + deep, MH];
  if (castle) {
    const lo = Math.min(flip(top + 2 - deep), flip(top + 1)), y0 = Math.min(flip(top), flip(top + 1)); m.fort = [lo, lo + deep - 1, team === 'enemy' ? 1 : -1]; m.gates = new Map(); m.stairs = new Map();
    for (let x = 0; x < MW; x++) {   // 성벽 구간마다 하나. 성문과 함께 무너지는 끝 칸은 피한다
      const walled = x => x >= 0 && x < MW && m.walls.has(at(x, top)), by = x => gates.some(([a, b]) => x >= a && x <= b); if (!walled(x) || walled(x - 1)) continue;
      let end = x; while (walled(end + 1)) end++;
      let a = by(x - 1) ? x + GATE.fall : x, b = by(end + 1) ? end - GATE.fall : end; if (a > b) { a = x; b = end; }
      const n = Math.min(WALL.stair, b - a + 1); a += (b - a + 1 - n) >> 1;
      for (let k = a; k < a + n; k++) { for (const [y, h] of [[top - 4, 1], [top - 3, 2]]) { m[at(k, y)] = ROCK; m.stairs.set(at(k, y), h); } for (const y of [top - 7, top - 6, top - 5]) if (m[at(k, y)] === WATER) m[at(k, y)] = path; }
    }
    m.gateList = gates.map(([x0, x1]) => { const g = { x0, x1, y0, path, hp: GATE.hp, maxHp: GATE.hp }; for (const y of [y0, y0 + 1]) for (let x = x0; x <= x1; x++) { m[y * MW + x] = ROCK; m.gates.set(y * MW + x, g); } return g; });
  }
  return m;
}
function genMap(seed = 7, armies = ARMIES, theme = 'riverside', wideRiver = false, field = '', team = 'enemy', castle = false) {   // 명세 69: 옛 가로 맵(64x40)을 만든 뒤 (x,y)→(y,63-x) 로 전치한다 — 난수 순서·지형 통계 보존
  const MW = 64, MH = 40; let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const m = new Uint8Array(MW * MH), set = (x, y, t) => { if (x >= 0 && y >= 0 && x < MW && y < MH) m[y * MW + x] = t; };
  const forests = theme === 'plains' ? 8 : theme === 'mountain' ? 16 : theme === 'fortress' ? 6 : 22;
  for (let i = 0; i < forests; i++) {   // 숲
    const cx = 10 + rnd() * 52, cy = rnd() * MH, rx = 2 + rnd() * 4, ry = 2 + rnd() * 3;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 && rnd() < 0.9) set(x, y, FOREST);
  }
  if (theme === 'riverside') for (let y = 0; y < MH; y++) {   // 강: 세 곳의 여울로만 건널 수 있다
    const rx = Math.round(28 + 2 * Math.sin(y * 0.35));
    const ford = wideRiver || (y >= 6 && y <= 11) || (y >= 18 && y <= 23) || (y >= 30 && y <= 34);
    for (let x = rx - 1; x <= rx + 1; x++) set(x, y, ford ? ROAD : WATER);
  }
  const walled = field === 'siege' || field === 'gate';
  if (theme === 'plains' && !walled) for (let x = 4; x < MW - 4; x++) set(x, 20, ROAD);
  if (theme === 'fortress' && !field) for (const x of [38, 39]) for (let y = 2; y < MH - 2; y++) set(x, y, (y >= 5 && y <= 14) || (y >= 24 && y <= 34) ? ROAD : ROCK);
  const rocks = theme === 'mountain' ? 130 : theme === 'plains' ? 12 : theme === 'fortress' ? 24 : 40;
  for (let i = 0; i < rocks; i++) { const x = 8 + Math.floor(rnd() * 54), y = Math.floor(rnd() * MH); if (m[y * MW + x] === GRASS || m[y * MW + x] === FOREST) set(x, y, ROCK); }
  for (const a of armies) for (let y = -4; y <= 4; y++) for (let x = -5; x <= 5; x++) { const tx = 63 - a.at[1] + x, ty = a.at[0] + y; if (tx >= 0 && ty >= 0 && tx < MW && ty < MH && m[ty * MW + tx] !== WATER && m[ty * MW + tx] !== ROAD) m[ty * MW + tx] = GRASS; }
  for (let y = 0; y < MH; y++) for (const x of [0, 1, MW - 2, MW - 1]) if (m[y * MW + x] === ROCK) m[y * MW + x] = GRASS;
  const out = new Uint8Array(MW * MH); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) out[(63 - x) * MH + y] = m[y * MW + x];
  return walled ? buildWalls(out, field, armies, seed, team, theme === 'riverside' ? GRASS : ROAD, castle) : out;
}
const ti = (tx, ty) => ty * MW + tx;
const inMap = (tx, ty) => tx >= 0 && ty >= 0 && tx < MW && ty < MH;
const gateAt = (S, i) => S.map.gates && S.map.gates.get(i);   // 닫힌 성문
const aloft = (S, u, e) => u.team === S.attacker && !(u.range > 0) && !!S.map.ground && onWall(S, e.tx, e.ty);   // 공격 측 근접 병사는 땅에 남은 적이 있으면 성벽 위의 적에게 매달리지 않는다 (성문으로 간다)
const beyond = (S, u, e, h) => aloft(S, u, e) || holds(S, u.army) && (!h || fortSide(S, h.ty) < 0 || onWall(S, h.tx, h.ty)) && fortSide(S, e.ty) > 0;   // 줄을 선(또는 자리 h 가 성 안인) 수비 병사에게 성 밖의 적 — 쏘기만 하고 쫓아 나가지 않는다. 서 있는 칸으로 보면 틈에 한 걸음 나온 병사가 줄줄이 새어 나간다
const holds = (S, A) => A.team !== S.attacker && !A.relief;   // 성을 지키는 군단. 성 밖에서 오는 원군(명세 143)은 아니다
const fortSide = (S, ty) => { const F = S.map.fort; return !F ? 0 : ty < F[0] ? -F[2] : ty > F[1] ? F[2] : 0; };   // 1 성 밖 / -1 성 안 / 0 벽 줄이거나 성이 없는 전장
const onWall = (S, tx, ty) => !!S.map.fort && S.map.walls.has(ti(tx, ty));   // 도시 성벽 위 칸. 지도 값은 바위 그대로다
const mans = (S, u) => holds(S, u.army) && climbs(S, u);   // 명세 126: 수비 측의 검병·창병·궁병·군사는 성벽 위에 선다
const climbs = (S, u) => !!S.map.fort && u.cls !== 'cavalry' && u.category !== 'cavalry';   // 명세 141: 계단은 양쪽 모두 쓴다. 기병은 말에서 내려도 오르지 못한다 (성벽 위에서 다시 탈 수 없게)
const height = (S, i) => !S.map.fort ? 0 : S.map.walls.has(i) ? WALL.top : S.map.stairs.get(i) || 0;   // 0 땅 · 1 · 2 계단 · 3 성벽 위
const okTile = (S, tx, ty, u) => inMap(tx, ty) && (S.map[ti(tx, ty)] !== ROCK && S.map[ti(tx, ty)] !== WATER || !!u && climbs(S, u) && height(S, ti(tx, ty)) > 0 && S.map.walls.get(ti(tx, ty)) !== 2);   // u: 이 유닛이 설 수 있는 칸 (없으면 땅만). 성벽 값 2 는 망루가 선 칸이라 아무도 서지 못한다
const wallStep = (S, x, y, dx, dy) => Math.abs(height(S, ti(x, y)) - height(S, ti(x + dx, y + dy))) <= 1;   // 한 번에 한 단: 성벽은 계단으로만 오르내린다
const tileOf = (x, y) => clamp(Math.floor(y / TILE), 0, MH - 1) * MW + clamp(Math.floor(x / TILE), 0, MW - 1);
const tcx = t => (t + 0.5) * TILE, tcy = t => (t + 0.5) * TILE + 8;   // 발 위치는 칸 중앙보다 8px 아래 (몸이 칸 안에 들어오도록)
const cheb = (a, b) => Math.max(Math.abs(a.tx - b.tx), Math.abs(a.ty - b.ty));
const tileMul = (S, tx, ty) => { const t = S.map[ti(tx, ty)]; return t === FOREST ? 0.6 : t === ROAD ? 1.15 : 1; };
const diagOk = (S, x, y, dx, dy, u) => wallStep(S, x, y, dx, dy) && (!dx || !dy || okTile(S, x + dx, y, u) && okTile(S, x, y + dy, u) && wallStep(S, x, y, dx, 0) && wallStep(S, x, y, 0, dy));   // 모서리 가로지르기 금지

const ASTAR_CAP = 800, prof = { astar: 0 };   // prof: 테스트용 호출 횟수
const sameTeam = (S, u, id) => { const o = S.units[id - 1]; return !!o && o.team === u.team; };   // 유닛 id = 배열 위치 + 1
function astar(S, u, gtx, gty, dyn) {   // 타일 A* (8방향). dyn: 다른 유닛이 서 있는 칸도 막힌 칸으로 본다 (도착 칸은 예외)
  prof.astar++; let g = ti(gtx, gty); const s = ti(u.tx, u.ty);
  if (!okTile(S, gtx, gty, u)) { let best = -1, bd = 1e9; for (let i = 0; i < MW * MH; i++) if (okTile(S, i % MW, i / MW | 0)) { const d = Math.hypot(i % MW - gtx, (i / MW | 0) - gty); if (d < bd) { bd = d; best = i; } } g = best; }
  if (s === g) return [];
  const gates = (!retreating(u) || u.team === S.attacker && fortSide(S, u.ty) <= 0) && (u.team === S.attacker && u.cls !== 'cleric' || !S.map.breached) && S.map.gates || null;   // 닫힌 성문도 (돌아가는 셈 치고) 길로 본다. 칠 수 없는 쪽은 뚫린 곳이 생기면 그리로만 다닌다. 다시 닫힌 성 안에 갇힌 공격 측은 후퇴할 때도 친다
  const up = climbs(S, u), ok = i => (S.map[i] !== ROCK && S.map[i] !== WATER || gates && gates.has(i) || up && height(S, i) > 0) && (!dyn || i === g || S.occ[i] === 0 || S.occ[i] === u.id || sameTeam(S, u, S.occ[i]));
  const gc = new Float32Array(MW * MH).fill(1e9), from = new Int32Array(MW * MH).fill(-1), closed = new Uint8Array(MW * MH), heap = [[0, s]];
  gc[s] = 0;
  const h = i => { const dx = Math.abs(i % MW - g % MW), dy = Math.abs((i / MW | 0) - (g / MW | 0)); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
  const push = e => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let nodes = 0, near = s;   // 노드 확장 상한(설계값 800): 넘으면 목표에 가장 가까웠던 칸까지의 부분 경로
  while (heap.length) {
    const c = pop()[1]; if (closed[c]) continue; closed[c] = 1; if (c === g) break;
    if (h(c) < h(near)) near = c;
    if (++nodes > ASTAR_CAP) { g = near; break; }
    const cx = c % MW, cy = c / MW | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (!inMap(nx, ny)) continue;
      const n = ti(nx, ny); if (!ok(n) || closed[n] || !diagOk(S, cx, cy, dx, dy, u)) continue;
      const cost = gc[c] + (dx && dy ? 1.41 : 1) * (S.map[n] === FOREST ? 1.6 : 1) + (gates && gates.has(n) ? GATE.cost : 0);
      if (cost < gc[n]) { gc[n] = cost; from[n] = c; push([cost + h(n), n]); }
    }
  }
  if (from[g] < 0 && g !== s) return null;
  const path = []; for (let c = g; c !== s && c >= 0; c = from[c]) path.push({ tx: c % MW, ty: c / MW | 0 });
  path.reverse(); if (nodes > ASTAR_CAP) path.partial = true;
  return path;
}

// ---------- 전투 생성 ----------
const AIDEF = { tactics: 1, retreat: 0.1 };   // 전투 AI 기본값 — tactics: 0 기본 / 1 카이팅·지원군 / 2 전부
// 공격·방어별 군단 배치 (명세 85): 출진한 군단만 슬롯을 쓰고(지원군·예비 군단은 슬롯을 차지하지 않는다), 한 줄 안에서 가로로 고르게 퍼져 중앙부터 채운다. 공격군은 맵 끝에서 14칸 떨어진 선봉, 방어군은 5칸 안쪽(도시 안)에서 시작한다.
function layoutArmies(defs, attackingTeam) {
  let enemyField = 0, reserves = false; const field = { player: [], enemy: [] };
  defs.forEach((d, i) => {
    if (d.team === 'player') { if (!d.support) field.player.push(i); return; }
    const n = d.units.length;
    if (!d.reserve && !reserves && enemyField + n <= ENEMY_FIELD_MAX) { enemyField += n; field.enemy.push(i); } else if (!d.reserve) reserves = true;
  });
  const at = new Map();
  for (const team of ['player', 'enemy']) {
    const cap = team === 'player' ? 3 : 5, attack = team === attackingTeam, list = field[team];
    for (let r = 0; r * cap < list.length; r++) {
      const row = list.slice(r * cap, (r + 1) * cap), c = row.length, xs = row.map((_, k) => Math.round((k + 1) * MW / (c + 1) - 0.5)), mid = (MW - 1) / 2;
      xs.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid) || p - q);   // 앞 군단(군단장·원군 순)이 중앙에 선다
      row.forEach((i, k) => at.set(i, [xs[k], team === 'player' ? 63 - (attack ? 5 : 14) - r * 5 : (attack ? 5 : 14) + r * 5]));
    }
  }
  return defs.map((d, i) => ({ ...d, at: at.get(i) || d.at, role: d.team === attackingTeam ? 'attack' : 'defense' }));
}
function createBattle(seed = 1, opts = {}) {
  let sd = seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const sourceDefs = opts.armies || ARMIES, teamOrder = { player: 0, enemy: 0 };
  const armyDefs = opts.attackingTeam ? layoutArmies(sourceDefs, opts.attackingTeam) : sourceDefs;
  const unique = new Set();
  for (const d of armyDefs) for (const key of d.units) {
    const u = U[key];
    if (!u || u.generic || u.name.startsWith('적 ')) continue;
    if (unique.has(u.name)) throw new Error(u.name + ': 고유 장수는 한 명만 편성할 수 있습니다.');
    unique.add(u.name);
  }
  const S = { t: 0, attacker: opts.attackingTeam || 'player', map: genMap(opts.mapSeed || 7, armyDefs, opts.theme, !!opts.wideRiver, opts.field, opts.attackingTeam === 'enemy' ? 'player' : 'enemy', !!opts.castle), theme: opts.theme || 'riverside', occ: new Int32Array(MW * MH), units: [], armies: [], proj: [], later: [], fx: [], texts: [], events: [], talked: new Set(), over: null, rnd, nextId: 1, auto: !!opts.auto, routChance: opts.routChance ?? 0.065, tactics: opts.tactics ?? AIDEF.tactics, retreatScale: opts.retreatScale ?? AIDEF.retreat, surrenderSlots: opts.surrenderSlots || 0, lock: { player: 0, enemy: 0 }, lockAI: { player: 0, enemy: 0 }, stats: { kills: 0, lost: 0, fled: 0, levelups: 0 }, works: opts.works || {}, drops: { rock: FORT.rock.n, oil: FORT.oil.n } };
  for (const g of S.map.gateList || []) g.hp = g.maxHp = Math.round(g.maxHp * (1 + FORT.works.gate * (S.works.gate || 0)));
  const cnt = {}; let enemyField = 0, reserves = false;
  armyDefs.forEach((d, ai) => {
    const members = [];
    if (d.units.length && d.leader) {
      const leader = U[d.leader];
      if (!leader || leader.generic || leader.name.startsWith('적 ') || d.units.filter(k => k === d.leader).length !== 1) throw new Error(d.name + ': 군단장은 이름 있는 장수 1명이어야 함');
    }
    d.units.forEach((key, index) => members.push({ key, growth: (d.growth || [])[index], rosterSlot: (d.rosterSlots || [])[index] }));
    if (d.leaderRear && d.leader) { const leaderIndex = members.findIndex(m => m.key === d.leader), leader = members.splice(leaderIndex, 1)[0]; members.splice(Math.min(4, members.length), 0, leader); }
    const keys = members, forcedReserve = d.team === 'enemy' && !!d.reserve;
    const reserve = d.team === 'enemy' ? forcedReserve || reserves || enemyField + keys.length > ENEMY_FIELD_MAX : !!d.support;
    if (d.team === 'enemy' && !forcedReserve) { if (reserve) reserves = true; else enemyField += keys.length; }
    const leaderKey = d.leader;
    const A = { id: ai, team: d.team, ally: !!d.ally, cityGuard: !!d.cityGuard, ownedGuard: !!d.ownedGuard, name: d.name, corps: d.corps, forceId: d.forceId, role: d.role, stagedReserve: !!d.reserve, reserveAt: d.reserveAt ?? 20, units: [], leader: null, commander: !!d.commander, trig: d.trig, relief: !!d.relief, support: !!d.support, state: d.support ? 'support' : d.team === 'player' ? 'player' : reserve ? 'reserve' : d.role === 'attack' ? 'advance' : 'wait', formation: d.formation || 'block', routed: false, order: 'idle', ctrl: null };
    S.armies.push(A);
    keys.forEach(({ key, growth, rosterSlot }, i) => {
      const T = U[key], G = growth || {}, sgn = d.team === 'player' ? 1 : -1; cnt[key] = (cnt[key] || 0) + 1;
      const tx = d.at[0] + (i % 4) - 1, ty = d.at[1] + sgn * Math.floor(i / 4);   // 가로 4행 × 세로 깊이(아군은 아래쪽 뒤), 한 칸에 한 명
      const baseHp = baseMaxHp(key, d.team);
      const u = { id: S.nextId++, key, name: T.name + (T.generic ? cnt[key] : ''), cls: T.cls, category: unitCategory(key), subclass: unitSubclass(key), team: d.team, army: A, tx, ty, x: tcx(tx), y: tcy(ty), mv: null,
        hp: G.maxHp ?? baseHp, maxHp: G.maxHp ?? baseHp, mp: G.maxMp ?? (T.mp || 0), maxMp: G.maxMp ?? (T.mp || 0), lv: T.generic ? 1 : G.lv || 1, xp: T.generic ? 0 : G.xp || 0, ft: Math.min(FT.max, G.ft || 0), atk: G.atk ?? T.atk, df: G.df ?? T.df, ad: G.ad ?? T.ad, md: G.md ?? T.md, sp: G.sp ?? T.sp, cd: T.cd, cdT: rnd(), range: T.range || 0, r: T.r * SIZE, style: T.style,
        aa: G.aa ?? T.aa, hr: G.hr ?? T.hr, ar: G.ar ?? 100, dr: G.dr ?? 100, item: !T.generic && ITEMS[G.item] && (!ITEMS[G.item].owner || ITEMS[G.item].owner === key) ? G.item : null, named: !T.generic && !T.name.startsWith('적 '), generic: !!T.generic, sg: T.generic ? validGrade(G.sg) : null, rosterSlot, originTeam: d.team, forceId: d.forceId, grow: null, surrenderChecked: false, lastHurt: -99, shield: !!T.shield, special: T.special || (T.cls === 'cavalry' ? 'dash' : null), spT: 0, spells: T.spells || [], fanatic: !!(T.fanatic || d.commander), isLeader: key === leaderKey,
        face: d.team === 'player' ? -Math.PI / 2 : Math.PI / 2, order: { type: 'idle' }, slot: { dx: tx - d.at[0], dy: ty - d.at[1] }, claim: -1, claimT: 0, repathT: 0, path: null, pathGoal: -1, waitT: 0, stuck: 0, thinkT: rnd() * 0.3, flash: 0, anim: 0, stun: 0, dashQ: null, knockQ: null, passT: 0, attackT: -1e9, atkBuffT: 0, guardBuffT: 0, ftDebuffT: 0, ironwallUsed: false, dead: false, out: reserve, reserve, retreated: false, fled: false, moving: false, autoCharge: false, manual: false };
      if (u.item) for (const k of ITEM_STATS) u[k] += itemOf(u.item)[k] || 0;
      if (u.named) u.grow = growNodes(key, u.lv);
      u.spellSel = 0; u.ctrlIn = null; u.root = 0; u.hitT = 0; u.hitAng = 0; u.hitMag = 1;
      if (!reserve) S.occ[ti(tx, ty)] = u.id; S.units.push(u); A.units.push(u); if (u.isLeader) A.leader = u;
    });
    A.initialHp = A.units.reduce((n, u) => n + u.maxHp, 0); A.nextHpRetreatCheck = 0; A.retreatByHp = false;
    setFormation(A, A.formation);   // 명세 87: 아군도 처음부터 진형 슬롯(기본 = 병과별 배치)을 쓴다 (이전에는 출진 격자 4열을 그대로 써서 궁병이 앞줄에 섰다)
    if (d.team === 'player') setCtrl(S, A, A.leader || A.units[0]);
  });
  return S;
}

// ---------- 전투 계산 ----------
// 피로도(FT 0~100) 설정 — 한 곳에서 조절한다. 효율(eff) = 쌓이는 속도 1/eff · 회복 속도 eff배 (1 이면 교전 1분에 100 가까이, 10 이면 거의 안 쌓임; 3 이면 격렬한 교전 뒤에만 50~70까지 오르고 쉬면 내려감)
const FT = { eff: 3, gain: { hit: 1.8, spell: 2, special: 3, step: 0.1 }, recover: 0.02, penalty: 0.004, max: 100, rest: 20 };   // gain: 행동 한 번당 상승량 / recover: 초당 회복 / penalty: FT 1 당 능력 감소 (100 이면 -40%) / rest: 진행하기 1턴 휴식 회복 (명세 97: 피로는 전투 사이에 이어진다)
const ftGainMul = u => { const drum = u.army && u.army.units.find(m => m !== u && live(m) && (itemOf(m.item).fx || {}).armyFt); return ((itemOf(u.item).fx || {}).ftGain ?? 1) * (drum ? itemOf(drum.item).fx.armyFt : 1) * (1 - (u.army ? u.army.units.reduce((n, m) => m.grow && live(m) ? Math.max(n, growSum(m, 'corpsFt')) : n, 0) : 0) / 100); };   // 명세 97 §10: 보검(착용자)·전고(같은 군단원)
const tire = (u, kind) => { u.ft = Math.min(FT.max, u.ft + FT.gain[kind] / FT.eff / BATTLE_X * ftGainMul(u)); };
const effectiveFt = u => Math.min(FT.max, u.ft + (u.ftDebuffT > 0 ? (u.ftDebuffAmt || 10) : 0));
const ftMul = u => 1 - effectiveFt(u) * FT.penalty;   // 공격·이동 속도 배율
const ftDef = u => 1 - effectiveFt(u) * FT.penalty;   // 방어 배율 (설계값, ftMul 과 별개로 둘 수 있게 분리)
const live = u => !u.dead && !u.out;
let cur = null;   // step() 중인 전투 (phys 의 난수용)
function combatStat(S, u, key) {
  let value = u[key]; if (!S || !Number.isFinite(value)) return value;
  if (u.grow) value *= 1 + growSum(u, 'passive', key) / 100;   // 명세 108·122 병종 성장
  if (u.buffs) for (const b of u.buffs) if (b.mods[key]) value *= 1 + b.mods[key] / 100;
  if (u.dismounted) { if (key === 'aa') value += DISMOUNT.aa; else if (key === 'sp') value *= DISMOUNT.sp; }   // 명세 97 §8 병종 전환
  if (u.meleeMode && key === 'atk') value *= MELEE_MODE_ATK;
  const L = LEAD_KEYS[key] && u.army && u.army.leader; if (L && L !== u && live(L)) value *= 1 + leadPct(L, key) / 100;   // 명세 97 §6 리더쉽: 군단장이 전장에 있으면 군단원 AT·DF·AR·DR 가산
  const C = u.army && u.army.court; if (C && C[key]) value *= 1 + C[key] / 100;   // 명세 105 관직: 대장군(AT)·거기장군(DF) 가산
  let got = null; for (const a of S.units) if (a !== u && live(a) && a.team === u.team && dist(a, u) <= AURA_RANGE) { if (a.grow) for (const { aura: G } of a.grow) if (G && !(got && got.has(G)) && G.stats.includes(key) && (!G.cats || G.cats.includes(u.category))) { (got ||= new Set()).add(G); value *= 1 + G.pct / 100; } }   // 같은 병종 성장 오라는 여러 장수가 있어도 한 번만
  return value;
}
const mitigate = (a, d) => a * a / (a + Math.max(0, d));   // 공격 a 가 방어 d 를 만났을 때의 유효 공격 (방어가 같으면 절반)
const phys = (u, t, mul = 1) => Math.max(1, mitigate(combatStat(cur, u, 'atk') * combatStat(cur, u, 'ar') / 100 * mul * (0.85 + cur.rnd() * 0.3) * ftMul(u), combatStat(cur, t, 'df') * DEF_EFF * combatStat(cur, t, 'dr') / 100 * ftDef(t))) * DMG;
function text(S, x, y, s, col, k = 'sys') { S.texts.push({ x, y, s, col, t: 1.0, k }); }   // k: dmg 피해량 / buff 회복·방어·회피·레벨업 등 효과 / sys 안내(항상 표시)
function notice(S, team, text) { S.events.push({ type: 'notice', team, text }); }
function dialogue(S, u, text) { S.events.push({ type: 'dialogue', unitId: u.id, team: u.team, key: u.key, speaker: u.name, text }); }
function buffFx(S, u, glyph, col) { S.fx.push({ kind: 'buff', glyph, x: u.x, y: u.y, r: u.r, col, t: 0.9, max: 0.9 }); }   // 버프·디버프·회복이 걸릴 때 유닛 위에 뜨는 이펙트 (glyph: atk ▲ / guard 방패 / down ▼ / heal +)
// 범위 버프(병종 성장의 aura): 범위에 들어오면 이펙트, 있는 동안은 u.auraOn[이름] 표시. 능력치 계산(combatStat)과 같은 조건.
const AURAS = Object.fromEntries([...Object.values(HERO_GROW), ...Object.values(GROW)].flatMap(t => Object.values(t)).filter(f => f.aura).map(f => [f.name, f]));   // 병종 성장의 오라 (이름 → 효과)
const aurasOf = u => (u.grow || []).map(f => f.name).filter(n => AURAS[n]);
function updateAuras(S) {
  const bearers = S.units.filter(b => live(b) && aurasOf(b).length); if (!bearers.length && !S.units.some(u => u.auraOn && Object.values(u.auraOn).some(Boolean))) return;
  for (const u of S.units) {
    if (!live(u)) { u.auraOn = {}; continue; }
    u.auraOn = u.auraOn || {}; u.auraFxT = u.auraFxT || {};
    for (const [sub, T] of Object.entries(AURAS)) {
      const on = bearers.some(b => b !== u && b.team === u.team && aurasOf(b).includes(sub) && dist(b, u) <= AURA_RANGE && (!T.aura.cats || T.aura.cats.includes(u.category)));
      if (on && !u.auraOn[sub] && S.t - (u.auraFxT[sub] ?? -99) > 3) { buffFx(S, u, T.glyph, T.col); u.auraFxT[sub] = S.t; }
      u.auraOn[sub] = on;
    }
  }
}
// 병종 성장의 발동 버프와 적 피로 디버프
function addBuff(S, u, f, mods, glyph, col) {   // f: 버프를 준 성장 효과. 1차와 2차는 따로 걸리고, 함께 발동해도 글자가 겹치지 않게 높이를 달리한다
  const id = f.id || 'grow' + f.step, b = { id, t: TRAIT_TIME, mods, glyph, col }, old = (u.buffs ||= []).find(x => x.id === id);
  if (old) Object.assign(old, b); else u.buffs.push(b);
  buffFx(S, u, glyph, col); if (!f.id) text(S, u.x, u.y - u.r * (2 + f.step * 2), modsText(mods), col, 'buff');   // 고유 기술은 여러 명에게 걸려 그림만 띄운다
}
function foeFt(S, e, amt) { e.ftDebuffT = TRAIT_TIME; e.ftDebuffAmt = amt; buffFx(S, e, 'down', '#ff9a4a'); text(S, e.x, e.y - e.r * 4, `피로 +${amt}%`, '#ff9a4a', 'buff'); }
function ring(S, x, y, r, col, t = 0.4) { S.fx.push({ kind: 'ring', x, y, r, col, t, max: t }); }
function release(S, u) {   // 점유 중인 칸(출발·도착)을 비운다
  const p = u.mv && u.mv.swap;   // 맞바꾸던 상대가 쓰러지거나 떠나면, 남은 쪽은 그 칸으로 가는 보통 이동으로 바꾸고 도착 칸을 바로 점유한다 (아니면 빈 칸으로 보여 다른 유닛이 겹쳐 들어온다)
  if (p && p.mv && p.mv.swap === u) { p.mv.swap = null; S.occ[ti(p.mv.nx, p.mv.ny)] = p.id; }
  if (S.occ[ti(u.tx, u.ty)] === u.id) S.occ[ti(u.tx, u.ty)] = 0;
  if (u.mv && S.occ[ti(u.mv.nx, u.mv.ny)] === u.id) S.occ[ti(u.mv.nx, u.mv.ny)] = 0;
  u.mv = null;
}
// 레벨업 (원작식, 명세 21): 곱셈 성장 → 가산. 경험치는 "공격을 적중시킨 횟수" 위주(처치·피격·회피 보너스 없음).
// HP +4~6%(1레벨 기준 최대 체력의 가산), 레벨업 차례마다 AT→DF→AR→DR 순서로 한 항목씩(AT·DF 는 1레벨 기준값의 8%, AR·DR 은 역할별 +1~3, 합 4 — 명세 51).
const MAX_LEVEL = 15;   // 명세 125: 이름 있는 장수의 최대 레벨 (전에는 30)
const XP_NEED = lv => lv * 30;
const lvGain = (T, k, w = 1) => Math.max(1, Math.round((T[k] || 0) * 0.08 * w));
// ---------- 마일스톤 (명세 82 B·125): 5·10·15 레벨에 도달하면 한 번씩 추가 성장. 모두 이 프로젝트의 설계값 ----------
// 등급 계수: 기본 성장은 등급에 비례해 절대량이 커지므로 마일스톤은 하위 등급을 살짝 끌어올린다 (같은 비율의 곱이라 절대량 순서는 그대로).
const GRADE_GROWTH = { SS: 0.85, S: 0.9, A: 1, B: 1.1, C: 1.2, D: 1.3 };
const MILESTONE_SCALE = 1;   // 조정 노브: 마일스톤 % 에 곱한다 (밸런스가 어긋나면 0.75 → 0.5)
const MILESTONE_HP_ROLE = { '군사': 0.5, '치유': 0.5 };   // 마법사·치유사는 체력 마일스톤을 절반만 (역할 편중 유지)
// fx: hp·atk·df·ad·md = 1레벨 기준값 대비 비율 / hr = 가산.
// sp·range·mp·r·special·spells 는 어디에도 없다 — 병종 개성 불변. 군사는 AT 마일스톤 제외(평타가 장풍이라 AT 를 쓰지 않는다).
const MILESTONES = [
  { lv: 5, name: '단련', fx: { hp: 0.04, hr: 1 } },
  { lv: 10, name: '방비', fx: { ad: 0.06, md: 0.06 } },
  { lv: 15, name: '주특기', fx: { atk: 0.06, df: 0.06 } },
];
const gradeGrowth = key => GRADE_GROWTH[GRADE[key]] ?? 1;
const hpPct = (key, team = 'player') => (baseHpInfo(key, team).floored ? 1 : gradeGrowth(key)) * MILESTONE_SCALE;   // HP 바닥(병사×1.5)에 걸려 등급이 HP 에 안 들어간 장수는 등급 계수 없이 — 안 그러면 C/D 의 HP 순서가 뒤집힌다
function applyMilestone(st, key, team, ms) {   // st: 능력치 객체(levelStats 의 st · 전투 중 유닛 · 저장된 growth 모두 같은 필드명)
  const T = U[key]; if (T.generic) return st;
  const role = roleOf(key), g = ROLE_GROWTH[role], pct = gradeGrowth(key) * MILESTONE_SCALE, f = ms.fx, gain = (k, v, w = 1) => Math.max(1, Math.round((T[k] || 0) * v * w * pct));
  if (f.hp) st.maxHp += Math.max(1, Math.round(baseMaxHp(key, team) * f.hp * (MILESTONE_HP_ROLE[role] ?? 1) * hpPct(key, team)));
  if (f.atk && role !== '군사') st.atk = Math.round((st.atk + gain('atk', f.atk, g[0])) * 10) / 10;
  if (f.df) st.df = Math.round((st.df + gain('df', f.df, g[1])) * 10) / 10;
  if (f.ad) st.ad += gain('ad', f.ad); if (f.md) st.md += gain('md', f.md);
  if (f.hr) st.hr = Math.min(100, st.hr + f.hr);
  return st;
}
function grantMilestones(st, key, fromLv, toLv, team = 'player') {   // fromLv 초과 ~ toLv(상한) 이하의 마일스톤을 모두 지급 — 옛 저장 소급용 (applyLevelUp 와 같은 내부 함수)
  for (const ms of MILESTONES) if (ms.lv > fromLv && ms.lv <= Math.min(toLv, MAX_LEVEL)) applyMilestone(st, key, team, ms);
  return st;
}
const fmt1 = x => +x.toFixed(1);
for (const ms of MILESTONES) ms.text = key => {   // 레벨업 안내·상세 화면 공용 문구 ("AD·MD +6%"). 같은 값의 능력치는 묶는다
  const role = roleOf(key), pct = gradeGrowth(key) * MILESTONE_SCALE, rows = [];
  for (const [k, v] of Object.entries(ms.fx)) {
    if (k === 'atk' && role === '군사') continue;
    if (k === 'hp') rows.push(['체력', '+' + fmt1(v * 100 * (MILESTONE_HP_ROLE[role] ?? 1) * hpPct(key)) + '%']);
    else if (k === 'atk' || k === 'df' || k === 'ad' || k === 'md') rows.push([STAT_NAME[k], '+' + fmt1(v * 100 * pct) + '%']);
    else rows.push([STAT_NAME[k], '+' + v]);
  }
  const out = []; for (const [label, val] of rows) { const last = out[out.length - 1]; if (last && last[1] === val) last[0] += '·' + label; else out.push([label, val]); }
  return out.map(([label, val]) => label + ' ' + val).join(' · ');
};
function applyLevelUp(st, key, team, lv, hpRate) {   // st: 능력치 객체(maxHp·atk·df·ad·md·aa·hr·ar·dr), lv: 오르기 전 레벨. hpRate: 0.04~0.06
  const T = U[key]; st.maxHp += Math.round(baseMaxHp(key, team) * hpRate);
  const g = ROLE_GROWTH[T.generic ? '검' : roleOf(key)], oi = (lv - 1) % 4, o = ['atk', 'df', 'ar', 'dr'][oi]; st[o] = oi > 1 ? st[o] + g[oi] : Math.round((st[o] + lvGain(T, o, g[oi])) * 10) / 10;   // AT·DF 는 역할 가중, AR·DR 은 역할별 정수 단계
  for (const ms of MILESTONES) if (ms.lv === lv + 1) applyMilestone(st, key, team, ms);   // 명세 82 B: 새 레벨이 마일스톤이면 한 번 지급
  return st;
}
// 레벨 L 시점의 평균 능력치(HP 5%): 적 지역 레벨표(명세 15)가 같은 규칙을 쓰도록 공유
function levelStats(key, team, level, sg = 'C') {
  level = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level) || 1));
  const st = unitStats(key, team, null, sg); st.maxMp = U[key].mp || 0; if (U[key].generic) st.sg = validGrade(sg);
  if (U[key].generic) level = 1;   // 일반 병사는 레벨 없음(명세 54): 병종 기본값 × 등급 배율
  for (let lv = 1; lv < level; lv++) applyLevelUp(st, key, team, lv, 0.05);
  st.maxHp = Math.round(st.maxHp); st.lv = level; return st;
}
function trainGain(key, g, xp, team = 'player') {   // 명세 83 R2: 전략 화면 훈련 경험치 — 저장용 growth(g, 아이템 보정을 뺀 값)를 제자리 수정. 난수 없음(HP 5% 고정), 초과 XP 는 다음 레벨로 이월
  const out = { from: 0, to: 0, add: 0, over: 0, capped: false, ms: [] };
  if (!g || !U[key] || U[key].generic) return out;
  g.lv = clamp(Math.floor(g.lv) || 1, 1, MAX_LEVEL); g.xp = Math.max(0, g.xp || 0); out.from = g.lv;
  if (g.lv >= MAX_LEVEL) { g.xp = 0; out.to = g.lv; out.over = xp; out.capped = true; return out; }
  out.add = xp; g.xp += xp;
  while (g.lv < MAX_LEVEL && g.xp >= XP_NEED(g.lv)) { g.xp -= XP_NEED(g.lv); applyLevelUp(g, key, team, g.lv, 0.05); g.lv++; const ms = MILESTONES.find(m => m.lv === g.lv); if (ms) out.ms.push({ lv: ms.lv, name: ms.name }); }
  if (g.lv >= MAX_LEVEL) { out.over = g.xp; g.xp = 0; out.capped = true; }
  g.maxHp = Math.round(g.maxHp); out.to = g.lv; return out;
}
function gainXp(S, u, n) {
  if (u.dead || u.generic) return;   // 병사는 경험치·레벨업 없음(명세 54)
  if (u.lv >= MAX_LEVEL) { u.xp = 0; return; }
  u.xp += n;
  while (u.lv < MAX_LEVEL && u.xp >= XP_NEED(u.lv)) {   // 레벨업: 능력치 가산 + 부분 회복 (퍼스트퀸4 의 전투 중 레벨업)
    u.xp -= XP_NEED(u.lv); const was = u.maxHp, bonus = k => itemOf(u.item)[k] || 0;
    for (const k of ITEM_STATS) u[k] -= bonus(k);   // 아이템 보정은 빼고 성장시킨 뒤 다시 더한다
    applyLevelUp(u, u.key, u.originTeam, u.lv, 0.04 + S.rnd() * 0.02); u.lv++; if (u.named) u.grow = growNodes(u.key, u.lv);
    for (const k of ITEM_STATS) u[k] += bonus(k);
    u.hp = Math.min(u.maxHp, u.hp + (u.maxHp - was) + 20 * HP_MUL);
    text(S, u.x, u.y - u.r * 4, '레벨 상승', '#ffd34d', 'buff'); S.stats.levelups++;
    const ms = u.team === 'player' && MILESTONES.find(m => m.lv === u.lv);   // 명세 82 B5: 아군 마일스톤 도달 연출 (적은 소음이라 생략)
    if (ms) { text(S, u.x, u.y - u.r * 6.5, `Lv${ms.lv} ${ms.name}${GROW_LV.includes(ms.lv) ? ` · ${growNodes(u.key, u.lv).pop().name}` : ''}`, '#ffd34d', 'sys'); ring(S, u.x, u.y, 46, '#ffd34d', 0.8); }   // 전투를 멈추는 notice 모달은 쓰지 않는다 (QA 명세82: Lv5·10 에 장수 여러 명이 연달아 멈춤) — 필드 글자·링만 else ring(S, u.x, u.y, 30, '#ffd34d', 0.5);
  }
  if (u.lv >= MAX_LEVEL) u.xp = 0;
}
const XP_WIN = 0.5;   // 명세 133: 싸워 얻은 경험치 가운데 이겨야 받는 몫. 이긴 쪽은 예전과 같고, 진 쪽은 절반이다 (설계값)
const gainCombatXp = (S, u, base) => { const n = Math.max(1, Math.round(base * (u.named ? 1.5 : 1))) / BATTLE_X; u.xpWin = (u.xpWin || 0) + n * XP_WIN; gainXp(S, u, n * (1 - XP_WIN)); };
function payWin(S) { for (const u of S.units) if (u.team === (S.over === 'win' ? 'player' : 'enemy') && u.xpWin) { const n = u.xpWin; u.xpWin = 0; gainXp(S, u, n); } }
function tryRout(S, A) {
  if (S.rnd() >= S.routChance) { A.nextRoutCheck = S.t + 15; return false; }
  let fleeing = false; for (const m of A.units) if (live(m) && !m.fanatic) { m.surrenderChecked = false; m.order = { type: 'flee' }; m.path = null; fleeing = true; }
  if (fleeing) A.fleeing = true;
  A.nextRoutCheck = 0; return fleeing;
}
// 군단 퇴각 조건 (적 군단): ① 군단장 사망(die → tryRout) ② 군단장 생명력 RETREAT_HP 이하 → 후퇴 또는 군단장 투항 ③ 군단 전체 생명력 RETREAT_CORPS_HP 이하 → 후퇴.
// ②③ 판정은 12초마다, 확률은 군단장 전투력이 높을수록 낮다(차등). 퇴각이 시작되면 그 군단 소속은 투항 확률이 오른다(hurt).
const RETREAT_HP = 0.1, RETREAT_CORPS_HP = 0.5, RETREAT_CHANCE_SCALE = 0.1, LEADER_SURRENDER = 0.3, SURRENDER_HP = [0.2, 0.5], SURRENDER_CHANCE = [0.25, 0.6];   // 후퇴 확률은 직전 기준의 10%, 투항 확률은 유지
function startRetreat(S, A) { A.routed = true; A.fleeing = true; A.retreatByHp = true; for (const u of A.units) if (live(u)) { u.surrenderChecked = false; u.order = { type: 'flee' }; u.path = null; } }
function tryHpRetreat(S, A) {
  const L = A.leader; if (A.team !== 'enemy' || A.state === 'reserve' || A.routed || !A.initialHp || !L || !live(L) || S.t < A.nextHpRetreatCheck) return false;
  const total = A.units.reduce((n, u) => n + (live(u) ? Math.max(0, u.hp) : 0), 0), leaderLow = L.hp <= L.maxHp * RETREAT_HP, corpsLow = total <= A.initialHp * RETREAT_CORPS_HP;
  if (!leaderLow && !corpsLow) return false;
  if (S.tactics >= 2) { const hp = t => S.units.filter(u => u.team === t && live(u)).reduce((n, u) => n + Math.max(0, u.hp), 0); if (hp('enemy') >= hp('player') * 0.5) return false; }   // 전체 전세가 팽팽하거나 이기고 있으면 후퇴 판정을 하지 않는다 (AI-B-05)
  A.nextHpRetreatCheck = S.t + 12;
  const power = statPower(L), chance = clamp(0.78 - 0.58 * power / (power + 1200), 0.2, 0.78) * S.retreatScale; if (S.rnd() >= chance) return false;
  const why = leaderLow ? '군단장 생명력 ' + Math.round(RETREAT_HP * 100) + '% 이하' : '군단 생명력 ' + Math.round(RETREAT_CORPS_HP * 100) + '% 이하', info = ` · 군단장 전투력 ${Math.round(power)} · 확률 ${Math.round(chance * 100)}%`;
  if (leaderLow && !L.named && S.surrenderSlots > 0 && S.rnd() < LEADER_SURRENDER) { surrender(S, L); startRetreat(S, A); return true; }   // 군단장(일반 병사) 투항은 팝업 없이 결과 화면에서 정리
  startRetreat(S, A); notice(S, 'enemy', `적 ${A.name}가 ${why}로 후퇴합니다.${info}`); return true;
}
function orphanRetreat(S, units, team, label) {   // 군단장이 전사하면 같은 군단 병사들이 후퇴할 수 있다 (확률 = 퇴각 사기 판정, 광신자 제외)
  const list = units.filter(m => live(m) && !retreating(m) && !m.fanatic); if (!list.length) return false;
  if (S.rnd() >= S.routChance) { notice(S, team, `${label} 지휘관을 잃음 — 병사들은 후퇴할 수 있습니다.`); return false; }
  for (const m of list) { m.surrenderChecked = false; m.order = { type: 'flee' }; m.path = null; m.autoCharge = false; }
  notice(S, team, `${label} 지휘관 이탈 — 병사들이 후퇴합니다.`); return true;
}
// 부상 (명세 138, 설계값): 죽을 장수가 등급별 확률 save 로 살아남아 1·2·3턴(확률 stage) 싸우지 못한다. capture: 부상 장수가 든 군단이 졌을 때 포박될 확률
const WOUND = { save: { SS: 0.99, S: 0.97, A: 0.93, B: 0.8, C: 0.65, D: 0.5 }, stage: [0.5, 0.3, 0.2], capture: 0.3, name: ['', '경상', '중상', '치명상'] };
const woundRoll = (key, r1, r2) => r1 >= (WOUND.save[GRADE[key]] || WOUND.save.D) ? 0 : r2 < WOUND.stage[0] ? 1 : r2 < WOUND.stage[0] + WOUND.stage[1] ? 2 : 3;
function die(S, u, killer) {
  if (u.dead) return;
  if (u.named && !U[u.key].synthetic) {
    const captor = killer && killer.team !== u.team ? killer : S.units.find(x => live(x) && x.team !== u.team);
    u.captured = !!captor && S.rnd() < 0.5;
    if (!u.captured) u.wound = woundRoll(u.key, S.rnd(), S.rnd());
    if (u.captured) u.captor = { corps: captor.army.corps, forceId: captor.forceId, team: captor.team };
    const line = (u.team === 'player' ? '아군 ' : '적군 ') + u.name + (u.captured ? '이(가) 포박되었습니다.' : u.wound ? `이(가) 부상으로 물러났습니다. (${WOUND.name[u.wound]} · ${u.wound}턴)` : '이(가) 전사했습니다.');
    let event = S.events.find(e => e.type === 'casualties');
    if (!event) { event = { type: 'casualties', team: 'player', lines: [] }; S.events.push(event); }
    event.lines.push(line);
  }
  u.dead = true; u.hp = 0; S.fx.push({ kind: 'dust', x: u.x, y: u.y, r: u.r, t: 0.7, max: 0.7 }, { kind: 'fall', unitId: u.id, x: u.x, y: u.y, r: u.r, style: u.style, face: u.face, ang: u.hitAng, t: 0.9, max: 0.9 }); release(S, u);
  const ai = u.army.units.indexOf(u); if (ai >= 0) u.army.units.splice(ai, 1); if (u.army.org && !u.army.reformT) u.army.reformT = S.t + LINE.reform;   // 명세 87: 1초 뒤 산 병사로 진형을 다시 짠다 (뒷줄이 앞으로)
  if (u.team === 'player') { S.stats.lost++; S.surrenderSlots++; } else S.stats.kills++;
  if (u.team === 'player' && !u.named) S.stats.soldierLost = (S.stats.soldierLost || 0) + 1;   // 일반 병사 전사: 팝업 없이 결과 화면에서 정리
  else if (u.team === 'enemy' && !u.named) S.stats.soldierKilled = (S.stats.soldierKilled || 0) + 1;
  if (u.team === 'player' && u.isLeader) orphanRetreat(S, u.army.units, 'player', u.army.name);   // 아군 군단장 전사 → 남은 병사 후퇴
  if (u.isLeader && !u.army.routed) {
    u.army.routed = true; text(S, u.x, u.y - 60, u.army.name + (u.captured ? ' 지휘관 포박!' : u.wound ? ' 지휘관 부상!' : ' 지휘관 전사!'), '#ff5a4a');
    if (u.team === 'enemy') {
      const fleeing = tryRout(S, u.army);
      notice(S, 'enemy', fleeing ? '적 ' + u.army.name + '가 후퇴합니다.' : '적 ' + u.army.name + '가 지휘관 없이 전투를 계속합니다.');
    }
  }
}
function surrender(S, u) {
  if (u.named) return false;
  let A = S.armies.find(a => a.team === 'player' && !a.ally && a.corps !== 'surrender' && a.state !== 'support' && a.units.filter(x => !x.dead).length < ARMY_MAX)   // 아직 나오지 않은 지원군에는 들어가지 않는다
    || S.armies.find(a => a.corps === 'surrender' && a.units.filter(x => !x.dead).length < ARMY_MAX);
  if (!A) {
    A = { id: S.armies.length, team: 'player', name: '투항 군단', corps: 'surrender', units: [], leader: null, commander: false, trig: null, support: false, state: 'player', formation: 'block', routed: false, order: 'idle', ctrl: null };
    S.armies.push(A);
  }
  if (u.rep) { const f = S.stats.foeRep || (S.stats.foeRep = { d: 0, t: 0, h: 0, s: 0 }); for (const k in f) f[k] += u.rep[k]; u.rep = null; }   // 투항 전 분량은 적 집계로 옮기고 합류 후 분량만 아군에 남긴다
  const old = u.army, oi = old.units.indexOf(u); if (oi >= 0) old.units.splice(oi, 1);
  if (old.leader === u) { old.leader = null; old.routed = true; S.stats.leaderSurrender = (S.stats.leaderSurrender || 0) + 1; }
  u.team = 'player'; u.army = A; u.isLeader = false; u.order = { type: 'idle' }; u.path = null; u.face = -Math.PI / 2;
  A.units.push(u); if (!A.ctrl) A.ctrl = u; setFormation(A, A.formation); S.surrenderSlots--;
  S.stats.surrendered = (S.stats.surrendered || 0) + 1; return true;   // 일반 병사 투항은 팝업 없이 전투 결과 화면에서 정리
}
// 전투 기여 집계(결과 화면): u.rep = { d 가한 피해, t 받은 피해, h 남에게 준 회복, s 자가 회복 }. 모두 실제 HP 증감분(과다 피해·과회복은 잘림). 집계만 하며 규칙·난수에는 영향 없음.
// d: 적에게 준 피해만(번개 오폭은 d 에서 제외, 맞은 쪽 t 에는 포함) / h: 치유·축복으로 다른 아군을 회복 / s: 자기 자신 회복(치유 대상이 자신인 경우·HR 자연회복). 레벨업 회복은 제외.
const rp = u => u.rep || (u.rep = { d: 0, t: 0, h: 0, s: 0 });
const healFade = S => S.t <= 180 ? 1 : Math.max(0, 1 - 0.8 * (S.t - 180) / 180);   // 명세 134: 3분부터 회복이 약해져 6분에 20%, 6분 45초에 0 — 회복병이 많은 두 군이 끝없이 비기던 것을 푼다 (설계값)
function healTo(from, t, amt) { const was = t.hp; t.hp = Math.min(t.maxHp, t.hp + amt); rp(from)[from === t ? 's' : 'h'] += t.hp - was; }
// 망치와 모루 (명세 118): 맞는 쪽이 바라보는 방향으로 정면·측면·후면을 가른다 (67.5도씩, 붙은 8칸이면 앞 3칸·옆 2칸·뒤 3칸). 술법에는 없다. 수치는 설계값
const SIDE_MUL = [1, 1.25, 1.5], SIDE_NAME = ['', '측면', '후면'], SIDE_COS = Math.cos(Math.PI * 3 / 8);
const sideOf = (t, ang) => { const c = Math.cos(t.face - ang); return c > SIDE_COS ? 0 : c < -SIDE_COS ? 2 : 1; };   // ang: 맞는 쪽에서 본 공격이 온 방향
// ---------- 전술 (명세 137, 모두 설계값) ----------
// 진형 (명세 137·139): 쐐기 > 횡대 > 호위 > 쐐기 로 물린다(edge: 유리하면 주는 피해 ×, 불리하면 ÷). melee·far: 근접·원거리가 주는 피해, take·takeFar: 받는 피해. rush: 쐐기가 맞붙은 뒤 time 초 동안 근접 피해 ×mul (calm 초 동안 근접전이 없었으면 다시 센다). wrap: 횡대의 측면·후면 공격. set: 바꾼 뒤 효과가 없는 초, 그동안 받는 피해 ×open. 기본진은 유불리가 없고, 난전(돌격 명령)에서는 쐐기만 유지된다
const FORM = { edge: 1.1, set: 4, open: 1.15, rush: { mul: 1.4, time: 8, calm: 6 }, wrap: 1.1, beats: { wedge: 'line', line: 'guard', guard: 'wedge' }, melee: { line: 0.95, guard: 0.92 }, far: { line: 1.12, guard: 0.92 }, take: { guard: 0.88 }, takeFar: { wedge: 1.08 } };
const formOf = (S, u) => u.order.melee && u.army.formation !== 'wedge' || S.t < (u.army.formAt || 0) ? 'block' : u.army.formation;
const formEdge = (a, b) => FORM.beats[a] === b ? 1 : FORM.beats[b] === a ? -1 : 0;
const rushing = (S, A) => S.t - A.clashT < FORM.rush.time;
function formMul(S, from, t, side) {
  const a = formOf(S, from), b = formOf(S, t), far = from.range > 0;
  if (!far) for (const A of [from.army, t.army]) { if (!(S.t - A.clashed < FORM.rush.calm)) A.clashT = S.t; A.clashed = S.t; }
  return FORM.edge ** formEdge(a, b) * ((far ? FORM.far : FORM.melee)[a] || 1) * (a === 'wedge' && !far && rushing(S, from.army) ? FORM.rush.mul : 1) * (a === 'line' && side ? FORM.wrap : 1) * (FORM.take[b] || 1) * (far && FORM.takeFar[b] || 1) * (S.t < (t.army.formAt || 0) ? FORM.open : 1);
}
// 방어 태세(정지 명령): 제자리에 선 시간만큼 정면·측면 피해가 준다. 화살·술법에는 far 배만, 후면에는 없다
const BRACE = { cut: 0.4, time: 3, far: 0.5, reach: 3 };
const braceOf = (S, u) => u.order.type !== 'stop' || u.army.order !== 'stop' || u.mv ? 0 : clamp((S.t - Math.max(u.movedAt || 0, u.army.orderT || 0)) / BRACE.time, 0, 1);
// 숲: 화살 피해 감소, 돌진은 숲에 들어가지 못한다, hide 초 동안 싸우지 않고 숨어 있던 사람의 첫 공격(숲을 나와 keep 초 안)은 기습
const WOOD = { arrow: 0.55, ambush: 1.5, hide: 3, keep: 2 };
const inWood = (S, u) => S.map[ti(u.tx, u.ty)] === FOREST;
const strike = (S, u, t, mul) => hurt(S, u, t, phys(u, t, mul), sideOf(t, Math.atan2(u.y - t.y, u.x - t.x)));   // 근접·특수기 한 대
const atHome = (S, u) => !!S.map.gateList && u.team !== S.attacker && fortSide(S, u.ty) <= 0;   // 명세 132: 성 안과 성벽 줄에 있는 수비군
function hurt(S, from, t, dmg, side = 0) {
  if (!live(t) || dmg <= 0) return;
  const opposed = from && from.team !== t.team, tier = opposed ? matchup(from.category, t.category) : 0;
  if (opposed) { const m = classMultiplier(from.category, t.category); dmg *= (m > 1 ? m * MATCHUP_BONUS : m) * growHit(from, t) * SIDE_MUL[side] * formMul(S, from, t, side); if (side < 2) dmg *= 1 - BRACE.cut * braceOf(S, t) * (from.range > 0 ? BRACE.far : 1); if (S.t < from.flankHit) dmg *= FLANK.hit; if (S.t <= from.ambushT) { dmg *= WOOD.ambush; from.ambushT = 0; text(S, from.x, from.y - from.r * 4, '기습!', '#ffd34d', 'buff'); } if (t.team !== S.attacker && (fortSide(S, t.ty) < 0 || onWall(S, t.tx, t.ty)) && fortSide(S, from.ty) > 0) dmg *= GATE.cover - FORT.works.wall * (S.works.wall || 0); if (atHome(S, from)) dmg *= 1 + GATE.home; else if (atHome(S, t)) dmg /= 1 + GATE.home; }
  { const real = Math.min(dmg, t.hp); rp(t).t += real; if (opposed) rp(from).d += real; }
  t.hp -= dmg; t.flash = 0.12; t.lastHurt = S.t;
  if (opposed) gainCombatXp(S, from, 1);
  t.hitState = tier; t.hitDuration = tier > 0 ? 0.24 : tier < 0 ? 0.48 : 0.35; t.hitT = t.hitDuration;
  t.hitMag = clamp(dmg * HP_X / (t.maxHp * 0.06), 0.5, 1.6) * (tier > 0 ? 0.65 : tier < 0 ? 1.35 : 1); t.hitAng = from && from !== t ? Math.atan2(t.y - from.y, t.x - from.x) : cur.rnd() * 6.283;
  S.fx.push({ kind: tier > 0 ? 'guard' : 'spark', x: t.x, y: t.y - t.r * 1.6, ang: t.hitAng, col: tier < 0 ? '#ff654d' : tier > 0 ? '#75d8ff' : '#fff3c0', count: tier < 0 ? 10 : 6, t: 0.24, max: 0.24 });
  if (tier) text(S, t.x, t.y - t.r * 4, tier > 0 ? '상성 방어' : '상성 불리', tier > 0 ? '#75d8ff' : '#ff654d', 'buff');
  if (t.isLeader || dmg >= 18) text(S, t.x, t.y - t.r * 4, Math.round(dmg) + (side ? ' ' + SIDE_NAME[side] : ''), tier < 0 ? '#ff9a32' : tier > 0 ? '#999999' : side ? '#ffd34d' : '#ffffff', 'dmg');
  if (t.team === 'enemy' && !t.named && !t.surrenderChecked && t.hp > 0 && t.hp / t.maxHp <= SURRENDER_HP[+!!t.army.fleeing]) { t.surrenderChecked = true; if (S.surrenderSlots > 0 && S.rnd() < SURRENDER_CHANCE[+!!t.army.fleeing]) surrender(S, t); }
  if (t.hp <= 0) die(S, t, from);
}
function aoe(S, from, x, y, r, fn, col, friendly = false) {   // friendly: 시전자를 뺀 같은 편도 맞는다 (번개)
  ring(S, x, y, r, col, 0.45);
  for (const e of S.units) if (live(e) && e !== from && (friendly || e.team !== from.team) && Math.hypot(e.x - x, e.y - y) <= r + e.r) fn(e);
}
const SHIELD_ARROW_EVADE = { sword: 2.5, spear: 4 };   // 방패병의 화살 회피 배율 (사용자 지정, v0.1.368): 검 방패병 ×2.5 · 창 방패병 ×4
const ARROW_FALLOFF = 0.4;   // 화살 거리 감쇠 최대 40% (사용자 지정, v0.1.371): 쏜 자리에서 맞은 곳까지 거리 ÷ 사거리 에 비례해 줄어 사거리 끝에서 ×0.6
const arrowFalloff = (p, t) => !p.rng ? 1 : 1 - ARROW_FALLOFF * (1 - growSum(p.from, 'fall') / 100) * Math.min(1, Math.hypot(t.x - p.ox, t.y - p.oy) / p.rng);
function arrowHit(S, p, t) {   // 방패: 정면 화살은 정지 중 항상, 이동 중 35%, 측후방은 12% 막는다(명세 97 §7). 회피: 기마는 낮다 (퍼스트퀸4 의 화살 규칙)
  if (!p.sure && t.shield && (Math.cos(t.face - p.a - Math.PI) > 0.2 ? !t.moving || S.rnd() < 0.35 : S.rnd() < SHIELD_SIDE)) { text(S, t.x, t.y - t.r * 4, '방어', '#9aa7b8', 'buff'); ring(S, t.x, t.y, 14, '#cfd3e6', 0.2); return; }
  if (!p.sure && S.rnd() < combatStat(S, t, 'aa') * (t.shield ? SHIELD_ARROW_EVADE[t.category] || 1 : 1) / 100) { text(S, t.x, t.y - t.r * 4, '회피', '#cfd3e6', 'buff'); return; }
  hurt(S, p.from, t, Math.max(1, mitigate(p.atk * (0.85 + S.rnd() * 0.3), combatStat(S, t, 'ad') * (1 - growSum(p.from, 'pierce') / 100) * DEF_EFF * combatStat(S, t, 'dr') / 100 * ftDef(t))) * DMG * (p.dmgMul || 1) * arrowFalloff(p, t) * (inWood(S, t) ? WOOD.arrow : 1), sideOf(t, p.a + Math.PI));
}
function shoot(S, u, tx, ty, mul = 1, spread = 0, extra) {
  const a = Math.atan2(ty - u.y, tx - u.x) + spread;
  S.proj.push({ kind: 'arrow', x: u.x, y: u.y - u.r * 1.4, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, left: u.range * 1.25, ox: u.x, oy: u.y, rng: u.range || 1, atk: combatStat(S, u, 'atk') * combatStat(S, u, 'ar') / 100 * mul * ftMul(u), from: u, team: u.team, a, ...extra });
}
// 타격 시점 (명세 140): 동작의 55%(art.js actionBeat 에서 무기가 닿고 화살이 떠나는 때)에 피해·발사가 일어난다. 그 전에 쓰러지거나 밀리거나 기절하면 공격이 끊긴다
const HIT_AT = 0.55, SWING = 0.28, SKILL = 0.4;
function land(S, u, dur, fn) { S.later.push({ t: dur * HIT_AT, fn: () => { if (live(u) && !(u.stun > 0) && !u.knockQ) fn(); } }); }
const landStrike = (S, u, t, mul) => land(S, u, SWING, () => { if (t.team !== u.team && cheb(u, t) <= 2) strike(S, u, t, mul); });   // 그새 두 칸 넘게 벗어난 적은 빗나간다
function attack(S, u, t) {
  u.face = Math.atan2(t.y - u.y, t.x - u.x);
  if (u.cls === 'mage') { if (!castSpell(S, u, u.spells[0], t.x, t.y)) u.cdT = 0.5; return; }   // 법사의 평타 = 장풍 (MP 소모)
  u.cdT = u.cd; u.attackT = S.t; u.anim = SWING; u.actionKind = 'attack'; tire(u, 'hit');
  if (u.range > 0) land(S, u, SWING, () => shoot(S, u, t.x, t.y)); else { u.foe = t; landStrike(S, u, t); }
}

// ---------- 마법·특수기 ----------
function castSpell(S, u, key, x, y) {
  const sp = SPELL[key]; if (!sp || !live(u) || !u.spells.includes(key) || u.mp < sp.mp || u.cdT > 0 || u.stun > 0 || S.lock[u.team] > 0) return false;
  const ang = Math.atan2(y - u.y, x - u.x), d = Math.min(sp.range, Math.hypot(x - u.x, y - u.y)), px = u.x + Math.cos(ang) * d, py = u.y + Math.sin(ang) * d;
  const shot = o => land(S, u, SKILL, () => S.proj.push({ x: u.x, y: u.y - u.r * 1.4, from: u, team: u.team, a: ang, sp: key, col: sp.col, ...o }));
  if (sp.kind === 'heal') {
    let t = null, bd = 1e9; for (const e of S.units) if (live(e) && e.team === u.team && e.hp < e.maxHp && Math.hypot(e.x - x, e.y - y) < 60 && dist(e, u) <= sp.range) { const r = e.hp / e.maxHp; if (r < bd) { bd = r; t = e; } }
    if (!t || !healFade(S)) return false;
    const heal = Math.round((70 + u.lv * 5) * HP_MUL * (1 + 0.5 * (spellPower(u.generic ? null : u) - 1)) * (1 + skillPct(u, 'heal') / 100) * healFade(S)); healTo(u, t, heal); text(S, t.x, t.y - t.r * 4, '+' + heal, '#7dff9a', 'buff'); ring(S, t.x, t.y, 24, '#7dff9a', 0.4); buffFx(S, t, 'heal', '#7dff9a');
  } else if (sp.kind === 'homing') {   // 장풍: 가까운 적을 쫓아간다 (조준한 곳 가까이에 적이 없으면 직진)
    let tgt = null, bd = 80; for (const e of S.units) if (live(e) && e.team !== u.team) { const dd = Math.hypot(e.x - x, e.y - y); if (dd < bd) { bd = dd; tgt = e; } }
    shot({ kind: 'homing', vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, left: sp.range * 1.5, tgt });
  } else if (sp.kind === 'pierce') shot({ kind: 'pierce', vx: Math.cos(ang) * 460, vy: Math.sin(ang) * 460, left: sp.range * 1.25, hit: new Set() });   // 불새·얼음칼날·회오리바람: 관통
  else if (sp.kind === 'roll') shot({ kind: 'roll', vx: Math.cos(ang) * 260, vy: Math.sin(ang) * 260, left: sp.range * 1.2 });   // 불공: 땅을 구르다 처음 맞은 적에서 터진다
  else if (sp.kind === 'ball') shot({ kind: 'ball', tx: px, ty: py, vx: Math.cos(ang) * 380, vy: Math.sin(ang) * 380 });   // 불꽃탄: 날아가 범위 폭발
  else if (sp.kind === 'wide') {   // 번개: 넓은 범위, 시전자 외 같은 편도 맞는다
    ring(S, px, py, sp.r, 'rgba(255,240,120,.7)', 0.6);
    S.later.push({ t: 0.5, fn: () => aoe(S, u, px, py, sp.r, e => hurt(S, u, e, magicDmg(sp, e, u)), sp.col, true) });
  } else if (sp.kind === 'quake') {   // 지진: 시전자 주위, 약한 피해, 아군은 안 맞는다
    ring(S, u.x, u.y, sp.r, 'rgba(201,165,106,.8)', 0.7);
    S.later.push({ t: 0.3, fn: () => aoe(S, u, u.x, u.y, sp.r, e => hurt(S, u, e, magicDmg(sp, e, u)), sp.col) });
  } else if (sp.kind === 'web') {   // 거미줄: 범위 안 적이 한동안 움직이지 못한다
    ring(S, px, py, sp.r, 'rgba(232,232,232,.8)', 0.5);
    aoe(S, u, px, py, sp.r, e => { e.root = sp.root; e.path = null; text(S, e.x, e.y - e.r * 4, '속박', '#e8e8e8', 'buff'); }, sp.col);
  }
  if (sp.lock) S.lock[u.team] = sp.lock;   // 전체 쿨 마법
  u.mp -= sp.mp; u.cdT = sp.cd * (u.key === 'healer' && sp.kind === 'heal' ? 2 : 1) * (1 - skillPct(u, 'cd') / 100); u.attackT = S.t; u.anim = SKILL; u.actionKind = sp.kind === 'heal' ? 'heal' : 'cast'; u.face = ang; tire(u, 'spell');
  return true;
}
const dir8 = ang => { const k = Math.round(ang / (Math.PI / 4)); return [Math.round(Math.cos(k * Math.PI / 4)) + 0, Math.round(Math.sin(k * Math.PI / 4)) + 0]; };   // 조준각 → 8방향 (+0: -0 방지)
const foeAt = (S, u, tx, ty) => { const o = S.units[S.occ[ti(tx, ty)] - 1]; return o && live(o) && o.team !== u.team ? o : null; };
function lineFoes(S, u, dx, dy, n, fx = true) {   // 정면 직선 n칸의 적 [적, 칸 번호 0..]: 지도 밖·바위에서 끊기고 물은 통과. 걷는 중인 적은 두 칸을 차지하므로 한 번만. fx=false 는 AI 검사용(연출 없음)
  const out = [], seen = new Set();
  for (let i = 0; i < n; i++) {
    const tx = u.tx + (i + 1) * dx, ty = u.ty + (i + 1) * dy; if (!inMap(tx, ty) || S.map[ti(tx, ty)] === ROCK && !height(S, ti(tx, ty))) break;
    if (fx) ring(S, tcx(tx), tcy(ty), 14, '#ffd34d', 0.3); const e = foeAt(S, u, tx, ty); if (e && !seen.has(e)) { seen.add(e); out.push([e, i]); }
  }
  return out;
}
function sweepFoes(S, u, dx, dy, fx = true) {   // 인접 8칸 중 정면 쪽 반평면(dot ≥ 0)의 적 — 항상 5칸
  const out = [], seen = new Set();
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    if ((!ox && !oy) || ox * dx + oy * dy < 0) continue; const tx = u.tx + ox, ty = u.ty + oy; if (!inMap(tx, ty)) continue;
    if (fx) ring(S, tcx(tx), tcy(ty), 14, '#ffd34d', 0.3); const e = foeAt(S, u, tx, ty); if (e && !seen.has(e)) { seen.add(e); out.push([e, 0]); }
  }
  return out;
}
// ---------- 고유 기술의 실행 (명세 144) ----------
const thrustMul = u => (artOf(u) || {}).lens || THRUST_MUL[u.special];
function thrustFoes(S, u, dx, dy, fx = true) {   // 관통창이 닿는 적 [적, 칸 번호]: 한 줄 · 나란한 3줄 · 8방향
  const A = artOf(u) || {}, n = thrustMul(u).length, seen = new Set(), rays = A.star ? [0, 1, 2, 3, 4, 5, 6, 7].map(k => [u, ...dir8(k * Math.PI / 4)]) : A.wide ? [0, 1, -1].map(s => [{ tx: u.tx - dy * s, ty: u.ty + dx * s, team: u.team }, dx, dy]) : [[u, dx, dy]];
  return rays.flatMap(([o, x, y]) => lineFoes(S, o, x, y, n, fx)).filter(([e]) => !seen.has(e) && seen.add(e));
}
function artFoe(S, u, e) {   // 고유 기술에 맞은 적
  const A = artOf(u), F = A && A.foe, k = e.named ? 0.5 : 1; if (!F || !live(e) || e.team === u.team) return;
  if (F.push) knockBack(S, e, Math.sign(Math.round((e.x - u.x) / TILE)), Math.sign(Math.round((e.y - u.y) / TILE)), F.push);
  if (F.stun) e.stun = Math.max(e.stun, F.stun * k);
  if (F.root) { e.root = Math.max(e.root, F.root * k); e.path = null; text(S, e.x, e.y - e.r * 4, '속박', '#e8e8e8', 'buff'); }
  if (F.ft) foeFt(S, e, F.ft);
  if (F.mods) addBuff(S, e, A, F.mods, 'down', '#ff9a4a');
}
function artHit(S, u, e, mul) {   // 특수기 한 대: 고유 기술이면 위력 배율과 맞은 적 효과가 붙는다
  const A = artOf(u); if (!A) return strike(S, u, e, mul);
  const was = e.hp; mul *= (A.mul || 1) * (A.weak && e.hp <= e.maxHp * GROW_WEAK ? A.weak : 1) * (A.duel && e.named ? A.duel : 1) * (A.rage ? 1 + A.rage * (1 - u.hp / u.maxHp) : 1);
  hurt(S, u, e, phys(u, e, mul), A.back ? 2 : sideOf(e, Math.atan2(u.y - e.y, u.x - e.x)));
  if (A.drain) healTo(u, u, (was - Math.max(0, e.hp)) * A.drain / 100 * healFade(S));
  if (A.again && e.dead) u.spT = Math.min(u.spT, A.again);
  artFoe(S, u, e);
}
function passFoes(S, u, q, hit) {   // 천하무쌍: 줄지은 칸 q 에서 첫 빈 칸까지의 적을 모두 친다 → 건너갈 칸 수 (빈 칸이 없으면 0). 한 칸에 한 명은 그대로다
  let k = 0; const foes = []; for (; k < q.length; k++) { const e = foeAt(S, u, q[k].tx, q[k].ty); if (!e) break; foes.push(e); }
  const free = k < q.length && !S.occ[ti(q[k].tx, q[k].ty)]; for (const e of new Set(foes)) hit(e); return free ? k + 1 : 0;
}
function artCast(S, u) {   // 기술이 나가는 순간 한 번: 자신과 둘레 아군
  const A = artOf(u); if (!A) return; text(S, u.x, u.y + u.r * 3, A.name, A.col);   // 이름은 발밑에: 머리 위는 피해 숫자와 겹친다
  if (A.self) addBuff(S, u, A, A.self, A.self.df ? 'guard' : 'atk', A.col);
  const G = A.ally; if (!G) return; ring(S, u.x, u.y, AURA_RANGE, A.col, 0.6);
  for (const e of S.units) if (live(e) && e.team === u.team && dist(e, u) <= AURA_RANGE) {
    if (G.heal) { const h = Math.round(e.maxHp * G.heal / 100 * (1 + skillPct(u, 'heal') / 100) * healFade(S)); healTo(u, e, h); e.ft = Math.max(0, e.ft - G.ft); if (h) text(S, e.x, e.y - e.r * 4, '+' + h, '#7dff9a', 'buff'); buffFx(S, e, 'heal', '#7dff9a'); }
    if (G.mods) addBuff(S, e, A, G.mods, G.mods.atk ? 'atk' : 'guard', A.col);
  }
}
function artEnd(S, u, dx, dy) {   // 기술 끝에 이어지는 공격
  const A = artOf(u), E = A && A.end, W = A && A.arrows, pw = 1 + growSum(u, 'power') / 100; if (!A) return;
  const pose = kind => { u.anim = SKILL; u.actionKind = kind; u.face = Math.atan2(dy, dx); };
  if (E && E.r) { if (E.mul) { pose('spin'); land(S, u, SKILL, () => aoe(S, u, u.x, u.y, E.r, e => artHit(S, u, e, E.mul * pw), A.col)); } else aoe(S, u, u.x, u.y, E.r, e => artFoe(S, u, e), A.col); }
  if (E && E.line) { pose('thrust'); land(S, u, SKILL, () => { for (const [e, i] of lineFoes(S, u, dx, dy, E.line.length)) artHit(S, u, e, E.line[i] * pw); }); }
  if (E && E.sweep) { pose('sweep'); land(S, u, SKILL, () => { for (const [e] of sweepFoes(S, u, dx, dy)) artHit(S, u, e, E.sweep * pw); }); }
  if (W && !A.sure) { const ang = Math.atan2(dy, dx), all = W.step > 0.5; for (let k = 0; k < W.n; k++) shoot(S, u, u.x + Math.cos(ang) * 100, u.y + Math.sin(ang) * 100, W.mul * pw, (k - (all ? 0 : (W.n - 1) / 2)) * W.step, { left: 270, rng: 216 }); }
}
function aimedVolley(S, u, x, y, W, pw) {   // 조준 사격: 가까운 적부터 한 발씩, 적이 모자라면 한 명에게 두 발까지
  const foes = S.units.filter(e => live(e) && e.team !== u.team && dist(u, e) <= u.range).sort((a, b) => dist(u, a) - dist(u, b)).slice(0, W.n);
  for (let k = 0; k < (foes.length ? Math.min(W.n, foes.length * 2) : W.n); k++) { const t = foes[k % (foes.length || 1)]; shoot(S, u, t ? t.x : x, t ? t.y : y, W.mul * pw, t ? 0 : (k - (W.n - 1) / 2) * VOLLEY.step, { sure: true, rng: 0 }); }
}
function castPloy(S, u, x, y) {   // 군사의 계책: 겨눈 곳 둘레의 적에게 술법 피해와 효과. 기력을 쓰지 않고 쿨타임만 있다
  const A = artOf(u); if (!A.r) return; const a = Math.atan2(y - u.y, x - u.x), d = Math.min(SPECIAL.ploy.range, Math.hypot(x - u.x, y - u.y)), px = u.x + Math.cos(a) * d, py = u.y + Math.sin(a) * d;
  const hit = e => {
    const f = A.turn && S.units.find(o => o !== e && live(o) && o.team === e.team && cheb(o, e) <= 1), was = e.hp; hurt(S, u, e, magicDmg(A, e, u) + (f ? phys(f, e, A.turn) : 0)); artFoe(S, u, e);
    if (A.leech) { let w = u; for (const m of S.units) if (live(m) && m.team === u.team && dist(m, u) <= AURA_RANGE && m.hp / m.maxHp < w.hp / w.maxHp) w = m; healTo(u, w, (was - Math.max(0, e.hp)) * A.leech / 100 * healFade(S)); buffFx(S, w, 'heal', '#7dff9a'); }
  };
  for (let i = 0; i < (A.ticks || 1); i++) S.later.push({ t: i * 0.6, fn: () => aoe(S, u, px, py, A.r, hit, A.col) });
}
const inRange = (S, u, x, y, r, own) => S.units.filter(e => live(e) && (own ? e.team === u.team : e.team !== u.team) && Math.hypot(e.x - x, e.y - y) <= r);
function ployAt(S, u) {   // AI 가 계책을 쓸 자리 (없으면 null): 피해형은 적 셋 이상, 지원형은 싸우는 아군 셋 이상, 회복은 다친 아군 셋 이상
  const A = artOf(u), t = nearestEnemy(S, u, SPECIAL.ploy.range); if (!t) return null;
  if (A.r) return inRange(S, u, t.x, t.y, A.r, false).length >= 3 ? [t.x, t.y] : null;
  return inRange(S, u, u.x, u.y, AURA_RANGE, true).filter(e => !A.ally.heal || e.hp < e.maxHp * 0.7).length >= 3 ? [u.x, u.y] : null;
}
function useSpecial(S, u, x, y) {
  if (!live(u) || !u.special || u.spT > 0 || u.stun > 0 || u.dashQ || u.knockQ) return false;
  cur = S; const pushDash = u.special === 'dash' && dashAny(u), art = artOf(u), sp = specialOf(u), pw = 1 + growSum(u, 'power') / 100; let ang = pushDash ? u.face : Math.atan2(y - u.y, x - u.x);
  if (u.special === 'spin') for (let i = 0; i < (art && art.hits || 1); i++) S.later.push({ t: SKILL * (HIT_AT + i), fn: () => { if (!live(u) || u.stun > 0 || u.knockQ) return; if (i) { u.anim = SKILL * (1 - HIT_AT); u.actionKind = 'spin'; } aoe(S, u, u.x, u.y, art && art.r || 80, e => artHit(S, u, e, 2.2 * pw), art ? art.col : '#ffd34d'); } });
  else if (u.special === 'dash') {   // 미는 돌진(dash.any)은 6칸 경로의 적을 밀며 통과, 일반 돌진은 빈 칸으로 최대 6칸
    const dx = Math.round(Math.cos(ang)), dy = Math.round(Math.sin(ang)), storm = !!(art && art.storm), titled = pushDash && !storm, q = []; let cx = u.tx, cy = u.ty;
    if ((!dx && !dy) || u.mv) return false;
    while (q.length < (art && art.len || 6)) { const nx = cx + dx, ny = cy + dy; if (!okTile(S, nx, ny) || S.map[ti(nx, ny)] === FOREST || !diagOk(S, cx, cy, dx, dy)) break; const o = S.units[S.occ[ti(nx, ny)] - 1]; if (o && (!titled && !storm || !live(o) || o.team === u.team)) break; q.push({ tx: nx, ty: ny }); cx = nx; cy = ny; }
    if (!q.length) return false;
    if (storm) { const far = q.findLastIndex(c => foeAt(S, u, c.tx, c.ty)); if (far >= 0) q.length = Math.min(q.length, far + 2); }   // 가장 먼 적의 바로 뒤에서 멈춰 주변을 벤다. 적이 없으면 끝까지 달린다 (명세 146)
    u.dashQ = q; u.dashDir = [dx, dy]; u.dashMoved = 0; u.dashPushes = 0; u.pushDash = titled; u.pierce = storm; u.dashHit = titled || storm ? new Set() : null; ring(S, u.x, u.y, 30, '#7fd0ff', 0.3);
  }
  else if (THRUST_MUL[u.special] || u.special === 'sweep') {   // 격자 특수기: 8방향 정면 직선 관통(thrust/pike) · 전방 180° 5칸(sweep). 아군은 칸만 차지하고 피해 없음
    const [dx, dy] = dir8(ang); ang = Math.atan2(dy, dx);
    const sweep = u.special === 'sweep', lens = thrustMul(u); land(S, u, SKILL, () => { for (const [e, i] of sweep ? sweepFoes(S, u, dx, dy) : thrustFoes(S, u, dx, dy)) artHit(S, u, e, sweep ? SWEEP_MUL : lens[i] * pw * (1 + growSum(u, 'far') * i / 100)); });
  }
  else if (u.special === 'heavy') land(S, u, SKILL, () => shoot(S, u, x, y, 1, 0, { big: true, dmgMul: HEAVY_MUL }));
  else if (u.special === 'ploy') land(S, u, SKILL, () => castPloy(S, u, x, y));
  else if (u.special === 'volley' && art) land(S, u, SKILL, () => aimedVolley(S, u, x, y, art.arrows, pw));
  else if (u.special === 'volley') land(S, u, SKILL, () => { for (let k = 0; k < VOLLEY.n; k++) shoot(S, u, x, y, VOLLEY.mul * pw, (k - (VOLLEY.n - 1) / 2) * VOLLEY.step); });
  else if (u.special === 'bless') { for (const e of S.units) if (live(e) && e.team === u.team && dist(e, u) <= 150) { const h = Math.round(e.maxHp * 0.3 * (1 + skillPct(u, 'heal') / 100) * healFade(S)); healTo(u, e, h); e.ft = Math.max(0, e.ft - 20); text(S, e.x, e.y - e.r * 4, '+' + h, '#7dff9a', 'buff'); buffFx(S, e, 'heal', '#7dff9a'); } ring(S, u.x, u.y, 150, '#7dff9a', 0.6); }
  const after = () => { for (const f of u.grow || []) { const G = f.onSpecial && f.onSpecial[u.special]; if (!G) continue; if (G.self) addBuff(S, u, f, G.self, 'atk', '#ffd34d'); if (G.foeFt) for (const e of S.units) if (live(e) && e.team !== u.team && dist(e, u) <= 100) foeFt(S, e, G.foeFt); } }; if (u.special === 'dash' || u.special === 'bless') after(); else land(S, u, SKILL, after);   // 타격 뒤에 걸린다
  if (art) { if (u.special !== 'dash') land(S, u, SKILL, () => { artCast(S, u); artEnd(S, u, ...dir8(ang)); }); }   // 돌진은 멈춘 자리에서 이어진다 (updateUnit)
  u.spT = sp.cd * (1 - skillPct(u, 'cd') / 100); if (art && art.chain && (u.chained = !u.chained)) u.spT = art.chain;
  if (art && art.storm) { if (!storming(S, u)) { u.stormT = S.t + art.storm; u.stormCd = u.spT; (u.buffs ||= []).push({ id: 'storm', t: art.storm, mods: {}, col: art.col }); buffFx(S, u, 'atk', art.col); } u.spT = art.gap; }
  u.attackT = S.t; u.anim = SKILL; u.actionKind = u.special === 'heavy' ? 'attack' : u.special === 'ploy' ? 'cast' : u.special; u.face = ang; tire(u, 'special');   // heavy: art.js 가 아직 모르는 키라 일반 사격 자세를 재사용(명세 79 §4, 전용 자세는 Codex)
  return true;
}

// ---------- 이동 (한 칸 = 한 명) ----------
const stepDur = (S, u, nx, ny) => TILE * (nx !== u.tx && ny !== u.ty ? 1.414 : 1) / (combatStat(S, u, 'sp') * tileMul(S, nx, ny) * ftMul(u) * (u.order.type === 'flank' ? FLANK.speed : 1));
const isBack = x => x.range > 0 || x.cls === 'cleric';   // 후열: 궁병·법사·성직
function canSwap(S, u, n) {   // 가만히 서 있는(이동·공격·돌진 중이 아니고 적과 맞붙지도 않은) 같은 편이 그 칸에 있으면 자리를 맞바꿔 지나갈 수 있다
  const o = n && S.units[S.occ[ti(n.tx, n.ty)] - 1];
  return o && o !== u && o.team === u.team && live(o) && (o !== o.army.ctrl || (S.auto && !o.manual)) && !(isBack(u) && !isBack(o) && u.order.type !== 'retreat' && u.order.type !== 'flee') &&   // 수동 조작 중인 캐릭터는 AI 가 밀지 못한다
     !o.mv && !o.dashQ && o.anim <= 0 && o.stun <= 0 && !(S.t - o.gateT < 0.5) && !S.units.some(e => live(e) && e.team !== o.team && cheb(o, e) <= 1) && okTile(S, u.tx, u.ty, o) && diagOk(S, u.tx, u.ty, n.tx - u.tx, n.ty - u.ty, u) ? o : null;
}
function beginSwap(S, a, b) {   // 두 유닛이 서로의 칸으로 동시에 이동 (점유표는 도착할 때 한꺼번에 갱신) → 어느 순간에도 한 칸에 둘이 멈춰 있지 않다
  const dur = Math.max(stepDur(S, a, b.tx, b.ty), stepDur(S, b, a.tx, a.ty));
  a.mv = { fx: a.x, fy: a.y, nx: b.tx, ny: b.ty, t: 0, dur, swap: b }; b.mv = { fx: b.x, fy: b.y, nx: a.tx, ny: a.ty, t: 0, dur, swap: a };
  a.face = Math.atan2(b.ty - a.ty, b.tx - a.tx); b.face = a.face + Math.PI; a.stuck = 0; a.movedAt = b.movedAt = S.t; tire(a, 'step'); tire(b, 'step');
}
function beginStep(S, u, nx, ny, dur) {   // 다음 칸을 즉시 점유하고, 출발 칸은 도착할 때까지 유지 → 두 칸을 오가는 동안에도 겹치지 않는다
  u.mv = { fx: u.x, fy: u.y, nx, ny, t: 0, dur: dur || stepDur(S, u, nx, ny) };
  S.occ[ti(nx, ny)] = u.id; if (!u.knockQ) u.face = Math.atan2(ny - u.ty, nx - u.tx); u.stuck = 0; u.movedAt = S.t; tire(u, 'step');
}
const rooted = (S, u) => u.category === 'spear' || formOf(S, u) === 'guard';   // 창병과 호위 진형은 밀리지 않는다
function knockBack(S, u, dx, dy, tiles) {
  if (!live(u) || u.knockQ || rooted(S, u)) return 0;
  const q = []; let x = u.tx, y = u.ty;
  while (q.length < tiles) { const nx = x + dx, ny = y + dy; if (!okTile(S, nx, ny) || S.occ[ti(nx, ny)] || !diagOk(S, x, y, dx, dy)) break; q.push({ tx: nx, ty: ny }); x = nx; y = ny; }
  if (q.length) { u.path = null; u.knockQ = q; }
  return q.length;
}
const DASH_CHAIN_MAX = 3, DASH_CHAIN_DAMAGE = 0.65;
function pushDashLine(S, first, dx, dy, max) {   // 연속 적은 최대 3명만 밀어 돌진 한 번의 피해·전열 붕괴를 제한한다
  max = Math.min(max, DASH_CHAIN_MAX);
  const line = []; let x = first.tx, y = first.ty;
  while (line.length < max) {
    const e = S.units[S.occ[ti(x, y)] - 1]; if (!e || !live(e) || e.team !== first.team || rooted(S, e) || e.mv || e.knockQ) return null;
    line.push(e); const nx = x + dx, ny = y + dy; if (!okTile(S, nx, ny) || !diagOk(S, x, y, dx, dy)) return null;
    if (!S.occ[ti(nx, ny)]) break; x = nx; y = ny;
  }
  const tail = line[line.length - 1], tx = tail.tx + dx, ty = tail.ty + dy; if (line.length === max && S.occ[ti(tx, ty)]) return null;
  for (const e of line) if (S.occ[ti(e.tx, e.ty)] === e.id) S.occ[ti(e.tx, e.ty)] = 0;
  for (let i = line.length - 1; i >= 0; i--) { const e = line[i], nx = e.tx + dx, ny = e.ty + dy; e.path = null; e.mv = { fx: e.x, fy: e.y, nx, ny, t: 0, dur: 0.08 }; S.occ[ti(nx, ny)] = e.id; e.stuck = 0; tire(e, 'step'); }   // 밀려나도 보던 쪽을 본다 (돌아서면 정면 돌진이 후면 공격이 된다)
  return line;
}
function advanceMove(S, u, dt) {
  const m = u.mv; m.t += dt; const p = Math.min(1, m.t / m.dur); u.moving = true;
  u.x = m.fx + (tcx(m.nx) - m.fx) * p; u.y = m.fy + (tcy(m.ny) - m.fy) * p;
  if (p >= 1) {
    const fin = x => { const mm = x.mv; if (!mm.swap && S.occ[ti(x.tx, x.ty)] === x.id) S.occ[ti(x.tx, x.ty)] = 0; x.tx = mm.nx; x.ty = mm.ny; x.mv = null; if (mm.swap) S.occ[ti(x.tx, x.ty)] = x.id; x.x = tcx(x.tx); x.y = tcy(x.ty); };
    const o = m.swap; fin(u); if (o && o.mv && o.mv.swap === u) fin(o);   // 맞바꾸기는 둘이 함께 끝난다
  }
}
function hitGate(S, u, g, byHand) {   // 닫힌 성문 앞: 공격 측은 성문을 친다. 수비 측은 나갈 때 연다 (명세 126): 남은 적이 몇 안 되거나(소탕), 내가 돌격·집중 공격을 명령했거나, 직접 조작한 장수가 밀고 있을 때. 성직자와 나머지 수비 측은 기다린다
  u.gateT = S.t; u.stuck = 0;
  if (u.team !== S.attacker) {
    if (byHand) { if (!(S.t - g.pushT < 0.3)) g.pushAt = S.t; g.pushT = S.t; }
    if (!u.army.relief && (u.army.mop || u.team === 'player' && (u.order.melee || u.order.type === 'attack') || byHand && S.t - g.pushAt >= GATE.push)) return openGate(S, g, false);
  }
  if (u.team !== S.attacker || u.cls === 'cleric') { u.waitT = 0.3; return; }
  const x = clamp(u.x, (g.x0 + 0.5) * TILE, (g.x1 + 0.5) * TILE), y = (g.y0 + 1) * TILE; u.face = Math.atan2(y - u.y, x - u.x); if (u.cdT > 0) return;
  u.cdT = u.cd; u.attackT = S.t; u.anim = SWING; u.actionKind = u.range > 0 ? 'melee' : 'attack'; tire(u, 'hit');
  land(S, u, SWING, () => { if (g.hp <= 0) return; g.hp -= (u.named ? GATE.hero : 1) * (u.range > 0 ? GATE.shot : 1);
  S.fx.push({ kind: 'spark', x, y: y - 14, ang: u.face, col: '#e0b070', count: 6, t: 0.24, max: 0.24 }); if (g.hp <= 0) openGate(S, g, true); });
}
function openGate(S, g, broken) {   // broken: 부서지면 다시 닫히지 않고 양옆 벽도 함께 무너져 틈이 넓어진다
  const wide = broken ? GATE.fall : 0, first = !S.map.gateList.some(o => o.broken); if (!broken) { g.shutHp = g.hp; g.busyT = S.t; } g.hp = 0; g.broken = broken; S.map.breached = true;
  for (let y = S.map.fort[0] - 2; y <= S.map.fort[1] + 2; y++) for (let x = Math.max(0, g.x0 - wide); x <= Math.min(MW - 1, g.x1 + wide); x++) { const i = ti(x, y); if (gateAt(S, i) === g || height(S, i)) { S.map[i] = g.path; S.map.gates.delete(i); S.map.walls.delete(i); S.map.stairs.delete(i); } }
  for (const v of S.units) v.path = null;   // 모두 길을 다시 찾는다
  const x = (g.x0 + g.x1 + 1) / 2 * TILE, y = (g.y0 + 1) * TILE; text(S, x, y - 50, broken ? '성문 파괴!' : '성문 열림', '#ffd34d'); if (!broken) return;
  ring(S, x, y, 90, '#e0b070', 0.6); for (let i = g.x0 - wide; i <= g.x1 + wide; i += 2) S.fx.push({ kind: 'dust', x: tcx(i), y, r: 14, t: 0.7, max: 0.7 });
  if (first) notice(S, S.attacker, S.attacker === 'player' ? '성문을 부쉈습니다! 성 안으로 들어가십시오.' : '성문이 부서졌습니다! 적이 성 안으로 들어옵니다.');
}
const inGate = (g, u, pad) => u.tx >= g.x0 - pad && u.tx <= g.x1 + pad;
const underGate = (S, g) => S.units.filter(u => live(u) && u.team === S.attacker && inGate(g, u, 1) && fortSide(S, u.ty) > 0 && Math.min(Math.abs(u.ty - g.y0), Math.abs(u.ty - g.y0 - 1)) <= 2);   // 성문 바로 앞 두 줄의 공격군
function dropWhy(S, g, kind) {   // 지금 떨어뜨릴 수 없는 까닭 ('' 이면 된다)
  if (!g || g.hp <= 0) return '열린 성문'; if (!(S.drops[kind] > 0)) return '다 씀'; if (S.t < (S.dropAt || 0)) return '준비 중';
  if (!underGate(S, g).length) return '적 없음';
  return S.units.some(u => live(u) && holds(S, u.army) && onWall(S, u.tx, u.ty) && inGate(g, u, FORT.near)) ? '' : '병사 없음';   // 성벽 위에 병사가 있어야 한다
}
const dropGate = (S, kind) => (S.map.gateList || []).map(g => ({ g, why: dropWhy(S, g, kind), n: underGate(S, g).length })).sort((a, b) => !!a.why - !!b.why || (a.g.hp <= 0) - (b.g.hp <= 0) || b.n - a.n)[0];   // 떨어뜨릴 수 있는 성문 가운데 적이 가장 많이 몰린 곳
function drop(S, g, kind) {
  if (S.over || dropWhy(S, g, kind)) return false; cur = S; S.drops[kind]--; S.dropAt = S.t + FORT.cool;
  const x = (g.x0 + g.x1 + 1) / 2 * TILE, y = (S.map.fort[2] > 0 ? g.y0 + 3 : g.y0 - 1) * TILE, w = (g.x1 - g.x0 + 3) * TILE, D = FORT[kind], hit = u => { hurt(S, null, u, u.maxHp * D.dmg * (u.named ? FORT.named : 1)); if (D.stun && live(u)) u.stun = Math.max(u.stun, D.stun * (u.named ? FORT.named : 1)); };
  text(S, x, y - 60, kind === 'rock' ? '낙석!' : '끓는 기름!', '#ffd34d'); S.fx.push({ kind, x, y, w, t: D.t || 0.8, max: D.t || 0.8 });
  if (kind === 'rock') S.later.push({ t: 0.35, fn: () => underGate(S, g).forEach(hit) });
  else for (let t = D.tick; t <= D.t; t += D.tick) S.later.push({ t, fn: () => underGate(S, g).forEach(hit) });
  return true;
}
function manGates(S, dt) {   // 성문 수리와, 사람이 조작하지 않는 수비 측(적·자동 전투)의 낙석·기름
  for (const g of S.map.gateList || []) {
    g.crew = 0; if (g.hp <= 0) continue;
    if (g.hp < g.maxHp * FORT.fix.cap && S.t <= 180) {   // 3분이 지나면 회복처럼 수리도 끝난다 (끝나지 않는 전투를 막는다)
      g.crew = Math.min(FORT.fix.crew, S.units.filter(u => live(u) && holds(S, u.army) && !(u.range > 0) && u.cls !== 'cleric' && u.category !== 'cavalry' && !retreating(u) && !onWall(S, u.tx, u.ty) && inGate(g, u, 1) && Math.min(Math.abs(u.ty - g.y0), Math.abs(u.ty - g.y0 - 1)) <= 5 && fortSide(S, u.ty) <= 0 && S.t - u.attackT > FORT.fix.rest).length);
      g.hp = Math.min(g.maxHp * FORT.fix.cap, g.hp + g.crew * FORT.fix.rate * dt);
    }
    if (S.attacker === 'player' || S.auto) { const n = S.t < (S.dropAt || 0) ? 0 : underGate(S, g).length; if (n >= FORT.ai) drop(S, g, S.drops.rock > 0 && (n < FORT.ai * 1.5 || !S.drops.oil) ? 'rock' : 'oil'); }
  }
  if (S.t >= FORT.relief) {   // 우리 원군: 자동 전투면 바로 나오고, 직접 싸울 때는 '지원'에서 부른다
    const R = S.armies.filter(A => A.relief && A.team === 'player' && A.state === 'support');
    if (S.auto) R.forEach(A => deployArmy(S, A)); else if (R.length && !S.reliefSeen) notice(S, 'player', `원군 ${R.length}군단이 도착했습니다. '지원'에서 후방을 누르면 적의 뒤에 나타납니다.`);
    S.reliefSeen = true;
  }
}
function shutGates(S) {   // 수비 측이 연 성문: 문 앞뒤에 아무도 없고 성 밖에 나간 우리 병사도 없으면 다시 닫는다
  for (const g of S.map.gateList || []) if (g.hp <= 0 && !g.broken) {
    if (S.units.some(u => live(u) && (holds(S, u.army) && (u.army.mop || fortSide(S, u.ty) > 0) || u.tx >= g.x0 - 1 && u.tx <= g.x1 + 1 && u.ty >= g.y0 - 2 && u.ty <= g.y0 + 3))) { g.busyT = S.t; continue; }
    if (S.t - g.busyT < GATE.shut) continue;
    g.hp = g.shutHp; for (const y of [g.y0, g.y0 + 1]) for (let x = g.x0; x <= g.x1; x++) { S.map[ti(x, y)] = ROCK; S.map.gates.set(ti(x, y), g); }
    S.map.breached = S.map.gateList.some(o => o.hp <= 0); for (const v of S.units) v.path = null; text(S, (g.x0 + g.x1 + 1) / 2 * TILE, (g.y0 + 1) * TILE - 50, '성문 닫힘', '#ffd34d');
  }
}
function sidestep(S, u, gx, gy) {   // 앞이 막혔을 때: 목표에 더 가까워지는 빈 인접 칸, 오래 막혔으면 아무 빈 칸
  let best = null, bd = u.stuck > 1.5 ? 1e9 : Math.hypot(u.tx - gx, u.ty - gy);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = u.tx + dx, ny = u.ty + dy; if ((!dx && !dy) || !okTile(S, nx, ny, u) || S.occ[ti(nx, ny)] || !diagOk(S, u.tx, u.ty, dx, dy, u)) continue;
    const d = Math.hypot(nx - gx, ny - gy) + (u.stuck > 1.5 ? cur.rnd() * 2 : 0); if (d < bd) { bd = d; best = { tx: nx, ty: ny }; }
  }
  return best;
}
function hopOver(S, u, gx, gy) {   // 앞이 같은 편으로 막혀 있으면 그 유닛들을 넘어 첫 빈 칸(최대 3칸 앞)으로 건너간다 — 아군끼리는 막고 있어도 이동이 자유롭다
  const p = astar(S, u, gx, gy, true); if (!p || !p.length) return null;
  const k0 = ti(p[0].tx, p[0].ty); if (!S.occ[k0] || !sameTeam(S, u, S.occ[k0])) return null;
  for (let i = 1; i < Math.min(p.length, 3); i++) { const k = ti(p[i].tx, p[i].ty); if (!S.occ[k]) return okTile(S, p[i].tx, p[i].ty, u) ? p[i] : null; if (!sameTeam(S, u, S.occ[k])) return null; }
  return null;
}
function stepToward(S, u, gx, gy) {   // 목표 칸 쪽으로 한 칸 내딛는다 → 'arrived' | 'moving' | 'blocked'
  if (u.tx === gx && u.ty === gy) return 'arrived';
  if (u.waitT > 0 || u.root > 0) return 'blocked';
  const gk = ti(gx, gy), phasing = u.passT > 0, free = n => n && (S.occ[ti(n.tx, n.ty)] === 0 || !!canSwap(S, u, n));
  let nxt = u.pathGoal === gk && u.path && u.path[0] || null, held = false;
  if (!free(nxt)) {
    if (u.repathT > 0 && (u.stuck < 1.5 || S.map.fort)) { u.path = null; nxt = null; held = !!S.map.fort; }   // 재탐색 간격 0.3초 (오래 막혔으면 무시). 성 전투는 성문 앞줄이 길어 넘어가기까지 늘 이 간격을 지킨다
    else {
      u.repathT = 0.3; u.path = astar(S, u, gx, gy, !phasing); u.pathGoal = gk; nxt = u.path && u.path[0];
      if (phasing && u.path) { while (u.path[0] && S.occ[ti(u.path[0].tx, u.path[0].ty)]) u.path.shift(); nxt = u.path[0] || null; }
      if (!free(nxt)) {   // 부분 경로를 받았으면 dyn=false 재탐색은 건너뛴다
        if (!(u.path && u.path.partial)) { const sp = astar(S, u, gx, gy, false), want = sp && sp[0]; nxt = free(want) ? want : null; }
        if (!free(nxt)) nxt = sidestep(S, u, gx, gy); u.path = null;   // 부분 경로의 첫 칸이 막혀 있어도 그대로 밟지 않는다
      }
    }
  }
  const gate = nxt && gateAt(S, ti(nxt.tx, nxt.ty)); if (gate) { hitGate(S, u, gate); return 'blocked'; }
  let hop = false; if (!nxt && !held) { const h = hopOver(S, u, gx, gy); if (h) { nxt = h; hop = true; u.path = null; } }
  if (nxt && S.map.fort && Math.abs(height(S, ti(nxt.tx, nxt.ty)) - height(S, ti(u.tx, u.ty))) > cheb(u, nxt)) nxt = u.path = null;   // 아군을 넘거나 자리를 바꾼 뒤의 옛 길로 계단 옆면을 뛰어오르지 않는다
  if (!nxt) { u.waitT = 0.05 + cur.rnd() * 0.05; u.stuck += u.waitT; return 'blocked'; }
  if (u.path && u.path[0] === nxt) u.path.shift();
  const ally = S.occ[ti(nxt.tx, nxt.ty)] ? canSwap(S, u, nxt) : null;
  if (ally) beginSwap(S, u, ally); else beginStep(S, u, nxt.tx, nxt.ty, phasing || hop ? stepDur(S, u, nxt.tx, nxt.ty) * cheb(u, nxt) : undefined);
  return 'moving';
}
const retreating = u => !!u.order && (u.order.type === 'retreat' || u.order.type === 'flee');   // 후퇴·도주 중: 다른 행동(공격·특수기·마법·이동 입력·집중 공격)을 할 수 없다
function leave(S, u) {   // 후퇴(아군: 출발 시점에 가까운 위·아래 가장자리로 철수, 쪽은 고정 / 적: 위쪽 가장자리 도주) — 도착하면 필드에서 사라진다
  if (u.team === 'player' && !u.order.side) u.order.side = S.attacker === 'player' && fortSide(S, u.ty) > 0 || u.ty >= MH / 2 ? 1 : -1;   // 성 밖의 공격군은 늘 아래(자기 쪽)로. 쪽은 명령 객체에 저장 → 새 명령이면 다시 정한다
  const side = u.team === 'player' ? u.order.side : u.army.relief ? 1 : -1, gy = side < 0 ? 1 : MH - 2;   // 적의 원군은 온 쪽(아래)으로 달아난다
  if (side < 0 ? u.ty <= 1 : u.ty >= MH - 2) {
    release(S, u); u.out = true; u.moving = false;
    if (u.team === 'player') { u.retreated = true; u.leftT = S.t; u.dying = false; u.hp = u.maxHp; u.mp = u.maxMp; u.order = { type: 'idle' }; text(S, u.x, u.y, u.name + ' 철수', '#cfd3e6'); } else { u.fled = true; S.stats.fled++; }   // 명세 97 §1: HP·MP 만 회복, 피로는 전투 밖(턴 휴식)에서만 푼다
    return;
  }
  if (u.team === 'enemy' && !u.named && S.surrenderSlots > 0 && touchedByFoe(S, u) && surrender(S, u)) { text(S, u.x, u.y - u.r * 4, '항복', '#7dff9a', 'buff'); return; }   // 명세 97 §4: 도망병은 아군이 붙으면 항복한다
  u.passT = Math.max(u.passT, 0.3);   // 후퇴는 (아군·적군 모든 군단) 앞을 막은 대상이 있어도 넘어 지나가 이동할 수 있다
  stepToward(S, u, u.tx, gy);
}
function touchedByFoe(S, u) {   // 인접 8칸에 후퇴 중이 아닌 상대편이 있는가
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy || !inMap(u.tx + dx, u.ty + dy)) continue;
    const id = S.occ[ti(u.tx + dx, u.ty + dy)], e = id && S.units[id - 1];
    if (e && live(e) && e.team !== u.team && !retreating(e)) return true;
  }
  return false;
}
function unitRetreat(S, u) {   // 개인 후퇴: 이 장수 한 명만 가장자리로 철수한다. 다시 누르면 취소
  if (!u || !live(u) || u.team !== 'player') return false;
  if (u.order.type === 'retreat' && u.order.solo) { u.order = { type: 'idle' }; u.path = null; text(S, u.x, u.y - u.r * 4, '후퇴 취소', '#cfd3e6', 'buff'); return true; }
  u.order = { type: 'retreat', solo: true }; u.path = null; u.autoCharge = false; notice(S, u.team, u.name + '이(가) 단독으로 후퇴합니다.'); return true;
}

// ---------- 유닛 AI ----------
const SIGHT = 6.5 * TILE, TARGET_SCAN = 8, ENGAGE_LOCK = 3, FOCUS = 8;   // FOCUS: 다친 적일수록 먼저 — 체력을 다 잃은 적은 8칸 가까운 것과 같다 (명세 103, 설계값. 피해가 흩어지면 회복병이 모두 되돌려 전투가 끝나지 않았다)
function nearestEnemy(S, u, maxD) {
  let best = null, bd = maxD;
  for (const e of S.units) { if (!live(e) || e.team === u.team) continue; if (aloft(S, u, e)) continue; const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } }
  let leader = null, ld = Math.min(maxD, bd + 3 * TILE); if (u.named) for (const e of S.units) if (live(e) && e.team !== u.team && e.isLeader) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < ld) { ld = d; leader = e; } }
  return leader || best;
}
function inReach(u, t) { return u.range > 0 ? Math.hypot((u.tx - t.tx) * TILE, (u.ty - t.ty) * TILE) <= u.range : cheb(u, t) <= 1; }   // 근접 = 인접한 8칸
function pickTarget(S, u, maxTiles = TARGET_SCAN, fallback = true) {   // 가까운 교전은 유지하고, 그 밖에서 병종 우선순위와 거리로 고른다
  const aim = new Map(); for (const m of S.units) if (live(m) && m.team === u.team && m.order && m.order.tgt && live(m.order.tgt)) aim.set(m.order.tgt, (aim.get(m.order.tgt) || 0) + 1);
  const candidates = S.units.filter(e => live(e) && e.team !== u.team && !aloft(S, u, e)).map(e => ({ e, d: dist(u, e) / TILE })).filter(x => x.d <= maxTiles), close = candidates.filter(x => x.d <= ENGAGE_LOCK), pool = close.length ? close : candidates;
  const priority = TARGET_PRIORITY[u.category] || {}; let best = null, bp = -1, bs = -1e9;
  for (const { e, d } of pool) {
    const p = priority[e.category] || 0; let sc = -d; if (isBack(e) && d <= 6) sc += 8; sc += FOCUS * (1 - e.hp / e.maxHp); sc += (aim.get(e) || 0) <= 2 ? 3 : -3; if (u.named && e.isLeader) sc += 3;
    if (p > bp || p === bp && sc > bs) { bp = p; bs = sc; best = e; }
  }
  return best || (fallback ? nearestEnemy(S, u, 1e9) : null);
}
function engage(S, u, t, canMove) {
  if (!t || !live(t) || t.team === u.team) return;
  if (canMove && swingRound(S, u, t)) return;
  if (inReach(u, t)) { u.claim = -1; u.face = Math.atan2(t.y - u.y, t.x - u.x); if (u.cdT <= 0) attack(S, u, t); return; }
  if (!canMove) return;
  if (u.range > 0) { stepToward(S, u, t.tx, t.ty); return; }
  const k = freeAdj(S, u, t);   // 근접: 적에게 인접한 빈 칸을 목표로 (다른 유닛이 잡은 칸 제외)
  if (k >= 0) { stepToward(S, u, k % MW, k / MW | 0); return; }
  const alt = openEnemy(S, u, t);
  if (alt) { if (u.order.type === 'charge') { u.order.tgt = alt.target; u.order.tgtT = S.t; } stepToward(S, u, alt.claim % MW, alt.claim / MW | 0); return; }
  u.claim = -1; u.path = null; u.face = Math.atan2(t.y - u.y, t.x - u.x);   // 모든 전투 칸이 차 있으면 뒤에서 기다려 동선을 흔들지 않는다
}
const HAMMER_TIME = 2.5, HAMMER = [4, 1, 0];   // 망치(기병)가 모루에 붙잡힌 적의 정면·측면·후면 칸을 이만큼 먼 것으로 친다 (칸, 설계값)
const pinned = (S, u, t) => S.units.some(v => v !== u && v.team === u.team && live(v) && !(v.range > 0) && cheb(v, t) <= 1);   // 모루: 우리 근접 병사가 이미 붙어 있는 적
function swingRound(S, u, t) {   // 망치: 기병은 모루에 붙잡힌 적을 처음 칠 때 앞쪽이면 옆·뒤 칸으로 돌아 들어간다. HAMMER_TIME 초 안에 못 가거나 길이 막히면 그 자리에서 친다
  const front = k => !sideOf(t, Math.atan2((k / MW | 0) - t.ty, k % MW - t.tx)); if (u.category !== 'cavalry' || u.foe === t || cheb(u, t) !== 1 || !front(ti(u.tx, u.ty)) || !pinned(S, u, t)) return false;
  if (u.swing !== t) { u.swing = t; u.swingT = S.t; } if (S.t - u.swingT > HAMMER_TIME) return false;
  const k = freeAdj(S, u, t); return k >= 0 && !front(k) && stepToward(S, u, k % MW, k / MW | 0) === 'moving';
}
function freeAdj(S, u, t) {
  const ok = k => { const x = k % MW, y = k / MW | 0; return cheb({ tx: x, ty: y }, t) === 1 && okTile(S, x, y, u) && (!S.occ[k] || S.occ[k] === u.id) && !S.units.some(v => v !== u && v.claim === k && v.claimT > S.t - 1 && live(v)); };
  if (u.claim >= 0 && ok(u.claim)) { u.claimT = S.t; return u.claim; }
  let best = -1, bd = 1e9; const hammer = u.category === 'cavalry' && pinned(S, u, t);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue; const x = t.tx + dx, y = t.ty + dy; if (!inMap(x, y)) continue;
    const d = Math.hypot(x - u.tx, y - u.ty) + (hammer ? HAMMER[sideOf(t, Math.atan2(dy, dx))] : 0);
    const k = ti(x, y); if (d < bd && ok(k)) { bd = d; best = k; }
  }
  u.claimT = S.t; return u.claim = best;
}
function openEnemy(S, u, except, max = 8, ok) {   // 현재 적 주변이 가득 찼으면 빈 공격 칸이 있는 가까운 적에게 분산한다
  let target = null, claim = -1, best = max * TILE; u.claim = -1;
  for (const e of S.units) {
    if (!live(e) || e.team === u.team || e === except || aloft(S, u, e) || ok && !ok(e) || dist(u, e) >= best) continue;
    const k = freeAdj(S, u, e); if (k < 0) continue;
    target = e; claim = k; best = dist(u, e);
  }
  u.claim = claim; u.claimT = S.t; return target && { target, claim };
}
// 기본 진형: 창병·검병 전열, 궁병 중열, 군사 후열 — 한 열(가로줄)에 최대 BLOCK_COLS(10)명, 슬롯은 열 안에서 고정(dx -4~5)이라 자리를 못 잡고 오가지 않는다. 기병은 몸통 바깥 좌·우 측면(dx -5·-6… / 6·7…)에 번갈아 선다. 슬롯은 모두 달라야 한다
const BLOCK_COLS = 10, BLOCK_LEFT = -4;
function blockSlots(A, sgn) {
  const body = { front: [], archer: [], military: [] }, flank = [], map = new Map();
  for (const u of A.units) { const c = u.category; if (c === 'cavalry') flank.push(u); else if (c === 'archer') body.archer.push(u); else if (c === 'military') body.military.push(u); else body.front.push(u); }
  let row = 0;
  for (const g of [body.front, body.archer, body.military]) { g.forEach((u, i) => map.set(u, { dx: (i % BLOCK_COLS) + BLOCK_LEFT, dy: sgn * (row + Math.floor(i / BLOCK_COLS)) })); row += Math.ceil(g.length / BLOCK_COLS); }
  const rows = Math.max(1, row);   // 측면 열 길이 = 몸통 깊이
  flank.forEach((u, i) => { const side = i % 2, k = Math.floor(i / 2), col = Math.floor(k / rows); map.set(u, { dx: side ? BLOCK_LEFT + BLOCK_COLS + col : BLOCK_LEFT - 1 - col, dy: sgn * (k % rows) }); });
  return map;
}
function setFormation(A, type) {
  if (!FORMATION_NAME[type]) return false; A.formation = type;
  const list = A.units.some(live) ? A.units.filter(live) : [...A.units];   // 명세 87: 산 병사로만 짠다 (철수한 자리는 뒷줄이 메운다). 아직 아무도 출진하지 않은 지원군은 전원
  const sgn = (A.team === 'player') !== !!A.relief ? 1 : -1, seat = u => isBack(u) ? u.category === 'archer' ? 4 : 5 : type !== 'guard' && u.isLeader ? 0 : u.category === 'cavalry' ? 3 : 2, blockMap = type === 'block' ? blockSlots({ units: list }, sgn) : null;
  if (type !== 'block') list.sort((a, b) => seat(a) - seat(b));   // 명세 139: 쐐기는 대장이 맨 앞·기병이 날개, 횡대는 근접 병사가 앞줄(가운데 대장, 양 끝 기병)이고 궁병·군사가 뒷줄, 호위는 궁병·군사가 뒤
  const front = list.filter(u => !isBack(u)).length, spread = i => i % 2 ? -(i + 1) / 2 : i / 2;
  list.forEach((u, i) => {
    if (type === 'line') u.slot = i < front || !front ? { dx: spread(i), dy: 0 } : { dx: spread(i - front), dy: sgn };
    else if (type === 'wedge') { const row = Math.ceil(i / 2); u.slot = { dx: i ? (i % 2 ? -row : row) : 0, dy: sgn * row }; }
    else if (type === 'guard') { const n0 = list.filter(v => !v.isLeader).indexOf(u), n = n0 + (n0 >= 5 && list.some(v => v.isLeader) ? 1 : 0); u.slot = u.isLeader ? { dx: 0, dy: sgn } : { dx: (n % 4) - 1, dy: sgn * Math.floor(n / 4) }; }
    else u.slot = blockMap.get(u);   // 기본: 병과별 배치
    u.path = null;
  });
  for (const u of list) u.lineFront = !list.some(v => v.slot.dx === u.slot.dx && v.slot.dy === u.slot.dy - sgn);   // 바로 앞 칸에 아군 자리가 없으면 전열
  return true;
}
// 대형: 슬롯 = 앵커 칸 + (자기 슬롯 - 앵커 슬롯). 앵커: 아군 = 조작 캐릭터, 적 = 대장(없으면 가장 전방 슬롯)
function anchorOf(A) {
  if (A.team === 'player') return A.ctrl && live(A.ctrl) ? A.ctrl : null;
  if (A.leader && live(A.leader)) return A.leader;
  let b = null; for (const v of A.units) if (live(v) && (!b || v.slot.dy > b.slot.dy)) b = v; return b;
}
function homeOf(S, u) {
  const a = anchorOf(u.army); if (!a || a === u) return null;
  return { tx: clamp(a.tx + u.slot.dx - a.slot.dx, 0, MW - 1), ty: clamp(a.ty + u.slot.dy - a.slot.dy, 0, MH - 1) };
}
// ---------- 명세 87 진형 교전: 군단 기준점(A.org = 슬롯 (0,0) 칸)을 군단이 함께 옮기고, 병사는 자기 자리 근처에서만 싸운다 ----------
// 플레이어가 내린 돌격 명령(order.melee)만 진형을 풀고 각자 적을 쫓는다. 이름 있는 장수는 진형에 묶이지 않는다. reach: 자기 자리에서 이 칸 수 안의 적만 친다 (전열 3 · 뒷줄 2 · 기병 4) / shoot: 원거리가 사거리 밖 적에게 다가가는 칸 수 / gather: 기준점 전진에 필요한, 자리 1칸 안 병사 비율 / mop: 남은 적이 이 수 이하면 소탕 / spread: 같은 편 군단 기준점이 이 칸 수 안이면 옆으로 비킨다 / edge: 비킬 때 가장자리 여백 / wait: 모이기를 기다리는 최대 초 / wrap·sortie: 접전 중 할 일 없는 보병 / 기병·원거리가 자리를 떠나 노리는 칸 수 (명세 103) (모두 설계값)
const LINE = { reach: 3, reachBack: 2, reachCav: 4, shoot: 3, gather: 0.6, think: 0.25, reform: 1, mop: 3, spread: 10, edge: 7, wait: 2, wrap: 8, sortie: 14 };
const lineHome = (A, u) => ({ tx: clamp(A.org.tx + u.slot.dx, 0, MW - 1), ty: clamp(A.org.ty + u.slot.dy, 0, MH - 1) });
const inLine = (S, u) => u.order.type === 'charge' && !u.order.melee && !u.named && !handCtl(S, u) && !isHealer(u) && u.cls !== 'cleric' && !u.army.mop && (u.team === 'player' || u.army.state === 'advance');   // mop: 남은 적이 적으면 진형을 풀고 쫓는다 (marchArmies)
function standTile(S, h, u) {   // 자리가 물·바위면 가장 가까운 걸을 수 있는 칸 (2칸 안), 없으면 null — 못 가는 칸으로 길찾기를 되풀이하지 않게
  if (!mans(S, u)) u = null;   // 공격 측의 자리는 땅이다
  const ok = (x, y) => okTile(S, x, y, u) && !(S.map.stairs && S.map.stairs.has(ti(x, y)));   // 계단은 비워 둔다
  if (ok(h.tx, h.ty)) return h;
  for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(h.tx + dx, h.ty + dy)) return { tx: h.tx + dx, ty: h.ty + dy };
  return null;
}
function wallPost(S, u) {   // 성을 지키는 군단: 궁병·군사는 성벽 위, 근접 병사는 절반만 오르고, 성문이 WALL.down 아래로 깎이면 계단으로 미리 내려와 막는다. 군단 자리에서 가까운 칸(바깥 줄부터)을 하나씩 맡는다
  const A = u.army, near = u.range > 0 ? 10 : 6; if (!mans(S, u) || A.mop || isHealer(u) || !(u.range > 0) && (S.map.breached || u.slot.dx & 1 || S.map.gateList.some(g => g.hp < g.maxHp * WALL.down))) return u.post = null;
  if (S.t < (u.postT || 0) && (!u.post || onWall(S, u.post.tx, u.post.ty))) return u.post;
  u.postT = S.t + 2; const F = S.map.fort, rows = [0, 1, 2].map(k => F[2] > 0 ? F[1] - k : F[0] + k), want = A.org.tx + u.slot.dx, taken = new Set(); for (const v of S.units) if (v !== u && v.post && live(v)) taken.add(ti(v.post.tx, v.post.ty));
  let best = null, bd = near; rows.forEach((ty, back) => { for (let tx = 0; tx < MW; tx++) { const d = Math.abs(tx - want) + back * 3 - (u.post && u.post.tx === tx && u.post.ty === ty ? 1.5 : 0); if (d < bd && onWall(S, tx, ty) && okTile(S, tx, ty, u) && !taken.has(ti(tx, ty))) { bd = d; best = { tx, ty }; } } });
  return u.post = best;
}
function flankTarget(S, u) {   // 명세 103: 군단은 접전 중인데 자리 근처에 칠 적이 없는 근접 병사의 목표 — 보병은 빈 공격 칸이 있는 가까운 적(전선 끝 감싸기), 기병은 후열(궁병·군사)부터. 0.8초마다 다시 고른다
  if (!u.army.contact || !inLine(S, u)) return u.flank = null;
  if (S.t < (u.flankT || 0)) return u.flank && live(u.flank) && u.flank.team !== u.team ? u.flank : null;
  u.flankT = S.t + 0.8;
  const cav = u.category === 'cavalry', r = cav && openEnemy(S, u, null, LINE.sortie, e => isBack(e) && !beyond(S, u, e)) || openEnemy(S, u, null, cav ? LINE.sortie : LINE.wrap, e => !beyond(S, u, e));
  return u.flank = r ? r.target : null;
}
function fightAtHome(S, u, h, reach) {   // 자리(h)를 지키며 싸운다: 붙은 적은 그 자리에서, 자리 근처 적은 나가서, 그 밖이면 자리로 돌아간다
  if (u.range > 0) {   // 원거리: 사거리 안이면 쏘고, 자리에서 사거리+LINE.shoot 칸 안에 적이 있으면 그만큼만 다가가 쏜다
    const t = pickTarget(S, u, u.range / TILE, false); if (t && inReach(u, t)) { engage(S, u, t, false); return; }
    if (cheb(u, h) <= LINE.shoot) { let n = null, bd = u.range / TILE + LINE.shoot; for (const e of S.units) if (live(e) && e.team !== u.team && !beyond(S, u, e, h)) { const d = Math.hypot(e.tx - h.tx, e.ty - h.ty); if (d < bd) { bd = d; n = e; } } if (n) { stepToward(S, u, n.tx, n.ty); return; } }
    if (u.army.contact && inLine(S, u)) { const n = nearestEnemy(S, u, LINE.sortie * TILE); if (n && !beyond(S, u, n, h)) { stepToward(S, u, n.tx, n.ty); return; } }   // 명세 103: 전선이 옮겨 가 자리에서 닿는 적이 없으면 따라가 쏜다
  }
  else {
    const adj = u.foe && live(u.foe) && u.foe.team !== u.team && cheb(u, u.foe) <= 1 && !aloft(S, u, u.foe) ? u.foe : pickTarget(S, u, 1.5, false); if (adj && cheb(u, adj) <= 1) { engage(S, u, adj, true); return; }   // 모루: 붙은 상대가 있으면 다른 적이 옆에 와도 돌아서지 않는다 (명세 118)
    const R = reach || u.category === 'cavalry' ? reach || LINE.reachCav : u.lineFront ? LINE.reach : LINE.reachBack;
    if (cheb(u, h) <= R + 1) { let t = null, bd = R + 1; for (const e of S.units) if (live(e) && e.team !== u.team && !beyond(S, u, e, h)) { const d = cheb(h, e); if (d < bd || d === bd && t && cheb(u, e) < cheb(u, t)) { bd = d; t = e; } } if (t) { engage(S, u, t, true); return; } }
    const f = flankTarget(S, u); if (f) { engage(S, u, f, true); return; }
  }
  h = standTile(S, h, u); if (!h) return;
  const d = cheb(u, h); if (d > 1 || d && S.map.fort && !diagOk(S, u.tx, u.ty, h.tx - u.tx, h.ty - u.ty, u)) { stepToward(S, u, h.tx, h.ty); return; }   // 바로 옆이어도 높이가 다르거나 모서리에 막혔으면 길을 찾아간다
  if (d === 1 && !S.occ[ti(h.tx, h.ty)] && okTile(S, h.tx, h.ty, u) && diagOk(S, u.tx, u.ty, h.tx - u.tx, h.ty - u.ty, u) && u.root <= 0) beginStep(S, u, h.tx, h.ty);   // 바로 옆 자리는 길찾기 없이 한 걸음. 남이 서 있으면 그대로 둔다 (자리 다툼으로 흔들리지 않게)
}
function formation(S, u, t) {   // 앵커(조작 장수·대장)를 따르는 대형: 앵커는 직접 싸우고, 나머지는 자기 자리 근처에서만 싸운다
  const h = homeOf(S, u), a = anchorOf(u.army), following = u.team === 'player' && a && a.mv;
  if (following && h && cheb(u, h) > 1) { stepToward(S, u, h.tx, h.ty); return; }   // 자유: 조작 장수가 이동 중일 때만 추종을 전투보다 우선한다
  if (!h) { if (t) engage(S, u, t, true); return; }
  fightAtHome(S, u, h);
}
function initOrg(A, m) { let x = 0, y = 0; for (const u of m) { x += u.tx - u.slot.dx; y += u.ty - u.slot.dy; } A.org = { tx: Math.round(x / m.length), ty: Math.round(y / m.length) }; A.lineT = 0; A.movedT = cur ? cur.t : 0; }   // 기준점 = 병사들 (현재 칸 - 자기 슬롯) 평균
function fortLimit(S, A, y) {   // 명세 112: 수비 진형은 성벽 뒤에 서고 side 칸 안의 앞에 같은 편 군단이 있으면 세 줄씩 뒤로 물러 선다 (겹치면 자리다툼으로 병사들이 떤다). 공격 진형은 첫 성문이 부서질 때까지 앞 두 줄만 성 안에 자리를 둔다 (그 자리로 가려고 성문을 친다)
  const F = S.map.fort, hold = holds(S, A); if (A.relief) return y; if (!F || !hold && S.map.breached) return y;
  const s = F[2], reach = Math.max(...A.units.filter(live).map(u => (hold ? s : -s) * u.slot.dy)), edge = s > 0 ? F[0] - (hold ? 1 : 2) : F[1] + (hold ? 1 : 2);
  const ahead = hold ? S.armies.filter(B => B !== A && B.team === A.team && !B.relief && B.org && Math.abs(B.org.tx - A.org.tx) < GATE.side && ((B.org.ty - A.org.ty) * s || A.id - B.id) > 0).length : 0, max = edge - (hold ? s : -s) * reach - s * 3 * ahead;
  return s > 0 ? hold ? Math.min(y, max) : Math.max(y, max) : hold ? Math.max(y, max) : Math.min(y, max);
}
function marchArmies(S) {   // 진형 교전 중인 군단의 기준점: 적과 맞닿으면 멈추고, 병사 60% 가 자리에 있으면 가장 가까운 적 쪽으로 한 칸
  const alive = { player: 0, enemy: 0 }, brawl = { player: 0, enemy: 0 }; for (const u of S.units) if (live(u) || !u.dead && !u.fled && (u.army.state === 'reserve' || u.army.state === 'support' && S.t <= 180)) { alive[u.team]++; if (!isBack(u)) brawl[u.team]++; }   // 아직 오지 않은 예비대·지원군도 센다 — 선발대만 보고 성문을 열고 나가지 않게. 3분이 지나도 부르지 않은 지원군은 안 오는 것으로 본다 (12분을 채우는 판이 있었다)
  if (S.map.fort) { S.map.ground = S.units.some(u => live(u) && u.team !== S.attacker && !onWall(S, u.tx, u.ty)); shutGates(S); }   // ground: 땅에 선 수비병이 있는가
  for (const A of S.armies) {
    const foe = A.team === 'player' ? 'enemy' : 'player'; const hold = !!S.map.fort && holds(S, A), late = S.t > 180; A.mop = (!hold || late || S.map.gateList.some(g => g.broken)) && alive[foe] <= Math.max(LINE.mop, Math.floor(alive[A.team] / 6)) || hold && !brawl[foe] && (late || alive[A.team] > alive[foe]);   // 소탕: 남은 적이 3명 이하이거나 우리 수의 1/6 이하 — 진형 자리만 지키다 끝나지 않는 전투를 막는다. 성을 지키는 쪽(hold)은 성문이 부서지기 전에는 적이 적다고 나가지 않고, 근접 적이 하나도 없고 수가 더 많으면 나간다 (명세 126: 성 밖의 궁병에게 맞고만 있지 않게). 3분이 지나면(late) 회복도 줄어드니 나가서 승부를 낸다
    let m = A.units.filter(u => live(u) && inLine(S, u)); if (!m.length) { A.org = null; A.contact = false; continue; }
    if (A.reformT && S.t >= A.reformT) { A.reformT = 0; setFormation(A, A.formation); }
    if (!A.org) initOrg(A, m);
    if (S.t < (A.lineT || 0)) continue; A.lineT = S.t + LINE.think;
    { const low = m.filter(u => !u.post); if (low.length) m = low; }   // 성벽 위 병사는 군단의 전진을 재촉하거나 막지 않는다
    let foes = S.units.filter(e => live(e) && e.team !== A.team); if (!foes.length) continue; if (A.team === S.attacker && S.map.ground) foes = foes.filter(e => !onWall(S, e.tx, e.ty));
    const melee = m.filter(u => !(u.range > 0)), front = melee.length ? melee : m;
    const contact = front.some(u => { const h = lineHome(A, u); return foes.some(e => melee.length ? cheb(h, e) <= 1 || cheb(u, e) <= 1 : Math.hypot(h.tx - e.tx, h.ty - e.ty) * TILE <= u.range * 0.9); });   // 근접 병사가 있으면 근접 접촉, 원거리뿐이면 사거리에서 멈춘다
    A.contact = contact;
    if (S.t - (A.movedT || 0) < LINE.wait && m.filter(u => cheb(u, lineHome(A, u)) <= 1).length < m.length * LINE.gather) continue;   // 모이기를 기다리되 2초 넘게 멈추지는 않는다 (가장자리에 눌린 자리 등으로 영영 못 모이는 교착 방지)
    const B = (!S.map.fort || !holds(S, A)) && S.armies.find(B => B !== A && B.team === A.team && B.org && Math.abs(B.org.tx - A.org.tx) < LINE.spread && Math.abs(B.org.ty - A.org.ty) < 3);   // 같은 편 군단과 겹치면 옆으로 비켜 전선을 넓힌다 (겹친 두 진형은 자리 다툼만 하고 절반이 놀았다). 성을 지키는 군단은 비키지 않고 뚫린 곳 뒤로 모인다 (fortLimit) — 모두 성벽 뒤 한 줄이라, 비키면 먼 성문의 군단이 끝내 오지 못한다
    if (B) { const sx = Math.sign(A.org.tx - B.org.tx) || (A.id < B.id ? -1 : 1), nx = A.org.tx + sx; if (nx > LINE.edge && nx < MW - 1 - LINE.edge) { A.org = { tx: nx, ty: A.org.ty }; A.movedT = S.t; continue; } }
    if (contact && (!melee.length || front.some(u => { const h = lineHome(A, u); return foes.some(e => cheb(h, e) <= 1 || cheb(u, h) <= LINE.reach && cheb(u, e) <= 1); }))) continue;   // 자리 근처의 접전만 군단을 세운다 — 멀리 나간 병사 한 명이 군단 전체를 묶지 않게 (명세 103)
    let t = null, bd = 1e9; for (const e of foes) { const d = Math.hypot(e.tx - A.org.tx, e.ty - A.org.ty); if (d < bd) { bd = d; t = e; } }
    A.org = { tx: clamp(A.org.tx + Math.sign(t.tx - A.org.tx), 0, MW - 1), ty: fortLimit(S, A, clamp(A.org.ty + Math.sign(t.ty - A.org.ty), 0, MH - 1)) }; A.movedT = S.t;
  }
}
// ---------- 군사 AI (치유 장수의 군단 추종 · 군사의 후열 유지) ----------
const isHealer = u => u.spells.includes('heal') || u.special === 'bless';   // 치유 스킬을 쓰는 장수
const armyMates = u => u.army.units.filter(m => m !== u && live(m));
function centroidTile(list) { let x = 0, y = 0; for (const m of list) { x += m.tx; y += m.ty; } return { tx: Math.round(x / list.length), ty: Math.round(y / list.length) }; }
function kiteFrom(S, u, foe, mates) {   // 가까운 적에게서 한 칸 물러난다 (군단 중심 쪽을 선호). 물러날 칸이 없으면 false
  const c = mates.length ? centroidTile(mates) : null; let best = null, bs = -1e9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue; const nx = u.tx + dx, ny = u.ty + dy; if (!inMap(nx, ny) || !okTile(S, nx, ny, u) || S.occ[ti(nx, ny)] || !diagOk(S, u.tx, u.ty, dx, dy, u)) continue;
    const df = Math.hypot(nx - foe.tx, ny - foe.ty); if (df <= Math.hypot(u.tx - foe.tx, u.ty - foe.ty)) continue;
    const sc = df - (c ? 0.35 * Math.hypot(nx - c.tx, ny - c.ty) : 0); if (sc > bs) { bs = sc; best = { tx: nx, ty: ny }; }
  }
  if (!best) return false; return stepToward(S, u, best.tx, best.ty) === 'moving';
}
function combatKite(S, u) {   // 공격을 마친 쿨타임에만, 심하게 포위됐을 때 전열 쪽으로 한 칸 이탈한다
  if (u.cdT <= 0 || u.kiteT > 0 || S.t - u.attackT > 3) return false;
  const foe = nearestEnemy(S, u, TILE * 2), cover = armyMates(u).filter(m => !isBack(m));
  if (!foe || cheb(u, foe) > 1 || !cover.length) return false;
  const near = S.units.filter(e => live(e) && e.team !== u.team && cheb(u, e) <= 1).length;
  if (near < 3 && u.hp >= u.maxHp * 0.3) return false;
  if (!kiteFrom(S, u, foe, cover)) return false;
  u.kiteT = 4; return true;
}
function healerFollow(S, u) {   // 치유 장수는 명령(정지 포함)과 상관없이 자기 군단을 따라다니며, 공격 사이 위기 때만 한 칸 물러난다
  const mates = armyMates(u); if (!mates.length) return;
  if (combatKite(S, u)) return;
  let w = null, wr = 0.7; for (const m of mates) { const r = m.hp / m.maxHp; if (r < wr) { wr = r; w = m; } }
  if (w) { if (cheb(u, w) > 2) stepToward(S, u, w.tx, w.ty); return; }
  const c = centroidTile(mates); if (cheb(u, c) > 2) stepToward(S, u, c.tx, c.ty);
}
const handCtl = (S, u) => u.team === 'player' && u === u.army.ctrl && (!S.auto || u.manual);   // 플레이어가 직접 조작 중인 유닛 — 돌진 등 특수기를 자동으로 쓰지 않는다
function autoAbilities(S, u, aggressive) {   // 성직자 치유 / 법사 광역 마법 / 특수기 자동 사용 — 썼으면 true
  if (u.cdT > 0 || u.stun > 0) return false;
  if (u.cls === 'cavalry' && u.special === 'dash' && u.spT <= 0 && !handCtl(S, u) && u.order.type !== 'flank' && !(u.order.type === 'stop' && u.army.order === 'stop')) { const any = dashAny(u) || !!(artOf(u) || {}).storm, far = TILE * ((artOf(u) || {}).len || 6), locked = u.order && (u.order.target || u.order.tgt), t = locked && live(locked) && locked.team !== u.team ? (dist(u, locked) <= far ? locked : null) : nearestEnemy(S, u, far);
    if (t && (any || dist(u, t) > TILE * 1.5)) {
      u.face = Math.atan2(t.y - u.y, t.x - u.x); if (useSpecial(S, u, t.x, t.y)) { if (u.order.type === 'charge') { u.order.tgt = t; u.order.tgtT = S.t; } return true; }
    }
  }
  if (u.spells.includes('heal')) {
    let t = null, bd = 0.7; for (const e of S.units) if (live(e) && e.team === u.team && e.hp / e.maxHp < bd && dist(u, e) <= SPELL.heal.range) { bd = e.hp / e.maxHp; t = e; }
    if (t && castSpell(S, u, 'heal', t.x, t.y)) return true;
  }
  if (u.special === 'ploy' && u.spT <= 0 && aggressive && !handCtl(S, u)) { const p = ployAt(S, u); if (p && useSpecial(S, u, ...p)) return true; }
  if (u.cls === 'mage' && aggressive && !S.units.some(e => live(e) && e.team !== u.team && cheb(u, e) <= 1)) {   // 근접 교전 중에는 자동으로 마법을 쓰지 않는다 (원작). 평타(장풍)는 그대로
    const t = nearestEnemy(S, u, 260); if (!t) return false;
    const cnt = (x, y, r, own) => { let c = 0; for (const e of S.units) if (live(e) && e !== u && (own ? e.team === u.team : e.team !== u.team) && Math.hypot(e.x - x, e.y - y) <= r + e.r) c++; return c; };
    const cast = (k, x, y) => { if (!u.spells.includes(k)) return false; if (SPELL[k].lock && S.lockAI[u.team] > 0) return false; const ok = castSpell(S, u, k, x, y); if (ok && SPELL[k].lock) S.lockAI[u.team] = AI_LOCK_GAP; return ok; };
    if (cnt(t.x, t.y, SPELL.thunder.r, false) >= 4 && !cnt(t.x, t.y, SPELL.thunder.r, true) && cast('thunder', t.x, t.y)) return true;   // 번개는 아군이 없을 때만
    if (cnt(u.x, u.y, SPELL.quake.r, false) >= 5 && cast('quake', u.x, u.y)) return true;
    if (cnt(t.x, t.y, SPELL.web.r, false) >= 3 && cast('web', t.x, t.y)) return true;
    if (cnt(t.x, t.y, SPELL.fireball.r, false) >= 2 && cast('fireball', t.x, t.y)) return true;
    if (S.rnd() < 0.35) for (const k of ['phoenix', 'ice', 'tornado', 'roll']) if (cast(k, t.x, t.y)) return true;   // 원작 AI 는 마법을 무작위로 쓴다
  }
  if (u.special && u.spT <= 0 && aggressive) {
    if (u.special === 'bless') { let n = 0; for (const e of S.units) if (live(e) && e.team === u.team && e.hp < e.maxHp * 0.6 && dist(u, e) <= 150) n++; if (n >= 3 && useSpecial(S, u, u.x, u.y)) return true; }
    else if (THRUST_MUL[u.special] || u.special === 'sweep') {   // 맞을 적이 있는 방향으로만 (명세 79 §3.4). 조작 캐릭터는 자동 발동 없음
      const t = !handCtl(S, u) && nearestEnemy(S, u, TILE * 6); if (!t) return false;
      const ta = Math.atan2(t.y - u.y, t.x - u.x);
      if (u.special === 'sweep') { const [dx, dy] = dir8(ta); if (sweepFoes(S, u, dx, dy, false).length && useSpecial(S, u, t.x, t.y)) return true; }
      else { let best = null, bc = 0, bd = 9; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, [dx, dy] = dir8(a), c = thrustFoes(S, u, dx, dy, false).length, ad = Math.abs(Math.atan2(Math.sin(a - ta), Math.cos(a - ta))); if (c > bc || c && c === bc && ad < bd) { bc = c; bd = ad; best = a; } }
        if (best !== null && useSpecial(S, u, u.x + Math.cos(best) * 100, u.y + Math.sin(best) * 100)) return true; }
    }
    else if (u.special !== 'dash' && u.special !== 'ploy') { const t = nearestEnemy(S, u, u.special === 'volley' || u.special === 'heavy' ? u.range : 70); if (t && useSpecial(S, u, t.x, t.y)) return true; }
  }
  return false;
}
function dyingStep(S, u, o) {   // 명세 97 §3 빈사: 이름 있는 장수가 HP 임계 이하면 4칸 안의 적에게서 군단 쪽으로 물러나 멈춰 회복한다 (돌진형·결사·직접 조작·정지/집중/후퇴 명령 제외)
  const tp = TEMPER[u.key];
  if (!u.named || tp === 'rush' || u.fanatic || handCtl(S, u) || (o.type !== 'idle' && o.type !== 'charge')) { u.dying = false; return false; }
  const [lo, hi] = DYING[tp || 'normal'], r = u.hp / u.maxHp;
  if (!u.dying && r <= lo) { u.dying = true; text(S, u.x, u.y - u.r * 4, '빈사', '#ff9a4a', 'buff'); }
  else if (u.dying && r >= hi) u.dying = false;
  if (!u.dying) return false;
  let foe = null, bd = DYING_FLEE + 0.5; for (const e of S.units) if (live(e) && e.team !== u.team) { const d = cheb(u, e); if (d < bd) { bd = d; foe = e; } }
  if (foe && !kiteFrom(S, u, foe, armyMates(u)) && bd <= 1) engage(S, u, foe, false);   // 물러날 칸이 없고 붙어 있으면 맞서 싸운다
  return true;
}
function switchClass(S, A) {   // 명세 97 §8 병종 전환 (군단 단위 토글): 기병 하마 ↔ 승마, 궁병 근접 ↔ 활. 전환할 병종이 없으면 false
  const list = A.units.filter(u => !u.dead && (u.cls === 'cavalry' || (u.cls === 'archer' && (U[u.key].range || 0) > 0))); if (!list.length) return false;
  A.switched = !A.switched; const on = A.switched;
  for (const u of list) {
    const base = U[u.key].special || (u.cls === 'cavalry' ? 'dash' : null);
    if (u.cls === 'cavalry') { u.dismounted = on; u.category = on ? 'sword' : unitCategory(u.key); u.special = on && base === 'dash' ? null : base; }
    else { u.meleeMode = on; u.range = on ? 0 : U[u.key].range || 0; u.special = on && (base === 'heavy' || base === 'volley') ? null : base; }
    u.path = null; if (live(u)) text(S, u.x, u.y - u.r * 4, u.cls === 'cavalry' ? (on ? '하마' : '승마') : (on ? '근접' : '활'), '#cfd3e6', 'buff');
  }
  return true;
}
function promoteIdle(S, u) {   // 자동·동맹의 idle→charge 승격. 이동 중에도 해야 한다: 맞바꾸기를 반복 당하는 병사는 mv 가 계속 켜져 있어 승격 줄에 닿지 못했다
  const o = u.order;
  if (o.type === 'idle' && ((S.auto && u.team === 'player' && !u.manual) || u.army.state === 'advance' || u.army.ally)) { u.order = { type: 'charge' }; u.autoCharge = u.team === 'player' && !u.army.ally; }
}
function lowHp(S, u, f) {   // 체력이 기준 아래로 떨어진 순간 한 번 발동하고, 다시 올라가면 풀린다
  const H = f.hp, flag = 'growTrig' + f.step; if (u.hp > u.maxHp * H.below) { u[flag] = false; return; } if (u[flag]) return;
  u[flag] = true; addBuff(S, u, f, H.mods, H.glyph, H.col); text(S, u.x, u.y - u.r * (3 + f.step * 2), H.text || f.name + ' 발동', H.col, 'buff'); ring(S, u.x, u.y, 36, H.col, 0.5);
}
function dashFoe(S, u, e) { const n = growSum(u, 'dash', 'foeFt'); if (n && live(e)) foeFt(S, e, n); }   // 돌진에 맞은 적의 피로
function knockStep(S, u) { const n = u.knockQ.shift(); if (n && !S.occ[ti(n.tx, n.ty)]) { beginStep(S, u, n.tx, n.ty, 0.08); advanceMove(S, u, 0); } else u.knockQ = null; }
function updateUnit(S, u, dt) {
  u.cdT -= dt; u.spT -= dt; u.root -= dt; u.hitT -= dt; u.flash -= dt; u.anim -= dt; u.waitT -= dt; u.repathT -= dt; u.thinkT -= dt; u.passT -= dt; u.kiteT = (u.kiteT || 0) - dt; u.ftDebuffT -= dt; if (u.buffs) { for (const b of u.buffs) b.t -= dt; u.buffs = u.buffs.filter(b => b.t > 0); } u.moving = false;
  if (u.grow) for (const f of u.grow) if (f.hp) lowHp(S, u, f);
  if (!u.mv && !u.dashQ && !u.knockQ && u.anim <= 0 && u.hitT <= 0 && S.t - u.lastHurt > 3 && u.hp < u.maxHp) healTo(u, u, u.maxHp * combatStat(S, u, 'hr') * 0.001 * dt * (u.dying ? DYING_REGEN : 1) * healFade(S));   // HR: 서 있는 동안 체력이 조금씩 찬다 (빈사 중 ×3, 명세 97 §3)
  if (u.maxMp && u.mp < u.maxMp) u.mp = Math.min(u.maxMp, u.mp + 0.6 * dt);
  u.ft = Math.max(0, u.ft - FT.recover * FT.eff / BATTLE_X * dt);
  if (!inWood(S, u)) u.woodAt = null; else { u.woodAt ??= S.t; if (S.t - Math.max(u.woodAt, u.attackT, u.lastHurt || 0) >= WOOD.hide) u.ambushT = S.t + WOOD.keep; }
  if (u.stormT && S.t >= u.stormT) { u.stormT = 0; u.spT = u.stormCd; }   // 천하무쌍이 끝나면 그때부터 쿨타임
  if (u.cls === 'archer' && u.range > 0 && S.map.fort) u.range = U[u.key].range * (onWall(S, u.tx, u.ty) ? FORT.high : 1);
  if (u.stun > 0) { u.stun -= dt; if (u.mv) advanceMove(S, u, dt); if (!u.mv && u.knockQ) knockStep(S, u); return; }   // 기절해도 내딛던 걸음과 밀림은 끝까지 간다 (칸 사이에 멈추면 미는 쪽 돌진도 멈춘다)
  promoteIdle(S, u);
  if (u.mv) { advanceMove(S, u, dt); if (u.mv) { if (U[u.key].movingShot && !u.dismounted && u.cdT <= 0) { const t = pickTarget(S, u, u.range / TILE, false); if (t) attack(S, u, t); } return; } }   // 기마궁병만 이동 중 사격, 나머지는 도착 후 행동
  if (u.knockQ) return knockStep(S, u);
  if (u.dashQ) {
    const n = u.dashQ[0], o = n && S.units[S.occ[ti(n.tx, n.ty)] - 1];
    if (n && u.pierce && foeAt(S, u, n.tx, n.ty)) {
      const k = passFoes(S, u, u.dashQ, e => { if (u.dashHit.has(e.id)) return; u.dashHit.add(e.id); artHit(S, u, e, (DASH_BASE + DASH_EXTRA) * (1 + growSum(u, 'power') / 100)); dashFoe(S, u, e); ring(S, e.x, e.y, 30, '#7fd0ff', 0.3); });
      if (k) { const to = u.dashQ[k - 1]; u.dashQ.splice(0, k); u.dashMoved += k; beginStep(S, u, to.tx, to.ty, 0.06 * k); advanceMove(S, u, 0); return; }
      u.dashQ.length = 0; return;
    }
    if (n && o && u.pushDash && live(o) && o.team !== u.team) {
      if (u.dashHit.has(o.id) && o.mv) return;
      const line = pushDashLine(S, o, u.dashDir[0], u.dashDir[1], Math.max(1, ((artOf(u) || {}).len || 6) - u.dashMoved)), hit = line || [o], moved = line ? 1 : 0;
      for (let i = 0; i < hit.length; i++) { const e = hit[i]; if (!u.dashHit.has(e.id)) { u.dashHit.add(e.id); artHit(S, u, e, (DASH_BASE + (1 + moved * 0.5) * DASH_EXTRA) * (i ? DASH_CHAIN_DAMAGE : 1) * dashPushMul(u.dashPushes) * (1 + growSum(u, 'power') / 100)); if (moved) u.dashPushes++; dashFoe(S, u, e); ring(S, e.x, e.y, 30, '#7fd0ff', 0.3); } }
      if (!line) u.dashQ.length = 0;
      return;
    }
    if (n && !S.occ[ti(n.tx, n.ty)]) { u.dashQ.shift(); u.dashMoved++; beginStep(S, u, n.tx, n.ty, 0.06); advanceMove(S, u, 0); return; }
    const [dx, dy] = u.dashDir || [Math.round(Math.cos(u.face)), Math.round(Math.sin(u.face))], push = Math.max(1, Math.ceil((u.dashMoved || 1) / 2));
    const titled = u.pushDash || u.pierce; u.dashQ = null; u.pushDash = u.pierce = false; u.dashHit = null; u.passT = 0;
    let pushes = 0;
    if (!titled) aoe(S, u, u.x, u.y, 60, e => { const moved = knockBack(S, e, dx, dy, push); artHit(S, u, e, (DASH_BASE + (1 + moved * 0.5) * DASH_EXTRA) * dashPushMul(pushes) * (1 + growSum(u, 'power') / 100)); if (moved) pushes++; dashFoe(S, u, e); }, '#7fd0ff');
    if (u.grow) for (const f of u.grow) if (f.dash && f.dash.self) addBuff(S, u, f, f.dash.self, f.dash.glyph || 'atk', f.dash.col || '#ffd34d'); artCast(S, u); artEnd(S, u, dx, dy); return;
  }
  let o = u.order;
  if (o.type === 'retreat' || o.type === 'flee') return leave(S, u);
  const ctrl = u === u.army.ctrl && u.team === 'player';
  if (ctrl && (!S.auto || u.manual) && u.ctrlIn && S.t - u.ctrlIn.t < 0.12) { directMove(S, u, u.ctrlIn.dx, u.ctrlIn.dy); return; }   // 직접 조작 중에는 돌진이 자동으로 나가지 않는다 (특수기 버튼으로만)
  if (ctrl && S.auto && !u.manual && o.type === 'stop') o = u.order = { type: 'idle' };   // 자동 전투 중에는 조작 캐릭터도 AI 가 움직인다
  if (o.type === 'charge' && u.autoCharge && !S.auto && !u.army.ally) o = u.order = { type: ctrl ? 'stop' : 'idle' };   // 자동전투를 끄면 자동으로 돌격 중이던 유닛은 평상시로
  if (o.type === 'idle' && ((S.auto && u.team === 'player' && !u.manual) || u.army.state === 'advance' || u.army.ally)) { o = u.order = { type: 'charge' }; u.autoCharge = u.team === 'player' && !u.army.ally; }   // 동맹군은 자동 전투와 무관하게 늘 AI 로 돌격
  const aggressive = u.team === 'enemy' || (S.auto && !u.manual) || o.type === 'charge';
  if (dyingStep(S, u, o)) return;   // 명세 97 §3 빈사: 물러나 대기하며 회복 (특수기·마법도 쓰지 않는다)
  if (autoAbilities(S, u, aggressive)) return;
  if (isHealer(u) && !(u === u.army.ctrl && u.team === 'player' && (u.manual || !S.auto))) { healerFollow(S, u); return; }   // 치유 장수: 항상 군단 추종 (직접 조작 중일 때만 예외)
  if (u.cls === 'cleric') {   // 치유 스킬이 없는 성직자는 직접 싸우지 않고, 정지·고정이 아니면 조작 캐릭터(없으면 대장) 곁을 따라다닌다
    if (o.type !== 'stop') { const c = u.army.ctrl, a = c && c !== u && live(c) ? c : u.army.leader; if (a && a !== u && live(a) && cheb(u, a) > 2) stepToward(S, u, a.tx, a.ty); }
    return;
  }
  if (u.cls === 'mage' && !handCtl(S, u) && combatKite(S, u)) return;
  if (S.tactics >= 1 && u.cls === 'archer' && !u.meleeMode && !handCtl(S, u) && combatKite(S, u)) return;   // 원거리: 사격 후 쿨타임 중 위기일 때만 전열 쪽으로 한 칸 이탈 (3초에 한 번) (AI-B-02)
  if (o.type === 'attack') { if (!o.target || !live(o.target) || o.target.team === u.team) { u.order = { type: 'idle' }; return; } engage(S, u, o.target, true); return; }
  if (inLine(S, u)) { if (!u.army.org) initOrg(u.army, u.army.units.filter(m => live(m) && inLine(S, m))); return fightAtHome(S, u, wallPost(S, u) || lineHome(u.army, u)); }   // 명세 87: 플레이어가 내린 돌격(melee)이 아니면 진형을 지키며 싸운다
  if (o.type === 'charge') {
    if (u.range > 0 && !o.melee && !handCtl(S, u) && u.army.org) { const p = wallPost(S, u); if (p) return fightAtHome(S, u, p); }   // 이름 있는 궁병·군사도 성벽 위에서 쏜다
    const stale = !o.tgt || !live(o.tgt) || o.tgt.team === u.team || aloft(S, u, o.tgt);   // 투항해 같은 편이 된 대상을 계속 노리며 멈춰 서지 않게
    if (!handCtl(S, u)) { const engaged = !stale && dist(u, o.tgt) <= ENGAGE_LOCK * TILE; if (stale || (!engaged && u.thinkT <= 0 && S.t - (o.tgtT || 0) >= 3)) { const n = pickTarget(S, u); if (n && n !== o.tgt) { o.tgt = n; o.tgtT = S.t; } u.thinkT = 0.5; } }   // 가까운 교전 상대는 유지하고, 멀어진 뒤에만 병종 우선순위로 재선정한다
    else if (stale || u.thinkT <= 0) { const n = nearestEnemy(S, u, 1e9); if (stale || (n && dist(u, n) < dist(u, o.tgt) * 0.7)) o.tgt = n; u.thinkT = 0.5; }
    if (o.tgt) engage(S, u, o.tgt, true); return;
  }
  if (o.type === 'flank') return flankMove(S, u);
  if (o.type === 'stop' && !ctrl && u.hold && u.army.order === 'stop') return fightAtHome(S, u, u.hold, BRACE.reach);   // 방어 태세: 자리 둘레 3칸까지만 나가 싸우고 돌아온다
  if (o.type === 'stop') { const t = pickTarget(S, u, u.range > 0 ? u.range / TILE : 1.5, false); if (t) engage(S, u, t, false); return; }   // 정지 중에도 사거리 안에서는 병종 우선순위대로 공격한다
  if (TEMPER[u.key] === 'rush' && !handCtl(S, u)) { const t = pickTarget(S, u, SIGHT / TILE, false); if (t) { engage(S, u, t, true); return; } }   // 명세 97 §5 돌진형: 자유 명령이어도 보이는 적에게 뛰어든다
  formation(S, u, pickTarget(S, u, Math.max(SIGHT, u.range) / TILE, false));   // idle: 시야 안에서는 병종 우선순위대로 싸우고, 적이 없거나 너무 멀어지면 대형 복귀
}

// ---------- 투사체 ----------
function updateProj(S, dt) {
  for (const p of S.proj) {
    if (p.kind === 'homing' && p.tgt && live(p.tgt)) { const a = Math.atan2(p.tgt.y - p.tgt.r * 1.4 - p.y, p.tgt.x - p.x), v = Math.hypot(p.vx, p.vy); p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.a = a; }
    const sx = p.vx * dt, sy = p.vy * dt, st = Math.hypot(sx, sy), sp = p.sp && SPELL[p.sp];
    if (p.kind === 'ball') { if (Math.hypot(p.tx - p.x, p.ty - p.y) <= st + 2) { p.done = true; aoe(S, p.from, p.tx, p.ty, sp.r, e => hurt(S, p.from, e, magicDmg(sp, e, p.from)), sp.col); continue; } }
    else { p.left -= st; if (p.left <= 0) { p.done = true; continue; } }
    p.x += sx; p.y += sy;
    if (p.kind === 'ball') continue;
    { const i = tileOf(p.x, p.y + 12); if (S.map[i] === ROCK && !(S.map.walls && S.map.walls.has(i)) && !height(S, i) && !gateAt(S, i)) { p.done = true; continue; } }   // 바위는 화살·마법을 막는다. 성벽과 성문은 넘어간다 (명세 112)
    for (const e of S.units) {
      if (!live(e) || e.team === p.team || (p.hit && p.hit.has(e))) continue;
      if (Math.hypot(e.x - p.x, e.y - e.r * 1.4 - p.y) < e.r + 4) {
        if (p.kind === 'arrow') { arrowHit(S, p, e); p.done = true; break; }
        if (p.kind === 'pierce') { p.hit.add(e); hurt(S, p.from, e, magicDmg(sp, e, p.from)); continue; }   // 관통
        p.done = true;   // 장풍·불공: 맞은 적에서 끝 (불공은 작은 폭발)
        if (p.kind === 'roll') aoe(S, p.from, e.x, e.y, sp.r, t => hurt(S, p.from, t, magicDmg(sp, t, p.from)), sp.col); else hurt(S, p.from, e, magicDmg(sp, e, p.from));
        break;
      }
    }
  }
  S.proj = S.proj.filter(p => !p.done);
}

// ---------- 적 군단 AI / 종료 판정 ----------
function enemyAI(S) {
  for (const A of S.armies) tryHpRetreat(S, A);
  for (const A of S.armies) if (A.team === 'enemy' && A.routed && A.nextRoutCheck && S.t >= A.nextRoutCheck && tryRout(S, A)) notice(S, 'enemy', '적 ' + A.name + '가 사기 저하로 후퇴합니다.');
  let field = S.units.filter(u => u.team === 'enemy' && live(u)).length; if (S.enemyInit == null) S.enemyInit = field;
  const playerRetreating = S.tactics >= 1 && !S.units.some(u => u.team === 'player' && live(u) && !retreating(u)) && S.units.some(u => u.team === 'player' && live(u));   // 플레이어 전원이 후퇴 중이면 지원군을 보류 (AI-B-04)
  for (const A of S.armies) if (A.team === 'enemy' && A.state === 'reserve') {
    if (playerRetreating) continue;
    if (A.relief) { if (S.t < FORT.relief && field) continue; }   // 원군은 정한 시각에. 성안의 군사가 모두 쓰러졌으면 바로
    else if (A.stagedReserve && S.t < A.reserveAt && !S.armies.some(B => B.team === 'enemy' && B !== A && B.routed)) {
      const early = S.tactics >= 1 && (field < S.enemyInit * 0.6 || S.armies.some(B => B.team === 'enemy' && B.leader && live(B.leader) && S.units.some(p => p.team === 'player' && live(p) && dist(B.leader, p) <= 8 * TILE)));   // 필드 병력이 60% 미만이거나 플레이어가 군단장 8칸 안이면 시간표보다 일찍 투입
      if (!early) continue;
    }
    const ready = A.units.filter(u => !u.dead && !u.fled).length; if (!ready || field + ready > ENEMY_FIELD_MAX) continue;
    field += deployArmy(S, A);
  }
  for (const A of S.armies) {
    if (A.team !== 'enemy' || A.state !== 'wait') continue;
    const tr = A.trig, ref = A.leader || A.units.find(live);
    let go = S.t >= tr.t || (tr.after != null && S.armies[tr.after].routed) || A.units.some(u => live(u) && u.hp < u.maxHp);
    if (!go && ref) for (const e of S.units) if (live(e) && e.team === 'player' && dist(ref, e) < tr.near * TILE) { go = true; break; }
    if (!go && S.map.gateList && S.attacker === 'player') go = S.map.gateList.some(g => g.hp < g.maxHp);   // 명세 112: 성문이 맞으면 모두 나선다
    if (!go && S.map.walls && S.attacker === 'player') { if (S.wokeAt == null && S.armies.some(B => B.team === 'enemy' && B.state === 'advance')) S.wokeAt = S.t; go = S.t > S.wokeAt + 2; }   // 명세 106: 성·관문 수비군은 한 군단이 나서면 2초 뒤 모두 나선다 (하나씩 깨어나면 관문이 들판보다 뚫기 쉽고, 동시에 나서면 너무 어렵다)
    if (!go && ref && S.tactics >= 2) for (const B of S.armies) if (B.team === 'enemy' && B.state === 'advance' && B.leader && live(B.leader) && S.units.some(p => p.team === 'player' && live(p) && dist(B.leader, p) <= 8 * TILE && dist(ref, p) <= 12 * TILE)) { go = true; break; }   // 협공: 다른 군단이 교전 중이고 그 지점이 12칸 안이면 시간표보다 먼저 합류 (AI-B-07)
    // 시작 직후(1초 안) 참전은 멈춤 알림 없이 '진격!' 글자만 — 전투 시작 카드 뒤에 바로 또 누르지 않게
    if (go) { A.state = 'advance'; if (S.t >= 1) notice(S, 'enemy', '적 ' + A.name + '가 참전했습니다.'); if (ref) text(S, ref.x, ref.y - 70, A.name + ' 진격!', '#ff5a4a'); }
  }
}
// 진형 고르기 (명세 137): 적·동맹과, 자동 전투에서 플레이어가 진형을 정하지 않은 군단(A.formSet 없음). 처음에는 제 편성에 맞게, 다음부터는 절반의 확률로 마주 선 군단을 이기는 진형으로. 싸우는 중에도 바꾸지만 절반만큼 드물다
const COUNTER = { line: 'wedge', guard: 'line', wedge: 'guard' };
function formAI(S) {
  for (const A of S.armies) {
    if (A.formSeen !== A.formation) { A.formAt = A.formSeen ? S.t + FORM.set : 0; A.formSeen = A.formation; }
    if (S.tactics < 1 || S.t < (A.formT || 0) || A.team === 'player' && !A.ally && (!S.auto || A.formSet)) continue;
    const m = A.units.filter(live); if (m.length < 4 || A.state === 'wait') continue;
    const foe = facing(S, A), was = A.formation, far = m.filter(u => u.range > 0).length / m.length, want = A.formT == null ? far >= 0.4 ? 'line' : S.rnd() < 0.5 ? 'wedge' : 'guard' : foe && COUNTER[foe.formation] && S.rnd() < 0.5 ? COUNTER[foe.formation] : was;
    A.formT = S.t + (12 + S.rnd() * 8) * (A.contact ? 2 : 1); if (want !== was) { setFormation(A, want); if (foe && S.t > 1) { const u = anchorOf(A); if (u) text(S, u.x, u.y - 70, FORMATION_NAME[want] + ' 진형!', A.team === 'enemy' ? '#ff9a5a' : '#9ad0ff', 'buff'); } }
  }
}
function commanderDialogue(S) {
  for (const A of S.armies) {
    const e = A.team === 'enemy' && A.state === 'advance' && A.leader && live(A.leader) ? A.leader : null; if (!e || S.talked.has(A.id)) continue;
    let p = null, bd = 7 * TILE; for (const P of S.armies) { const l = P.team === 'player' && P.leader && live(P.leader) ? P.leader : null; if (l && dist(e, l) < bd) { bd = dist(e, l); p = l; } }
    if (p) { S.talked.add(A.id); dialogue(S, e, p.name + ', 여기서 승부를 내자!'); dialogue(S, p, '좋다. 정면으로 받아주마!'); }
  }
}
function checkEnd(S) {
  if (!S.fadeWarned && S.t >= 180) { S.fadeWarned = true; if (S.units.some(u => u.cls === 'cleric' && live(u))) notice(S, 'player', '전투가 길어져 회복이 점점 약해집니다.'); }
  if (!S.limitWarned && S.t >= BATTLE_LIMIT - 60) { S.limitWarned = true; notice(S, 'player', `1분 뒤 시간 초과 — ${S.attacker === 'player' ? '우리 군' : '적군'}이 물러납니다.`); }
  const mine = S.units.filter(u => u.team === 'player' && !u.dead && (!u.army.ally || u.army.ownedGuard));   // 아군 도시수비군은 포함하고 다른 세력의 동맹군은 제외
  if (mine.length && !mine.some(u => !u.out && !u.retreated)) {   // 전장에 나온 아군이 없는데 미출진 지원만 남았으면 자동 출진시킨다 (그러지 않으면 전투가 끝나지 않는다)
    for (const A of S.armies) if (A.team === 'player' && (!A.ally || A.ownedGuard) && A.units.some(u => u.out && !u.dead)) deployArmy(S, A, A.ctrl, true);
    if (!S.units.some(u => u.team === 'player' && (!u.army.ally || u.army.ownedGuard) && !u.dead && !u.out && !u.retreated) ) { S.over = 'lose'; if (S.units.some(u => u.team === 'player' && (!u.army.ally || u.army.ownedGuard) && u.retreated)) S.overWhy = 'retreat'; return; }
  }
  if (!mine.length) S.over = 'lose';   // 군단장·군주 전사만으로 즉시 패배하지 않고 생존 병력이 전투를 계속한다
  else if (mine.every(u => u.retreated)) { S.over = 'lose'; S.overWhy = 'retreat'; }   // 살아남은 병력이 모두 후퇴한 군단(후퇴한 장수·병사만 남음)은 패배 처리
  else if (!S.units.some(u => u.team === 'enemy' && !u.dead && !u.fled)) S.over = 'win';
  if (!S.over && S.t >= BATTLE_LIMIT) { const held = S.attacker !== 'player'; if (held) for (const A of S.armies) if (A.team === 'enemy') A.routed = true; S.over = held ? 'win' : 'lose'; S.overWhy = 'timeout'; }   // 수비 측 승리면 적 군단을 routed 로 표시해 finishBattle 에서 직전 도시로 물린다
}
function step(S, dt) {
  if (S.over) return;
  cur = S; S.t += dt; enemyAI(S); commanderDialogue(S); formAI(S); flankArmies(S); marchArmies(S); if (S.map.fort) manGates(S, dt);
  for (const k of ['player', 'enemy']) { if (S.lock[k] > 0) S.lock[k] -= dt; if (S.lockAI[k] > 0) S.lockAI[k] -= dt; }
  for (const A of S.armies) if (A.team === 'player' && (!A.ctrl || !live(A.ctrl))) setCtrl(S, A, A.units.find(live));   // 조작 캐릭터가 쓰러지거나 철수하면 다음 캐릭터로
  const order = S.units.filter(live); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(S.rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const u of order) if (live(u)) updateUnit(S, u, dt);
  updateAuras(S);   // 처리 순서를 매 틱 섞는다 (먼저 만든 군단이 빈 칸을 독점하지 않게)
  updateProj(S, dt);
  for (const l of S.later) { l.t -= dt; if (l.t <= 0) l.fn(); } S.later = S.later.filter(l => l.t > 0);
  for (const f of S.fx) f.t -= dt; S.fx = S.fx.filter(f => f.t > 0);
  for (const x of S.texts) { x.t -= dt; x.y -= 22 * dt; } S.texts = S.texts.filter(x => x.t > 0);
  checkEnd(S); if (S.over) payWin(S);
}

// ---------- 명령 (UI → 시뮬레이션) ----------
const mine = units => units.filter(u => live(u) && u.team === 'player');
function releaseManualControl(S, except) {
  if (!S.auto) return;
  for (const u of S.units) if (u !== except && u.team === 'player' && u.manual) { u.manual = false; u.ctrlIn = null; if (u.order.type !== 'retreat') { u.order = { type: 'charge' }; u.autoCharge = true; u.path = null; } }
}
// 퍼스트퀸4 조작: 군단마다 "조작 캐릭터" 한 명을 직접 움직이고(방향 입력 = 한 칸 이동, 적이 있는 칸으로 밀면 공격), 나머지는 AI + 군단 명령(돌격·정지·후퇴·자유)
function setCtrl(S, A, u) {
  if (!u || !live(u)) return;
  if (A.ctrl === u && u.manual) return;
  releaseManualControl(S, u); if (A.ctrl === u) return;
  const old = A.ctrl; A.ctrl = u; u.manual = false; if (u.order.type !== 'retreat') u.order = { type: S.auto ? 'charge' : 'stop' }; u.ctrlIn = null; u.autoCharge = S.auto; u.path = null;
  if (old && live(old) && old.order.type !== 'retreat') { old.order = S.auto ? { type: 'charge' } : { type: A.order, melee: A.order === 'charge' }; old.ctrlIn = null; old.manual = false; old.autoCharge = S.auto; }   // 풀려난 캐릭터는 군단 명령을 따른다
}
function takeControl(S, u) {
  if (!S.auto || u.team !== 'player' || u !== u.army.ctrl || u.manual) return;
  releaseManualControl(S, u);
  if (live(u)) { u.manual = true; u.ctrlIn = null; if (u.order.type !== 'retreat') { u.order = { type: 'stop' }; u.autoCharge = false; u.path = null; } }   // 조작 장수 본인만 멈춘다
}
function control(S, u, dx, dy) { if (retreating(u)) return; takeControl(S, u); u.ctrlIn = { dx, dy, t: S.t }; }   // 자동 중 수동 입력 시 조작 장수 본인만 멈춘다
function directMove(S, u, dx, dy) {
  if (u.root > 0 || !dx && !dy) return;   // 속박(거미줄) 중에는 걷지 못한다. 방향이 없으면 아래 통과 반복이 끝나지 않는다
  let nx = u.tx + dx, ny = u.ty + dy; u.face = Math.atan2(dy, dx);
  const gate = inMap(nx, ny) && gateAt(S, ti(nx, ny)); if (gate) { cur = S; hitGate(S, u, gate, true); return; }
  let eid = inMap(nx, ny) ? S.occ[ti(nx, ny)] : 0;
  if (eid && u.passT > 0) while (eid && okTile(S, nx + dx, ny + dy, u) && diagOk(S, nx, ny, dx, dy, u)) { nx += dx; ny += dy; eid = S.occ[ti(nx, ny)]; }
  const e = eid && S.units.find(x => x.id === eid);
  if (e && e.team !== u.team && storming(S, u) && diagOk(S, u.tx, u.ty, dx, dy, u)) {   // 천하무쌍: 부딪친 적을 치면서 뒤의 빈 칸으로 빠져나간다
    const q = []; for (let x = u.tx, y = u.ty; q.length < 6 && okTile(S, x + dx, y + dy, u) && diagOk(S, x, y, dx, dy, u);) q.push({ tx: x += dx, ty: y += dy });
    cur = S; const ready = u.cdT <= 0, k = passFoes(S, u, q, v => { if (ready) strike(S, u, v, 1); });
    if (ready) { u.cdT = u.cd; u.anim = SWING; u.actionKind = 'melee'; tire(u, 'hit'); } if (k) beginStep(S, u, q[k - 1].tx, q[k - 1].ty, stepDur(S, u, q[k - 1].tx, q[k - 1].ty) * k * 0.5); return;
  }
  if (e && e.team !== u.team) { if (u.cdT <= 0 && (!dx || !dy || diagOk(S, u.tx, u.ty, dx, dy, u))) { cur = S; u.cdT = u.cd; u.anim = SWING; u.actionKind = 'melee'; tire(u, 'hit'); landStrike(S, u, e, u.range > 0 ? 0.5 : 1); } return; }   // 밀어붙이기 = 공격 (원거리 병종은 약하게)
  if (e && e.team === u.team) { if (canSwap(S, u, { tx: nx, ty: ny })) beginSwap(S, u, e); return; }   // 아군은 자리를 맞바꿔 지나간다
  if (okTile(S, nx, ny, u) && !eid && diagOk(S, u.tx, u.ty, dx, dy, u)) beginStep(S, u, nx, ny, u.passT > 0 ? stepDur(S, u, nx, ny) * cheb(u, { tx: nx, ty: ny }) : undefined);
}
function aimAt(S, u, range) {   // 바라보는 방향 ±55° 안의 가장 가까운 적, 없으면 정면 150px
  let best = null, bd = range;
  for (const e of S.units) { if (!live(e) || e.team === u.team) continue; const d = dist(u, e), a = Math.atan2(e.y - u.y, e.x - u.x); if (d < bd && Math.cos(a - u.face) > 0.57) { bd = d; best = e; } }
  return best ? [best.x, best.y] : [u.x + Math.cos(u.face) * 150, u.y + Math.sin(u.face) * 150];
}
const skills = u => u.special === 'bless' || u.special === 'ploy' ? [...u.spells, u.special] : u.spells;   // 선택 가능한 스킬 목록: 마법 + 축복(초선류)·계책(A급 이상 군사). 선택 인덱스 u.spellSel 은 이 목록 기준
function action(S, u) {   // Space: 선택한 스킬(마법·축복) > 특수기 > (특수기 없는 원거리) 화살
  if (!live(u) || u.stun > 0 || retreating(u)) return false; takeControl(S, u); cur = S;
  const sp = skills(u)[u.spellSel];
  if (sp === 'heal') { let t = null, bd = 1; for (const e of S.units) if (live(e) && e.team === u.team && e.hp / e.maxHp < bd && dist(u, e) <= SPELL.heal.range) { bd = e.hp / e.maxHp; t = e; } return t ? castSpell(S, u, 'heal', t.x, t.y) : false; }
  if (sp === 'bless') return useSpecial(S, u, u.x, u.y);
  if (sp === 'ploy') return useSpecial(S, u, ...aimAt(S, u, SPECIAL.ploy.range));
  if (sp) { const [x, y] = aimAt(S, u, SPELL[sp].range); return castSpell(S, u, sp, x, y); }
  if (u.special) { const [x, y] = aimAt(S, u, u.special === 'volley' || u.special === 'heavy' ? u.range : u.special === 'dash' ? 1e9 : 150); return useSpecial(S, u, x, y); }
  if (u.range > 0 && u.cdT <= 0 && u.cls !== 'mage') { const [x, y] = aimAt(S, u, u.range); u.face = Math.atan2(y - u.y, x - u.x); u.cdT = u.cd; u.anim = SWING; u.actionKind = 'attack'; tire(u, 'hit'); land(S, u, SWING, () => shoot(S, u, x, y)); return true; }
  return false;
}
function selectSpell(u, i) { if (skills(u)[i]) u.spellSel = i; }
function setAuto(S, on) {
  S.auto = on;
  for (const u of S.units) if (live(u) && u.team === 'player') {
    u.manual = false;
    if (on) { u.order = { type: 'charge' }; u.autoCharge = true; u.path = null; }
  }
}
function armyOrder(S, A, type, directCtrl = A.ctrl) {   // 현재 직접 조작 중인 캐릭터만 제외 (후퇴는 전원)
  if (type === 'retreat' && A.order !== 'retreat') notice(S, A.team, (A.team === 'player' ? '아군 ' : '적 ') + A.name + '가 후퇴합니다.');
  A.order = type; A.orderT = S.t; for (const u of A.units) u.hold = type === 'stop' ? { tx: u.tx, ty: u.ty } : null;
  for (const u of A.units) if (live(u) && (u !== directCtrl || type === 'retreat')) { u.order = type === 'charge' ? { type, melee: true } : { type }; u.path = null; u.autoCharge = false; }   // 명세 87: 명령으로 내린 돌격은 진형을 푼다
}
// 우회 (명세 137): 가장 가까운 적 군단의 옆(side: -1 왼쪽, 1 오른쪽)으로 돌아간 뒤 돌격한다. 성벽이 있는 전장에서는 쓰지 못한다
const FLANK = { side: 6, arrive: 5, limit: 25, speed: 1.6, hit: 1.6, time: 10 };   // 걷는 동안 speed 배로 빠르고, 도착한 뒤 time 초 동안 주는 피해 ×hit
const canFlank = S => !S.map.fort && !S.map.walls;
const midOf = A => { const m = A.units.filter(live); return m.length ? centroidTile(m) : null; };
function facing(S, A) {   // 마주 선 적 군단: 전장에 나온 적 군단 가운데 중심이 가장 가까운 것
  const c = midOf(A); let r = null, bd = 1e9; if (c) for (const B of S.armies) { const m = B.team !== A.team && midOf(B); if (m) { const d = Math.hypot(m.tx - c.tx, m.ty - c.ty); if (d < bd) { bd = d; r = B; } } } return r;
}
function flankOrder(S, A, side, directCtrl = A.ctrl) {
  const foe = canFlank(S) && facing(S, A), list = A.units.filter(u => live(u) && u !== directCtrl); if (!foe || !list.length) return false;
  A.order = side < 0 ? 'left' : 'right'; A.orderT = S.t; A.flank = { side, foe, leg: 0 };
  for (const u of list) { u.order = { type: 'flank' }; u.path = null; u.autoCharge = false; u.hold = null; }
  return true;
}
function flankArmies(S) {
  for (const A of S.armies) { const F = A.flank; if (!F) continue; const list = A.units.filter(u => live(u) && u.order.type === 'flank');
    if (!list.length) { A.flank = null; if (A.order === 'left' || A.order === 'right') A.order = 'idle'; continue; }   // 다른 명령을 내렸거나 자동 전투로 바뀌었다
    if (!midOf(F.foe)) F.foe = facing(S, A); const e = F.foe && midOf(F.foe), c = centroidTile(list);
    if (!e || F.leg > 1 || S.t - A.orderT > FLANK.limit) { if (F.leg > 1) for (const u of list) u.flankHit = S.t + FLANK.time; A.flank = null; armyOrder(S, A, 'charge', A.units.find(u => u === A.ctrl && u.order.type !== 'flank')); continue; }
    F.at = { tx: clamp(e.tx + F.side * FLANK.side, 3, MW - 4), ty: clamp(F.leg ? e.ty : Math.round((c.ty + e.ty) / 2), 2, MH - 3) };   // 먼저 옆으로 벌리고, 다음에 적과 나란히 선다
    if (F.leg ? cheb(c, F.at) <= FLANK.arrive : Math.abs(c.tx - F.at.tx) <= FLANK.arrive) F.leg++;
  }
}
function flankMove(S, u) {   // 얻어맞는 중이면 붙은 적과 싸우고, 아니면 군단과 함께 간다
  const F = u.army.flank; if (!F || !F.at) return;
  if (S.t - (u.lastHurt || -9) < 1) { const t = pickTarget(S, u, 1.5, false); if (t) { engage(S, u, t, false); return; } }
  const h = standTile(S, { tx: clamp(F.at.tx + (u.slot.dx >> 1), 0, MW - 1), ty: clamp(F.at.ty + u.slot.dy, 0, MH - 1) }, u) || F.at; if (cheb(u, h) > 0) stepToward(S, u, h.tx, h.ty);
}
function focus(S, A, target) { for (const u of A.units) if (live(u) && u !== A.ctrl && u.cls !== 'cleric' && !retreating(u)) { u.order = { type: 'attack', target }; u.path = null; u.autoCharge = false; } }   // 적을 클릭 = 군단이 그 적에게 집중 공격
const RECALL_X = [20, 19, 21, 18, 22, 17, 23, 16, 24, 15, 25, 14, 26, 13, 27];
const redeployWait = (S, u) => Math.max(0, (u.leftT ?? 0) + REDEPLOY_COOL - S.t);   // 명세 97 §1: 철수 후 재출진까지 남은 초
function recall(S, u, quiet = false, directCtrl = u.army.ctrl, redeploy = false) {   // 아직 참전하지 않은 지원군, 또는 (redeploy) 철수 후 15초가 지난 유닛이 출진한다 (와리가리, 명세 97 §1)
  if (!u.out || u.fled || u.dead || u.team !== 'player') return false;
  if (u.retreated && (!redeploy || redeployWait(S, u) > 0)) return false;
  for (const txs of [RECALL_X.slice(0, 6), RECALL_X.slice(6)]) for (const row of [58, 59, 60, 57, 61, 56]) for (const tx of txs) { const ty = u.army.relief ? MH - 1 - row : row;   // 출진 구역: 중앙에서 좌우로 퍼지며 줄 맞춰 채운다 (본대가 있으면 그 옆으로 비켜 선다)
    if (okTile(S, tx, ty) && !S.occ[ti(tx, ty)]) { u.tx = tx; u.ty = ty; u.x = tcx(tx); u.y = tcy(ty); S.occ[ti(tx, ty)] = u.id; u.out = false; u.retreated = false; u.order = u === directCtrl ? { type: 'stop' } : { type: u.army.order, melee: u.army.order === 'charge' }; u.path = null; if (u === (directCtrl || u.army.leader)) text(S, u.x, u.y - 40, u.army.name + ' 출진', '#7dff9a'); if (!quiet) notice(S, 'player', '아군 ' + u.name + ' 참전!'); return true; }
  }
  return false;
}
const reliefWait = (S, A) => A.relief && A.state === 'support' && S.units.some(u => live(u) && u.team === A.team) ? Math.max(0, FORT.relief - S.t) : 0;   // 원군이 닿기까지 남은 초. 성을 지키던 군사가 모두 쓰러졌으면 바로 온다
function enterCity(S, A, ctrl) {   // 원군이 될 우리 군단을 뒤로 돌리지 않고 바로 성 안으로 들인다
  if (!A.relief || A.state !== 'support') return 0; A.relief = false; setFormation(A, A.formation);
  const n = deployArmy(S, A, ctrl, true); if (!n) { A.relief = true; setFormation(A, A.formation); } return n;
}
function deployArmy(S, A, directCtrl = A.ctrl, quiet = false, redeploy = false) {   // redeploy: 철수한 유닛 재출진 — 이미 전장에 있는 군단원의 명령은 건드리지 않는다
  let count = 0; if (reliefWait(S, A) > 0) return 0;
  if (A.team === 'player') {
    const rested = A.hungry || 0;
    if (redeploy && A.order === 'retreat') A.order = 'idle';   // 후퇴 명령으로 빠진 군단이 다시 나오자마자 또 후퇴하지 않게
    for (const u of A.units) if (recall(S, u, true, directCtrl, redeploy)) count++;
    if (count && rested) { for (const u of A.units) u.ft = Math.min(FT.max, u.ft + rested); A.hungry = 0; }   // 군량이 모자란 지원군은 나오면서 지친다 (명세 121)
    if (count && redeploy) { if (A.state === 'support') A.state = 'player'; if (!A.ctrl || !live(A.ctrl)) setCtrl(S, A, A.leader && live(A.leader) ? A.leader : A.units.find(live)); setFormation(A, A.formation); }
    else if (count) {
      A.state = A.support ? 'player' : 'advance'; A.order = A.support ? 'idle' : 'charge';
      for (const u of A.units) if (live(u)) { u.order = { type: A.support && !S.auto ? 'idle' : 'charge', melee: !S.auto }; u.autoCharge = A.support && S.auto; }   // 명세 87: 자동 전투면 진형으로, 수동이면 화면의 '돌격'(난전) 그대로
      if (!A.ctrl || !live(A.ctrl)) setCtrl(S, A, A.leader && live(A.leader) ? A.leader : A.units.find(live));   // 조작 대상이 없으면 군단 전환 때 아무도 못 움직인다
      setFormation(A, A.formation);
    }
  } else {
    for (const u of A.units) {
      if (!u.out || u.dead || u.fled) continue;
      for (let k = 0; k < 120; k++) {
        const row = 3 + Math.floor(S.rnd() * 4), ty = A.relief ? MH - 1 - row : row, tx = 3 + Math.floor(S.rnd() * (MW - 6));
        if (!okTile(S, tx, ty) || S.occ[ti(tx, ty)]) continue;
        u.tx = tx; u.ty = ty; u.x = tcx(tx); u.y = tcy(ty); S.occ[ti(tx, ty)] = u.id; u.out = false; u.reserve = false; u.order = { type: 'charge' }; u.path = null; count++; break;
      }
    }
    if (count) { A.state = 'advance'; setFormation(A, A.formation); }
  }
  if (count && A.relief) { if (A.team === 'enemy' || S.auto) notice(S, A.team, `${A.team === 'player' ? '아군' : '적'} 원군 ${A.name}이(가) ${A.team === 'player' ? '적의' : '우리'} 뒤에 나타났습니다!`); }
  else if (count && !quiet) notice(S, A.team, (A.team === 'player' ? '아군 ' : '적 ') + A.name + '가 참전했습니다.');
  return count;
}
function unitAt(S, wx, wy, team) {   // 월드 좌표에서 (몸+머리 높이까지) 클릭된 유닛
  let best = null, bd = 1e9;
  for (const u of S.units) { if (!live(u) || (team && u.team !== team)) continue; const d = Math.hypot(u.x - wx, (u.y - u.r * 1.6) - wy); if (d < Math.max(u.r * 2.2, 24) && d < bd) { bd = d; best = u; } }
  return best;
}

return { ARTS, artOf, artDesc, specialOf, HIT_AT, SWING, SKILL, hurt, anchorOf, WOUND, woundRoll, midOf, FORM, formEdge, BRACE, braceOf, WOOD, inWood, FLANK, canFlank, facing, flankOrder, HP_X, HERO_X, BATTLE_X, BATTLE_LIMIT, GATE, FORT, drop, dropGate, reliefWait, enterCity, holds, WALL, height, okTile, diagOk, openGate, arrowHit, tire, FT, TEMPER, leadOf, REDEPLOY_COOL, SHIELD_SIDE, SIDE_MUL, sideOf, redeployWait, switchClass, itemText, SHIELD_ARROW_EVADE, ARROW_FALLOFF, HP_SCALE, MAX_LEVEL, spellPower, AIDEF, pickTarget, die, surrender, unitRetreat, skillPct, GROW, GROW_LV, HERO_GROW, growTree, growNodes, growDesc, AURAS, aurasOf, addBuff, effectiveFt, AURA_RANGE, XP_NEED, levelStats, trainGain, MILESTONES, GRADE_GROWTH, gainXp, MILESTONE_SCALE, grantMilestones, gradeGrowth, SOLDIER_GRADE, SOLDIER_GRADE_COLOR, GRADE_PATTERN, soldierTier, soldierGradeAt, validGrade, GRADE, GRADE_MUL, ITEMS, ITEM_STATS, itemBase, unitCategory, ROLE_CAPTAIN, roleOf, ROLE_GROWTH, ROLE_AUX, unitSubclass, combatStat, MATCHUP_BONUS, RETREAT_HP, RETREAT_CORPS_HP, baseMaxHp, statPower, unitStats, unitPower, corpsPower, battlePower, POWER_W, CAPTAIN, ELITE, CLONES, stepToward, prof, fatigueMultiplier: ftMul, TILE, MW, MH, WW, WH, U, CLS_NAME, CATEGORY_NAME, FORMATION_NAME, SPELL, SPECIAL, ARMIES, ARMY_MAX, matchup, classMultiplier, createBattle, step, setCtrl, setFormation, setAuto, control, action, selectSpell, skills, armyOrder, focus, castSpell, useSpecial, recall, deployArmy, unitAt, live, ti };
})();
if (typeof module !== 'undefined') module.exports = Sim;
