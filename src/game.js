'use strict';
// 렌더 · 입력 · HUD — 퍼스트퀸4 전투 화면/조작: 군단마다 "조작 캐릭터" 한 명을 방향키(숫자패드)로 직접 움직이고 Space 로 특수기·마법,
// 나머지는 AI + 하단 부대별 군단 명령(돌격·방어·후퇴·우회). ←→ 조작 캐릭터 변경, ↑↓ 군단 변경, Shift 가속, 적을 클릭하면 집중 공격.
// 모바일(터치): 같은 조작을 큰 버튼으로 — 왼쪽 이동패드(누르고 있기·멀티터치), 오른쪽 행동 버튼과 그 왼쪽 스킬 버튼 줄(마법·축복), 상단 두 군단 초상 줄·군단 명령, 왼쪽 중간 미니맵, 왼쪽 아래 시스템.
// 전투 규칙은 sim.js, 도형은 art.js.
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const { TILE, WW, WH, SPELL, SPECIAL, CATEGORY_NAME, FORMATION_NAME, CLS_NAME } = Sim;
const VW = 1280, VH = 720;
let TB_H = 58, LEFT_W = 150, VPW = VW - LEFT_W, FS = 1, mobile = false;   // 레이아웃은 PC/모바일 모드에 따라 바뀐다 (setMobile)
const ORDER_NAME = { idle: '자유', attack: '공격', charge: '돌격', stop: '방어', retreat: '후퇴', flee: '도주', flank: '우회' };
const SPEEDS = [1, 1.5, 2, 3, 4];   // 명세 97 §9: 원작 v1.10 처럼 단계를 늘리고, Shift 가속은 현재 단계 +3
const BATTLE_SPEED = 0.8;   // 현재 전투 전체 진행 속도의 80%를 새 기준 속도(×1)로 사용
const MAX_SIM_STEPS = 12;   // 느린 프레임에서 배속 연산이 한꺼번에 몰려 브라우저가 멈추는 것을 방지
// 방향 입력: 숫자패드(NumLock 꺼져 있어도 code 는 Numpad*) + 노트북용 WASD/QEZC
const DIRS = { Numpad7: [-1, -1], Numpad8: [0, -1], Numpad9: [1, -1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad1: [-1, 1], Numpad2: [0, 1], Numpad3: [1, 1], KeyQ: [-1, -1], KeyW: [0, -1], KeyE: [1, -1], KeyA: [-1, 0], KeyD: [1, 0], KeyZ: [-1, 1], KeyS: [0, 1], KeyC: [1, 1] };
const PAD = [[7, -1, -1, '↖'], [8, 0, -1, '↑'], [9, 1, -1, '↗'], [4, -1, 0, '←'], [5, 0, 0, '행동'], [6, 1, 0, '→'], [1, -1, 1, '↙'], [2, 0, 1, '↓'], [3, 1, 1, '↘']];   // 보조키 윈도우: 숫자패드 배열

let S = null, terrain = null, state = 'title', T = 0, overAt = 0, paused = false, menuOpen = false, supportOpen = false, formOpen = false, titleNotice = '';
// 원정 지도는 퍼스트퀸4 방식의 거점 이동용 최소 흐름이다. 전투 규칙·편성은 기존 Sim 전투를 그대로 쓴다.
// 명세84: 도시48·관문6 (12주). 명세73 의 북동부 18거점 좌표는 (+800,+200) 이동. [번호,id,이름,주,세력,x,y,지형,Lv,등급,양방향 연결].
// 명세85: 소유는 191년 10월(삼국지14 PK「二袁の思惑」구도). 7세력 밖 군벌·공백지는 '독립'(INDEP) 도시, 여포 하비는 설계 타협.
const STAGE_ROWS = [
  [1,'chenliu','진류','연주','조조',1100,1050,'f',18,'상','hulao puyang xuchang handan dingtao qiao'],
  [2,'ye','업','기주','원소',1160,670,'f',22,'상','huguan puyang pingyuan zhongshan hejian handan'],
  [3,'puyang','복양','연주','독립',1230,900,'p',16,'상','pingyuan handan changyi'],
  [4,'xiaopei','소패','서주','독립',1430,1050,'p',8,'초','xiapi changyi dingtao'],
  [5,'xiapi','하비','서주','여포',1640,1120,'f',30,'최','beihai guangling donghai'],
  [6,'guangling','광릉','서주','독립',1750,1290,'w',20,'상','donghai'],
  [7,'xuchang','허창','예주','독립',1010,1230,'f',30,'최','runan qiao'],
  [8,'luoyang','낙양','사례','독립',760,1050,'f',17,'중','huguan hulao pingyang hangu'],
  [9,'jinyang','진양','병주','장양',860,590,'m',11,'중','huguan shangdang pingyang'],
  [10,'huguan','호관','병주','장양',980,740,'g',10,'중','shangdang handan'],
  [11,'nanpi','남피','기주','원소',1400,600,'r',12,'중','ji beiping pingyuan hejian'],
  [12,'pingyuan','평원','청주','유비',1370,770,'p',12,'중','linzi jinan'],
  [13,'beihai','북해','청주','독립',1640,890,'p',22,'상','linzi jinan langya'],
  [14,'ji','계','유주','독립',1320,400,'f',14,'중','beiping zhongshan zhuo yuyang'],
  [15,'beiping','북평','유주','공손찬',1520,460,'m',15,'중','xiangping yuyang'],
  [16,'xiangping','양평','유주','공손도',1700,320,'m',16,'중','pinggu'],
  [17,'runan','여남','예주','독립',1240,1300,'p',6,'초','qiao'],
  [18,'hulao','호뢰관','사례','독립',920,1050,'g',10,'중',''],
  [19,'shangdang','상당','병주','장양',850,780,'m',10,'중','pingyang'],
  [20,'pingyang','평양','병주','장양',670,760,'p',9,'초',''],
  [21,'zhongshan','중산','기주','원소',1260,540,'p',11,'중','zhuo'],
  [22,'handan','한단','기주','원소',1040,850,'p',8,'초',''],
  [23,'hejian','하간','기주','원소',1300,660,'p',10,'중',''],
  [24,'zhuo','탁','유주','독립',1210,350,'p',13,'중',''],
  [25,'yuyang','어양','유주','공손찬',1460,310,'m',12,'중',''],
  [26,'pinggu','평곽','유주','공손도',1860,380,'r',17,'중',''],
  [27,'linzi','임치','청주','독립',1520,730,'f',24,'상','jinan'],
  [28,'jinan','제남','청주','독립',1460,880,'p',18,'상','changyi'],
  [29,'changyi','창읍','연주','독립',1320,1000,'p',9,'초','dingtao'],
  [30,'dingtao','정도','연주','독립',1280,1110,'w',5,'초','qiao'],
  [31,'qiao','초','예주','독립',1180,1195,'p',6,'초',''],
  [32,'langya','낭야','서주','독립',1790,920,'p',26,'상','donghai'],
  [33,'donghai','동해','서주','독립',1810,1110,'r',20,'상',''],
  [34,'hangu','함곡관','사례','독립',600,1050,'g',12,'중','hongnong'],
  [35,'hongnong','홍농','사례','독립',440,1070,'f',15,'중','tongguan'],
  [36,'tongguan','동관','사례','독립',280,1070,'g',14,'중','changan'],
  [37,'changan','장안','사례','독립',120,1050,'f',26,'상',''],
];

const WORLD_W = 2160, WORLD_H = 1500;   // v0.1.400 도시 최적화(37거점) — 지도 월드 크기 (카메라로 1000×720 만 보인다)
// 참조 지도의 상대 위치를 현재 도시 격자에 맞춘 개략 지형이다.
const YELLOW_RIVER = [[0,805],[360,820],[660,840],[840,920],[960,880],[1040,912],[1120,865],[1220,830],[1360,832],[1480,826],[1610,780],[1700,700],[1860,730],[2004,795]], RIVER_LABEL = [520, 790], SEA_LABEL = [1700, 470];   // v0.1.400: 서량·익주·형주·양주 삭제로 지도 전체를 x −440 이동(명세84 좌표 기준)
const MAP_MOUNTAINS = [
  { name: '태행산맥', x: 1020, y: 450, n: 5, dx: 0, dy: 44, h: 54, lx: 1110, ly: 560 },
  { name: '연산산맥', x: 1180, y: 235, n: 8, dx: 95, dy: 0, h: 32, lx: 1550, ly: 335 },
  { name: '화산', x: 330, y: 990, n: 2, dx: 27, dy: 4, h: 58, lx: 345, ly: 905 },
  { name: '숭산', x: 830, y: 1160, n: 3, dx: 28, dy: -4, h: 43, lx: 860, ly: 1205 },
  { name: '태산', x: 1505, y: 980, n: 3, dx: 26, dy: -6, h: 48, lx: 1535, ly: 1030 },
];
const OLD_STAGE = { chenliu: ['조조군 수도', 5], ye: ['원소군 수도', 13], puyang: ['연주 전초', 17], xiaopei: ['서주 서쪽 관문 도시', 23], guangling: ['강가 관문', 37], xiapi: ['여포군 수도', 47], xuchang: ['예주 영천군', 43] };
// 191년 10월 독립 도시의 실제 주인(표시용). 공백 = 주인 없는 땅 (삼국지14 PK 위키: 낙양·허창 공백, 복양 유대, 북해 공융, 광릉 장초, 여남 공주)
const INDEP = '독립', INDEP_LORD = { puyang: '유대', changyi: '유대', dingtao: '유대', xiaopei: '도겸', langya: '도겸', donghai: '도겸', guangling: '장초', beihai: '공융', linzi: '초화', jinan: '초화', ji: '유우', zhuo: '유우', runan: '공주', qiao: '원술', xuchang: '공백', luoyang: '공백', hulao: '공백', hangu: '동탁', hongnong: '동탁', tongguan: '동탁', changan: '동탁' };
// 독립 군주와의 외교 (명세 147): 도시의 소속은 '독립' 그대로 두고, 플레이어와의 관계만 군주 이름으로 따로 센다. 첫 호감도는 설계값
const LORDS = [...new Set(Object.values(INDEP_LORD))].filter(n => n !== '공백'), isLord = f => LORDS.includes(f);
const LORD_AFFINITY = { 동탁: { 여포: -80, 원소: -60, 조조: -60, 유비: -40, 공손찬: -30, 장양: -30, 공손도: 10 }, 원술: { 원소: -40, 조조: -20, 공손찬: 25 }, 유우: { 공손찬: -40, 원소: 25 }, 도겸: { 조조: -20, 공손찬: 20, 유비: 10 }, 공융: { 유비: 15 }, 유대: { 원소: 15, 조조: 10 }, 장초: { 조조: 15 } };
const dipOf = s => s.faction === INDEP && isLord(INDEP_LORD[s.id]) ? INDEP_LORD[s.id] : s.faction;   // 이 도시를 두고 외교할 상대 (주인 없는 땅은 '독립')
const stageSide = s => s.owner === 'player' ? playerFaction() : dipOf(s), lordStages = f => STAGES.filter(s => s.owner === 'enemy' && s.faction === INDEP && dipOf(s) === f);
// 전장 종류(명세 106·111): 도시는 모두 공성전, 이름이 관(關)인 네 곳은 관문전. 야전은 도시 사이 들판(FIELDS)에서 한다
const STAGES = STAGE_ROWS.map(([stage, id, name, region, faction, x, y, t, level, d, links]) => ({
  id, name, region, faction, stage, level, grade: { 초: '초급', 중: '중급', 상: '상급', 최: '최상' }[d], note: INDEP_LORD[id] ? (INDEP_LORD[id] === '공백' ? '주인 없는 땅' : INDEP_LORD[id] + ' 영지') : OLD_STAGE[id] ? OLD_STAGE[id][0] : `${region} 거점`,
  kind: t === 'g' ? 'gate' : 'city', theme: { p: 'plains', r: 'riverside', w: 'riverside', m: 'mountain', f: 'fortress', g: 'fortress' }[t], ...(t === 'w' ? { wideRiver: true } : {}),
  field: t === 'g' ? 'gate' : 'siege',
  x, y, owner: faction === '여포' ? 'player' : 'enemy', links: links ? links.split(' ') : [], mapSeed: OLD_STAGE[id] ? OLD_STAGE[id][1] : 100 + stage,
  ...(['xiapi', 'ye', 'chenliu', 'pingyuan', 'jinyang', 'beiping', 'xiangping'].includes(id) ? { capital: true } : {}),
}));
for (const s of STAGES) for (const id of s.links) { const t = STAGES.find(x => x.id === id); if (!t) throw new Error(`${s.id}: 없는 도시 ${id}`); if (!t.links.includes(s.id)) t.links.push(s.id); }   // 길은 양방향
const MAP_ROAD_BENDS = {   // 명세84 굽은 길 경유점(v0.1.400: x −440 이동)
  'huguan|luoyang': [[960,850],[830,940]],
  'ji|nanpi': [[1330,500]], 'nanpi|beiping': [[1470,570]],
  'beihai|xiapi': [[1680,1000]],   // 명세 94: 진양-계·업-진류·평원-북해 길을 지워 엇갈리거나 크게 도는 길이 없다
  'xiapi|guangling': [[1690,1210]],
};
// 들판(명세 111): 길마다 가운데에 하나. 도시가 아니므로 STAGES(소유·승리 조건·저장)와 따로 둔다. 황하를 건너면 나루, 산맥 옆이면 산길, 관이 없는 여섯 주는 길 하나가 고개(관문전)
const PASS_ROADS = ['handan|ye', 'beiping|yuyang', 'beihai|jinan', 'chenliu|dingtao', 'guangling|xiapi', 'runan|xuchang'];
const FIELD_KIND = { gate: ['고개', 'mountain'], ferry: ['나루', 'riverside'], hill: ['산길', 'mountain'], plain: ['들판', 'plains'] };
const FIELDS = STAGES.flatMap(a => a.links.filter(id => a.id < id).map(id => {
  const b = STAGES.find(s => s.id === id), key = a.id + '|' + id, { x, y } = mapRoadMiddle(a, b), pairs = p => p.slice(1).map((q, i) => [p[i], q]), side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const ferry = pairs(mapRoadPoints(a, b)).some(([p, q]) => pairs(YELLOW_RIVER).some(([r, s]) => side(r, s, p) * side(r, s, q) < 0 && side(p, q, r) * side(p, q, s) < 0));
  const hill = a.theme === 'mountain' && b.theme === 'mountain' || MAP_MOUNTAINS.some(m => Array.from({ length: m.n }, (_, i) => Math.hypot(m.x + i * m.dx - x, m.y + i * m.dy - 20 - y)).some(d => d < 120));
  const [word, theme] = FIELD_KIND[PASS_ROADS.includes(key) ? 'gate' : ferry ? 'ferry' : hill ? 'hill' : 'plain'], low = a.level < b.level ? a : b;
  return { id: 'f:' + key, name: `${a.name}·${b.name} ${word}`, kind: 'field', word, region: low.region, faction: null, owner: 'field', stage: low.stage, grade: low.grade, theme, field: word === '고개' ? 'gate' : 'plain', x, y, links: [a.id, id], mapSeed: 200 + a.stage * 40 + b.stage };
}));
const PLACES = new Map([...STAGES, ...FIELDS].map(s => [s.id, s]));
const INITIAL_FACTIONS = STAGES.map(s => s.faction);
// 주(州) 12개 (명세73·84): 표시·평정 표식용 파생 데이터. 이동·전투·외교·승리는 도시 단위 그대로이고 저장 필드는 없다.
const PROVINCES = ['병주', '기주', '유주', '청주', '연주', '서주', '예주', '사례'].map(name => ({ name, ids: STAGES.filter(s => s.region === name).map(s => s.id) }));
const provinceOf = s => s.region;
function checkProvinceWins() {   // 평정 소식(명세 71 §2-1): 플레이어가 한 주의 도시를 전부 갖게 되는 순간 1줄. campaign.pacified(이미 알린 주)로 중복 방지, 처음 보는 판(새 게임·구 저장)은 이미 가진 주를 조용히 기록
  const full = PROVINCES.filter(p => p.ids.every(id => stageById(id).owner === 'player')).map(p => p.name);
  if (!Array.isArray(campaign.pacified)) { campaign.pacified = full; return []; }
  const fresh = full.filter(n => !campaign.pacified.includes(n)); if (!fresh.length) return fresh;
  campaign.pacified.push(...fresh); const line = fresh.map(n => (n.endsWith('주') ? n : n + '주') + ' 평정').join(' · '); campaign.notice = line + '! ' + (campaign.notice || ''); campaign.digest ||= []; campaign.digest.push({ title: '주 평정', line }); return fresh;
}
const START_STAGE = 'xiapi', CAPITALS = { '여포': 'xiapi', '원소': 'ye', '조조': 'chenliu', '유비': 'pingyuan', '장양': 'jinyang', '공손찬': 'beiping', '공손도': 'xiangping' }, PLAYABLE_FACTIONS = ['여포', '조조', '유비'];   // 새 게임 선택 가능 세력. 원소·장양·공손찬·공손도는 AI 전용 (명세 71 원소 → v0.1.344 장양·공손찬·공손도 제거)
const FACTIONS = ['여포', '원소', '조조', '유비', '장양', '공손찬', '공손도'], INITIAL_RULERS = { '여포': 'lubu', '원소': 'yuan', '조조': 'cao', '유비': 'liubei', '장양': 'zhangyang', '공손찬': 'gong', '공손도': 'gongsundu' }, SUCCESSORS = { lubu: ['lulingqi'], yuan: ['yuantan'], cao: ['caoang', 'caopi'], liubei: ['guan'], zhangyang: ['yangchou'], gong: ['gongsunxu'], gongsundu: ['gongsunkang'] };   // 양추→장양·공손속→공손찬·공손강→공손도 후계 (혈연 아님 포함, 명세 71)
const FACTION_HEROES = {   // 명세 71: 도시 수 × 2 (원소 10도시 : 20명 기준) = 52명. 제거 장수는 Sim.U·GRADE·art 데이터를 지우지 않고 여기서만 뺀다(ARMIES·시험이 직접 사용)
  '여포': ['lubu', 'jang', 'diao', 'gao', 'chengong', 'lulingqi',
    'haomeng', 'caoxing', 'weixu', 'houcheng', 'songxian', 'chenglian', 'xusi', 'wangkai', 'zhangmiao', 'zhangchao', 'xuelan', 'lifeng_lu', 'dong', 'lijue', 'hua'],
  '원소': ['yuan', 'yan', 'wen', 'gaolan', 'quyi', 'jushou', 'tianfeng', 'shenpei', 'yuantan', 'yuanxi', 'chunyuqiong', 'hanmeng', 'jiangyiqu', 'guotu', 'fengji', 'yuanshang', 'xinping', 'lvkuang', 'xuyou', 'hanjuzi',
    'zhanghe', 'dongzhao', 'gaogan', 'chenlin', 'lvweihuang', 'xunchen', 'xinpi', 'gaorou', 'qianzhao', 'suiyuanjin', 'zhangnan_yuan', 'zhangyi_yuan', 'jiaochu', 'lifu', 'yinkui', 'shenrong', 'mayan', 'lvyang', 'guoyuan', 'lvxiang'],
  '조조': ['cao', 'xia', 'xiahouyuan', 'dian', 'guo', 'xun', 'caopi',
    'sima', 'simalang', 'xuchu', 'caoren', 'caohong', 'caozhen', 'caoxiu', 'caoang', 'caozhi', 'zhaorui', 'xuhuang', 'yujin', 'yuejin', 'lidian', 'manchong', 'chengyu', 'xunyou', 'liuye', 'jiaxu', 'haozhao', 'wenpin', 'zangba', 'yinli', 'lvqian'],
  '유비': ['liubei', 'guan', 'zhangfei', 'mizhu', 'jianyong', 'sunqian',
    'kong', 'pangtong', 'fazheng', 'weiyan', 'huang', 'machao', 'jiangwei', 'guanping', 'zhoucang', 'yanyan', 'liushan', 'mifang', 'lady_mi', 'chenzhen'],   // v0.1.299: 제갈량·유선 제외, 장비·조운·미축·간옹·손건 추가 (사용자 지시)
  '장양': ['zhangyang', 'yangchou', 'yangfeng'],
  '공손찬': ['gong', 'tiankai', 'yangang', 'gongsunxu', 'guanjing', 'gongsunfan', 'zhao'],   // 명세85: 191년 조운은 공손찬 휘하, 장합·동소는 원소 휘하
  '공손도': ['gongsundu', 'gongsunkang', 'gongsungong', 'gongsunyuan'],
};
// 명세85 장수 등장(191년 10월 시작, 1턴 = 10일): 표에 없는 장수는 시작부터 있고, 'YYYY-MM' 은 그 달 상순에 자기 세력 수도로 합류, 'x' 는 이 시나리오에 나오지 않는다(이미 사망·그 세력을 섬긴 적 없음).
// 근거: 191년에 그 군주를 섬기면 시작, 아니면 연의(정사) 합류 시기. 연의 10회 연주 인재(정욱·곽가·유엽·만총·여건·우금·전위) = 192년 청주병 뒤 → 193-01. 개별 시기는 기획 지식(링크 확인 못 함), 명세 85 표.
const HERO_191 = {
  chengong: '194-05', zhangmiao: '194-05', zhangchao: '194-05', xuelan: '194-05', lifeng_lu: '194-05', xusi: '194-05', wangkai: '194-05', dong: 'x', lijue: 'x', hua: 'x',
  yuanshang: '196-01', jiaochu: '199-04', zhangnan_yuan: '199-04', suiyuanjin: '200-01', lvweihuang: '200-01', hanjuzi: '200-01', jiangyiqu: '200-10', zhangyi_yuan: '202-06', mayan: '202-06', shenrong: '202-06', lifu: '202-06', yinkui: '202-06', guoyuan: '202-06', lvyang: '202-06',
  dian: '193-01', guo: '193-01', xuchu: '193-01', yujin: '193-01', chengyu: '193-01', manchong: '193-01', lvqian: '193-01', liuye: '193-01', xunyou: '193-01', simalang: '196-06', xuhuang: '196-10', zangba: '198-12', yinli: '198-12', jiaxu: '199-11', caozhen: '200-01', sima: '201-01', caopi: '202-01', caozhi: '207-01', wenpin: '208-09', haozhao: '219-01', zhaorui: '220-01',
  mizhu: '194-12', sunqian: '194-12', mifang: '194-12', lady_mi: '194-12', zhoucang: '200-08', guanping: '202-01', kong: '207-12', pangtong: '209-12', weiyan: '209-12', huang: '209-12', chenzhen: '209-12', fazheng: '211-12', machao: '214-06', yanyan: '214-06', liushan: '223-04', jiangwei: '228-12',
  yangfeng: '196-07', gongsunyuan: '228-01',
};
const SCENARIO = { year: 191, month: 10 }, TURNS_PER_MONTH = 3;   // 1턴 = 10일 (상·중·하순), 36턴 = 1년 (사용자 결정 2026-11-15)
const campaignDate = turn => { const m = SCENARIO.month - 1 + Math.floor((turn - 1) / TURNS_PER_MONTH); return `${SCENARIO.year + Math.floor(m / 12)}년 ${m % 12 + 1}월 ${['상', '중', '하'][(turn - 1) % TURNS_PER_MONTH]}순`; };
const debutTurn = key => { const d = HERO_191[key]; if (!d) return 1; if (d === 'x') return Infinity; const [y, mo] = d.split('-').map(Number); return (y - SCENARIO.year) * 12 * TURNS_PER_MONTH + (mo - SCENARIO.month) * TURNS_PER_MONTH + 1; };
// 인재 등용(명세 86): 191년 10월의 재야(在野) 장수와 머무는 도시. 그 도시를 가진 세력만 등용할 수 있다. 아무도 등용하지 않으면 HERO_191 시기에 원래 세력으로 간다.
// 확인: 곽가·허저 허창, 정욱 재야(삼국지14 PK 위키). 나머지 도시는 출신지·191년 활동지 기준 추정(명세 86 표).
const RONIN_191 = {
  guo: 'xuchang', xuchu: 'xuchang', xunyou: 'xuchang', chengyu: 'puyang', chengong: 'puyang', dian: 'chenliu', manchong: 'changyi', lvqian: 'changyi', yujin: 'jinan',
  mizhu: 'donghai', mifang: 'donghai', lady_mi: 'donghai', sunqian: 'beihai', zangba: 'langya', yinli: 'langya', zhangchao: 'guangling',
  jiaxu: 'changan', xuhuang: 'hongnong', yangfeng: 'hongnong', simalang: 'luoyang',
};
const RECRUIT = { cost: 15, base: 0.4, kin: 0.3, max: 0.9, cool: 3, ai: 0.1, aiKin: 0.15 };   // 설계값: 시도당 군량 15, 성공 40%(+30% 역사상 그 세력 인물, 최대 90%), 실패 3턴 대기, AI 는 턴마다 10%(+15%)
const roninInit = () => Object.fromEntries(Object.entries(RONIN_191).map(([k, at]) => [k, { at, cool: 0 }]));
const START_HEROES = Object.fromEntries(Object.entries(FACTION_HEROES).map(([f, l]) => [f, l.filter(k => debutTurn(k) <= 1)]));
{ const assigned = Object.values(FACTION_HEROES).flat(); if (new Set(assigned).size !== assigned.length || assigned.some(key => !Sim.U[key]) || Object.keys(HERO_191).some(k => !assigned.includes(k))) throw new Error('장수 세력 배치표가 중복되었거나 장수 정보가 없습니다.'); }
const stageById = id => PLACES.get(id);   // 도시 또는 들판
const isField = s => s.kind === 'field', fieldOf = (a, b) => stageById('f:' + [a, b].sort().join('|')), fieldsBy = id => FIELDS.filter(f => f.links.includes(id));
// 군단 편성 (명세 55): 기동 군단 수 = 장수 수 × 30%(최소 1). 군주가 첫 군단장, 군단장은 나머지 중 등급 높은 순. 남는 장수는 등급순 snake 분배로 슬롯 6·12(7·13번째 칸)·1·2·3·4·5… 에 배치. 3번째마다 원정군. (명세 136 부터 한 군단 12칸, 슬롯 12 없음)
const CORPS_RATIO = 0.3, CORPS_COUNT = { '원소': 4, '조조': 2, '여포': 2, '유비': 2 }, MEMBER_SLOTS = [6, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
const gradeMul = k => Sim.GRADE_MUL[Sim.GRADE[k]];
const CORPS_OVERRIDE = { '유비': [{ lead: 'liubei', slots: { 1: 'guan', 2: 'zhangfei' } }, { lead: 'jianyong', slots: {} }] };   // 191년: 군주 군단(유비·관우·장비) / 2군단(간옹) (조운은 공손찬, 미축·손건은 194년 합류)   // 사용자 지정 편성: 군주 군단(유비·관우·장비·조운) / 2군단(미축·간옹·손건)
const FACTION_MEMBERS = Object.fromEntries(Object.entries(START_HEROES).map(([f, list]) => {
  const fixed = (CORPS_OVERRIDE[f] || []).map(c => ({ lead: c.lead, slots: { ...c.slots } })), used = new Set(fixed.flatMap(c => [c.lead, ...Object.values(c.slots)]));   // 명세 84: 지정 편성은 앞에 두고 남은 장수는 자동 군단으로
  const n = (CORPS_COUNT[f] || Math.max(1, Math.round(list.length * CORPS_RATIO))) - fixed.length;   // CORPS_COUNT: 군량 유지비 때문에 군단 수를 고정 — 원소·조조(게임성 검증 2026-11-08), 여포·유비(v0.1.400 37거점: 시작 순수입 +4 이상 유지, 사용자 선택)
  if (n <= 0) return [f, fixed];
  const free = list.filter(k => !used.has(k)), head = fixed.length ? [] : [free.shift()], rest = free.sort((a, b) => gradeMul(b) - gradeMul(a)), corps = [...head, ...rest.slice(0, n - head.length)].map(lead => ({ lead, slots: {} }));
  const all = [...fixed, ...corps], left = rest.slice(n - head.length);
  if (fixed.length) left.forEach(key => { const c = all.reduce((a, b) => Object.keys(b.slots).length < Object.keys(a.slots).length ? b : a); c.slots[MEMBER_SLOTS.find(k => !c.slots[k])] = key; });   // 지정 편성 세력: 가장 적은 군단부터 채워 군단당 장수 수를 고르게 (v0.1.400 유비 3군단)
  else left.forEach((key, i) => { const r = Math.floor(i / n), pos = i % n; corps[r % 2 ? n - 1 - pos : pos].slots[MEMBER_SLOTS[r]] = key; });   // snake: 1→N, N→1 순환
  return [f, all];
}));
const FACTION_CORPS = Object.fromEntries(Object.entries(FACTION_MEMBERS).map(([f, c]) => [f, c.map(x => x.lead)]));
const placeMembers = (faction, n, units) => { for (const [slot, key] of Object.entries(FACTION_MEMBERS[faction][n].slots)) units[slot] = key; };
const factionCities = f => STAGES.filter(s => INITIAL_FACTIONS[s.stage - 1] === f).sort((a, b) => (b.id === CAPITALS[f]) - (a.id === CAPITALS[f]));   // 수도가 맨 앞
const startCity = (f, n) => { const c = factionCities(f); return c[n % c.length].id; };   // n번째 군단의 시작 도시: 자기 세력 도시에 라운드로빈 (수도 우선)
if (Object.entries(START_HEROES).some(([f, h]) => { const all = FACTION_MEMBERS[f].flatMap(c => [c.lead, ...Object.values(c.slots)]); return all.length !== h.length || new Set(all).size !== h.length || FACTION_MEMBERS[f].some(c => Object.keys(c.slots).some(k => k >= Sim.ARMY_MAX)); })) throw new Error('군단 편성이 세력 장수와 맞지 않습니다.');
// 세력 선택 화면 표시용: 시작 도시 수·군단 수
const START_FACTION_DESC = { '여포': '기병 돌파 · 공격형', '조조': '영토 운영 · 균형형', '유비': '소수 정예 · 결속형' };
const START_NOTICE = { '여포': '하비 한 도시에서 도겸의 소패와 공융의 북해를 노린다.', '조조': '진류 한 도시에서 공백지 허창과 유대의 복양을 노린다.', '유비': '평원 한 도시에서 동맹 공손찬과 함께 원소에 맞선다.', '장양': '진양에서 호관을 지키고 신뢰하는 여포와 협력한다.', '공손찬': '북평에서 유우의 계와 원소의 남피를 마주한다.', '공손도': '양평에서 북평을 거쳐 유주로 진출한다.' };   // 세력별 첫 안내(명세 71 §5, 도시 이름은 시험이 실제 도시와 대조)
const startFactionInfo = f => ({ cities: INITIAL_FACTIONS.filter(x => x === f).length, corps: FACTION_CORPS[f].length });
const playerFaction = () => campaign.playerFaction || '여포';
const playerCapital = () => CAPITALS[playerFaction()] || START_STAGE;
const unclaimedCities = () => STAGES.filter(s => s.owner !== 'player');   // 승리 조건(명세 44): 모든 도시를 점령. 동맹 도시도 포함 — 동맹을 깨고(전쟁) 점령해야 한다
const campaignWon = () => !unclaimedCities().length;
const capitalFor = force => campaignCapital(forceFaction(force)) || START_STAGE;
const neutralRel = () => ({ status: 'neutral', truceUntil: 0 });
const DEFAULT_RELATIONS = Object.fromEntries(FACTIONS.filter(f => f !== '여포').map(f => [f, neutralRel()]));   // 모듈 시작용(여포 시작) 기본값 — 새 게임은 initialPlayerRelations 로 다시 만든다
function pairRel(a, b) { return { status: [a,b].sort().join('|') === '공손찬|유비' ? 'ally' : 'neutral', truceUntil: 0 }; }
function initialAiRelations(player = '여포') { const out = {}; for (const a of FACTIONS) for (const b of FACTIONS) if (a < b && a !== player && b !== player) out[a + '|' + b] = pairRel(a, b); return out; }   // 플레이어를 뺀 세력 쌍 전부
// ---- 역사 기반 외교 (명세 62): 세력 쌍의 호감도가 제안 성공 확률·AI 선전포고·휴전 만료 결과를 바꾼다. 수치는 모두 설계값 ----
const AFFINITY_INIT = { '여포|원소': -25, '여포|유비': -15, '여포|조조': -55, '원소|유비': -30, '원소|조조': 40, '유비|조조': 0, '공손찬|원소': -80, '공손찬|유비': 45, '공손찬|장양': 10, '공손찬|조조': 0, '공손찬|여포': 0, '공손도|공손찬': 0, '공손도|원소': -20, '공손도|조조': 10, '공손도|여포': 0, '공손도|유비': 0, '공손도|장양': 0, '여포|장양': 45, '원소|장양': 0, '장양|조조': 25, '유비|장양': 5 };   // 7세력 21쌍 (명세 71 §4, 설계값 — 키는 이름순 정렬)
const AFFINITY_WHY = { '여포|조조': '연주를 두고 다퉜고 하비에서 끝내 맞붙은 숙적', '여포|유비': '서주에서 받아 주었다가 하비를 빼앗고 소패까지 공격한 사이', '여포|원소': '한때 공조했으나 끝내 불화한 사이 (설계값)', '원소|조조': '반동탁 연합의 맹우 — 원소가 조조를 동군태수로 세운 사이(191년)', '원소|유비': '공손찬 편에 선 평원의 유비와 기주의 원소가 맞서는 사이(191년)', '유비|조조': '반동탁 연합에서 함께 싸운 사이(191년)', '공손찬|원소': '유주 패권을 두고 7년 대립해 역경에서 끝장을 보는 사이 (중산·북평 접경)', '공손찬|유비': '유비가 공손찬 휘하에서 자란 동문 사이', '공손찬|장양': '공통의 적 원소를 둔 사이 (설계값)', '공손찬|조조': '직접 충돌 기록이 없는 사이', '공손찬|여포': '접점이 없는 사이', '공손도|공손찬': '북평을 사이에 둔 유주 세력 (시작 관계 설계값)', '공손도|원소': '북평–양평 접경, 유주 인접 경쟁 (설계값, 사료 확인 못 함)', '공손도|조조': '훗날 조조가 요동을 책봉하는 사이 (설계값)', '공손도|여포': '접점이 없는 사이', '공손도|유비': '접점이 없는 사이', '공손도|장양': '접점이 없는 사이', '여포|장양': '원소에게 쫓긴 여포를 받아 준 장양', '원소|장양': '원소의 뜻을 거스르고 여포를 보호한 장양 (상당–호관 접경) — 시작 관계는 보통(소세력 초반 생존용 설계값, 2026-11-09)', '장양|조조': '헌제 환궁을 돕고 동소가 조조와 교류한 사이', '유비|장양': '접점이 없는 사이 (설계값)' };
const AFFINITY_STAGES = [[0, '적대', '#ff7d6a'], [0, '냉담', '#ffb06a'], [0, '보통', '#d0d0d0'], [0, '우호', '#b5ec6a'], [0, '신뢰', '#7dff9a']];   // ≤-35 적대 · ≤-10 냉담 · ≤14 보통 · ≤39 우호 · 그 위 신뢰
const affinityStage = A => { const s = AFFINITY_STAGES[A <= -35 ? 0 : A <= -10 ? 1 : A <= 14 ? 2 : A <= 39 ? 3 : 4]; return { name: s[1], col: s[2] }; };
const dipInit = () => ({ affinity: { ...AFFINITY_INIT }, affLast: {}, truceStreak: {}, dipCool: {}, aiCool: {}, warSince: {}, dipLog: [], giftCool: {}, giftLog: {}, tributeStreak: {}, goodwill: {}, envoyCool: {}, hostages: [], aidLast: {}, hostLog: [], siegeNote: [], affV389: true });   // 뒤 7개: 호감도 올리기(명세 72)
const affinityOf = (a, b) => (campaign.affinity && campaign.affinity[[a, b].sort().join('|')]) ?? LORD_AFFINITY[a]?.[b] ?? LORD_AFFINITY[b]?.[a] ?? 0;
const DIP_CHANCE = { truceWar: 30, truceOther: 40, ally: 20, min: 5, maxTruce: 90, maxAlly: 85, fatigue: 12 };
const TRUCE_RULE = { calmA: 35, maxRenew: 3, renewCost: 3, driftEvery: 2, driftCap: 60 };   // 휴전만 이어 가는 전략(TURTLE) 억제 (QA v0.1.265 중요 2, 설계값): 만료 때 호감도 ≥ calmA 라야 중립 복귀(아니면 전쟁), 연속 갱신은 maxRenew 회까지, 갱신마다 renewCost×연속 횟수만큼 호감도 소모, 휴전 중 호감도 회복은 driftEvery 턴마다 +1(≤driftCap) (명세 62 A3 값 그대로)
const WAR_DECAY_EVERY = 2;   // 전쟁 중 호감도 -1 은 N턴마다 (명세 62 는 매 턴이었으나 60턴 포화 29% 라 완화)
const WAR_DRIFT_FLOOR = -80;   // 전쟁이 길어져도 시간만으로는 -80 까지만 내려간다 (-100 은 점령·파기 같은 사건으로만) — 장기전 포화 완화(설계값)
const WAR_COST = { neutral: 5, truce: 25, ally: 40 };   // 선전포고·휴전 파기·동맹 파기가 호감도를 깎는 양 (영토 침범은 중립 10)
const FACTION_ALLIES = {};   // 조조–유비는 초기 관계만 동맹. 고정하지 않아 외교로 파기 가능
const FIELD_NAME = { gate: '관문전', siege: '공성전' }, fieldName = s => FIELD_NAME[s.field] || { mountain: '산악전', riverside: '강변전' }[s.theme] || '평지전';   // 명세 106·111: 전장 종류
const FACTION_STYLE = {
  '여포': { main: '#202126', light: '#e5e7eb', dark: '#8a90a6' },
  '원소': { main: '#d2a82e', light: '#fff0a3', dark: '#705616' },
  '조조': { main: '#2e77c7', light: '#cce8ff', dark: '#163b70' },
  '유비': { main: '#329653', light: '#c9f2ce', dark: '#1d5730' },
  '장양': { main: '#8a5a2e', light: '#efd2ae', dark: '#4a2e14' },
  '공손찬': { main: '#d9531e', light: '#ffc9a8', dark: '#6e260c' },   // 원소 노랑과 명도 차를 벌리려 붉은 주황 (깃발 글자 '공' 은 공손도와 같고 색으로만 구분)
  '공손도': { main: '#9b86d6', light: '#e6dcff', dark: '#4a3a82' },
  '독립': { main: '#8d8a80', light: '#e4e1d6', dark: '#4a4840' },   // 명세85 독립 도시(7세력 밖 군벌·공백지) — 회색
};
for (const f of LORDS) FACTION_STYLE[f] = FACTION_STYLE[INDEP];
const FACTION_MARK = { '여포': '여', '원소': '원', '조조': '조', '유비': '유', '장양': '장', '공손찬': '공', '공손도': '공', '독립': '독' };   // 깃발 한 글자 (공손찬·공손도는 색으로 구분, 텍스트 UI 는 항상 전체 이름)
// 세력 고유 병종(명세 53 §3.6): 정규화한 병종 키가 표에 있으면 고유 키로 바꾼다. FACTION_UNIT_RATE 로 치환 비율(슬롯 번호 기준 10칸 중 몇 칸)을 조절한다.
function swatch(f, x, y, w, h = w) { ctx.fillStyle = FACTION_STYLE[f].main; ctx.fillRect(x, y, w, h); ctx.strokeStyle = FACTION_STYLE[f].light; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }   // 색 견본: 어두운 여포 검정도 밝은 윤곽으로 보인다 (QA v0.1.272 경미 1)
const FACTION_UNITS = { '여포': { shield: 'f_xian', cav: 'f_bing' }, '원소': { sword: 'f_ji', archer: 'f_nu' }, '조조': { sword: 'f_qing', cav: 'f_hubao' }, '유비': { sword: 'f_dan', shield: 'f_bai', spear: 'f_bai' } };
const BASE_UNIT_KEY = { esword: 'sword', eshield: 'shield', earcher: 'archer', ecav: 'cav' };
const FACTION_UNIT_RATE = 1;
function factionKey(faction, key, slot = 0) { const to = FACTION_UNITS[faction]?.[BASE_UNIT_KEY[key] || key]; return to && (slot % 10) < FACTION_UNIT_RATE * 10 ? to : key; }
const isDefenseCapital = s => s.owner === 'player' ? s.id === playerCapital() : !!s.faction && campaignCapital(s.faction) === s.id;   // 현재 수도만 수비 강화 대상 (명세 62 B1) — ★ 표시용 isCapital 과 달리 아군이 점령한 옛 수도는 아니다
const gradeCapital = isDefenseCapital;   // 수도 병사는 정예 패턴(Sim.GRADE_PATTERN.cap)
const gradeTag = sg => Sim.SOLDIER_GRADE[sg] ? Sim.SOLDIER_GRADE[sg].name + sg : '';   // 병사 등급 표기: 정예B · 정규C · 신병D · 징집병F
const stageFaction = stage => stage.owner === 'player' ? playerFaction() : stage.faction;
const THEME_UNITS = { plains: ['ecav', 'esword', 'earcher'], mountain: ['esword', 'eshield', 'earcher'], riverside: ['earcher', 'esword', 'eshield'], fortress: ['eshield', 'earcher', 'esword'] };
const ROUT_CHANCE = { 초급: 0.09, 중급: 0.075, 상급: 0.055, 최상: 0.035 };
const CITY_SIZES = { small: { name: '소형', units: 8, level: 1 }, medium: { name: '중형', units: 16, level: 3 }, large: { name: '대형', units: 24, level: 5 } };   // units 는 v0.1.352 이전 저장 검증·변환용(수비 정원은 이제 도시 등급 GUARD_GRADE) — level 은 병사 레벨 기준 그대로
const GUARD_GRADE = { 초급: { units: 8, pattern: 'low' }, 중급: { units: 16, pattern: 'mid' }, 상급: { units: 24, pattern: 'high' }, 최상: { units: 36, pattern: 'top' } };   // 명세 81 B: 도시 등급별 수비 정원(부대 수 ceil(/12) = 1·2·2·3, 명세 136: 군단 정원 18명 시절의 2/3)·병사 등급 패턴(설계값). 수도는 CAPITAL_*·cap 패턴이 우선
const LARGE_CITIES = ['chenliu','ye','puyang','xiaopei','xiapi','xuchang','luoyang','jinyang','nanpi','ji','xiangping','linzi','changan'];
const MEDIUM_CITIES = ['guangling','huguan','pingyuan','beihai','beiping','runan','hulao','shangdang','zhongshan','handan','zhuo','yuyang','pinggu','jinan','changyi','dingtao','langya','donghai','hangu','hongnong','tongguan'];
const citySize = s => LARGE_CITIES.includes(s.id) ? 'large' : MEDIUM_CITIES.includes(s.id) ? 'medium' : 'small';
// 도시 특성(명세 56): 크기·지형·수도와 독립인 가치 축. 데이터는 정적이라 저장하지 않는다. 지정은 기획 판단(사료 검증 안 함).
const KINDS = {
  granary: { name: '곡창', letter: '곡', mul: 1.8, corps: 2, guard: 2, lv: 0, cost: 3, lump: { small: 20, medium: 30, large: 50 } },
  barracks: { name: '병영', letter: '병', mul: 0.8, corps: 3, guard: 3, lv: 0, cost: 3, ratio: 0.75 },
  fort: { name: '요새', letter: '요', mul: 0.7, corps: 1, guard: 2, lv: 2, cost: 3 },
  trade: { name: '교역', letter: '교', mul: 1.2, corps: 2, guard: 2, lv: 0, cost: 2, lump: { small: 10, medium: 15, large: 25 } },
  county: { name: '군현', letter: '', mul: 1.0, corps: 2, guard: 2, lv: 0, cost: 3 },
};
const CITY_KIND = {};
for (const [kind, ids] of Object.entries({
  granary: 'xuchang ye nanpi guangling changyi donghai hongnong changan', barracks: 'puyang xiaopei beiping zhongshan yuyang',
  fort: 'xiapi jinyang huguan hulao xiangping shangdang langya hangu tongguan', trade: 'chenliu luoyang ji handan pinggu linzi jinan dingtao',
  county: 'pingyuan beihai runan pingyang hejian zhuo qiao',
})) for (const id of ids.split(' ')) CITY_KIND[id] = kind;
const cityKind = s => KINDS[CITY_KIND[s.id]] || KINDS.county;
const kindLine = s => { const k = cityKind(s); return `${k.name} · 산출 +${Math.round(cityYield(s))} · 병력 +${k.corps}/턴 · 비용 ${s.owner === 'player' ? refillCost(k) : k.cost}${k.lv ? ' · 수비 Lv+' + k.lv : ''}`; };
// 군량(명세 56·61): 세력 단위 1종. 수치는 설계값 — tools/econ61.js·econ61-play.js·campaign-sim.js 로 측정해 조정한다. 명세 61: 상한 300→200·기본 보급 12→16·유지비 0.5→0.55·도시 산출 ×0.8·플레이어 보충 비용 ×1.5(올림).
const ECON = { start: 100, cap: 300, room: 80, roomCity: 20, roomGranary: 20, base: 16, limit: 6, over: 0.5, capitalMul: 1.2, unit: 0.825, refill: 1.5, move: 2, unrest: 3, warn: 20, hungry: 40, desertFrom: 2, capture: { small: 0, medium: 0, large: 0 } };   // room…: 창고 용량 = room + 도시당 roomCity + 곡창당 roomGranary, 최대 cap. 넘친 군량만 버린다 (명세 104). capture: 점령 군량 비용(2단계) — 설계값 10/20/35 는 AI(원소) 기근 판을 15→73% 로 악화시켜 끔(0)
const TRAIN = { max: 8, maxLv: Sim.MAX_LEVEL, gainBase: 50, gain: lv => TRAIN.gainBase - Math.floor(lv / 2), cost: lv => 6 + Math.floor(lv / 3) };   // 훈련(명세 83): 한 턴 최대 인원·훈련 가능 최대 레벨·1회 획득 XP(레벨이 높을수록 감소)·1회 군량(레벨이 높을수록 증가). 설계값 — 원작 근거 없음
const refillCost = k => Math.ceil(k.cost * ECON.refill);   // 플레이어 보충 비용만 ×1.5 (올림) — AI 보충까지 올리면 AI 템포(도시 변화 없는 판)가 나빠진다
const CITY_BASE = { small: 2.4, medium: 4.8, large: 8.8 };
const cityYield = s => CITY_BASE[citySize(s)] * cityKind(s).mul * (isCapital(s) ? ECON.capitalMul : 1);
const econInit = () => ({ grain: Object.fromEntries(FACTIONS.map(f => [f, ECON.start])), famine: Object.fromEntries(FACTIONS.map(f => [f, 0])), econOwner: {}, unrest: {}, econLog: {}, warnTier: 0, siege: {}, works: {}, office: { post: {}, gov: {} } });
const healersFor = n => Math.round(n / 6);   // 6명에 회복병 1명 (명세 135·136)
function withHealers(units) {
  const count = healersFor(units.length);
  for (let i = 0; i < count; i++) units[Math.floor((i + 1) * units.length / count) - 1] = 'healer';
  return units;
}
const CITY_TROOPS = { plains: ['spear', 'sword', 'archer'], mountain: ['shield', 'spear', 'archer'], riverside: ['archer', 'spear', 'shield'], fortress: ['shield', 'archer', 'spear'] };
const cityGuards = [];
const guardsAt = s => cityGuards.filter(f => f.home === s.id && f.active && f.army.units.length);
const allForces = () => enemyForces.concat(cityGuards);
const forceById = id => enemyForces.find(f => f.id === id) || cityGuards.find(f => f.id === id);
// 수도 수비병 (명세 62 B): 정원 54(3군단)·정예 B 90%·방패3 궁4 검2 창1 순환, 2턴마다 max(guard,4)+3 명 보충. 4개 수도 동일 규칙(세력 보정 CAPITAL_EXTRA 는 측정 후 필요하면).
const CAPITAL_GUARD = 36, CAPITAL_REFILL = { every: 2, min: 3, plus: 2 }, CAPITAL_POOL = ['shield', 'archer', 'sword', 'archer', 'spear', 'shield', 'archer', 'sword', 'archer', 'shield'];
const CAPITAL_EXTRA = { '여포': { guard: -12, refill: 0 }, '원소': { guard: -12, refill: 0 }, '조조': { guard: -12, refill: 0 }, '유비': { guard: 0, refill: 0 }, '장양': { guard: 0, refill: 0 }, '공손찬': { guard: 0, refill: 0 }, '공손도': { guard: 0, refill: 0 } };   // 세력별 수도 보정 노브(명세 62 B2): guard=정원 추가(군단 정원의 배수 권장, 명세 135 에서 1/3), refill=2턴 보충 추가. 소유 세력 기준이라 수도를 점령하면 점령자의 값을 따른다. 명세 67: 군단 수가 절반이라 여포·원소·조조 수도 정원을 54→18 로 낮췄다(54 에서는 외교 ON 승 1/12·수도가 너무 단단해 전 도시 점령 불가, 36 도 1/12, 18 에서 8/12 = 기준선 8/12). 유비는 54 (18 에서는 수도 분포 FAIL). v0.1.305: 관우 개편(유비 2군단) 뒤 수도 18 에서 noDiplo 60턴 생존이 유비 31%·공손찬 13%(세력별 ≥35% 미달)였다. 후보 비교(S0S=0,8 measure62 noDiplo 8, 유비/공손찬 수도 정원): 54/54 → 유비 75%·공손찬 50%·전체 턴10↓ 10%·턴20↓ 23%·생존 72% 이지만 turtle 전투 0회 44%·유비 첫 접촉 11/12 로 과함 / 36/36 → 38%·19%(공손찬 미달) / **36/54 채택** → 유비 38%·공손찬 50%·전체 턴10↓ 16%·턴20↓ 31%·생존 63%·turtle-net 순기여 +8%p. 근거: 1도시 시작 + 접경 원소(공손찬|원소 −80) 압박(명세 71 §4)이라 수도가 유일한 완충. 대형 일반 도시(36)보다 수도(18)가 작은 것은 의도된 설계값(측정 기반, 명세 67 후속 확정) — 표시는 자기 정원 기준이라 '수비 n/18' 로 어색하지 않다
const capExtra = s => CAPITAL_EXTRA[stageFaction(s)] || {};
const capitalSizes = () => [...new Set([CAPITAL_GUARD, Sim.ARMY_MAX, ...Object.values(CAPITAL_EXTRA).map(e => CAPITAL_GUARD + (e.guard || 0))])];   // 저장 검증용: 허용되는 수도 정원 전부
const capitalRefill = s => Math.max(cityKind(s).guard, CAPITAL_REFILL.min) + CAPITAL_REFILL.plus + (capExtra(s).refill || 0);
const guardRefill = s => { const C = courtOf(stageFaction(s)), g = C.gov[s.id]; return (isDefenseCapital(s) ? capitalRefill(s) : cityKind(s).guard) + half(C.post.grd) + (g && !g.civil ? half(g.p) : 0); };   // 한 번에 보충하는 수비군 (위장군·무관 태수 가산)
const guardCap = s => isDefenseCapital(s) ? CAPITAL_GUARD + (capExtra(s).guard || 0) : GUARD_GRADE[s.grade].units;
const guardGradeAt = (s, idx) => Sim.GRADE_PATTERN[isDefenseCapital(s) ? 'cap' : GUARD_GRADE[s.grade].pattern][idx * 3 % 10];   // 수비 병사 등급: 수도 cap 패턴, 그 밖은 도시 등급 패턴 (idx = 수비군 안의 칸 번호)
const GUARD_X = 2, GUARD_HP = 2;   // 명세 117·133·136: 도시 수비병의 공격·방어 배율과 체력 배율 (장수만 2배가 된 명세 114 뒤로 수비대가 장수에게 피해를 거의 못 주었다). 세력을 가리지 않는다
const guardUp = g => { for (const s of ['atk', 'df']) if (Number.isFinite(g[s])) g[s] = Math.round(g[s] * GUARD_X * 10) / 10; if (Number.isFinite(g.maxHp)) g.maxHp = Math.round(g.maxHp * GUARD_HP); return g; };
const guardTroop = (s, idx) => { const pool = CITY_TROOPS[s.theme]; return isDefenseCapital(s) ? CAPITAL_POOL[idx % CAPITAL_POOL.length] : pool[idx % pool.length]; };   // idx: 수비군 안의 칸 번호
function guardForce(stage, i, units, maxUnits, lv) {
  return { id: 'guard:' + stage.id + ':' + i, role: 'garrison', home: stage.id, at: stage.id, fac: stageFaction(stage), active: units.length > 0, maxUnits, level: lv, army: { team: 'enemy', name: stage.name + ' 도시수비군 ' + (i + 1) + '대', leader: null, commander: true, units, growth: units.map((k, j) => guardUp(enemyGrowth(k, guardGradeAt(stage, j)))), formation: 'guard' } };
}
function resetCityGuards(stage, ratio = 1) {
  for (let i = cityGuards.length - 1; i >= 0; i--) if (cityGuards[i].home === stage.id) cityGuards.splice(i, 1);
  const total = guardCap(stage), lv = CITY_SIZES[citySize(stage)].level + cityKind(stage).lv; let left = Math.ceil(total * ratio);
  for (let i = 0; i < Math.ceil(total / Sim.ARMY_MAX); i++) {
    const maxUnits = Math.min(Sim.ARMY_MAX, total - i * Sim.ARMY_MAX), n = Math.min(maxUnits, left), units = withHealers(Array.from({ length: n }, (_, j) => guardTroop(stage, j + (isDefenseCapital(stage) ? 0 : i)))).map((k, j) => factionKey(stageFaction(stage), k, j)); left -= n;
    cityGuards.push(guardForce(stage, i, units, maxUnits, lv));
  }
}
function migrateGuardSizes() {   // 비수도 도시의 수비 정원이 등급 표와 다르면(v0.1.352 이전 저장) 같은 채움 비율로 등급 표대로 다시 편성한다. 소유·점령 상태는 건드리지 않는다
  for (const s of STAGES) {
    if (isDefenseCapital(s)) continue;   // 수도 슬롯은 ensureCapitalGuards 가 보정
    const gs = cityGuards.filter(g => g.home === s.id), total = gs.reduce((n, g) => n + g.maxUnits, 0);
    if (total === guardCap(s) || !total) continue;
    resetCityGuards(s, Math.min(1, gs.reduce((n, g) => n + g.army.units.length, 0) / total));
  }
}
function ensureCapitalGuards() {   // 수도가 된 도시(천도·구 저장)에 정원 54 만큼 수비군 슬롯을 만든다 — 빈 슬롯은 보충으로 채운다. 이미 있는 병력은 그대로
  for (const s of STAGES) {
    if (!isDefenseCapital(s)) continue;
    const total = guardCap(s), lv = CITY_SIZES[citySize(s)].level + cityKind(s).lv;
    for (let i = 0; i < Math.ceil(total / Sim.ARMY_MAX); i++) {
      const maxUnits = Math.min(Sim.ARMY_MAX, total - i * Sim.ARMY_MAX), f = cityGuards.find(g => g.id === 'guard:' + s.id + ':' + i);
      if (f) f.maxUnits = Math.max(f.maxUnits, maxUnits); else cityGuards.push(guardForce(s, i, [], maxUnits, lv));
    }
  }
}
function reinforceCityGuards() {   // 일반 도시는 5턴마다 도시 유형만큼, 수도는 2턴마다 max(유형,3)+2 만큼 수비군 보충 — 소유 세력 군량을 쓴다 (유지비 1턴치 보존선)
  for (const s of STAGES) {
    const k = cityKind(s), fac = stageFaction(s), cap = isDefenseCapital(s); if (besieged(s) || campaign.turn % (cap ? CAPITAL_REFILL.every : 5)) continue;
    let left = Math.min(guardRefill(s), grainRoom(fac, k.cost));
    for (const f of cityGuards.filter(g => g.home === s.id)) { const n = Math.min(left, f.maxUnits - f.army.units.length); for (let i = 0; i < n; i++) { const idx = f.army.units.length, k2 = f.army.units.filter(k => k === 'healer').length < healersFor(f.maxUnits) ? 'healer' : factionKey(fac, guardTroop(s, idx), idx); f.army.units.push(k2); f.army.growth.push(guardUp(enemyGrowth(k2, guardGradeAt(s, idx)))); } f.active = f.army.units.length > 0; left -= n; if (n) spendGrain(fac, n * k.cost); } }
}
const captureNote = s => { const k = cityKind(s), lump = k.lump?.[citySize(s)], cost = ECON.capture[citySize(s)]; return ` [${k.name}]${lump ? ' 군량 +' + lump + '(다음 턴)' : ''}${cost ? ' 군량 −' + cost + '(다음 턴, 모자라면 혼란 +2턴)' : ''}${k.ratio ? ' 수비군 정원 ' + k.ratio * 100 + '%' : ''} · ${ECON.unrest}턴 혼란(산출 0).`; };
const captureRatio = s => cityKind(s).ratio || 0.5;   // 병영은 점령 직후 수비군 정원 75%
const grainOf = f => campaign.grain[f] || 0;
const grainRoom = (f, cost) => Math.max(0, Math.floor((grainOf(f) - (campaign.econLog[f]?.upkeep || 0)) / cost));   // 유지비 1턴치는 남기고 쓴다
function spendGrain(f, n) { campaign.grain[f] = grainOf(f) - n; const l = campaign.econLog[f]; if (l) l.spent += n; }
// 전투 군량 (명세 121): 공격·수비 모두 병사 수만큼 군량을 쓰고, 못 낸 비율만큼 피로를 안고 싸운다. 독립 도시는 세력 창고가 없어 빠진다. 설계값
const RATION = { unit: 1.5, ft: 40 };   // unit: 병사 1명당 군량 (부대마다 올림) · ft: 한 톨도 못 냈을 때의 피로
function rations(sides) {   // [[세력, 병사 수], …] → [{ f, need, pay, ft }]. 같은 세력은 앞 부대부터 나눠 준다. 여기서는 빼지 않는다
  const left = {};
  return sides.map(([f, n]) => { if (!FACTIONS.includes(f)) return { f, need: 0, pay: 0, ft: 0 }; left[f] ??= grainOf(f); const need = Math.ceil(n * RATION.unit), pay = Math.min(need, left[f]); left[f] -= pay; return { f, need, pay, ft: need ? Math.round(RATION.ft * (1 - pay / need)) : 0 }; });
}
function eatRations(rs) { for (const { f, pay } of rs) if (pay) { campaign.grain[f] = Math.max(0, grainOf(f) - pay); const l = campaign.econLog[f]; if (l) l.battle = (l.battle || 0) + pay; } }
const forceRations = fs => rations(fs.map(f => [forceFaction(f), f.army.units.length]));
const fedPow = (fs, rs) => fs.reduce((n, f, i) => n + forcePow(f) * (1 - rs[i].ft * Sim.FT.penalty), 0);   // 화면 없이 계산하는 전투: 피로만큼 전투력이 준다
// 방어 시설 (명세 143, 설계값): 도시마다 성문·성벽을 군량으로 한 단계씩 올린다 (한 도시는 한 턴에 한 단계). 도시에 남아 주인이 바뀌어도 이어진다. 효과는 Sim.FORT.works
const WORK = { cost: [20, 35, 50], name: { gate: '성문', wall: '성벽' }, tools: 0.08, step: 0.02 };   // tools·step: 화면 없이 계산하는 전투와 AI 판단에서 낙석·기름·수리·높은 곳을 합친 값과 시설 한 단계의 값 (전투를 돌려 재서 맞춤)
const worksOf = s => campaign.works?.[s.id] || {}, worksText = s => Object.entries(WORK.name).filter(([k]) => worksOf(s)[k]).map(([k, n]) => `${n} ${worksOf(s)[k]}단계`).join(' · ');
function workWhy(f, s, kind) {   // 지금 올릴 수 없는 까닭 ('' 이면 된다)
  const lv = worksOf(s)[kind] || 0; return lv >= Sim.FORT.works.max ? '최대' : besieged(s) ? '포위당함' : worksOf(s).turn === campaign.turn ? '이번 턴 공사함' : grainOf(f) < WORK.cost[lv] ? '군량 부족' : '';
}
function buildWork(f, s, kind) {
  if (stageFaction(s) !== f || !WORK.name[kind] || workWhy(f, s, kind)) return false; const lv = worksOf(s)[kind] || 0;
  spendGrain(f, WORK.cost[lv]); campaign.works[s.id] = { ...worksOf(s), [kind]: lv + 1, turn: campaign.turn }; return true;
}
function aiWorkStep() {   // AI 세력도 같은 값으로, 남는 군량이 있으면 적과 닿은 도시부터 한 턴에 한 곳을 올린다
  for (const f of FACTIONS) {
    if (f === playerFaction() || factionDead(f) || campaign.famine[f]) continue; const sum = s => (worksOf(s).gate || 0) + (worksOf(s).wall || 0);
    const s = factionStages(f).filter(s => s.links.some(id => stageFaction(stageById(id)) !== f)).sort((a, b) => sum(a) - sum(b))[0], kind = s && ((worksOf(s).gate || 0) <= (worksOf(s).wall || 0) ? 'gate' : 'wall');
    if (s && grainOf(f) - WORK.cost[worksOf(s)[kind] || 0] >= storeCap(f) * AI_TRAIN.keep) buildWork(f, s, kind);
  }
}
// 원군 (명세 143): 이웃 도시에 있는 같은 세력의 가장 센 군단 하나가 전투 도중 공격군의 뒤로 온다. 포위당한 도시에는 닿지 못한다
const reliefForces = (s, f) => isField(s) || f === INDEP ? [] : enemyForces.filter(x => x.active && x.role !== 'garrison' && x.army.units.length && !(x.rest > 0) && forceFaction(x) === f && x.at !== s.id && !isField(stageById(x.at)) && reaches(f, x.at, s) && !aiSupportUsed.has(x.id) && !aiEngaged(x)).sort((a, b) => forcePow(b) - forcePow(a)).slice(0, 1);
const reliefPow = (s, f) => reliefForces(s, f).reduce((n, x) => n + forcePow(x), 0);
const homePow = (stage, pow) => Math.round(pow * (isField(stage) ? 1 : 1 + Sim.GATE.home + WORK.tools + WORK.step * ((worksOf(stage).gate || 0) + (worksOf(stage).wall || 0)))), HOME_TEXT = `수성 보너스 +${Math.round(Sim.GATE.home * 100)}%`;   // 명세 132: 수성 보너스
function feedForces(fs, rs) { eatRations(rs); fs.forEach((f, i) => { if (rs[i].ft) for (const g of f.army.growth) if (g) g.ft = Math.min(Sim.FT.max, (g.ft || 0) + rs[i].ft); }); }
const rationText = (...ns) => { const rs = rations(ns.map(n => [playerFaction(), n])), ft = Math.max(...rs.map(r => r.ft)); return `군량 −${rs.reduce((n, r) => n + r.pay, 0)}${ft ? ` · 부족해 피로 +${ft}` : ''}`; };   // 출전 전 안내
const storeCap = f => { const c = STAGES.filter(s => stageFaction(s) === f); return Math.min(ECON.cap, ECON.room + c.length * ECON.roomCity + c.filter(s => CITY_KIND[s.id] === 'granary').length * ECON.roomGranary); };   // 창고 용량
function factionIncome(f, C = courtOf(f)) {
  const ys = STAGES.filter(s => stageFaction(s) === f).map(s => (campaign.unrest[s.id] || 0) > campaign.turn || besieged(s) ? 0 : cityYield(s) * (1 + (C.gov[s.id]?.civil ? C.gov[s.id].p * 0.1 : 0))).sort((a, b) => b - a);
  return { n: ys.length, over: Math.max(0, ys.length - ECON.limit), total: ys.length ? ys.reduce((n, y, i) => n + (i >= ECON.limit ? y * ECON.over : y), ECON.base) * (1 + 0.03 * (C.post.pm || 0)) : 0 };
}
const upkeepOf = (f, C = courtOf(f), moved = 0) => Math.round(factionUnits(f) * ECON.unit * (1 - 0.03 * (C.post.agr || 0)) + moved * ECON.move + C.pay);   // 병력 유지비 + 이동 + 녹봉
function factionUnits(f) { return f === playerFaction() ? roster.reduce((n, c) => n + c.units.filter(Boolean).length, 0) : enemyForces.filter(x => x.active && forceFaction(x) === f && x.role !== 'garrison').reduce((n, x) => n + x.army.units.length, 0); }
const isDeserter = k => !namedRosterUnit(k) && k !== 'healer';
function desertCorps(x) {   // 군단에서 일반 병사 1명이 떠난다 (장수·회복병·군단장 제외, 슬롯 번호 큰 쪽부터) → 줄어든 수
  const a = x.army || x, i = a.units.findLastIndex(k => k && isDeserter(k)); if (i <= 0) return 0;
  if (x.army) { a.units.splice(i, 1); a.growth.splice(i, 1); } else { a.units[i] = null; a.growth[i] = null; }
  return 1;
}
const desertFaction = f => (f === playerFaction() ? roster : enemyForces.filter(x => x.active && forceFaction(x) === f && x.role !== 'garrison')).reduce((n, x) => n + desertCorps(x), 0);   // 기근: 기동 군단마다 1명
function economyStep() {   // 턴 종료: 점령 감지(혼란·일시금) → 수입 − 유지비 → 상한·기근·탈영
  const moved = {}, lumps = {}, caps = {}, log = campaign.econLog = {};
  for (const m of campaign.movement) { const f = m.team === 'player' ? playerFaction() : m.faction; moved[f] = (moved[f] || 0) + 1; }
  for (const s of STAGES) {
    const f = stageFaction(s), prev = campaign.econOwner[s.id];
    if (prev && prev !== f) { if (siegeOf(s)?.gave !== campaign.turn) campaign.unrest[s.id] = campaign.turn + ECON.unrest; lumps[f] = (lumps[f] || 0) + (cityKind(s).lump?.[citySize(s)] || 0); (caps[f] ||= []).push(s); }
    campaign.econOwner[s.id] = f;
  }
  for (const f of FACTIONS) {
    const C = courtOf(f), inc = factionIncome(f, C), famineBefore = campaign.famine[f] || 0; if (!inc.n || factionDead(f)) { log[f] = { income: 0, upkeep: 0, lump: 0, decay: 0, capture: 0, spent: 0, refill: 0, desert: 0, n: 0, over: 0, capped: false, grain: grainOf(f) }; continue; }
    const income = Math.round(inc.total), upkeep = upkeepOf(f, C, moved[f]), lump = lumps[f] || 0, room = storeCap(f); let avail = Math.max(0, grainOf(f) + income + lump - upkeep), capture = 0;
    for (const s of caps[f] || []) { const need = ECON.capture[citySize(s)] || 0, pay = Math.min(need, avail); avail -= pay; capture += pay; if (pay < need) campaign.unrest[s.id] += 2; }   // 점령 군량 비용(명세 65 2단계): 있는 만큼만 내고 점령은 유지, 모자라면 혼란 +2턴
    const raw = grainOf(f) + income + lump - upkeep - capture, decay = Math.max(0, raw - room);   // decay: 창고가 차서 버린 군량
    campaign.grain[f] = Math.max(0, raw - decay); campaign.famine[f] = campaign.grain[f] === 0 ? famineBefore + 1 : 0;
    log[f] = { income, upkeep, lump, decay, capture, spent: 0, refill: 0, desert: campaign.famine[f] >= ECON.desertFrom && (campaign.famine[f] - ECON.desertFrom) % 2 === 0 ? desertFaction(f) : 0, n: inc.n, over: inc.over, capped: decay > 0, grain: campaign.grain[f] };
  }
  for (const [id, z] of Object.entries(campaign.siege)) if (z.turn !== campaign.turn && !besiegersOf(stageById(id)).some(x => x.at === id) && ++z.food >= foodMax(stageById(id))) delete campaign.siege[id];   // 포위가 풀린 도시는 식량이 1씩 찬다 (포위군이 쳐들어온 턴에는 차지 않는다)
}
const REFILL_TROOPS = ['sword', 'shield', 'archer', 'cav', 'sword', 'shield', 'mage'];
const refillSlots = corps => { const away = (campaign.hostages || []).filter(h => h.corpsId === corps.id).map(h => h.slot); return corps.units.map((k, i) => i).filter(i => i && !corps.units[i] && !away.includes(i)); };   // 명세 107: 채울 빈 칸 — 군단장 칸과 사절·인질로 나간 장수 자리는 비워 둔다
const refillRate = corps => cityKind(stageById(corps.at)).corps + half(courtOf(playerFaction()).post.cav);
const refillBlock = corps => { const st = stageById(corps.at); return !namedRosterUnit(corps.units[0]) ? '군단장 없음' : st.owner !== 'player' ? '아군 도시 밖' : besieged(st) ? '포위당함' : ''; };
function refillNote(corps) {   // 편성 화면: 다음 진행에 채울 병사 수 또는 못 채우는 이유
  const n = refillSlots(corps).length, room = grainRoom(playerFaction(), refillCost(cityKind(stageById(corps.at)))), why = refillBlock(corps) || (corps.target ? '이동 예약' : room ? '' : '군량 부족');
  return !n ? '' : why ? `보충 안 됨(${why})` : `보충 +${Math.min(n, room, refillRate(corps))}명/턴`;
}
function replenishPlayer() {   // 이동하지 않고 아군 도시에 머문 군단이 도시 유형만큼 빈 칸을 군량으로 채운다 (등급 C 고정)
  const f = playerFaction(), moved = new Set(campaign.movement.filter(m => m.team === 'player').map(m => m.corpsIndex)); let total = 0;
  roster.forEach((corps, idx) => {
    if (moved.has(idx) || refillBlock(corps)) return;
    const k = cityKind(stageById(corps.at)), slots = refillSlots(corps);
    let healers = corps.units.filter(x => x === 'healer').length; const n = Math.min(refillRate(corps), slots.length, grainRoom(f, refillCost(k)));
    for (const i of slots.slice(0, n)) {
      const key = healers < healersFor(corps.units.length) ? (healers++, 'healer') : factionKey(f, REFILL_TROOPS[(i + corps.id - 1) % REFILL_TROOPS.length], i);
      corps.units[i] = key; corps.growth[i] = Sim.levelStats(key, 'player', 1, 'C');
    }
    if (n) { spendGrain(f, n * refillCost(k)); total += n; if (campaign.econLog[f]) campaign.econLog[f].refill += n; }
  });
  return total;
}
function econWarning() {   // 플레이어 세력 경고: 단계가 올라갈 때 한 번만 팝업
  const f = playerFaction(), l = campaign.econLog[f]; if (!l || !l.n) return;
  const tier = grainOf(f) === 0 ? 2 : grainOf(f) + l.income - l.upkeep < ECON.warn ? 1 : 0;
  if (tier > (campaign.warnTier || 0)) showDiplomacyResult(tier === 2 ? '기근 발생' : '군량 주의', [tier === 2 ? '군량이 바닥났습니다 — 병력 보충이 중단되고 다음 턴부터 군단마다 병사가 탈영합니다.' : `군량이 부족해집니다 (${grainOf(f)}, 순수입 ${l.income - l.upkeep >= 0 ? '+' : ''}${l.income - l.upkeep}/턴) — 다음 턴 병력 보충 중단/탈영 위험.`], false, '군량');
  campaign.warnTier = tier;
}
const enemyGrowth = (key, sg = 'C') => ({ ...Sim.levelStats(key, 'enemy', 1, sg), xp: 0 });   // 명세 125: 어느 세력의 장수든 1레벨에서 시작한다 (병사는 레벨 없음)
function setEnemyRole(force, stage, role, level = stage.level) {   // level: 병사 등급을 정하는 도시 수준. 장수 레벨은 각자의 growth.lv (명세 125)
  const fac = force.fac || stage.faction, unit = Sim.U[force.army.leader];   // 도시 소속이 바뀌어도 군단 이름은 군단의 소속을 따른다
  if (role === 'garrison') force.at = force.home || stage.id;
  force.role = role; force.home = force.home || stage.id; force.level = level; force.army.role = role;
  force.army.name = unit ? `${fac}군 · ${unit.name} 부대` : `${fac}군 · ${role === 'garrison' ? '수비' : '원정'}군`;
  const oldGrowth = force.army.growth || [];
  force.army.growth = force.army.units.map((key, i) => { const old = oldGrowth[i]; if (namedRosterUnit(key) && old?.lv) return old; const g = enemyGrowth(key, old?.sg ?? (role === 'garrison' ? guardGradeAt(stage, i) : Sim.soldierGradeAt(level, i))); if (old?.ft) g.ft = old.ft; return g; }); return force;   // 저장된 피로(명세 97)는 이어 간다
}
const forceLv = f => f.army.growth?.[f.army.units.indexOf(f.army.leader)]?.lv || 1;   // 화면에 적는 군단 레벨 = 군단장 레벨
const enemyForces = [];
function addEnemyFaction(faction) {   // AI 세력의 군단 전부: 군단장(슬롯 0)만 이름 있는 장수, 나머지는 도시 지형의 병사. 자기 도시에 분산 배치
  const perCity = {};
  FACTION_CORPS[faction].forEach((lead, n) => {
    const at = startCity(faction, n), stage = stageById(at), pool = THEME_UNITS[stage.theme], k = perCity[at] = (perCity[at] ?? -1) + 1, units = withHealers(Array.from({ length: Sim.ARMY_MAX }, (_, i) => pool[(n + i) % pool.length])); units[0] = lead; for (let i = 1; i < units.length; i++) units[i] = factionKey(faction, units[i], i); placeMembers(faction, n, units);
    enemyForces.push(setEnemyRole({ id: enemyForces.length, fac: faction, corpsNo: n + 1, at, home: at, active: true, army: { team: 'enemy', name: '', at: [18 + 7 * k, 18], leader: lead, units, reserve: k > 0, reserveAt: 12, leaderRear: n === 0, formation: n === 0 ? 'guard' : 'block', trig: { near: 12, t: 60 } } }, stage, 'expedition'));
  });
}
const stageEnemyCount = stage => allForces().filter(f => f.active && f.at === stage.id && forceFaction(f) !== playerFaction()).reduce((n, f) => n + f.army.units.length, 0);
const campaign = { playerFaction: '여포', at: START_STAGE, corps: 0, from: null, battle: null, invasion: false, destination: null, movement: [], movementPage: 0, pendingEncounter: null, responsePage: 0, intel: [], turn: 1, completed: false, relations: JSON.parse(JSON.stringify(DEFAULT_RELATIONS)), aiRelations: initialAiRelations(), aiBattles: [], capitals: { ...CAPITALS }, rulers: { ...INITIAL_RULERS }, heirsV1: true, heroRosterV1: true, heroRosterV2: true, heroGradeV1: true, heroGradeV2: true, heroGradeV3: true, dead: {}, digest: [], newsLog: [], newsMode: 'important', aiLast: {}, frontlineHp50: true, hp30v1: true, hp50v2: true, hpReduced30: true, hpX: Sim.HP_X, heroX: Sim.HERO_X, guardX: GUARD_X, corpsMax: Sim.ARMY_MAX, lvCap15: true, milestoneV1: true, enemyRolesLv1: true, enemyWavesLv2: true, enemyRatioLv3: true, enemyRatioLv4: true, enemyCurveV1: true, uniqueItemsV1: true, expeditionWaves: {}, rewarded: {}, items: { ironsword: 2, armor: 2, bowguard: 1, charm: 1, seal_ar: 1, seal_dr: 1, green_dragon: 1, twin_halberd: 1, sky_halberd: 0, warsword: 0, wardrum: 0, banner: 0, goldmail: 0, tally: 0 }, training: [], trainNews: [], notice: START_NOTICE['여포'], ...econInit(), ...dipInit() };
const INDEP_REL = Object.freeze({ status: 'war', truceUntil: 0 });   // 주인 없는 땅과 아직 교섭하지 않은 독립 군주: 늘 공격할 수 있다 (명세 85·147)
const relationOf = faction => faction === INDEP ? INDEP_REL : campaign.relations?.[faction] || (isLord(faction) ? INDEP_REL : 0) || DEFAULT_RELATIONS[faction] || { status: 'neutral', truceUntil: 0 };
// 원정 지도 편성: 기존 본대·기마대·궁병대는 한 군단의 6명 단위 묶음이다.
const ROSTER_MAX = 100;
const roster = [];   // 원정 지도 편성: 한 군단 = Sim.ARMY_MAX 칸, 슬롯 0 이 군단장(이름 있는 장수)
const LEGACY_MAX_LEVEL = 99;   // 옛 저장의 포로 Lv 검증 한계 (읽을 때 lvCap15 가 상한으로 내린다)
const SAVE_KEY = 'sgsp-campaign-v1', SAVE_VERSION = 31, SAVE_SLOTS = 3;   // v31: 191년 10월 시나리오(명세85: 도시 소유·독립 도시·장수 등장 debuted) — v30 이하 저장은 거부 / v30: 도시 최적화 54→37거점(서량·익주·형주·양주 삭제, v0.1.400) — v29 이하 저장은 거부하고 새 게임 안내 / v29: 거점 18→54·장수 126명(명세 84) — v28 이하 저장은 거부하고 새 게임 안내 / v28: 호감도 올리기 7필드(giftCool·giftLog·tributeStreak·goodwill·envoyCool·hostages·aidLast, 명세 72) — v27: 원작 북동부 도시16·관문2, 이전 지도 저장 거부 — v26: 주 9개·도시 26 (명세 71) — v25: 도시 31·장수 50·군단 16 (명세 67) — v24: 역사 외교 호감도(affinity·affLast·truceStreak·dipCool·aiCool·warSince·dipLog) — v23: 도시 특성·군량(grain·famine·econOwner·unrest·econLog) — v22: 기동 군단 70% 감소(30군단·군단당 장수 여럿) — v21: 조조 능력치 배율 3.8·전투력식 군사/치유 보정(성장치 재산정) — v20: 병종 역할 능력치(성장치 재산정) — v19: 장수 전사·포로·처우 — 이전 저장은 보존하되 불러오지 않는다
let stratPractice = null;   // 명세 76: 전략 화면 실습 상태 {step,flags,snap,stepT,advT,denyT} (저장하지 않는 모듈 변수). null 이 아니면 saveCampaign·startBattle 이 막힌다
let tutorialBattle = null;   // 명세 70: 새 게임 연습 전투 상태(저장하지 않는 모듈 변수). null 이 아니면 saveCampaign 이 막힌다
let mapFx = null;   // 군단 이동 안내 확대 연출 상태 (명세 81 C, 저장 안 함)
let activeSaveSlot = 1, saveSlotMode = null, startFactionSelect = false;
const saveKey = slot => `${SAVE_KEY}-${slot}`;
function initialPlayerRelations(faction) {
  const out = {};
  for (const other of FACTIONS) if (other !== faction) out[other] = pairRel(faction, other);
  return out;
}
function buildPlayerRoster(faction) {   // 플레이어 세력의 군단 전부: 군단장(슬롯 0)만 이름 있는 장수, 시작 도시는 자기 도시에 분산
  const troops = ['sword', 'shield', 'archer', 'cav', 'sword', 'shield', 'mage'];
  roster.length = 0;
  FACTION_CORPS[faction].forEach((lead, n) => {
    const units = withHealers(Array.from({ length: Sim.ARMY_MAX }, (_, i) => troops[(i + n) % troops.length])); units[0] = lead; for (let i = 1; i < units.length; i++) units[i] = factionKey(faction, units[i], i); placeMembers(faction, n, units);
    const growth = units.map(key => Sim.levelStats(key, 'player', 1));
    for (let i = 0; i < units.length; i++) { const item = Object.entries(Sim.ITEMS).find(([, v]) => v.unique && v.owner === units[i]); if (item) { growth[i].item = item[0]; campaign.items[item[0]] = 0; } }
    roster.push({ id: n + 1, name: `신규 군단 ${n + 1}`, at: startCity(faction, n), target: null, units, growth });
  });
}
function distributePlayerInfantry() {
  let n = 0;
  for (const corps of roster) for (let i = 0; i < corps.units.length; i++) if (corps.units[i] === 'sword' || corps.units[i] === 'shield') { if (n++ % 2) corps.units[i] = 'spear'; }
}
function resetCampaignData(faction = '여포') {
  STAGES.forEach((s, i) => { s.faction = INITIAL_FACTIONS[i]; s.owner = s.faction === faction ? 'player' : 'enemy'; }); enemyForces.length = 0;
  campaign.prisoners = []; campaign.fallen = []; campaign.custodyNews = []; campaign.debuted = []; campaign.ronin = roninInit(); campaign.loyal = {}; campaign.wounds = {}; campaign.plot = 0; campaign.training = []; campaign.trainNews = [];
  const at = CAPITALS[faction];
  Object.assign(campaign, { playerFaction: faction, at, corps: 0, from: null, battle: null, invasion: false, destination: null, movement: [], movementPage: 0, pendingEncounter: null, responsePage: 0, intel: [], turn: 1, completed: false, relations: initialPlayerRelations(faction), aiRelations: initialAiRelations(faction), aiBattles: [], capitals: { ...CAPITALS }, rulers: { ...INITIAL_RULERS }, heirsV1: true, heroRosterV1: true, heroRosterV2: true, heroGradeV1: true, heroGradeV2: true, heroGradeV3: true, dead: {}, digest: [], newsLog: [], newsMode: 'important', aiLast: {}, frontlineHp50: true, hp30v1: true, hp50v2: true, hpReduced30: true, hpX: Sim.HP_X, heroX: Sim.HERO_X, guardX: GUARD_X, corpsMax: Sim.ARMY_MAX, lvCap15: true, milestoneV1: true, enemyRolesLv1: true, enemyWavesLv2: true, enemyRatioLv3: true, enemyRatioLv4: true, enemyCurveV1: true, uniqueItemsV1: true, expeditionWaves: {}, rewarded: {}, items: { ironsword: 2, armor: 2, bowguard: 1, charm: 1, seal_ar: 1, seal_dr: 1, green_dragon: 1, twin_halberd: 1, sky_halberd: 0, warsword: 0, wardrum: 0, banner: 0, goldmail: 0, tally: 0 }, notice: `${faction}군의 수도 ${stageById(at).name}에서 원정을 시작한다.` });
  buildPlayerRoster(faction); for (const f of FACTIONS) if (f !== faction) addEnemyFaction(f);
  distributePlayerInfantry(); cityGuards.length = 0; STAGES.forEach(s => resetCityGuards(s));
  campaign.pacified = null; Object.assign(campaign, econInit(), dipInit()); for (const s of STAGES) campaign.econOwner[s.id] = stageFaction(s);
}
function canManualSave() { return !tutorialBattle && !stratPractice && stratTutStep < 0 && !custodyOpen() && state === 'map' && !campaign.pendingEncounter && !campaign.movement.length && !allyChoice && !warnMove && !diplomacyResult && !diplomacyView && !scoutView && !econView && !heroView && !trainView && !campaign.battle; }   // 전략 화면에서 이동·교전 처리가 끝난 시점에만 저장할 수 있다
const campaignPayload = () => ({ ver: SAVE_VERSION, owners: STAGES.map(s => s.owner), factions: STAGES.map(s => s.faction), enemyForces, cityGuards, roster, campaign: { ...campaign, battle: null, pendingEncounter: null, movement: [], movementPage: 0, invasion: false, from: null } });   // 저장 슬롯과 전략 실습 스냅샷(명세 76)이 같이 쓰는 페이로드
let savedTurn = 1;   // 명세 95 S6: 마지막으로 저장·불러오기·새로 시작한 턴 — 지금 턴과 다르면 저장 안 한 진행이 있다
function saveCampaign(slot = activeSaveSlot, manual = false) {   // manual=true(저장 버튼)일 때만 실제로 저장한다. 그 밖의 호출(자동 저장)은 하지 않는다
  if (!manual || tutorialBattle || stratPractice) return false;   // 연습 전투·전략 실습 중에는 어떤 경로로도 슬롯을 덮지 않는다 (명세 70·76)
  activeSaveSlot = slot;
  try { localStorage.setItem(saveKey(slot), JSON.stringify(campaignPayload())); savedTurn = campaign.turn; return true; } catch (e) { /* 저장소를 못 쓰면 현재 플레이는 계속한다 */ }
}
const rawSave = slot => localStorage.getItem(saveKey(slot)) || (slot === 1 ? localStorage.getItem(SAVE_KEY) : '') || '';
const slotPreviews = [];
function slotPreview(slot) {
  let raw='';
  try { raw=rawSave(slot); } catch {}
  if(slotPreviews[slot]?.raw===raw) return slotPreviews[slot];
  let data;
  try { if(raw) data=JSON.parse(raw); } catch {}
  const campaign=data?.ver===SAVE_VERSION ? data.campaign : null;
  return slotPreviews[slot]={raw,turn:campaign?.turn||1,at:campaign?.at,faction:campaign?.playerFaction,
    status:campaign?'saved':raw?'unavailable':'empty'};
}
function titleSaveStatus() {
  let status='empty';
  for(let slot=1;slot<=SAVE_SLOTS;slot++){
    const current=slotPreview(slot).status;
    if(current==='saved') return current;
    if(current==='unavailable') status=current;
  }
  return status;
}
function readCampaign(slot = activeSaveSlot) { try { const d = JSON.parse(rawSave(slot) || 'null'); return d && d.ver === SAVE_VERSION ? d : null; } catch (e) { return null; } }
function staleSave(slot) { try { const raw = rawSave(slot); return !!raw && !readCampaign(slot); } catch (e) { return false; } }   // 이전 규칙으로 저장된 데이터
function hasCampaign(slot = null) { try { return slot ? !!readCampaign(slot) : Array.from({ length: SAVE_SLOTS }, (_, i) => i + 1).some(hasCampaign); } catch (e) { return false; } }
function shrinkCorps(data) {   // 명세 135: 군단마다 군단장·장수·병사 순으로 정원까지 남긴다. 넘치는 장수는 같은 곳의 새 군단이 되고, 넘치는 병사는 떠난다
  const M = Sim.ARMY_MAX, split = (units, growth, room = M) => { const all = units.map((k, i) => ({ k, g: growth?.[i] || null })).filter(x => x.k), lead = all.filter((x, i) => i === 0), rest = all.slice(1), sorted = [...lead, ...rest.filter(x => namedRosterUnit(x.k)), ...rest.filter(x => !namedRosterUnit(x.k))], out = [sorted.slice(0, room)], more = sorted.slice(room).filter(x => namedRosterUnit(x.k)); for (let i = 0; i < more.length; i += M) out.push(more.slice(i, i + M)); return out; };
  const pad = l => Array.from({ length: M }, (_, i) => l[i] ?? null), nextId = list => Math.max(0, ...list.map(x => x.id)) + 1;
  for (const c of [...data.roster]) { const out = (data.campaign.hostages || []).filter(h => h && h.corpsId === c.id), room = Math.max(1, M - out.length); out.forEach((h, i) => { h.slot = Math.max(1, M - 1 - i); }); split(c.units, c.growth, room).forEach((g, i) => {   // 나가 있는 인질·사절의 자리는 비워 둔다
    const units = pad(g.map(x => x.k)), growth = pad(g.map(x => x.g));
    if (!i) Object.assign(c, { units, growth }); else { const id = nextId(data.roster); data.roster.push({ id, name: `신규 군단 ${id}`, at: c.at, target: null, units, growth }); }
  }); }
  for (const f of [...data.enemyForces]) split(f.army.units, f.army.growth).forEach((g, i) => {
    const units = g.map(x => x.k), growth = g.map(x => x.g);
    if (!i) Object.assign(f.army, { units, growth }); else data.enemyForces.push({ ...f, id: nextId(data.enemyForces), army: { ...f.army, units, growth, leader: units[0] } });
  });
  data.campaign.corpsMax = M;
}
function restoreCampaign(data) {
  if (!data || !Array.isArray(data.owners) || data.owners.length !== STAGES.length || !Array.isArray(data.enemyForces) || !Array.isArray(data.roster) || !data.roster.length || !data.campaign || data.roster.some(c => !stageById(c.at) || !Array.isArray(c.units)) || data.enemyForces.some(f => !stageById(f.at) || !f.army)) return false;
  const cp = data.campaign, validRef = ref => ref === null || typeof ref === 'string' && /^(p:\d+|e:(\d+|guard:[a-z]+:\d+))$/.test(ref);
  if (!Array.isArray(cp.prisoners) || !Array.isArray(cp.fallen) || !Array.isArray(cp.custodyNews) || cp.custodyNews.some(line => typeof line !== 'string') || cp.fallen.some(key => !namedRosterUnit(key)) || new Set(cp.fallen).size !== cp.fallen.length) return false;
  if (!cp.grain || !cp.famine || !cp.econOwner || !cp.unrest || !cp.econLog || FACTIONS.some(f => !Number.isInteger(cp.grain[f]) || cp.grain[f] < 0 || cp.grain[f] > 300 || !Number.isInteger(cp.famine[f]) || cp.famine[f] < 0)) return false;
  for (const f of FACTIONS) cp.grain[f] = Math.min(cp.grain[f], ECON.cap);   // 명세 61: 상한 300→200 — 이전 v24 저장의 초과분은 상한으로 줄여 불러온다 (구조 변경 없음, 버전 유지)
  const held = new Set();
  for (const p of cp.prisoners) {
    if (p?.growth) p.growth.xp ??= 0;   // 싸운 적 없는 장수는 경험치 칸이 없다 — 인질이 억류되면 저장이 통째로 열리지 않았다
    if (!p || !namedRosterUnit(p.key) || held.has(p.key) || cp.fallen.includes(p.key) || !FACTIONS.includes(p.owner) || !FACTIONS.includes(p.origin) || p.owner === p.origin || !stageById(p.at) || !stageById(p.home) || !validRef(p.heldBy) || !validRef(p.originRef) || !['pending', 'held'].includes(p.status) || !Number.isInteger(p.turn) || p.turn < 1 || p.turn > cp.turn || !Number.isInteger(p.lastAttempt) || p.lastAttempt > cp.turn || !p.growth || !Number.isInteger(p.growth.lv) || p.growth.lv < 1 || p.growth.lv > LEGACY_MAX_LEVEL || !Number.isFinite(p.growth.maxHp) || p.growth.maxHp <= 0) return false;
    for (const key of ['atk','df','ad','md','aa','hr','sp','ar','dr','xp']) if (!Number.isFinite(p.growth[key]) || p.growth[key] < 0) return false;
    held.add(p.key);
  }
  cp.wounds = Object.fromEntries(Object.entries(cp.wounds || {}).filter(([k, t]) => namedRosterUnit(k) && Number.isInteger(t) && t >= cp.turn && t <= cp.turn + 3));   // 명세 138: 옛 저장에는 없다
  const unavailable = new Set([...held, ...cp.fallen]);
  if (data.enemyForces.some(f => !Array.isArray(f.army.units))) return false;
  for (const c of data.roster) { c.growth ||= []; c.units.forEach((k, i) => { if (unavailable.has(k)) c.units[i] = c.growth[i] = null; }); fixCorpsLeader(c); }   // v0.1.468 까지는 포로가 등장 시기에 한 번 더 나올 수 있었다: 군단 쪽을 지우고 연다
  for (const f of data.enemyForces) { const { units, growth = [] } = f.army; for (let i = units.length - 1; i >= 0; i--) if (unavailable.has(units[i])) { units.splice(i, 1); growth.splice(i, 1); } fixForceLeader(f); }
  let guardFill = null;   // 명세 135: 군단 정원 18명 시절의 저장 — 도시별 수비 인원 비율만 재고, 수비대는 아래에서 새 정원으로 다시 편성한다
  if ((cp.corpsMax || 18) !== Sim.ARMY_MAX || (cp.guardX || 1) !== GUARD_X) {
    if (!Array.isArray(data.cityGuards) || data.cityGuards.some(f => !stageById(f.home) || !(f.maxUnits > 0) || !Array.isArray(f.army?.units) || !Array.isArray(f.army.growth))) return false;
    guardFill = {}; for (const s of STAGES) { const gs = data.cityGuards.filter(f => f.home === s.id); guardFill[s.id] = Math.min(1, gs.reduce((n, f) => n + f.army.units.length, 0) / Math.max(1, gs.reduce((n, f) => n + f.maxUnits, 0))); }
    shrinkCorps(data);
  }
  const guardMax = (s, i, total) => Math.min(Sim.ARMY_MAX, total - i * Sim.ARMY_MAX), slotsFor = total => Math.ceil(total / Sim.ARMY_MAX);   // 수도 정원·도시 등급 정원·v0.1.352 이전 도시 크기 정원 어느 쪽이든 허용 — 수도 여부는 복원 뒤에야 알 수 있다 (크기 정원 저장은 아래 migrateGuardSizes 가 등급 정원으로 바꾼다)
  const stageSizes = s => [GUARD_GRADE[s.grade].units, CITY_SIZES[citySize(s)].units, ...capitalSizes()];
  const guardOk = f => { const s = stageById(f.home), i = +String(f.id).split(':')[2], sizes = s && stageSizes(s); return !!s && sizes.some(c => i < slotsFor(c) && f.maxUnits === guardMax(s, i, c)); };
  const perStage = {}; for (const f of data.cityGuards || []) perStage[f.home] = (perStage[f.home] || 0) + 1;
  if (!guardFill && (!Array.isArray(data.cityGuards) || new Set(data.cityGuards.map(f => f.id)).size !== data.cityGuards.length || STAGES.some(s => !stageSizes(s).map(slotsFor).includes(perStage[s.id])) || data.cityGuards.some(f => !stageById(f.home) || !String(f.id).startsWith('guard:' + f.home + ':') || !guardOk(f) || f.at !== f.home || f.role !== 'garrison' || f.level !== CITY_SIZES[citySize(stageById(f.home))].level + cityKind(stageById(f.home)).lv || !f.army || !Array.isArray(f.army.units) || !Array.isArray(f.army.growth) || f.army.units.length !== f.army.growth.length || f.army.units.length > f.maxUnits || f.army.units.some(k => !Sim.U[k]?.generic) || f.army.growth.some(v => !v || !Number.isFinite(v.lv) || !Number.isFinite(v.maxHp))))) return false;
  const battle = data.campaign.battle && stageById(data.campaign.battle), pendingStage = data.campaign.pendingEncounter && stageById(data.campaign.pendingEncounter.stage); if (data.campaign.battle && !battle || data.campaign.pendingEncounter && !pendingStage) return false;
  if (!cp.hpReduced30) {
    const growth = [...data.roster.flatMap(c => c.growth || []), ...data.enemyForces.flatMap(f => f.army.growth || []), ...data.cityGuards.flatMap(f => f.army.growth), ...cp.prisoners.map(p => p.growth)];
    for (const g of new Set(growth)) if (g && Number.isFinite(g.maxHp)) g.maxHp = Math.max(1, Math.round(g.maxHp * Sim.HP_SCALE));
    cp.hpReduced30 = true;
  }
  if ((cp.hpX || 1) !== Sim.HP_X) {   // 명세 110·115: 저장된 최대 체력을 지금 배율로 (v0.1.467 까지의 저장은 1배, v0.1.476 까지는 3배). 군단·적·수비대·포로·인질 어디에 있든 성장치는 모두 maxHp 를 갖는다
    const scale = (o, k) => { if (Number.isFinite(o.maxHp)) o.maxHp = Math.max(1, Math.round(o.maxHp * k)); for (const v of Object.values(o)) if (v && typeof v === 'object') scale(v, k); };
    scale(data, Sim.HP_X / (cp.hpX || 1)); cp.hpX = Sim.HP_X;
  }
  const eachHero = fn => {   // 저장에서 이름 있는 장수·일반 대장의 성장치가 있는 곳 전부
    const visit = (key, g, team = 'player') => { if (key && g && Sim.U[key] && !Sim.U[key].generic) fn(key, g, team); };
    for (const c of data.roster) c.units.forEach((k, i) => visit(k, c.growth && c.growth[i]));
    for (const f of data.enemyForces) f.army.units.forEach((k, i) => visit(k, f.army.growth && f.army.growth[i], 'enemy'));
    for (const p of cp.prisoners) visit(p.key, p.growth, p.origin === cp.playerFaction ? 'player' : 'enemy');
    for (const [k, r] of Object.entries(cp.ronin || {})) visit(k, r?.growth, 'enemy');
    for (const h of cp.hostages || []) if (h) visit(h.key, h.growth);
  };
  if ((cp.heroX || 1) !== Sim.HERO_X) {   // 명세 114: 저장된 장수의 공격·방어를 지금 배율로 (v0.1.474 까지의 저장은 1배). 아래 마일스톤 소급은 새 기준값으로 더하므로 그보다 먼저
    const k = Sim.HERO_X / (cp.heroX || 1); eachHero((key, g) => { for (const s of ['atk', 'df']) if (Number.isFinite(g[s])) g[s] = Math.round(g[s] * k * 10) / 10; }); cp.heroX = Sim.HERO_X;
  }
  cp.guardX = GUARD_X;   // 배율이 다른 저장의 수비대는 아래에서 다시 편성한다 (guardFill)
  if (!cp.milestoneV1) {   // 명세 82 B4: 이미 도달한 마일스톤(5·10·…·Lv)을 한 번 소급 지급 (levelStats 로 새로 만든 값과 같아진다). 일반 병사는 대상 아님
    eachHero((key, g) => Sim.grantMilestones(g, key, 0, g.lv));
    cp.milestoneV1 = true;
  }
  eachHero((key, g) => { delete g.path; });   // 명세 127: 병종 성장은 고르지 않고 레벨로 정해진다 (v0.1.490 까지의 저장에는 고른 길이 있다)
  if (!cp.lvCap15) {   // 명세 125: Lv16 이상이던 장수는 Lv15 능력치로 다시 계산한다 (장비·병종 성장은 그대로)
    eachHero((key, g, team) => { if (g.lv > Sim.MAX_LEVEL) Object.assign(g, Sim.levelStats(key, team, Sim.MAX_LEVEL), { xp: 0 }); });
    for (const f of data.enemyForces) f.level = Math.min(f.level, 30);   // 군단의 level 은 병사 등급을 정하는 도시 수준 (최고 30)
    cp.lvCap15 = true;
  }
  STAGES.forEach((s, i) => { s.owner = data.owners[i]; s.faction = data.factions && data.factions[i] || INITIAL_FACTIONS[i]; }); enemyForces.splice(0, enemyForces.length, ...data.enemyForces); roster.splice(0, roster.length, ...data.roster);
  for (const force of enemyForces) setEnemyRole(force, stageById(force.home) || stageById(force.at), force.role || 'garrison', force.level);
  { const seen = new Set(); cp.training = (Array.isArray(cp.training) ? cp.training : []).filter(t => t && typeof t.k === 'string' && namedRosterUnit(t.k) && Number.isInteger(t.p) && t.p >= 0 && t.p <= 30 && !seen.has(t.k) && seen.add(t.k)).map(t => ({ k: t.k, p: t.p })).slice(0, TRAIN.max); cp.trainNews = (Array.isArray(cp.trainNews) ? cp.trainNews : []).filter(t => typeof t === 'string').slice(0, 20); }   // 명세 83 R5: 옛 저장엔 필드가 없고 Object.assign 은 없는 키를 덮지 않아 이전 판의 예약이 새므로 항상 정리한다. 손상 항목은 버린다(저장 전체를 거부하지 않는다)
  cp.works = Object.fromEntries(Object.entries(cp.works || {}).filter(([id, w]) => stageById(id) && w).map(([id, w]) => { const lv = k => Number.isInteger(w[k]) ? Math.max(0, Math.min(Sim.FORT.works.max, w[k])) : 0; return [id, { gate: lv('gate'), wall: lv('wall'), turn: w.turn }]; }));   // 명세 143: 옛 저장엔 없다
  cp.siege = Object.fromEntries(Object.entries(cp.siege || {}).filter(([id, z]) => stageById(id) && z && Number.isInteger(z.food) && z.food >= 0));   // 명세 104: 옛 저장엔 없다(모든 도시 식량이 가득 찬 상태)
  { const pick = o => Object.fromEntries(Object.entries(o || {}).filter(([, e]) => e && namedRosterUnit(e.k) && Number.isInteger(e.t))); cp.office = { post: pick(cp.office?.post), gov: pick(cp.office?.gov) }; }   // 명세 105: 옛 저장엔 없다. 자리·장수가 맞는지는 officeBook 이 거른다
  data.campaign.items ||= {};
  for (const key of Object.keys(Sim.ITEMS)) if (!Number.isFinite(data.campaign.items[key])) data.campaign.items[key] = 0;
  Object.assign(campaign, data.campaign); delete campaign.difficulty;   /* 옛 저장의 AI 난이도 필드(명세 81) — 다시 저장될 때 되살아나지 않게 */ if (!Array.isArray(data.campaign.pacified)) campaign.pacified = null; campaign.loyal = Object.fromEntries(Object.entries(data.campaign.loyal || {}).filter(([k, v]) => namedRosterUnit(k) && v >= 0 && v <= 100)); campaign.plot = data.campaign.plot || 0;   /* 명세 124: 옛 저장엔 없다 */ campaign.playerFaction ||= '여포'; campaign.corps = Math.max(0, Math.min(roster.length - 1, campaign.corps || 0)); campaign.battle = battle; if (campaign.pendingEncounter) { campaign.pendingEncounter.stage = pendingStage; campaign.pendingEncounter.responders = (campaign.pendingEncounter.responders || []).filter(i => combatReadyCorps(roster[i])); campaign.pendingEncounter.unopposed = !campaign.pendingEncounter.responders.length; }
  cityGuards.splice(0, cityGuards.length, ...data.cityGuards); for (const f of cityGuards) { f.fac = stageFaction(stageById(f.home)); f.active = f.army.units.length > 0; f.army.commander = true; f.army.leader = null; }
  if (guardFill) for (const s of STAGES) resetCityGuards(s, guardFill[s.id]);
  migrateGuardSizes();   // 옛 저장의 도시 크기 정원 수비군을 등급 정원으로 (명세 81 B)
  ensureCapitalGuards();   // 수도 슬롯이 모자라면(구 저장·천도) 빈 슬롯을 만든다
  campaign.rulers ||= { ...INITIAL_RULERS }; campaign.ronin = data.campaign.ronin || roninInit();   // 명세 86 이전 v31 저장: 재야 목록을 새로 만든다(이미 배치된 장수는 roninList 가 거른다)
  if (!data.campaign.affV389 && campaign.affinity?.['원소|장양'] === -35) campaign.affinity['원소|장양'] = AFFINITY_INIT['원소|장양'];   // v0.1.389 이전 저장: 옛 시작값(−35)이면 새 시작값으로 (플레이로 바뀐 값은 둔다)
  for (const [k, v] of Object.entries(dipInit())) campaign[k] ||= v; campaign.hostages = campaign.hostages.filter(h => h && Sim.U[h.key] && Number.isFinite(h.until) && FACTIONS.includes(h.to) && h.growth); for (const h of campaign.hostages) detachHero(h.key); for (const [k, v] of Object.entries(AFFINITY_INIT)) if (!Number.isFinite(campaign.affinity[k])) campaign.affinity[k] = v;
  campaign.relations ||= JSON.parse(JSON.stringify(DEFAULT_RELATIONS)); campaign.aiRelations ||= initialAiRelations(campaign.playerFaction); campaign.aiBattles ||= []; campaign.capitals ||= { ...CAPITALS }; campaign.dead ||= {}; campaign.digest ||= []; campaign.newsLog ||= []; campaign.newsMode ||= 'important'; campaign.aiLast ||= {};
  return true;
}
function defeatCampaign(message) { S = null; state = 'title'; campaign.battle = null; moveSelectOpen = false; diplomacyView = null; saveSlotMode = null; titleNotice = message; }
function completeCampaignIfWon() {
  if (!campaignWon()) return false;
  const targets = `전 거점 ${STAGES.length}곳`, active = roster[campaign.corps]; campaign.completed = true; campaign.at = active ? active.at : campaign.at; campaign.from = null; campaign.battle = null; campaign.invasion = false; campaign.pendingEncounter = null; campaign.movement = []; campaign.destination = null; campaign.notice = `${targets}을 모두 점령했다.`;
  S = null; state = 'title'; moveSelectOpen = false; diplomacyView = null; saveSlotMode = null; titleNotice = `${targets}을 모두 점령하여 원정에서 승리했습니다!`; saveCampaign(); return true;
}
let lastHelpIds = [];   // 이번 전투에 데려온 동맹 군단 id — 전투 다시 시작 때 같은 선택을 다시 쓴다 (전투 중에는 선택 팝업이 보이지 않음)
let allyChoice = null, allyHelpIds = null;   // 동맹군과 같은 도시에서 전투 직전의 선택 {stage, ids} / 도우기로 정한 동맹 군단 id
let warnMove = null, diplomacyQueue = [];   // warnMove: 중립 도시 진입 경고 팝업 {id, stage} / diplomacyQueue: 한 번에 여러 외교 결과가 생길 때 순서대로 보여 줄 팝업
let recruitView = null;   // 임면 창(명세 86·105·129)·성장 창(군사 → 성장)·계략 창(명세 124) { tab: office·hire·exile·grow 또는 PLOTS 의 이름, page, msg, pick, kill } — 저장하지 않는다. pick: 관직 임명 중 { post } | { gov: true }(도시 고르기) | { city } / kill: 처형·추방을 한 번 누른 장수
let trainView = null;   // 훈련 팝업(명세 83) { page, sel: Set<장수 키>, msg } — 저장하지 않는다
let econView = false, mapTool = null, scoutView = null, heroView = null, diplomacyView = null, diplomacyResult = null;   // heroView: 전략 화면 세력별 전체 장수 정보

let rosterSource = 0, rosterTarget = null, rosterPage = 0, rosterMode = 'select', rosterPick = null, rosterNew = null, rosterDetailSlot = 0, moveSelectOpen = false, moveMode = 'corps', movePage = 0;
const SPECIAL_EFFECT = { spin: '주변 적에게 강한 무기 피해', thrust: '정면 직선 4칸 관통 · 앞 칸일수록 강함 · 아군 무피해', pike: '정면 직선 2칸 관통', sweep: '전방 180° 5칸 베기', heavy: '크기·피해 2배 화살 1발', dash: '최대 6칸 돌진·밀치기·거리 비례 추가 피해', volley: '전방에 화살 5발을 부채꼴로 한 번에 발사 (각 발 독립 명중 판정)', bless: '주변 아군 체력 30% 회복·피로 20 감소' };
const STAT_DESC = { 체력: '생명력', 기력: '술법 자원', 피로: '피로도', 공격: '무기 공격', 방어: '무기 방어', 궁방: '화살 방어', 술방: '술법 방어', 회피: '화살 회피', 회복: '체력 회복', 기동: '이동 속도', 공효: '공격 효율', 방효: '방어 효율' };   // 능력치 설명 — 장수 상세에서 실수치 칸 안에 한 줄로 보여 준다
const catName = key => CATEGORY_NAME[Sim.unitCategory(key)];
const className = (key, lv) => [CATEGORY_NAME[Sim.unitCategory(key)], ...Sim.growNodes(key, lv).map(f => f.name)].join(' › ');   // 기병 › 철기병 › 파진기병 (명세 108)
const battleClass = u => u.grow && u.grow.length && u.category === Sim.unitCategory(u.key) ? u.grow[u.grow.length - 1].name : CATEGORY_NAME[u.category];   // 전투 중 병종 이름. 말에서 내려 병종이 바뀌면 원래 병종 이름을 쓴다 (상성이 바뀌므로)
const MU_ORDER = ['cavalry', 'sword', 'spear', 'archer', 'military'];   // 병종 상성 안내 (명세 외 요청): 우위=내가 주는 피해 ×1.2 · 열세=상대가 주는 피해 ×1.2 (내가 주면 ×0.8)
const muNames = a => a.map(c => Sim.CATEGORY_NAME[c]).join('·');
const matchupOf = cat => ({ strong: MU_ORDER.filter(c => Sim.classMultiplier(cat, c) > 1), weak: MU_ORDER.filter(c => Sim.classMultiplier(c, cat) > 1) });
const matchupShort = cat => { const m = matchupOf(cat), a = l => l.map(c => Sim.CATEGORY_NAME[c][0]).join(''); return [m.strong.length && '▲' + a(m.strong), m.weak.length && '▼' + a(m.weak)].filter(Boolean).join(' ') || '—'; };   // 한 글자 약칭: ▲강한 상대 ▼약한 상대
const matchupLine = cat => { const m = matchupOf(cat); return [m.strong.length && muNames(m.strong) + '에 강함', m.weak.length && muNames(m.weak) + '에 약함'].filter(Boolean).join(' · ') || '상성 없음'; };
const matchupChain = () => MU_ORDER.filter(c => matchupOf(c).strong.length).map(c => `${Sim.CATEGORY_NAME[c]} > ${muNames(matchupOf(c).strong)}`).join(' · ');
const MU_RULE = `상성 우위 공격은 피해 ×${Sim.classMultiplier('cavalry', 'sword')}, 열세 공격은 ×${Sim.classMultiplier('cavalry', 'spear')}`;
const STAT_NOTE = '피로가 높을수록 전투 효율 감소 · 회복은 정지 중 체력 회복 · 공효·방효는 효율 배율(%)';
const namedRosterUnit = key => { const u = Sim.U[key]; return u && !u.generic && !u.name.startsWith('적 '); };
const fixForceLeader = f => { if (f.active && !f.army.units.includes(f.army.leader)) { const next = f.army.units.find(namedRosterUnit); if (next) { f.army.leader = next; f.army.name = `${forceFaction(f)}군 · ${Sim.U[next].name} 부대`; } else f.active = false; } };   // 명세 98 A1: 군단장이 빠진 적 군단은 다음 이름 있는 장수가 맡고, 없으면 해산한다 (빠진 채로 전투를 만들면 createBattle 이 멈춘다)
const combatReadyCorps = corps => !!corps && namedRosterUnit(corps.units[0]) && corps.units.some(k => namedRosterUnit(k) && !isHurt(k));
const noLeadText = corps => namedRosterUnit(corps.units[0]) ? '장수 전원 부상' : '군단장 없음';
function fixCorpsLeader(c) {   // 명세 107: 내 군단도 군단장 칸이 비거나 병사면 남은 장수가 이어받는다 → 이어받은 장수 이름 (바뀌지 않으면 '')
  const i = namedRosterUnit(c.units[0]) ? -1 : c.units.findIndex(namedRosterUnit); if (i < 0) return '';
  [c.units[0], c.units[i]] = [c.units[i], c.units[0]]; [c.growth[0], c.growth[i]] = [c.growth[i], c.growth[0]]; return Sim.U[c.units[0]].name;
}
const corpsName = corps => corps.units[0] ? Sim.U[corps.units[0]].name + ' 군단' : corps.name;
function rosterError() {
  const unique = new Set();
  for (const force of enemyForces.filter(f => f.active)) for (const key of force.army.units) if (namedRosterUnit(key)) {
    const name = Sim.U[key].name; if (unique.has(name)) return `${name}은 고유 장수라 한 명만 존재할 수 있습니다.`; unique.add(name);
  }
  for (let army = 0; army < roster.length; army++) {
    for (const key of roster[army].units) if (namedRosterUnit(key)) { const name = Sim.U[key].name; if (unique.has(name)) return `${name}은 고유 장수라 한 명만 편성할 수 있습니다.`; unique.add(name); }
    if (!namedRosterUnit(roster[army].units[0])) return `${corpsName(roster[army])}의 첫 칸에는 이름 있는 군단장이 필요합니다.`;
  }
  return '';
}
resetCampaignData('여포');   // 모듈 시작 때 한 번 편성해 두고(시험·타이틀 화면용), 새 게임은 다시 편성한다
{ const error = rosterError(); if (error) throw new Error(error); }
function rosterArmies() {
  const active = roster[campaign.corps] || roster[0];
  const corpsData = corps => {
    const f = fitUnits(corps.units, corps.growth); return { ...f, leader: f.units.find(namedRosterUnit) };
  };
  const armies = Sim.ARMIES.filter(a => a.team === 'player').map(a => ({ ...a, ...corpsData(active), name: corpsName(active), corps: active.id }));
  roster.forEach((corps, corpsIndex) => {
    const battle = campaign.battle;
    if (corps === active || !combatReadyCorps(corps) || battle && !reaches(playerFaction(), corps.at, battle)) return;
    armies.push({ team: 'player', name: corpsName(corps), ...corpsData(corps), at: [18 + corpsIndex * 2, 58], corps: corps.id, support: true, relief: !!(campaign.invasion && battle && !isField(battle) && corps.at !== battle.id) });   // relief: 내 도시를 지킬 때 이웃 도시에서 오는 군단은 적의 뒤로 온다 (명세 143)
  });
  return armies;
}
// 동맹 세력과 같은 도시의 전투 (명세 33): 도시에 주둔한 동맹 군단(손님)은 전투 전에 동맹을 도울지 이전 도시로 퇴각할지 정한다.
// 플레이어의 동맹 군단은 플레이어가 고르고(A·B), 플레이어와 동맹이 아니면서 적 세력의 동맹인 군단은 AI 가 전투력 비교로 고른다(C).
const forceFaction = f => f.fac || (stageById(f.home) || stageById(f.at)).faction;   // fac: 도시 소속이 바뀌기 전에 고정해 둔 군단 소속
const forceLord = f => { const k = forceFaction(f); return k === INDEP ? dipOf(stageById(f.home) || stageById(f.at)) : k; };   // 독립 도시 수비대의 군주
const rulerKey = faction => campaign.rulers && Object.hasOwn(campaign.rulers, faction) ? campaign.rulers[faction] : INITIAL_RULERS[faction], rulerName = faction => Sim.U[rulerKey(faction)]?.name || (isLord(faction) ? faction : '공석');
const heirPresent = (faction, key) => faction === playerFaction() ? roster.some(c => c.units.includes(key)) : enemyForces.some(f => forceFaction(f) === faction && f.army.units.includes(key));
function resolveSuccession(deadKeys, reason = '전사') {   // 군주 전사 시 연의 혈연 후계자가 세력 군주를 계승한다
  campaign.rulers ||= { ...INITIAL_RULERS };
  for (const faction of FACTIONS) {
    const old = rulerKey(faction); if (!deadKeys.has(old)) continue;
    const next = (SUCCESSORS[old] || []).find(key => !deadKeys.has(key) && heirPresent(faction, key));
    if (!next) { campaign.rulers[faction] = null; showDiplomacyResult(`${faction}군 후계자 부재`, [`군주 ${Sim.U[old]?.name || old}이(가) ${reason}했습니다.`, '생존한 혈연 후계자를 찾지 못했습니다.'], false, '군주 승계'); continue; }
    campaign.rulers[faction] = next;
    if (faction !== playerFaction()) {
      const force = enemyForces.find(f => forceFaction(f) === faction && f.army.units.includes(next));
      if (force) { force.army.leader = next; force.active = true; setEnemyRole(force, stageById(force.home) || stageById(force.at), force.role || 'garrison', force.level); }
    }
    showDiplomacyResult(`${faction}군 군주 승계`, [`${Sim.U[old].name}이(가) ${reason}했습니다.`, `연의 혈연 관계에 따라 ${Sim.U[next].name}이(가) 새 군주가 되었습니다.`], true, '군주 승계');
  }
}
const pairKey = (a, b) => [a, b].sort().join('|');
const aiRel = (a, b) => [a, b].some(f => f === INDEP || isLord(f)) ? INDEP_REL : (campaign.aiRelations && campaign.aiRelations[pairKey(a, b)]) || { status: 'neutral', truceUntil: 0 };
const alliedFactions = (a, b) => a !== b && (FACTION_ALLIES[a] === b || FACTION_ALLIES[b] === a || aiRel(a, b).status === 'ally');
function guestInfo(stage) {
  const forces = allForces().filter(f => f.active && f.at === stage.id), hostile = new Set(forces.filter(f => relationOf(forceLord(f)).status === 'war').map(forceFaction));
  if (stage.owner === 'enemy' && stage.faction && relationOf(dipOf(stage)).status === 'war') hostile.add(stage.faction);
  const allies = hostile.size || campaign.invasion ? forces.filter(f => relationOf(forceLord(f)).status === 'ally') : [];
  const aiGuests = hostile.size ? forces.filter(f => { const gf = forceLord(f), st = relationOf(gf).status; return st !== 'war' && st !== 'ally' && [...hostile].some(h => alliedFactions(gf, h)); }) : [];
  return { allies, aiGuests, hostile };
}
const retreatForce = f => f.role === 'garrison' ? null : sendBack(f);   // 손님 군단이 제 도시로 물러난다 → 간 도시
function resolveAiGuests(stage) {   // C: AI 동맹 군단이 전투력 비교로 돕거나 퇴각한다 — 동맹을 돕는 군단 id 와 안내 문구
  const g2 = guestInfo(stage), join = [], notes = []; if (!g2.aiGuests.length) return { join, notes };
  const playerPow = Math.max(1, corpsPow(roster[campaign.corps])), by = {};
  for (const f of g2.aiGuests) (by[forceFaction(f)] ||= []).push(f);
  for (const [fac, fs] of Object.entries(by)) {
    const pow = fs.reduce((n, f) => n + forcePow(f), 0);
    if (pow >= playerPow * AI_RULE.defend) { join.push(...fs.map(f => f.id)); notes.push(`${fac}군 동맹군이 ${stage.name} 방어에 참전했습니다. (⚔${pow} ≥ 내 군단 ⚔${playerPow}×${AI_RULE.defend})`); }
    else { const back = fs.map(retreatForce).find(Boolean); notes.push(`${fac}군 동맹군이 전력 부족(⚔${pow} < ⚔${playerPow}×${AI_RULE.defend})으로 ${back ? back.name + '(으)로 ' : ''}퇴각했습니다.`); }
  }
  return { join, notes };
}
function stageArmies(stage, helpIds = [], joinIds = []) {
  enemyForces.forEach(fixForceLeader);
  const enemies = enemyForces.filter(f => f.active && f.at === stage.id && (relationOf(forceLord(f)).status === 'war' || joinIds.includes(f.id))).map((f, k) => ({ ...fitForce(f), at: [18 + 7 * (k % 3), 18], reserve: k > 0, reserveAt: 12, forceId: f.id }));   // 적 능력치는 동일 기준, 강도는 수량·레벨·AI로 조정
  const helpers = enemyForces.filter(f => f.active && f.at === stage.id && helpIds.includes(f.id)).map((f, k) => ({ ...fitForce(f), team: 'player', ally: true, corps: 'ally:' + f.id, forceId: undefined, name: `${forceFaction(f)}군 동맹군`, at: [10 + k * 6, 54], reserve: false, trig: null, support: false, commander: false }));
  if (!campaign.invasion && relationOf(stageSide(stage)).status === 'war') enemies.push(...reliefForces(stage, stageFaction(stage)).map(f => ({ ...fitForce(f), at: [18, 58], relief: true, reserve: true, forceId: f.id })));
  const owner = stageSide(stage), team = owner === playerFaction() || relationOf(owner).status === 'ally' ? 'player' : 'enemy';
  const guards = (team === 'player' || relationOf(owner).status === 'war' ? guardsAt(stage) : []).map((f, i) => ({ ...f.army, team, units: [...f.army.units], rosterSlots: f.army.units.map((_, j) => j), forceId: f.id, corps: f.id, cityGuard: true, ownedGuard: owner === playerFaction(), ally: team === 'player', at: team === 'player' ? [9, 10 + i * 6] : [45, 18 + i * 6], reserve: team === 'enemy' && i > 0, reserveAt: 12, trig: { near: 12, t: 0 } }));
  return rosterArmies().concat(guards, enemies, helpers);
}
let selTarget = null;   // 선택 단계에서 정보를 보고 있는 적 (확정하면 군단이 그 적을 집중 공격)
let selectMode = false;   // 캐릭터 선택 단계: 전투가 멈추고 능력치 창이 뜬다 (확정하면 재개)
const TUT_LAST = 6;   // drawTutorial pages 의 마지막 쪽 번호
let tutorialStep = -1, tutorialSeen = false;
try { tutorialSeen = localStorage.getItem('sgsp-tutorial') === '1'; } catch (e) { /* 저장소를 못 쓰면 매번 안내 */ }
let stratTutStep = -1, stratTutSeen = false;   // 전략 화면 튜토리얼 (drawStratTutorial)
try { stratTutSeen = localStorage.getItem('sgsp-strat-tutorial') === '1'; } catch (e) { /* 저장소를 못 쓰면 새 게임마다 안내 */ }
let armyIdx = 0, tblAbility = false, tblCompact = false, speedIdx = 0, padVisible = false;
let hoverId = '', pressId = '', pressT = -9, chipNotice = null;   // 명세 80: PC 호버 버튼 id / 눌림(0.12초) / 모바일 모드 칩이 보이기 시작할 때의 알림 글(그 글의 토스트는 생략)
let cam = { x: 0, y: 0 }, mouse = { x: 0, y: 0, in: false }, btns = [], marks = [], lastPortrait = { id: 0, t: 0 }, keys = {}, dirStack = [], padPtrs = new Map(), padDir = null, stick = null;   // stick: 모바일 가상 조이스틱 {id, ox, oy, kx, ky}
// 표시 옵션: 버프·효과는 상시 숨김, 나머지는 시스템 메뉴에서 바꾸고 브라우저에 기억한다.
const SHOW = { dmg: true, buff: false, pauseSel: true, status: true };   // status: 모바일 조작 장수 정보 표시
try { Object.assign(SHOW, JSON.parse(localStorage.getItem('sgsp-show') || '{}')); } catch (e) { /* 저장소를 못 쓰면 기본값 */ } SHOW.buff = false;
const saveShow = () => { try { localStorage.setItem('sgsp-show', JSON.stringify(SHOW)); } catch (e) { /* 무시 */ } };
// 카메라 거리(줌): PC·모바일 기본 ×1.3. 상단 버튼·[ ] 키로 조절하고 모드별로 기억한다
const ZOOMS = [[1], [1.5], [2], [2.5], [3]];   // 거리 ×1(최소·기본)~×3(최대), 0.5 단위
let zoomIdx = 0;   // 기본 ×1
const Z = () => ZOOMS[zoomIdx][0];
function loadZoom(on) { zoomIdx = 0; try { const z = localStorage.getItem('sgsp-zoom7-' + (on ? 'mobile' : 'pc')); if (z !== null && +z >= 0 && +z < ZOOMS.length) zoomIdx = +z; } catch (e) { /* 무시 */ } }
function setZoom(i) { zoomIdx = Math.max(0, Math.min(ZOOMS.length - 1, i)); try { localStorage.setItem('sgsp-zoom7-' + (mobile ? 'mobile' : 'pc'), zoomIdx); } catch (e) { /* 무시 */ } if (S) clampCam(); }
loadZoom(false);
let worldDraw = false, wz = 1;   // 월드를 그리는 동안의 줌 — 글자 크기를 화면 기준으로 유지하려고 label 이 나눈다
let vh = 0, tblH = 0;   // 레이아웃: 맵 높이 / 하단 표 높이

function layout() { tblH = mobile ? 0 : tblCompact ? 54 : tblAbility ? 236 : 172; vh = VH - TB_H - tblH; }
function setMobile(on) {   // 모바일: 상단 큰 버튼 줄, 좌측 상세 상태창, 글자 확대
  mobile = on; loadZoom(on); TB_H = on ? 0 : 58; LEFT_W = on ? 0 : 150; VPW = VW - LEFT_W; FS = on ? 1.3 : 1; padPtrs.clear(); stick = null; padDir = null; layout(); if (S) snapCam();
}
function feedBattle() {   // 명세 121: 전투를 시작할 때 부대마다 군량을 정하고 모자란 만큼 피로를 올린다 → 시작 안내 글. 군량은 끝난 뒤 applyBattleResults 에서 뺀다 (다시 시작해도 한 번)
  const eat = [...S.armies].sort((a, b) => !!a.support - !!b.support), rs = rations(eat.map(A => [custodyFaction(battleCorpsRef({ forceId: A.forceId, army: A })), A.units.length]));   // 기다리는 지원군은 맨 뒤에서 받는다
  eat.forEach((A, i) => { A.ration = rs[i]; if (A.support) A.hungry = rs[i].ft; else for (const u of A.units) u.ft = Math.min(Sim.FT.max, u.ft + rs[i].ft); });   // hungry: 지원군은 나올 때 지친다 (sim.js deployArmy)
  const side = team => { const xs = S.armies.filter(A => A.team === team && !A.support), ft = Math.max(0, ...xs.map(A => A.ration.ft)); return `${team === 'player' ? '아군' : '적'} −${xs.reduce((n, A) => n + A.ration.pay, 0)}${ft ? ` (부족 · 피로 +${ft})` : ''}`; };
  return `군량 사용: ${side('player')} · ${side('enemy')}`;
}
function startBattle(stage) {
  if (stratPractice) return false;   // 전략 실습에서는 어떤 경로로도 전투가 열리지 않는다 (명세 76)
  repLog = false; repSide = 'player'; repPage = 0;
  if (!combatReadyCorps(roster[campaign.corps])) { state = 'map'; campaign.battle = null; campaign.notice = namedRosterUnit(roster[campaign.corps].units[0]) ? '장수가 모두 부상을 입어 출전할 수 없습니다.' : '군단 편성에서 1번 칸에 이름 있는 군단장을 배치해야 출전할 수 있습니다.'; saveCampaign(); return false; }
  const st0 = stage || campaign.battle, gi = st0 && guestInfo(st0), hostIds = campaign.invasion && st0 && st0.owner === 'enemy' && relationOf(dipOf(st0)).status === 'ally' ? gi.allies.filter(f => forceFaction(f) === st0.faction).map(f => f.id) : [];
  if (!allyHelpIds) { const guests = gi ? gi.allies.filter(f => !hostIds.includes(f.id)) : []; if (guests.length) { allyChoice = { stage: st0, ids: guests.map(f => f.id) }; return false; } }   // 동맹 도시의 주둔군은 자동 방어하고, 다른 동맹 원군만 돕기·퇴각을 고른다
  campaign.battle = st0;
  const helpIds = [...new Set(hostIds.concat(allyHelpIds || []))]; allyHelpIds = null; lastHelpIds = helpIds;
  const aiGuest = resolveAiGuests(campaign.battle);
  const armies = stageArmies(campaign.battle, helpIds, aiGuest.join);
  const emptySlots = roster.reduce((n, c) => n + c.units.filter((x, i) => !x && i > 0).length, 0), newCorps = roster.length < ROSTER_MAX && armies.some(A => A.team === 'player' && spareHero(roster.find(c => c.id === A.corps)) > 0);
  S = Sim.createBattle((Date.now() % 100000) + 1, { armies, mapSeed: campaign.battle ? campaign.battle.mapSeed : 7, theme: campaign.battle ? campaign.battle.theme : 'plains', wideRiver: !!(campaign.battle && campaign.battle.wideRiver), field: campaign.battle ? campaign.battle.field : '', castle: !!campaign.battle && !isField(campaign.battle), works: campaign.battle && worksOf(campaign.battle), routChance: campaign.battle ? ROUT_CHANCE[campaign.battle.grade] : 0.065, attackingTeam: campaign.invasion ? 'enemy' : 'player', surrenderSlots: emptySlots + (newCorps ? Sim.ARMY_MAX - 2 : 0) }); battleTerrain();
  for (const A of S.armies.filter(A => A.ally)) { A.order = 'charge'; for (const u of A.units) { u.order = { type: 'charge' }; u.autoCharge = false; } }   // 동맹 AI 군단은 돌격 상태로 싸운다 (조작 불가)
  for (const A of S.armies) { const force = A.forceId != null && forceById(A.forceId), C = courtOf(force ? forceFaction(force) : A.team === 'player' ? playerFaction() : null).post; A.court = { atk: C.gen || 0, df: C.car || 0 }; }   // 대장군·거기장군
  const eatText = feedBattle();
  if (startOrder !== 'idle') for (const A of S.armies) if (A.team === 'player' && !A.ally && !A.support) Sim.armyOrder(S, A, startOrder, A.ctrl);   // 명세 97 §9: 시작 명령 (원작 v1.10 '시작 시 부대 지시')
  for (const n of aiGuest.notes) S.events.push({ type: 'notice', team: 'enemy', text: n });
  if (helpIds.length) S.events.push({ type: 'notice', team: 'player', text: `동맹군 ${helpIds.length}군단이 함께 싸웁니다.` });
  if (campaign.battle) S.events.push({ type: 'notice', team: 'enemy', text: isField(campaign.battle) ? `${campaign.battle.name} 야전 (${fieldName(campaign.battle)}) · 도시 수비대 없이 ${campaign.battle.field === 'gate' ? '좁은 길목에서' : '성벽 밖에서'} 싸웁니다` : campaign.invasion ? `적 군단이 ${campaign.battle.name}을 침공했습니다! (${fieldName(campaign.battle)})` : `${campaign.battle.stage}지역 ${campaign.battle.name} · ${campaign.battle.grade} · ${fieldName(campaign.battle)} · ${campaign.battle.note}` + ` · 전투력 아군 ⚔${S.armies.filter(A => A.team === "player" && !A.support).reduce((n, A) => n + Sim.battlePower(A), 0)} / 적 ⚔${S.armies.filter(A => A.team === "enemy" && !A.relief).reduce((n, A) => n + Sim.battlePower(A), 0)}` });
  if (S.map.gateList) S.events.splice(S.events.length - 1, 0, { type: 'notice', team: 'player', text: `${campaign.invasion ? '' : '적 '}${HOME_TEXT} (성안·성벽 위에 있을 때)${worksText(campaign.battle) ? ' · ' + worksText(campaign.battle) : ''}` }, { type: 'notice', team: 'player', text: campaign.invasion ? '성벽은 계단으로 오르며 위에서는 덜 다칩니다 (기병 불가) · 성문은 돌격을 명령하거나 밀면 열립니다' : '닫힌 성문은 돌격하면 부숩니다 (몰리면 낙석을 맞음) · 성벽 너머로 쏘면 피해가 절반입니다' },
    ...(campaign.invasion ? [{ type: 'notice', team: 'player', text: '성문 앞에 적이 몰리면 낙석·기름을 쓰십시오 · 성문 뒤에 보병이 서면 성문을 고칩니다' }] : []),
    ...S.armies.filter(A => A.relief).map(A => ({ type: 'notice', team: A.team, text: `${A.team === 'enemy' ? '적 ' : ''}원군 ${A.name} ⚔${Sim.battlePower(A)}: ${Sim.FORT.relief}초 뒤 ${A.team === 'enemy' ? '우리 뒤에 나타납니다' : "'지원'으로 적의 뒤에 부를 수 있습니다 (성 안으로는 바로)"}` })));
  S.events.splice(S.events.length - 1, 0, { type: 'notice', team: 'player', text: eatText });
  { const start = S.events.filter(e => e.type === 'notice'); if (start.length) S.events = [{ type: 'notice', team: start.some(e => e.team === 'enemy') ? 'enemy' : 'player', title: '전투 시작', lines: [start[start.length - 1], ...start.slice(0, -1)].map(e => e.text) }, ...S.events.filter(e => e.type !== 'notice')]; }   // 시작 알림(전장 정보·수비군·동맹 참전)을 한 장으로 묶어 여러 번 누르지 않게 한다 — 전장 정보를 맨 위에
  mapFx = null; state = 'play'; overAt = 0; paused = false; menuOpen = false; supportOpen = formOpen = false; unitListOpen = false; selectMode = false; selTarget = null; tutorialStep = tutorialSeen ? -1 : 0; armyIdx = 0; marks = []; speedIdx = 0; dirStack = []; padPtrs.clear(); stick = null; padDir = null;
  layout(); snapCam(); saveCampaign();
  return true;
}
function startCampaign() {
  state = 'map'; S = null; campaign.battle = null; moveSelectOpen = false; diplomacyView = null; heroView = null; moveMode = 'corps'; centerMap(); campaign.notice = campaign.completed ? '전 도시 점령 승리 기록입니다.' : (START_NOTICE[playerFaction()] ? START_NOTICE[playerFaction()] + ' ' : '') + '출정 버튼을 누르고 군단을 정하세요.';
}
function resetTransientUi() {
  heroLine = null;
  mapFx = null;
  stratTutStep = -1; stratPractice = null; custodyPage = 0; turnSummary = null; pendingSummary = null; inTurnFlow = false;   // 남아 있던 팝업·선택 상태가 새 게임·불러오기 뒤 입력을 막지 않게 한다
  allyChoice = null; allyHelpIds = null; lastHelpIds = []; warnMove = null; diplomacyResult = null; diplomacyQueue = []; diplomacyView = null; scoutView = null; econView = false; heroView = null; trainView = null; recruitView = null; aiRelationsOpen = false; factionStatusOpen = false; mapTap = null; noticeSeen = ''; hoverId = ''; pressId = ''; chipNotice = null; mapTool = null; moveSelectOpen = false; moveMode = 'corps'; moveFromCity = false; saveSlotMode = null; moveAct = null; startFactionSelect = false; popupSink = null; aiEntries = null; rosterPick = null; selectMode = false; selTarget = null; menuOpen = false;
}
function startNewGame(faction) { resetCampaignData(faction); resetTransientUi(); titleNotice = ''; startCampaign(); saveCampaign(); savedTurn = campaign.turn; }
function startNewFromTitle() { activeSaveSlot = Array.from({ length: SAVE_SLOTS }, (_, i) => i + 1).find(slot => !hasCampaign(slot)) || activeSaveSlot; startFactionSelect = true; titleNotice = ''; }
// ---------- 명세 70: 새 게임 강제 전투 튜토리얼 (군주 군단 vs 일반 병사 2개 부대, 캠페인 상태를 건드리지 않는 연습 전투) ----------
const TUTORIAL_BATTLE = { on: true, ratio: 1.0, min: 6, max: 36, gap: 19, xs: [15, 23], kinds: ['esword', 'eshield', 'earcher'] };   // ratio: 적 전투력/아군 전투력 (명세 기본안 0.4 는 자동 15~21초라 목표 40~75초 미달 → 측정으로 1.0: 1.4 는 가벼운 수동 플레이 승률 25% 로 너무 어려움), min·max: 적 병사 수 한계(max=ENEMY_FIELD_MAX 36), gap: 양군 시작 거리(칸), xs: 적 두 부대의 가로 칸 (설계값, tools/tutorial-battle.js 로 측정)
const TUT_STEPS = [   // [이름, PC 문구, 모바일 문구] — 완료 감지는 tutorialTick·act·useCommand·confirmSelect 가 tutorialBattle.flags 에 기록
  ['이동', '숫자패드/WASD 로 조작 장수를 움직여 보세요', '왼쪽을 끌어 가상패드로 움직여 보세요'],
  ['특수기', 'Space 로 특수기·술법을 쓰세요', '오른쪽 행동 버튼을 눌러 보세요'],
  ['부대 명령', '하단 부대 명령의 돌격(F)·방어(V)를 눌러 보세요', '아래 부대 명령 버튼(돌격 등)을 눌러 보세요'],
  ['집중 공격', '적을 클릭해 정보를 보고 Enter 로 확정하세요', "적을 탭한 뒤 '확정 · 집중 공격'을 누르세요"],
  ['마무리', '적을 모두 물리치세요', '적을 모두 물리치세요']];
function tutorialEnemies(players) {   // 일반 병사만 2개 부대, 전투력 ≈ 아군 × ratio (min~max 명). 적 장수·군단장 없음, 대기(trig.t 무한) — 부대 명령 뒤 tutorialTick 이 진군시킨다
  const K = TUTORIAL_BATTLE, power = players.reduce((n, a) => n + Sim.corpsPower(a.units, 'player', a.growth), 0), avg = K.kinds.reduce((n, k) => n + Sim.unitPower(k, 'enemy', null), 0) / K.kinds.length;
  const total = Math.max(K.min, Math.min(K.max, Math.round(power * K.ratio / avg))), half = Math.ceil(total / 2), y = (players[0] ? players[0].at[1] : 58) - K.gap;
  return K.xs.map((x, k) => ({ team: 'enemy', name: `연습 적 ${k + 1}대`, at: [x, y], trig: { near: 0, t: 1e9 }, units: Array.from({ length: k ? total - half : half }, (_, i) => K.kinds[(i + k) % K.kinds.length]) }));
}
function startTutorialBattle(retry = false, seed = (Date.now() % 100000) + 1) {   // startBattle·finishBattle·applyBattleResults 를 거치지 않는다: campaign.battle=null, 저장 없음
  if (!retry || !tutorialBattle) tutorialBattle = { snap: JSON.stringify(roster), tries: 0 };
  Object.assign(tutorialBattle, { tries: tutorialBattle.tries + 1, step: 0, flags: {}, origin: {}, released: false, stepT: T, advT: T });
  repLog = false; repSide = 'player'; repPage = 0;
  const players = rosterArmies().filter(a => !a.support);   // 활성 군단(roster[0]) 만 — rosterArmies 는 battle=null 이면 다른 군단을 지원군으로 넣는다
  S = Sim.createBattle(seed, { armies: players.concat(tutorialEnemies(players)), mapSeed: 7, theme: 'plains', wideRiver: false, routChance: 0, tactics: 0, retreatScale: 0, surrenderSlots: 0 }); terrain = buildTerrain(S.map, Sim.MW, Sim.MH, TILE, S.theme);
  campaign.battle = null; campaign.invasion = false; capturedOnWin = false;
  mapFx = null; state = 'play'; overAt = 0; paused = false; menuOpen = false; supportOpen = formOpen = false; unitListOpen = false; selectMode = false; selTarget = null; tutorialStep = 0; armyIdx = 0; marks = []; speedIdx = 0; dirStack = []; padPtrs.clear(); stick = null; padDir = null;
  layout(); snapCam(); return true;
}
function finishTutorialBattle() {   // 승리 뒤: 연습 상태를 정리하고 새 게임 직후와 같은 전략 화면으로 (전략 튜토리얼은 처음일 때만 이어서)
  const snap = tutorialBattle && tutorialBattle.snap;
  if (snap && JSON.stringify(roster) !== snap) { const keep = JSON.parse(snap); roster.forEach((c, i) => { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, keep[i]); }); }   // 방어: 성장·편성이 새어 들었으면 되돌린다 (createBattle 은 growth 를 값으로 복사하므로 보통 같다)
  tutorialBattle = null; tutorialStep = -1; tutorialSeen = true;
  try { localStorage.setItem('sgsp-tutorial', '1'); } catch (e) { /* 무시 */ }
  S = null; overAt = 0; startCampaign(); saveCampaign(); beginStratIntro();
}
function tutorialTick() {   // 프레임마다: 지시 단계 완료 감지. 자동 통과 없음 — 플레이어의 실제 행동(flags)만 단계를 올린다
  const t = tutorialBattle; if (!t || !S || S.over || tutorialStep >= 0) return;
  const u = ctrlOf(); if (u && alive(u)) { const o = t.origin[u.id] || (t.origin[u.id] = [u.tx, u.ty]); if (Math.max(Math.abs(u.tx - o[0]), Math.abs(u.ty - o[1])) >= 3) t.flags.move = true; }
  if (t.flags.order && !t.released) { t.released = true; for (const A of S.armies) { if (A.team === 'enemy' && A.state === 'wait') A.state = 'advance'; else if (A.team === 'player' && A.order === 'idle') Sim.armyOrder(S, A, 'charge', null); } }   // 부대 명령 = 교전 시작: 적이 진군하고, 명령하지 않은 군(자유)은 함께 돌격한다
  const need = ['move', 'act', 'order', 'focus'][t.step];
  if (need && t.flags[need] && T - t.advT > 0.8) { t.step++; t.advT = t.stepT = T; }   // 단계 사이 0.8초는 문구가 보이게
}
const tutBannerRect = () => { const w = mb(720, 620), h = mb(44, 52); return { x: mobile ? 310 : LEFT_W + VPW / 2 - w / 2, y: mobile ? 568 : TB_H + 38, w, h }; };   // 모바일: 상태창(오른쪽 끝 296)·행동 버튼(왼쪽 끝 940) 사이, 하단 부대 띠 위 / PC: 상단 바 아래
function drawTutorialBanner() {
  const t = tutorialBattle, st = t.step, text = TUT_STEPS[st][mb(1, 2)], { x, y, w, h } = tutBannerRect();
  const flash = st < 4 && T - t.stepT > 30 && Math.floor(T * 2) % 2 === 0;   // 30초 동안 안 하면 깜박여 알린다
  panel(x, y, w, h, flash ? '#fff' : COLORS.gold, 3, UI_STYLE.panel);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < st ? COLORS.gold : UI_STYLE.border; ctx.beginPath(); ctx.arc(x + 18 + i * 15, y + h / 2, 5, 0, TAU); ctx.fill(); }
  label(`${st + 1}/5 ${text}`, x + 100, y + h / 2, mb(18, 17), flash ? '#fff' : COLORS.silver, 'left', w - 112);
}
function loadGame(slot = activeSaveSlot) {
  const data = readCampaign(slot); if (!restoreCampaign(data)) { const msg = staleSave(slot) ? `${slot}번 슬롯은 이전 시나리오 저장이라 불러올 수 없습니다. 새 게임으로 시작하세요.` : `${slot}번 슬롯에 불러올 데이터가 없습니다.`; if (state === 'title') titleNotice = msg; else campaign.notice = msg; return false; }
  activeSaveSlot = slot; titleNotice = '';
  Object.assign(campaign, { battle: null, pendingEncounter: null, movement: [], movementPage: 0, invasion: false, from: null, responsePage: 0 }); delete campaign.explore;   // 옛 자동 저장이 교전 중 상태를 담고 있어도 전략 화면으로 불러온다
  resetTransientUi();
  startCampaign(); campaign.notice = `${campaign.turn}턴 원정을 불러왔습니다.`; campaign.at = roster[campaign.corps] ? roster[campaign.corps].at : campaign.at;
  savedTurn = campaign.turn;
  return true;
}
// 전투력: 장수·병사 능력치를 환산해(Sim.unitPower) 군단별로 합산한다.
// 부상 (명세 138): campaign.wounds[장수] = 마지막으로 싸우지 못하는 턴. 군단에 남아 있지만 전투와 전투력 계산에서 빠진다
const isHurt = key => { const until = campaign.wounds?.[key]; return !!until && until > campaign.turn - (inTurnFlow || campaign.pendingEncounter ? 1 : 0); };
const hurtText = key => isHurt(key) ? `부상 ${Math.max(1, campaign.wounds[key] - campaign.turn)}턴` : '';
function fitUnits(units, growth = []) {   // 싸울 수 있는 사람만 → { units, growth, rosterSlots(군단에서의 칸) }
  const rosterSlots = units.map((k, i) => i).filter(i => units[i] && !isHurt(units[i])); return { units: rosterSlots.map(i => units[i]), growth: rosterSlots.map(i => growth[i]), rosterSlots };
}
const fitForce = f => { const { units, growth } = fitUnits(f.army.units, f.army.growth); return { ...f.army, units, growth, leader: units.includes(f.army.leader) ? f.army.leader : units.find(namedRosterUnit) || null }; };
function hurtHero(key, stage) {
  (campaign.wounds ||= {})[key] = campaign.turn + stage; campaign.custodyNews.push(`${custodyFaction(heroCorpsRef(key)) || ''}군 ${Sim.U[key].name}이(가) 부상을 입었습니다. (${Sim.WOUND.name[stage]} · ${stage}턴)`);
  const f = enemyForces.find(f => f.army.units.includes(key)), all = f ? f.army.units.filter(namedRosterUnit) : []; if (f && all.filter(isHurt).length * 2 >= all.length) f.rest = Math.max(f.rest || 0, stage + 1);   // 장수의 절반 이상이 다친 AI 군단은 나을 때까지 쉰다
}
function seizeWounded(x, owner, at) {   // 격파된 군단의 부상 장수는 확률적으로 포박된다. 난수가 턴·장수로 정해져 여러 번 불러도 결과가 같다
  if (!FACTIONS.includes(owner) || armyFaction(x) === owner) return; const { units, growth } = x.army || x, origin = armyFaction(x);
  for (const { key, g } of units.map((key, i) => ({ key, g: growth[i] })).filter(({ key }) => namedRosterUnit(key) && isHurt(key) && custodyRoll('seize|' + key) < Sim.WOUND.capture))
    recordHeroFate({ key, origin, originRef: heroCorpsRef(key), home: x.home || x.at, at, owner, heldBy: custodyHolder(owner, at), captured: true, growth: { ...(g || enemyGrowth(key)) } });
}
const corpsPow = corps => { const f = fitUnits(corps.units, corps.growth); return Sim.corpsPower(f.units, 'player', f.growth); };
const forcePow = force => { const f = fitUnits(force.army.units, force.army.growth); return Sim.corpsPower(f.units, 'enemy', f.growth); };
const enemyPowerAt = stage => allForces().filter(f => f.active && f.at === stage.id && forceFaction(f) !== playerFaction()).reduce((n, f) => n + forcePow(f), 0);
const enemyRolesAt = stage => { const n = guardsAt(stage).reduce((sum, f) => sum + f.army.units.length, 0), spec = { ...CITY_SIZES[citySize(stage)], units: guardCap(stage) }, mobile = enemyForces.filter(f => f.active && f.at === stage.id).length + roster.filter(c => c.at === stage.id && c.units.some(Boolean)).length; return `${spec.name} · 수비 ${n}/${spec.units}명 Lv${spec.level} · 기동 ${mobile}`; };
// 어떤 곳에 개입할 수 있는 아군 군단(같은 곳, 또는 막히지 않은 이웃)의 전투력 합 — 침공 대응 규칙과 같은 범위
const playerPowerNear = stage => roster.filter(c => combatReadyCorps(c) && reaches(playerFaction(), c.at, stage)).reduce((n, c) => n + corpsPow(c), 0) + (stage.owner === "player" || isAllyCity(stage) ? guardsAt(stage).reduce((n, f) => n + forcePow(f), 0) : 0);
const AI_RULE = { attack: 1.2, defend: 0.8, retreat: 0.1, expedition: 5, tactics: 1 };   // AI 고정 규칙값 (명세 81, 옛 '보통'). attack: 침공은 집결 전력이 상대 대응 전력의 1.2배 이상일 때만 / defend: 위협 전력이 자기 도시 전력의 0.8배 이상이면 자리를 지킨다 / expedition: 원정 보충 주기(턴) / tactics·retreat: 전투 AI 기본값(Sim.AIDEF 초깃값과 같음)
// 적 군단 한 부대의 행동 결정: 진군(advance) 또는 대기(hold). 판단 근거를 함께 돌려준다.
const breaksPeace = s => !!s && s.owner === 'enemy' && !!s.faction && ['neutral', 'truce'].includes(relationOf(dipOf(s)).status);   // 군단이 들어서면 전쟁이 되는 도시 (중립·휴전 세력)
const peaceName = faction => relationOf(faction).status === 'truce' ? '휴전' : '중립';
// 동맹 세력의 도시: 그 안에서 이겨도(방어든, 침공한 적을 몰아내려고 들어가서 싸웠든) 점령하지 않고 동맹 세력의 도시로 남는다 (v0.1.185: 이전엔 적이 쳐들어온 경우(invasion)에만 적용돼 내가 먼저 들어가 싸운 경우 아군 도시로 바뀜)
const eulReul = name => { const ch = String(name).charCodeAt(String(name).length - 1) - 0xAC00; return name + (ch >= 0 && ch < 11172 && ch % 28 ? '을' : '를'); };   // 받침에 따라 을/를
function enemyTakesCity(stage) {   // 아군 도시가 적에게 넘어가면 그 도시에 있는 전쟁 상대 군단의 세력 소유가 된다 (예전엔 원래 세력 소유로 남았음)
  if (!stage || stage.owner !== 'player') return;
  const f = enemyForces.find(x => x.active && x.at === stage.id && relationOf(forceFaction(x)).status === 'war');
  if (f) { for (const x of enemyForces) if (!x.fac) x.fac = forceFaction(x); stage.faction = forceFaction(f); captureAffinity(stage.faction, playerFaction(), stage, stage.id === playerCapital()); }
  stage.owner = 'enemy'; resetCityGuards(stage, captureRatio(stage)); relocateCapitals();
  for (const c of roster) if (c.at === stage.id && c.units.some(Boolean)) { if (f && !(S && S.armies.some(A => A.corps === c.id))) seizeWounded(c, stage.faction, stage.id); sendBack(c); }   // 싸울 장수가 없어 끼지 못한 군단도 빼앗긴 성에 남지 않는다
}
const isAllyCity = s => !!s && s.owner === 'enemy' && !!s.faction && relationOf(dipOf(s)).status === 'ally';
const hostsPlayer = s => !!s && s.owner === 'enemy' && s.faction && relationOf(dipOf(s)).status === 'ally' && roster.some(c => c.units.some(Boolean) && c.at === s.id);   // 아군 군단이 주둔한 동맹 도시
function aiPassable(faction, s) {   // 이동 중 지나갈 수 있는 도시: 자국·동맹·전쟁 상대의 도시 (중립·휴전 세력의 도시는 지나가지 않는다)
  if (s.owner === 'player') return relationOf(faction).status === 'war';
  if (!s.faction || s.faction === faction || alliedFactions(faction, s.faction)) return true;
  return aiRel(faction, s.faction).status === 'war' && !factionDead(s.faction);
}
const nextOf = (id, to) => { const s = stageById(id), g = stageById(to); return g && isField(g) && g.links.includes(id) ? s.links.concat(to) : s.links; };   // 이웃한 곳. 들판은 지나는 길이라 목적지일 때만 센다
function routeVia(from, to, ok, road = () => true) {   // 중간 도시가 ok 를, 모든 길이 road 를 만족하는 경로만 (도착 도시는 ok 를 검사하지 않음)
  const q = [[from]], seen = new Set([from]);
  while (q.length) { const path = q.shift(), id = path[path.length - 1]; if (id === to) return path; for (const n of nextOf(id, to)) if (!seen.has(n) && (n === to || ok(stageById(n))) && road(id, n)) { seen.add(n); q.push(path.concat(n)); } }
  return [];
}
// 명세 63c 목표 도시 점수화: 플레이어와 전쟁 중인 세력은 수도 직행 대신 세력당 턴 1회 점수가 높은 플레이어 도시를 목표로 삼는다 (AI 끼리 목표는 그대로).
// score = value ÷ (1 + def ÷ max(집결지 전력, 1)) − 거리×distPenalty. 수도는 최고 점수와의 차가 |최고|×capBias 이하면 우선, 이전 목표는 새 후보가 |이전|×(keep−1) 이상 앞설 때만 교체. 끄는 값 on:false (= 수도 직행)
const AI_GOAL = { on: false, distPenalty: 0.25, capBias: 0.15, keep: 1.25 };   // 꺼 둠: 유비 첫 접촉 개선 없음·도시 변화 없는 판 증가 (켜는 값 on:true, 명세 63 구현 결과)
const aiGoal = {};   // 세력 → { turn, sig, id, score } 메모리 캐시 (저장하지 않음 — 불러온 뒤 첫 턴에 다시 계산)
const aiCityValue = st => ({ small: 1, medium: 1.5, large: 2 }[citySize(st)]) * (['barracks', 'granary'].includes(CITY_KIND[st.id]) ? 1.3 : 1) * (st.id === playerCapital() ? 2 : 1);
function aiChooseGoal(scored, cap, prevId) {   // scored: [{id, score}] → 최고 점수 · 수도 우선(capBias) · 이전 목표 유지(keep). 순수 함수 (시험용)
  let pick = scored.reduce((a, b) => b.score > a.score ? b : a);
  const capRow = scored.find(x => x.id === cap); if (capRow && (AI_GOAL.capBias >= 1 || capRow.score >= pick.score - Math.abs(pick.score) * AI_GOAL.capBias)) pick = capRow;
  const prev = prevId && scored.find(x => x.id === prevId);
  return prev && pick.score <= prev.score + Math.abs(prev.score) * (AI_GOAL.keep - 1) ? prev : pick;
}
function aiPlayerGoal(faction) {
  const sig = playerCapital() + '|' + playerFaction() + '|' + aiSeed, cache = aiGoal[faction];
  if (cache && cache.turn === campaign.turn && cache.sig === sig && stageById(cache.id).owner === 'player') return cache.id;
  const cap = playerCapital(), pows = {};
  for (const f of enemyForces) if (f.active && f.role !== 'garrison' && forceFaction(f) === faction) pows[f.at] = (pows[f.at] || 0) + forcePow(f);
  const ids = Object.keys(pows).sort((a, b) => pows[b] - pows[a] || routeVia(a, cap, () => true).length - routeVia(b, cap, () => true).length);
  if (!ids.length) return cap;
  const staging = ids[0], own = Math.max(pows[staging], 1), scored = [];
  for (const st of STAGES) {
    if (st.owner !== 'player') continue;
    const path = routeVia(staging, st.id, x => aiPassable(faction, x)); if (path.length < 2) continue;
    scored.push({ id: st.id, score: aiCityValue(st) / (1 + playerPowerNear(st) / own) - (path.length - 1) * AI_GOAL.distPenalty });
  }
  if (!scored.length) return cap;
  const pick = aiChooseGoal(scored, cap, cache && cache.turn === campaign.turn - 1 && cache.sig === sig ? cache.id : null);
  aiGoal[faction] = { turn: campaign.turn, sig, id: pick.id, score: pick.score };
  return pick.id;
}
// 명세 67 후속: 목표 선정에서 플레이어 도시까지 경로 길이를 hops 만큼 짧게 쳐 준다 (AI 끼리 먼저 싸우다 플레이어와 접촉이 늦어지는 것 방지). 끄는 값 on:false (= 가장 가까운 상대, 같으면 플레이어)
const AI_PLAYER_BIAS = { on: false, hops: 1 };
function aiPickTarget(faction, here) {   // 이 세력이 전쟁 중인 상대의 도시 중 지나갈 수 있는 가장 가까운 곳 (같으면 플레이어 우선)
  const goals = [];
  if (relationOf(faction).status === 'war') goals.push({ id: AI_GOAL.on ? aiPlayerGoal(faction) : playerCapital(), kind: 'player' });
  for (const s of factionStages(faction)) if (s !== here && sealed(s, faction)) goals.push({ id: s.id, kind: besiegersOf(s).some(x => !x.army) ? 'player' : 'ai', relief: true });   // 구원: 포위당한 우리 도시
  for (const other of aiFactions()) if (other !== faction && !factionDead(other) && !alliedFactions(faction, other) && aiRel(faction, other).status === 'war') for (const s of factionStages(other)) goals.push({ id: s.id, kind: 'ai' });
  for (const s of factionStages(INDEP)) goals.push({ id: s.id, kind: 'ai' });   // 독립 도시는 늘 목표
  let best = null;
  for (const goal of goals) { const path = routeVia(here.id, goal.id, s => aiPassable(faction, s)), eff = path.length - (goal.relief ? 0.5 : 0) - (AI_PLAYER_BIAS.on && goal.kind === 'player' ? AI_PLAYER_BIAS.hops : 0); if (path.length > 1 && (!best || eff < best.eff || eff === best.eff && goal.kind === 'player')) best = { path, kind: goal.kind, eff }; }
  return best;
}
function aiPressure(key, ratio) {   // 같은 목표 앞에서 집결만 하며 교착한 턴 수가 늘면 요구 전력비를 낮춘다 (턴당 -0.08, 최저 ×0.7) — 호각인 두 수도가 영원히 마주 보는 교착 방지
  const st = campaign.aiStall || (campaign.aiStall = {}), e = st[key];
  if (!e || e.last < campaign.turn - 1) st[key] = { since: campaign.turn, last: campaign.turn }; else e.last = campaign.turn;
  return ratio * Math.max(0.7, 1 - 0.08 * (campaign.turn - st[key].since));
}
const AI_EASE_STEP = 0.12, AI_MIN_RATIO = 0.5;   // 방어·집결로 기다린 턴마다 요구 전력비 -12%, 단 공격 전력비는 0.5 미만으로 내려가지 않는다 (자살 공세 방지, 명세 44)
const aiEase = force => Math.min(1, Math.max(AI_MIN_RATIO / AI_RULE.attack, 1 - AI_EASE_STEP * (force.wait || 0)));   // 기다린 턴 수에 따라 1 → 하한
// 명세 63b 호감도 연동 침공비: 플레이어 대상 침공 ratio 에 clamp(1 + k×호감도, lo, hi) 를 곱한다 (숙적 ×0.75 까지 더 공격적, 우호 ×1.15 까지 신중). AI_MIN_RATIO 하한에도 같은 계수가 곱해진다. 끄는 값 k:0
// 명세 63d 세력 성향(원작 근거 없는 설계값): 플레이어 대상 침공 ratio 에 attack 을 곱하고(하한도 함께 낮아짐/높아짐), 전선 군단 증원 주기에 reinforce 를 곱한다. 끄는 값 전부 1
const AI_STYLE = { '여포': { attack: 0.8, reinforce: 1 }, '조조': { attack: 1, reinforce: 1 }, '원소': { attack: 1, reinforce: 1 }, '유비': { attack: 1, reinforce: 1 }, '장양': { attack: 1, reinforce: 1 }, '공손찬': { attack: 1, reinforce: 1 }, '공손도': { attack: 1, reinforce: 1 } };   // 켬: 여포만 0.80 (유비 시작 첫 접촉 8/12→12/12). 원소 1.1/0.8·유비 1.05 는 조조 시작 첫 접촉을 늦춰 1.0 으로, 설계값 여포 0.90 은 부족해 0.80, 0.85 는 수도 분포 묶음 38% 로 탈락 (명세 63 구현 결과)
const aiStyle = faction => AI_STYLE[faction] || { attack: 1, reinforce: 1 };
const AI_AFF = { k: 0, lo: 0.75, hi: 1.15 };   // 측정 결과 효과 없음 → 꺼 둠 (켜는 값 k:0.004, 명세 63 구현 결과)
const aiAffF = faction => Math.min(AI_AFF.hi, Math.max(AI_AFF.lo, 1 + AI_AFF.k * affinityOf(playerFaction(), faction)));
// 명세 63e 인접 합산 집결: 플레이어 대상 침공 판단의 own 에 인접 도시의 같은 세력 기동 군단 전력 × adjW (가장 강한 maxAdj 개 도시)를 더한다.
// 합산만으로 통과하면 진군하지 않고(자살 공세 방지) 그 군단들을 이 도시로 불러 모은다(advanceEnemyForces 가 같은 턴에 이동시킴) → 다음 턴 own 이 실제 합이 되어 정상 판정. 끄는 값 on:false
const AI_MASS = { on: false, adjW: 0.6, maxAdj: 3 };   // 꺼 둠: TURTLE 변화 없음·수도 분포 소폭 악화 (켜는 값 on:true, 명세 63 구현 결과 63e)
function aiAdjMass(force, here, faction, next) {
  if (here.owner !== 'enemy' || here.faction !== faction) return null;
  const cities = here.links.filter(id => id !== next.id).map(id => { const fs = enemyForces.filter(f => f.active && f !== force && f.at === id && forceFaction(f) === faction && f.role !== 'garrison' && !(f.rest > 0) && !aiEngaged(f)); return { fs, pow: fs.reduce((n, f) => n + forcePow(f), 0) }; }).filter(c => c.pow > 0).sort((a, b) => b.pow - a.pow).slice(0, AI_MASS.maxAdj);
  return cities.length ? { pow: Math.round(AI_MASS.adjW * cities.reduce((n, c) => n + c.pow, 0)), forces: cities.flatMap(c => c.fs) } : null;
}
const fieldFoe = (id, faction) => { const foes = hostileAt(id, faction); return (foes.some(x => !x.army) ? playerPowerNear(stageById(id)) : 0) + foes.reduce((n, x) => n + (x.army ? forcePow(x) : 0), 0); };   // 그 들판에서 맞붙을 상대 전력
function siegeThreat(s, faction) {   // 포위군을 칠 수 있는 상대 전력: 성안 기동 군단 + 이웃에서 올 수 있는 가장 강한 한 무리
  const by = {}; for (const x of mapArmies()) if (warring(faction, armyFaction(x)) && touches(x.at, s)) by[x.at] = (by[x.at] || 0) + armyPow(x);
  const inside = by[s.id] || 0; delete by[s.id]; return inside + Math.max(0, ...Object.values(by));
}
const AI_LEAVE = 1.2;   // 명세 111 (설계값): 상대가 이 배수 이상 강하면 들판의 AI 군단이 물러난다
const SORTIE = 1;   // 명세 111·113 (설계값): 성안 기동 군단의 전투력이 성 앞 들판에 선 적의 이 배수 이상이면 나가서 친다
const invadeRatio = (force, faction) => AI_RULE.attack * aiEase(force) * (grainOf(faction) < ECON.hungry ? 1.2 : 1) * aiAffF(faction) * aiStyle(faction).attack;   // 플레이어 도시를 칠 때 요구하는 전력비
function fieldDecision(force, here, faction, base) {   // 들판에 섰거나 포위당한 AI 군단의 판단 (명세 111). 보통 때처럼 판단하면 되면 null
  const { own } = base, ease = aiEase(force), home = () => refuge(faction, here.id, force.prevAt), leave = why => { const to = home(); return to ? { ...base, act: 'advance', mode: '철수', to, reason: why } : { ...base, act: 'hold', mode: '대기', reason: '돌아갈 도시 없음' }; };
  if (!isField(here)) {   // 포위당한 도시 안: 포위군을 이길 만하면 출격, 아니면 버틴다. 다른 곳으로는 나갈 수 없다
    const camp = campsAgainst(here, faction)[0]; if (!camp) return sealed(here, faction) ? { ...base, act: 'hold', mode: '방어', reason: '포위당함' } : null;
    const def = fieldFoe(camp, faction), ratio = AI_RULE.attack * ease;
    return own >= def * ratio ? { ...base, act: 'advance', mode: '출격', to: camp, def, reason: `성안 ${own} ≥ 포위군 ${def}×${ratio.toFixed(2)}` } : { ...base, act: 'hold', mode: '방어', def, reason: `포위당함 · 성안 ${own} < 포위군 ${def}×${ratio.toFixed(2)}` };
  }
  if (hostileAt(here.id, faction).length) return campaign.movement.some(m => m.to === here.id) ? { ...base, act: 'hold', mode: '교전', reason: '같은 들판에 적 군단' } : leave('같은 들판에 적 군단');   // 이번 턴에 들어온 적과는 싸운다. 관계가 바뀌어 갑자기 적이 된 상대에게서는 물러난다
  const s = force.siege && stageById(force.siege); if (!s || !touches(here.id, s) || !warring(faction, stageSide(s))) force.siege = null;
  if (!force.siege) return null;
  const vsMe = relationOf(faction).status === 'war'; if (vsMe && base.threat >= own * AI_LEAVE) return leave(`상대 ${base.threat} ≥ ${own}×${AI_LEAVE}`);
  const mine = s.owner === 'player', def = homePow(s, mine ? playerPowerNear(s) : reliefPow(s, s.faction) + allForces().filter(f => f.active && f.at === s.id && forceFaction(f) === s.faction).reduce((n, f) => n + forcePow(f), 0)), ratio = mine ? invadeRatio(force, faction) : Math.min(aiPressure(s.id + '|' + pairKey(faction, s.faction), AI_RULE.attack), AI_RULE.attack * ease);
  if (own >= def * ratio) return { ...base, act: 'advance', mode: '침공', to: s.id, def, reason: `포위군 ${own} ≥ 수비 ${def}×${ratio.toFixed(2)}` };
  const foe = siegeThreat(s, faction), town = force.prevAt && stageById(force.prevAt), risk = vsMe && town && stageFaction(town) === faction ? playerPowerNear(town) : 0;   // 비워 두고 온 도시가 위험하면 돌아간다
  if (foe >= own * AI_LEAVE) return leave(`상대 ${foe} ≥ 포위군 ${own}×${AI_LEAVE}`);
  if (risk > 0 && risk >= (own + guardsAt(town).reduce((n, f) => n + forcePow(f), 0)) * AI_RULE.defend / ease) return leave(`${town.name} 위협 ${risk}`);
  return { ...base, act: 'hold', mode: '포위', to: s.id, def, reason: `포위군 ${own} < 수비 ${def}×${ratio.toFixed(2)}` };
}
function enemyDecision(force) {   // 들판에서 나아가지도 싸우지도 못하는데 내 군단이 더 강하면 떠나온 도시로 물러난다 (명세 111·113)
  const d = nextMove(force), fac = forceFaction(force); if (d.act !== 'hold' || d.mode === '교전' || force.siege || !isField(stageById(force.at)) || relationOf(fac).status !== 'war' || d.threat < d.own * AI_LEAVE) return d;
  const to = refuge(fac, force.at, force.prevAt); return to ? { ...d, act: 'advance', mode: '철수', to, reason: `상대 ${d.threat} ≥ ${d.own}×${AI_LEAVE}` } : d;
}
function nextMove(force) {
  if (force.role === 'garrison') force.at = force.home;
  const here = stageById(force.at), own = enemyForces.filter(f => f.active && f.at === here.id && forceFaction(f) === forceFaction(force) && f.role !== 'garrison').reduce((n, f) => n + forcePow(f), 0), threat = playerPowerNear(here), mine = forcePow(force), faction = forceFaction(force), relation = relationOf(faction), base = { own, threat, mine, from: here.id, to: null };
  if (factionDead(faction)) return { ...base, act: 'hold', mode: '멸망', reason: '세력 소멸' };
  if (force.role === 'garrison') return { ...base, act: 'hold', mode: '수비', reason: '도시 방어 전담' };
  if ((force.rest || 0) > 0 && !isField(here)) return { ...base, act: 'hold', mode: '휴식', reason: `패전 후 ${force.rest}턴 재정비` };
  const open = fieldDecision(force, here, faction, base); if (open) return open;
  if (!isField(here)) {   // 명세 113: 성 앞 들판에 선 적을 이길 만하면 나가서 친다
    const out = fieldsBy(here.id).filter(f => hostileAt(f.id, faction).length).map(f => ({ id: f.id, name: f.name, def: fieldFoe(f.id, faction) })).sort((a, b) => a.def - b.def)[0];
    if (out && own >= out.def * SORTIE) return { ...base, act: 'advance', mode: '요격', to: out.id, def: out.def, reason: `성안 ${own} ≥ ${out.name} ${out.def}×${SORTIE}` };
  }
  const tgt = aiPickTarget(faction, here);
  if (!tgt && isField(here)) { const to = refuge(faction, here.id, force.prevAt); if (to) return { ...base, act: 'advance', mode: '복귀', to, reason: '들판에서 할 일 없음' }; }
  if (!tgt) { const w = relation.status === 'neutral' ? '중립' : relation.status === 'ally' ? '동맹' : relation.status === 'truce' ? '휴전' : '대기'; return { ...base, act: 'hold', mode: w, reason: relation.status === 'war' ? '갈 수 있는 전쟁 상대 도시 없음' : '전쟁 상대 없음 · 도시 수비만 수행' }; }
  const next = stageById(tgt.path[1]); base.to = next.id;
  if (tgt.kind === 'player' && !isField(here) && threat > 0 && threat >= (own + guardsAt(here).filter(f => forceFaction(f) === faction).reduce((n, f) => n + forcePow(f), 0)) * AI_RULE.defend / aiEase(force)) return { ...base, act: 'hold', mode: '방어', reason: `아군 위협 ${threat} ≥ 주둔 ${own}×${(AI_RULE.defend / aiEase(force)).toFixed(2)}` };
  const stop = stepTo(faction, here.id, next.id);
  if (stop !== next.id) {   // 길을 막은 군단이나 포위군이 있다: 이길 만하면 그 들판에서 싸운다
    if (stop === here.id) return { ...base, act: 'hold', mode: '대기', reason: '길이 막힘' };
    const def = fieldFoe(stop, faction), ratio = AI_RULE.attack * aiEase(force), relief = next.owner === 'enemy' && next.faction === faction;
    return own >= def * ratio ? { ...base, to: stop, act: 'advance', mode: relief ? '구원' : '침공', def, reason: `집결 ${own} ≥ ${stageById(stop).name} ${def}×${ratio.toFixed(2)}` } : { ...base, act: 'hold', mode: '집결', def, reason: `집결 ${own} < ${stageById(stop).name} ${def}×${ratio.toFixed(2)}` };
  }
  if (next.owner === 'player' || hostsPlayer(next)) {
    const def = homePow(next, playerPowerNear(next)), affF = aiAffF(faction), ratio = invadeRatio(force, faction), aff = affF === 1 ? '' : ' 호감도 ×' + affF.toFixed(2);
    if (def === 0) return { ...base, act: 'advance', mode: '침공', def, reason: '무방비 지역' };
    if (own >= def * ratio) return { ...base, act: 'advance', mode: '침공', def, reason: `집결 ${own} ≥ 대응 ${def}×${ratio.toFixed(2)}${aff}` };
    const adj = AI_MASS.on && aiAdjMass(force, here, faction, next);
    if (adj && own + adj.pow >= def * ratio) return { ...base, act: 'hold', mode: '집결', def, pull: adj.forces, reason: `집결 ${own}+인접 ${adj.pow} ≥ 대응 ${def}×${ratio.toFixed(2)}${aff} · 합류 요청` };
    return { ...base, act: 'hold', mode: '집결', def, reason: `집결 ${own} < 대응 ${def}×${ratio.toFixed(2)}${aff}` };
  }
  if (next.owner === 'enemy' && next.faction && next.faction !== faction && !alliedFactions(faction, next.faction)) {   // 전쟁 상대(AI)의 도시
    const key = next.id + '|' + pairKey(faction, next.faction), last = campaign.aiLast && campaign.aiLast[key];
    if (last != null && campaign.turn - last <= 3) return { ...base, act: 'hold', mode: '재정비', reason: `최근 ${campaign.turn - last}턴 전 같은 도시 교전` };
    const def = homePow(next, reliefPow(next, next.faction) + allForces().filter(f => f.active && f.at === next.id && forceFaction(f) === next.faction).reduce((n, f) => n + forcePow(f), 0)), ratio = Math.min(aiPressure(key, AI_RULE.attack), AI_RULE.attack * aiEase(force));
    if (def === 0 || own >= def * ratio) return { ...base, act: 'advance', mode: '침공', def, reason: def ? `집결 ${own} ≥ 수비 ${def}×${ratio.toFixed(2)}` : '무방비 도시' };
    return { ...base, act: 'hold', mode: '집결', def, reason: `집결 ${own} < 수비 ${def}×${ratio.toFixed(2)}` };
  }
  return { ...base, act: 'advance', mode: '진군', reason: '자국·동맹 영토 이동' };
}function route(from, to) {
  const q = [[from]], seen = new Set([from]);
  while (q.length) { const path = q.shift(), id = path[path.length - 1]; if (id === to) return path; for (const next of nextOf(id, to)) if (!seen.has(next)) { seen.add(next); q.push(path.concat(next)); } }
  return [];
}
// 명세 93·111·131: 목적지는 어느 도시·들판이든 고를 수 있다. 적 도시나 적 군단이 선 들판으로 가는 것은 공격. 한 턴에 한 구간씩 가고 길에서 만난 적과는 싸운다
const friendlyCity = s => s.owner === 'player' || (!!s.faction && relationOf(dipOf(s)).status === 'ally');
const openStep = (from, to) => stepTo(playerFaction(), from, to) === to;   // 내 군단이 싸우지 않고 갈 수 있는 한 칸
function foeFields(at) {   // at 에서 바로 칠 수 있는 들판의 적: 옆 들판에 선 군단, 이 도시나 이웃 도시를 포위한 군단 (포위당한 도시에서는 포위군만)
  const fac = playerFaction(), here = stageById(at), camps = isField(here) ? [] : campsAgainst(here, fac);
  const ids = camps.length ? camps : (isField(here) ? [] : fieldsBy(at).map(f => f.id)).concat(here.links.flatMap(id => campsAgainst(stageById(id), fac)));
  return [...new Set(ids)].filter(id => id !== at && hostileAt(id, fac).length).map(stageById);
}
function corpsRoute(from, to) {   // 가는 길: 싸우지 않는 아군·동맹 길 → 아군·동맹 길 → 새 전쟁이 없는 길 → 아무 길. 포위당한 도시에서는 포위군에게만
  const fac = playerFaction(), g = stageById(to); if (from === to) return [];
  if (foeFields(from).includes(g)) return [from, to]; if (sealed(stageById(from), fac)) return [];
  if (!friendlyCity(g) && touches(from, g)) return [from, to];
  const town = isField(g) && g.links.find(id => friendlyCity(stageById(id)) && campsAgainst(stageById(id), fac).includes(to));   // 아군 도시를 포위한 진: 그 도시로 가다가 마지막에 진을 친다
  if (town) return corpsRoute(from, town).slice(0, -1).concat(to);
  for (const [ok, road] of [[friendlyCity, openStep], [friendlyCity], [s => !breaksPeace(s)], [() => true]]) { const path = routeVia(from, to, ok, road); if (path.length) return path; }
  return [];
}
const risky = path => path.slice(1).filter((id, i) => !openStep(path[i], id) || i + 2 < path.length && !marchable(stageById(id)));   // 싸워야 지나는 곳
function marchPath(c) {   // 남은 길. 고를 때 정한 길(c.route)을 지키고, 그때 없던 적이 길에 생겼을 때만 다시 찾는다 (턴마다 다시 찾으면 두 도시를 오가거나 안내보다 늦는다)
  const path = c.route?.path || [], here = stageById(c.at), i = path.indexOf(c.at), k = i < 0 && isField(here) ? Math.max(...here.links.map(id => path.indexOf(id))) : -1, rest = i >= 0 ? path.slice(i) : k >= 0 && path[k] !== c.prevAt ? [c.at, ...path.slice(k)] : [];
  return rest.length > 1 && rest[rest.length - 1] === c.target && !sealed(here, playerFaction()) && risky(rest).every(id => c.route.foes.includes(id)) ? rest : corpsRoute(c.at, c.target);
}
const nearPick = (c, s) => touches(c.at, s) || foeFields(c.at).includes(s);   // 바로 다음 구간에 닿는 곳
const fightsOn = path => path.slice(1).flatMap((id, i) => [fieldOf(path[i], id), i + 2 < path.length && stageById(id)]).filter(s => s && !marchable(s)).map(s => s.name);   // 목적지 전에 싸워야 하는 곳
const attackCands = corps => stageById(corps.at).links.map(stageById).filter(s => !friendlyCity(s) && openStep(corps.at, s.id)).concat(foeFields(corps.at));   // 공격할 수 있는 맞닿은 적 도시와 들판의 적
const marchable = s => friendlyCity(s) || isField(s) && !hostileAt(s.id, playerFaction()).length;   // 싸우지 않고 갈 수 있는 곳인가 (아군·동맹 도시, 적이 없는 들판)
const canMoveOn = corps => stageById(corps.at).links.map(stageById).concat(isField(stageById(corps.at)) ? [] : fieldsBy(corps.at)).some(s => marchable(s) && openStep(corps.at, s.id));   // 바로 갈 수 있는 곳이 있는가
const marching = corps => marchable(stageById(corps.target));   // 지금 계획이 공격이 아니라 이동인가
const shutIn = corps => sealed(stageById(corps.at), playerFaction());   // 포위당한 도시 안의 군단
const pathTurns = path => path.slice(1).reduce((n, id, i) => n + (isField(stageById(path[i])) || stageById(id).links.includes(path[i]) && isField(stageById(id)) ? 1 : 2), 0);   // 도시에서 도시까지는 들판을 거쳐 두 턴
const moveTurns = corps => corps.target ? pathTurns(marchPath(corps)) : 0;
function moveCampaign(id, confirmed = false) {
  const corps = roster[campaign.corps], next = stageById(id); if (!corps || !next) return;
  const cancel = corps.target === next.id || corps.at === next.id;
  const path = cancel ? [] : corpsRoute(corps.at, next.id), wars = [...new Set(path.slice(1).map(stageById).filter(breaksPeace).map(dipOf))];
  if (!cancel && path.length < 2) { campaign.notice = `${stageById(corps.at).name}이(가) 포위당해 나갈 수 없습니다. [출정]으로 포위군을 치세요.`; return; }
  if (!confirmed && !cancel) {   // 경로에 중립 세력 도시가 있으면 전쟁 경고를 먼저 띄운다 (이동 도시를 고르는 단계)
    const hit = path.slice(1).map(stageById).find(breaksPeace);
    if (hit) { warnMove = { id, stage: hit, more: wars.slice(1) }; return; }
  }
  const foes = fightsOn(path);
  corps.target = cancel ? null : next.id; corps.route = cancel ? null : { path, foes: risky(path) }; corps.warOk = wars; campaign.destination = corps.target; if (corps.target && corps.target !== corps.siege) corps.siege = null;   // 움직이면 포위는 그만둔다 (포위한 도시를 치는 동안에는 포위망이 남는다)
  campaign.notice = corps.target ? `${corpsName(corps)}: ${stageById(corps.at).name} → ${next.name} · ${moveTurns(corps)}턴.${breaksPeace(next) ? ` ※ ${peaceName(dipOf(next))} 도시에 진입하면 전쟁이 시작됩니다.` : ''}${foes.length ? ` ※ 가는 길에 싸울 곳: ${foes[0]}${foes.length > 1 ? ` 외 ${foes.length - 1}곳` : ''}` : ''}` : `${corpsName(corps)}의 이동 계획을 취소했다.`;
  saveCampaign();
}
function advanceEnemyForces() {
  campaign.siegeNote = [];
  campaign.intel = [];   // 이번 턴 적 판단 기록 (전투력·방어/침공 근거)
  const decisions = enemyForces.filter(force => force.active).map(force => { const d = enemyDecision(force); return { force, d: aiMoved.has(force.id) ? { own: d.own, threat: d.threat, mine: d.mine, from: d.from, to: null, act: 'hold', mode: '휴식', reason: '이번 턴에 이미 움직임' } : d }; });   // 같은 턴의 판단은 이동 전 상태로 동시에 내린다
  aiEntries = {};
  const pulled = new Set();   // 63e: 합류 요청을 받은 군단은 요청한 군단의 도시로 이동 (이미 진군·방어·다른 요청 중이면 합류하지 않고 요청만 다음 턴에 다시 한다)
  for (const x of decisions) if (x.d.pull) for (const f of x.d.pull) { const y = decisions.find(z => z.force === f); if (y && !pulled.has(f) && y.d.act === 'hold' && y.d.mode === '집결' && !y.d.pull) { pulled.add(f); y.d = { ...y.d, act: 'advance', to: x.force.at, mode: '합류', reason: `${stageById(x.force.at).name} 집결 합류`, joinWait: x.force.wait || 0 }; } }
  for (const { force, d } of decisions) attachPopups(() => {
    const from = force.at; const to = d.act === 'advance' && d.to && !aiEngaged(force) ? haltAt(forceFaction(force), from, d.to) : from; force.wait = d.joinWait != null ? d.joinWait : d.act === 'hold' && ['방어', '집결', '포위'].includes(d.mode) ? (force.wait || 0) + 1 : to !== from && to !== d.to ? force.wait || 0 : 0;   // 들판까지 온 군단은 떠날 때의 결심(기다린 턴)을 잃지 않는다
     if (to !== from) { moveArmy(force, to); if (to !== force.siege) force.siege = null; aiEnterCity(force); }   // 앞서 움직인 적이 길을 막았으면 그 들판에서 만난다
    const note = `적 ${force.army.name} [${force.role === 'garrison' ? '도시수비' : '기동'}] Lv${forceLv(force)} ⚔${d.mine} · ${stageById(from).name}${from !== force.at ? ' → ' + stageById(force.at).name + ' · 1턴 이동' : ''} · ${d.mode}(${d.reason})`;
    campaign.intel.push({ text: note, mode: d.mode, force: force.army.name, power: d.mine, from, to: force.at });
    if (from !== force.at) logMove(force, from, note);
  });
  aiSiege(decisions);   // 판단 확정 뒤 포위 소모 (수비군이 줄어든 상태로 이번 턴 진입 판정)
  const entries = aiEntries; aiEntries = null; aiResolveEntries(entries);
}
// 명세 63a 전선 증원: 플레이어와 전쟁 중인 세력의 기동 군단이 플레이어 도시와 맞닿은 자기 도시에 있으면 증원 주기를 줄이고 1회 수를 늘린다. 끄는 값 cut:0·add:3·lateDrop:0 (= v0.1.274 동작)
const AI_FRONT = { cut: 0, add: 3, lateFrom: 40, lateDrop: 0 };   // 측정 결과 효과 없음·도시 변화 없는 판 증가 → 꺼 둠 (켜는 값 cut:2 add:4 lateDrop:1, 명세 63 구현 결과)
// ── 포위 (명세 104·111): 아군·적 같은 규칙. 도시 앞 들판에 진을 친 군단이 도시의 보급과 길을 끊는다 — 산출·보충이 멈추고 식량이 군단 수만큼 줄며, 0 이면 굶주려 수비가 줄고 끝내 항복한다. 설계값 ──
// cost: 군단당 군량/턴 · capital: 수도 포위에 필요한 군단 수 · starve: 굶주림 턴당 수비 감소(정원 비율) · floor: 수비가 줄어드는 한계(정원 비율, 여기 닿으면 항복) · hunger: 안에 있는 군단의 턴당 병사 손실 · ft: 굶주린 병사의 전투 시작 피로 · wait: AI 군단이 집결하며 기다린 턴이 이만큼이면 포위 시작
const SIEGE = { on: true, cost: 3, wait: 1, maxCorps: 3, capital: 3, starve: 0.2, floor: 0.4, hunger: 1, ft: 60, food: { small: 3, medium: 4, large: 5 }, foodKind: { granary: 2, fort: 3 }, foodCapital: 2 };
const foodMax = s => SIEGE.food[citySize(s)] + (SIEGE.foodKind[CITY_KIND[s.id]] || 0) + (isDefenseCapital(s) ? SIEGE.foodCapital : 0) + (g => g && !g.civil ? half(g.p) : 0)(courtOf(stageFaction(s)).gov[s.id]);   // 무관 태수가 있으면 더 버틴다
const siegeOf = s => campaign.siege[s.id];   // 식량이 가득 차지 않은 도시만 기록이 있다 { food, turn: 마지막으로 포위당한 턴, by, gave: 항복한 턴 }
const foodOf = s => Math.min(foodMax(s), siegeOf(s)?.food ?? Infinity);
// ── 들판과 길 (명세 111): 군단은 도시나 들판에 선다. 들판에 선 군단은 전쟁 상대의 길을 막고, 포위군은 도시를 사방으로 닫는다. 아군·적 같은 규칙 ──
const armyFaction = x => x.army ? forceFaction(x) : playerFaction(), armyPow = x => x.army ? forcePow(x) : corpsPow(x);
const warring = (a, b) => !!a && !!b && a !== b && relBetween(a, b).status === 'war';
const mapArmies = () => enemyForces.filter(f => f.active && f.role !== 'garrison' && f.army.units.length).concat(roster.filter(c => c.units.some(Boolean)));   // 지도 위의 모든 기동 군단
const hostileAt = (id, fac) => mapArmies().filter(x => x.at === id && warring(fac, armyFaction(x)));   // 그곳에 선, fac 과 전쟁 중인 군단
const touches = (at, s) => at === s.id || s.links.includes(at) || stageById(at).links.includes(s.id);   // 같은 곳이거나 바로 이어진 곳 (도시–도시, 도시–들판)
const besiegersOf = s => mapArmies().filter(x => x.siege === s.id && (x.at === s.id || isField(stageById(x.at)) && touches(x.at, s)) && warring(armyFaction(x), stageSide(s)));   // 진을 친 군단 + 그 진에서 막 쳐들어간 군단
const besieged = s => siegeOf(s)?.turn >= campaign.turn - 1 && besiegersOf(s).length > 0;   // −1: 다음 진행에서 군단이 움직일 때도 지난 턴의 포위망이 살아 있다
const sealed = (s, fac) => !isField(s) && besieged(s) && besiegersOf(s).some(x => warring(fac, armyFaction(x)));   // fac 에게 막힌 도시
const campsAgainst = (s, fac) => sealed(s, fac) ? [...new Set(besiegersOf(s).filter(x => x.at !== s.id && warring(fac, armyFaction(x))).map(x => x.at))] : [];   // fac 이 뚫어야 할 포위군의 들판
const campOf = (x, s) => isField(stageById(x.at)) ? x.at : fieldOf(x.at, s.id).id;   // 도시 s 를 포위할 군단이 진을 칠 들판: 저마다 자기가 온 길 (명세 113)
function stepTo(fac, from, to) {   // fac 의 군단이 from 에서 바로 옆 to 로 갈 때 실제로 서는 곳: 포위망이나 길을 막은 적이 있으면 그 들판
  for (const s of [stageById(from), stageById(to)]) if (sealed(s, fac)) { const camps = campsAgainst(s, fac); if (!camps.includes(to)) return camps[0] || from; }
  const f = fieldOf(from, to); return f && hostileAt(f.id, fac).length ? f.id : to;
}
function haltAt(fac, from, to) {   // 명세 113: from 에서 to 쪽으로 가는 군단이 이번 턴에 서는 곳. 도시를 떠나면 반드시 그 길의 들판에 먼저 선다 (이웃 도시 앞의 포위군을 치러 갈 때는 그 도시로 가는 길의 들판)
  const at = stageById(from), goal = stageById(to);
  if (isField(at) && !touches(from, goal) && !(isField(goal) && goal.links.some(id => at.links.includes(id) && sealed(stageById(id), fac)))) {   // 들판에서도 한 턴에 한 구간: 멀면 제 편 도시를 거쳐 간다. 같은 도시를 포위한 옆 들판의 적은 바로 친다
    const path = routeVia(from, to, x => stageFaction(x) === fac || relBetween(fac, stageSide(x)).status === 'ally'); to = path[1] || from; if (to === from) return from;
  }
  const s = stepTo(fac, from, to), g = stageById(s); if (isField(stageById(from)) || g.links.includes(from) && isField(g) || s === from) return s;
  const next = isField(g) ? g.links.find(id => fieldOf(from, id) && sealed(stageById(id), fac)) : s; return next ? fieldOf(from, next).id : s;
}
const reaches = (fac, at, s) => at === s.id || touches(at, s) && stepTo(fac, at, s.id) === s.id;   // at 의 fac 군단이 s 의 싸움에 낄 수 있는가 (지원은 이웃 도시에서도 온다)
function moveArmy(x, to) { if (!isField(stageById(x.at))) x.prevAt = x.at; x.at = to; }   // prevAt: 물러날 때 돌아갈 도시 (들판은 세지 않는다)
function refuge(fac, at, prev) {   // 진 군단이 물러날 곳: 떠나온 자기(동맹) 도시 → 가장 가까운 자기 도시 (포위당한 곳은 마지막)
  const own = id => !isField(stageById(id)) && stageFaction(stageById(id)) === fac, home = prev && prev !== at && stageById(prev);
  if (home && !isField(home) && (own(prev) || stageFaction(home) && relBetween(fac, stageSide(home)).status === 'ally')) return prev;
  const q = [at], seen = new Set(q); let shut = null;
  while (q.length) { const id = q.shift(); if (id !== at && own(id)) { if (!sealed(stageById(id), fac)) return id; shut ||= id; } for (const n of stageById(id).links) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  return shut;
}
function sendBack(x) {   // 싸움에 진 군단을 물린다 → 간 도시. 갈 곳이 없는 적 군단은 흩어진다
  const to = refuge(armyFaction(x), x.at, x.prevAt); x.siege = null; if (x.army) aiMoved.add(x.id); else x.target = null; if (to) x.at = to; else if (x.army) x.active = false;
  return to ? stageById(to) : null;
}
let aiMoved = new Set();   // 이번 턴에 싸움 결과로 이미 자리를 옮긴 적 군단 (한 턴에 한 구간)
const driveOut = f => { if (f.at === capitalFor(f)) { f.active = false; f.siege = null; } else sendBack(f); };   // 도시를 빼앗긴 군단: 수도에서 밀리면 궤멸 (명세 34)
const backTo = (c, from) => { if (marchable(stageById(from))) c.at = from; else sendBack(c); };   // 싸우지 않고 돌아간다. 그사이 빼앗겼거나 적이 선 곳이면 가까운 아군 도시로
function logMove(x, from, text) {   // 이동 안내 한 장
  const foe = !!x.army, lead = Sim.U[foe ? x.army.leader : x.units[0]], name = foe ? `적 ${x.army.name}` : corpsName(x);
  campaign.movement.push({ text: text || `${name} · ${stageById(from).name} → ${stageById(x.at).name} · 1턴 이동`, name, commander: lead ? lead.name : foe ? x.army.name : name, from, to: x.at, ...(foe ? { team: 'enemy', faction: forceFaction(x), forceId: x.id } : { team: 'player', corpsIndex: roster.indexOf(x) }) });
}
const guardCount = s => cityGuards.filter(g => g.home === s.id && g.active).reduce((n, g) => n + g.army.units.length, 0);
function siegeCut(s, n, floor) {   // 도시 s 의 수비군 병사를 n 명까지 줄인다(정원×floor 아래로는 안 내림). 줄인 수를 돌려준다
  const guards = cityGuards.filter(g => g.home === s.id && g.active && g.army.units.length), floorN = Math.floor(guardCap(s) * floor); let total = guards.reduce((k, g) => k + g.army.units.length, 0), cut = 0;
  while (cut < n && total > floorN) { const g = guards.filter(x => x.army.units.length).pop(); if (!g) break; g.army.units.pop(); g.army.growth.pop(); total--; cut++; }
  return cut;
}
function siegeCity(s, fac, corps) {   // 세력 fac 의 군단 corps 개가 도시 s 를 한 턴 포위 → { n, food, cut, lost, yielded }, 못 하면 포위망이 풀리고 사유 문자열
  const capital = isDefenseCapital(s), n = Math.min(corps, SIEGE.maxCorps, Math.floor(grainOf(fac) / SIEGE.cost));
  if (capital && corps < SIEGE.capital || n < (capital ? SIEGE.capital : 1)) { if (siegeOf(s)?.by === fac) siegeOf(s).turn = 0; return capital && corps < SIEGE.capital ? `수도는 ${SIEGE.capital}개 군단 이상이 함께 포위해야 함` : '군량 부족'; }
  spendGrain(fac, n * SIEGE.cost);
  const z = campaign.siege[s.id] = { food: Math.max(0, foodOf(s) - n), turn: campaign.turn, by: fac }, r = { n, food: z.food, cut: 0, lost: 0, yielded: false }; if (z.food) return r;
  const inside = enemyForces.filter(f => f.active && f.role !== 'garrison' && f.at === s.id && f.army.units.length).concat(roster.filter(c => c.at === s.id && c.units.some(Boolean)));
  r.cut = siegeCut(s, Math.ceil(guardCap(s) * SIEGE.starve), SIEGE.floor);
  for (const x of inside) for (let i = 0; i < SIEGE.hunger; i++) r.lost += desertCorps(x);
  for (const x of guardsAt(s).concat(inside)) for (const g of (x.army || x).growth) if (g) g.ft = Math.max(g.ft || 0, SIEGE.ft);
  if (!capital && !inside.length && guardCount(s) <= Math.floor(guardCap(s) * SIEGE.floor)) { r.yielded = true; aiCaptureCity(s, fac, stageFaction(s), []); z.turn = 0; z.gave = campaign.turn; for (const x of mapArmies()) if (x.siege === s.id) { x.siege = null; if (armyFaction(x) === fac) moveArmy(x, s.id); } }   // 항복하면 포위군이 입성한다
  return r;
}
const siegeResult = (s, r) => r.yielded ? `${s.name} 항복` : r.food ? `${s.name} 식량 ${r.food}` : `${s.name} 굶주림 — 수비 −${r.cut}명(${guardCount(s)}명 남음)${r.lost ? ` · 군단 병사 −${r.lost}명` : ''}`;
function aiSiege(decisions) {   // 전쟁 상대 도시 앞에서 집결하며 기다리는 AI 군단이 들판으로 나가 포위하고, 이미 진을 친 군단은 이어 간다
  if (!SIEGE.on) return; const by = {};
  for (const { force, d } of decisions) if (force.active && force.role !== 'garrison' && d.act === 'hold' && d.to && d.to !== force.at && (d.mode === '포위' || d.mode === '집결' && force.wait >= SIEGE.wait)) (by[d.to + ' ' + forceFaction(force)] ||= new Set()).add(force);
  for (const [key, set] of Object.entries(by)) {
    const [id, fac] = key.split(' '), s = stageById(id); if (!s || isField(s) || !warring(fac, stageSide(s))) continue;
    const fs = [...set].filter(x => !hostileAt(campOf(x, s), fac).length && (isField(stageById(x.at)) || stepTo(fac, x.at, campOf(x, s)) === campOf(x, s)));
    const weak = fs.some(x => !isField(stageById(x.at))) && siegeThreat(s, fac) >= fs.reduce((n, x) => n + forcePow(x), 0) * AI_LEAVE;   // 나가자마자 밀릴 곳에는 진을 치지 않는다
    if (weak || grainRoom(fac, SIEGE.cost) < 1 || fs.length < (isDefenseCapital(s) ? SIEGE.capital : 1)) { for (const x of set) x.siege = null; if (siegeOf(s)?.by === fac) siegeOf(s).turn = 0; continue; }
    const mine = s.owner === 'player', was = cityOwner(s), first = mine && !besieged(s);
    for (const x of fs) { const from = x.at, camp = campOf(x, s); x.siege = s.id; if (from !== camp) { moveArmy(x, camp); logMove(x, from, `적 ${x.army.name} · ${stageById(from).name} → ${stageById(camp).name} · ${s.name} 포위`); } }
    const r = siegeCity(s, fac, fs.length); if (typeof r === 'string') continue;
    if (first && !r.yielded) showDiplomacyResult(`${s.name} 포위당함`, [`${fac}군 ${fs.length}개 군단이 ${[...new Set(fs.map(x => stageById(x.at).name))].join('·')}에 진을 쳤습니다.`, `${siegeState(s)} · 산출과 보충이 멈추고, 식량이 떨어지면 수비가 굶주려 항복합니다.`, '안의 군단은 포위군을 쳐야 나갈 수 있고, 밖의 군단도 포위군을 이겨야 들어갑니다.', '푸는 법: 출정 → 군단 → 포위군이 선 들판'], false, '포위');
    if (mine) { campaign.siegeNote.push(`${siegeResult(s, r)}(${fac}군 ${r.n}개 군단)`); campaign.intel.push({ text: siegeResult(s, r), mode: '포위', force: fs[0].army.name, power: 0, from: fs[0].at, to: s.id }); }
    if (r.yielded) aiNews(mine ? 'A' : nearPlayer(s) ? 'B' : 'C', `${s.name} 항복`, [`${fac}군의 포위로 식량이 떨어진 ${was}의 ${s.name}이(가) 성문을 열었습니다.`, `${s.name}: ${was} 소유 → ${fac}군 소유`], !mine, '포위');
  }
}
// 플레이어 포위: 적 도시에 도착해 포위를 고른 군단만 한다 (corps.siege = 도시 id, 자동 포위 없음 — 명세 93·120)
const siegeCands = corps => SIEGE.on ? stageById(corps.at).links.map(stageById).filter(s => s.owner === 'enemy' && s.faction && relationOf(dipOf(s)).status === 'war' && openStep(corps.at, s.id)) : [];
const siegeTarget = corps => { const s = corps.siege && !corps.target && corps.units.some(Boolean) && stageById(corps.siege); return s && siegeCands(corps).includes(s) ? s : undefined; };
const siegeWhy = en => isField(en.stage) || en.invasion ? '도시에 도착했을 때만' : !SIEGE.on || relationOf(dipOf(en.stage)).status !== 'war' ? '전쟁 상대가 아님' : hostileAt(en.from, playerFaction()).length ? '진을 칠 들판에 적 군단' : '';   // 도착한 도시를 포위할 수 없는 까닭 ('' = 할 수 있다)
function chooseSiege(en) {   // 명세 120: 도착 창에서 포위를 고르면 온 길의 들판으로 물러나 진을 친다. 식량은 다음 진행의 playerSiege 부터 준다
  const c = roster[en.moverIndex], s = en.stage; if (!c || siegeWhy(en)) return false;
  c.at = en.from; c.at = campOf(c, s); c.siege = s.id; c.target = null;
  const lack = isDefenseCapital(s) ? SIEGE.capital - roster.filter(x => siegeTarget(x) === s).length : 0;
  (campaign.playerSiegeNote ||= []).push(`${corpsName(c)} ${stageById(c.at).name}에 진을 침 — ${s.name} ${lack > 0 ? `포위에 군단 ${lack}개 더 필요` : '포위는 다음 진행부터'}`);
  return true;
}
const siegeState = s => foodOf(s) ? `식량 ${foodOf(s)}` : `굶주림 · 수비 ${guardCount(s)}`;
const siegeInfo = c => { const s = siegeTarget(c); return s ? ` · ${s.name} 포위(${siegeState(s)})` : ''; };   // 이동 창·오른쪽 패널
const siegeMapInfo = s => besieged(s) || roster.some(c => siegeTarget(c) === s) ? `포위 · ${siegeState(s)}` : '';   // 지도 꼬리표 (내 도시가 포위당한 것도)
function playerSiege() {
  const P = playerFaction(), by = {}, note = campaign.playerSiegeNote = [];
  const storm = new Set();   // 포위하던 도시로 이번 턴에 쳐들어간 군단이 있는 도시: 포위망은 남고 소모는 쉰다
  for (const c of roster) { if (!c.siege) continue; if (c.at === c.siege && warring(P, stageSide(stageById(c.at)))) { storm.add(c.siege); continue; } const s = siegeTarget(c); if (s) (by[s.id] ||= []).push(c); else { if (stageById(c.siege)?.owner !== 'player') note.push(`${corpsName(c)} ${stageById(c.siege)?.name || ''} 포위 풀림`); c.siege = null; } }   // 옮김·점령·휴전·길막 등으로 대상이 아니게 되면 푼다
  for (const [id, cs] of Object.entries(by)) {
    if (storm.has(id)) continue; const s = stageById(id), was = cityOwner(s);
    for (const c of cs) if (!isField(stageById(c.at))) { const from = c.at, camp = campOf(c, s); moveArmy(c, camp); logMove(c, from, `${corpsName(c)} · ${stageById(from).name} → ${stageById(camp).name} · ${s.name} 포위`); }   // 자기 도시를 비우고 도시 앞 들판에 진을 친다
    const met = cs.find(c => hostileAt(c.at, P).length), n = cs.filter(c => !hostileAt(c.at, P).length).length, r = n ? siegeCity(s, P, n) : `${stageById(met.at).name}에 적 군단`; if (typeof r === 'string') { note.push(`${s.name} 포위 쉼 — ${r}`); continue; }
    note.push(`${siegeResult(s, r)} · 군량 −${r.n * SIEGE.cost}`);
    if (r.yielded) { const prize = captureReward(s); showDiplomacyResult(`${s.name} 항복`, [`식량이 떨어진 ${was}의 ${s.name}이(가) 성문을 열었습니다.`, '싸우지 않고 점령했습니다. 혼란 없이 바로 산출합니다.', ...(prize ? ['점령 보상: ' + prize] : [])], true, '포위'); }
  }
}
const isFrontForce = force => force.role !== 'garrison' && relationOf(forceFaction(force)).status === 'war' && stageById(force.at).links.some(id => stageById(id).owner === 'player');
const reinforceEvery = force => { const ex = AI_RULE.expedition; return isFrontForce(force) ? Math.max(2, Math.round((ex - AI_FRONT.cut - (campaign.turn >= AI_FRONT.lateFrom ? AI_FRONT.lateDrop : 0)) * aiStyle(forceFaction(force)).reinforce)) : ex; };
function reinforceEnemies() {   // 원정 주기마다 자기 세력 도시에 있는 적 군단이 일반 병사를 AI_FRONT.add 명씩 보충한다 (전선 군단은 AI_FRONT) (정원까지, 장수·가상 지휘관은 만들지 않는다)
  let n = 0;
  for (const force of enemyForces) {
    const stage = stageById(force.at), fac = forceFaction(force); if (!force.active || !stage || stage.owner !== 'enemy' || stage.faction !== fac || besieged(stage)) continue; const front = isFrontForce(force); if (campaign.turn % reinforceEvery(force)) continue; const kind = cityKind(stage), add = Math.min(AI_FRONT.add + half(courtOf(fac).post.cav), Sim.ARMY_MAX - force.army.units.length, grainRoom(fac, kind.cost)); if (add <= 0) continue; spendGrain(fac, add * kind.cost);
    const pool = THEME_UNITS[stage.theme]; for (let i = 0; i < add; i++) force.army.units.push(force.army.units.filter(k => k === 'healer').length < healersFor(Sim.ARMY_MAX) ? 'healer' : factionKey(forceFaction(force), pool[(force.army.units.length + force.id) % pool.length], force.army.units.length));
    setEnemyRole(force, stageById(force.home) || stage, force.role, force.level); n++;
  }
  if (n) campaign.intel.push({ text: `적 ${n}개 군단이 병사를 보충했다.`, mode: '보충', force: '', power: 0, from: '', to: '' });
}
const intelSummary = () => { const n = {}; for (const i of campaign.intel || []) n[i.mode] = (n[i.mode] || 0) + 1; const t = Object.entries(n).map(([k, v]) => `${k} ${v}`).join('·'); return t ? ` 적 동향: ${t}` : ''; };
function movementEncounter(move) {
  const stage = stageById(move.to); if (!stage) return null;
  if (move.team === 'player' && isField(stage)) return hostileAt(stage.id, playerFaction()).length && combatReadyCorps(roster[move.corpsIndex]) && roster[move.corpsIndex].at === stage.id ? { stage, responders: [move.corpsIndex], invasion: false, from: move.from, moverIndex: move.corpsIndex } : null;
  if (move.team === 'player') {
    if (stage.owner !== 'enemy') return null;
    if (!allForces().some(f => f.active && f.at === stage.id && f.army.units.length && relationOf(forceLord(f)).status === 'war')) return relationOf(dipOf(stage)).status === 'war' ? { stage, invasion: false, capture: true } : null;   // 지키는 적이 없으면 (중립 군단만 있어도) 무혈 점령
    return combatReadyCorps(roster[move.corpsIndex]) ? { stage, responders: [move.corpsIndex], invasion: false, from: move.from, moverIndex: move.corpsIndex } : null;
  }
  const invader = move.forceId == null ? enemyForces.find(f => f.active && f.at === stage.id && relationOf(forceLord(f)).status === 'war') : enemyForces.find(f => f.id === move.forceId && f.active && f.at === stage.id && relationOf(forceLord(f)).status === 'war');
  if (!invader || (isField(stage) ? !roster.some(c => c.at === stage.id && combatReadyCorps(c)) : stage.owner !== 'player' && !hostsPlayer(stage))) return null;
  const responders = roster.map((c, index) => ({ c, index })).filter(({ c }) => combatReadyCorps(c) && reaches(playerFaction(), c.at, stage)).map(({ index }) => index);
  if (!responders.length) return { stage, responders, invasion: true, from: move.from, unopposed: !guardsAt(stage).length, guardDefense: guardsAt(stage).length > 0 };
  return { stage, responders, invasion: true, from: move.from };
}
const encounterForces = en => enemyForces.filter(f => f.active && f.at === en.stage.id && relationOf(forceLord(f)).status === 'war');   // 이 교전에서 맞설 적 군단
function resolveGuardDefense(encounter) {
  const stage = encounter.stage, attackers = enemyForces.filter(f => f.active && f.at === stage.id && relationOf(forceLord(f)).status === 'war'), guards = guardsAt(stage);
  if (!attackers.length) { finishMovementStep(); return; }
  const ra = forceRations(attackers), rg = forceRations(guards), att = forceFaction(attackers[0]), attack = Math.round(fedPow(attackers, ra)), defense = homePow(stage, fedPow(guards, rg)), win = aiWinnerOverride ? aiWinnerOverride === playerFaction() : defense * (0.85 + 0.3 * aiRoll('guardD|' + stage.id)) >= attack * (0.85 + 0.3 * aiRoll('guardA|' + stage.id));
  feedForces(attackers, ra); feedForces(guards, rg);
  aiAttrition(guards.map(f => f.id), win ? 0.1 : 0.35); aiAttrition(attackers.map(f => f.id), win ? 0.35 : 0.1);
  aiHeroFates({ stage: stage.id, att, def: playerFaction(), winner: win ? playerFaction() : att, aIds: attackers.map(f => f.id), dIds: guards.map(f => f.id), lossW: 0.1, lossL: 0.35 });
  if (win) for (const f of attackers) { sendBack(f); f.rest = 3; }
  else enemyTakesCity(stage);
  const message = stage.name + (win ? ' 도시수비군 방어 성공' : ' 도시수비군 패배·함락');
  if (!win && stage.id === playerCapital()) { defeatCampaign(message); return; }
  showDiplomacyResult(message, ['기동 군단의 개입 없이 도시 수비군이 방어했습니다.', '수비 ⚔' + defense + ' · ' + att + '군 공격 ⚔' + attack, win ? '침공 군단은 후퇴합니다.' : '도시는 ' + att + '군 소유로 바뀝니다.'], win, '도시수비군 전투'); finishMovementStep();
}
function retreatAll(stage) {   // 방어 포기: 그곳에 있던 모든 군단이 떠나온 도시나 가장 가까운 아군 도시로 물러난다
  const moved = [];
  roster.forEach(c => {
    if (!c.units.some(Boolean) || c.at !== stage.id) return;
    const back = sendBack(c); if (back) moved.push({ c, back });
  });
  const active = roster[campaign.corps]; if (active) campaign.at = active.at;
  return moved;
}
const needsIntel = e => !!e && e.invasion && !e.intelSeen && !(e.responders || []).length;   // 명세 88 F1: 침공 정보 창은 대응할 군단이 없을 때(수비군 자동 방어·무방비)만 — 대응 창에 공격 세력·전투력이 이미 있다
function finishMovementStep() {
  campaign.pendingEncounter = null; campaign.responsePage = 0;
  if (campaign.movementPage < campaign.movement.length - 1) { campaign.movementPage++; flushMovePopups(); }
  else { campaign.movement = []; campaign.movementPage = 0; continueCampaignTurn(); }
  saveCampaign();
}
function buildTurnSummary(turn, moves) {   // 새 턴 시작 요약: 모든 세력의 군단 이동, 장수 전사·포박 소식, 포로 장수 현황
  const lines = [], by = {};
  for (const m of moves) { const f = m.team === 'player' ? playerFaction() : m.faction || '적'; (by[f] ||= []).push(m); }
  const order = [playerFaction(), ...FACTIONS.filter(f => f !== playerFaction())].filter(f => by[f]);
  { const d = campaign.digest || []; campaign.digest = []; if (d.length) { lines.push(`■ 이번 턴 소식 — ${d.length}건`); d.slice(0, 7).forEach(e => lines.push(`  ${e.title}${e.line && !/⚔/.test(e.line) ? ' — ' + e.line : ''}`)); if (d.length > 7) lines.push(`  외 ${d.length - 7}건`); } }   // 명세 95: 소식 팝업 대신 요약 맨 앞 (전투는 제목만 — 전력 수치는 즉시 팝업에)
  lines.push(`■ 군단 이동 — 모든 세력 ${moves.length}건`);
  if (!moves.length) lines.push('  이번 턴에는 이동한 군단이 없습니다.');
  for (const f of order) for (const m of by[f]) lines.push(`  [${f}] ${String(m.name).replace(/^적 /, '')}: ${stageById(m.from) ? stageById(m.from).name : m.from} → ${stageById(m.to) ? stageById(m.to).name : m.to}`);
  const news = campaign.custodyNews || [], dead = news.filter(t => /전사|처형/.test(t)), surrendered = news.filter(t => /투항에 성공/.test(t)), hurt = news.filter(t => /부상을 입/.test(t)), other = news.filter(t => !dead.includes(t) && !surrendered.includes(t) && !hurt.includes(t));
  campaign.custodyNews = [];
  { const l = campaign.econLog[playerFaction()]; if (l && l.n) lines.push(`■ 군량 ${grainOf(playerFaction())} — 수입 +${l.income}${l.lump ? ' 점령 +' + l.lump : ''} 유지 −${l.upkeep}${l.decay ? ' 창고 넘침 −' + l.decay : ''}${l.capture ? ' 점령 −' + l.capture : ''}${l.battle ? ' 전투 −' + l.battle : ''} 보충 −${l.spent}(${l.refill}명) 탈영 ${l.desert}`); }
  if ((campaign.trainNews || []).length) { lines.push(...campaign.trainNews); campaign.trainNews = []; }   // 명세 83 R4: 군량 줄 바로 아래
  if ((campaign.marchNote || []).length) lines.push(`■ 이동 멈춤 — ${campaign.marchNote.join(' · ')}`);
  if ((campaign.siegeNote || []).length) lines.push(`■ 포위당함 — ${campaign.siegeNote.join(' · ')}`);
  if ((campaign.playerSiegeNote || []).length) lines.push(`■ 아군 포위 — ${campaign.playerSiegeNote.join(' · ')}`);
  { const ci = capitalInfo(stageById(playerCapital())); if (ci && ci.low) lines.push(`■ 수도 수비 부족 (${ci.n}/${ci.cap}) — 보충은 ${CAPITAL_REFILL.every}턴마다 군량을 씁니다`); }
  { const d = (campaign.hostLog || []).concat(campaign.dipLog || [], FACTIONS.concat(LORDS).filter(f => f !== playerFaction() && relationOf(f).status === 'truce' && relationOf(f).truceUntil - campaign.turn <= 3 && relationOf(f).truceUntil > campaign.turn).map(f => `${f}군 휴전 ${relationOf(f).truceUntil - campaign.turn}턴 남음 — 갱신은 외교에서`)).slice(0, 3); campaign.dipLog = []; campaign.hostLog = []; if (d.length) { lines.push('■ 외교'); d.forEach(t => lines.push('  ' + t)); } }
  lines.push(`■ 사망 장수 — ${dead.length}명`);
  if (!dead.length) lines.push('  이번 턴에 사망한 장수가 없습니다.');
  dead.forEach(t => lines.push('  ' + t));
  if (hurt.length) lines.push(`■ 부상 장수 — ${hurt.length}명`, ...hurt.map(t => '  ' + t));
  const held = campaign.prisoners || [];
  lines.push(`■ 포로 장수 — ${held.length}명`);
  other.forEach(t => lines.push('  이번 턴: ' + t));
  if (!held.length) lines.push('  포로로 잡힌 장수가 없습니다.');
  for (const p of [...held].sort((a, b) => (b.owner === playerFaction()) - (a.owner === playerFaction()))) lines.push(`  ${Sim.U[p.key] ? Sim.U[p.key].name : p.key} (${p.origin}군) → ${p.owner}군 억류 ${Math.max(0, campaign.turn - p.turn)}턴 · 투항 ${Math.round(recruitmentChance(p) * 100)}% · 탈출 5%/턴${p.owner === playerFaction() ? ' · 임면 → 등용에서 투항 권유 가능' : ''}`);
  lines.push(`■ 투항 장수 — ${surrendered.length}명`);
  if (!surrendered.length) lines.push('  이번 턴에 투항한 장수가 없습니다.');
  surrendered.forEach(t => lines.push('  ' + t));
  return { turn, lines };
}
function continueCampaignTurn() {
  const encounter = campaign.pendingEncounter; campaign.pendingEncounter = null;
  if (!encounter) for (const c of roster) if (c.units.some(Boolean) && !combatReadyCorps(c) && !friendlyCity(stageById(c.at))) sendBack(c);   // 장수를 모두 잃은 군단은 들판이나 적 도시에 남지 않는다
  if (!encounter && pendingSummary) { turnSummary = buildTurnSummary(pendingSummary.turn, pendingSummary.moves); pendingSummary = null; custodyPage = 0; } else if (!encounter) inTurnFlow = false;
  if (!encounter) { centerMap(); campaign.at = roster[campaign.corps].at; campaign.destination = roster[campaign.corps].target; campaign.notice = `${campaign.turn}턴 이동을 완료했다.${intelSummary()}`; saveCampaign(); return; }
  if (encounter.invasion) { campaign.pendingEncounter = encounter; campaign.notice = `${encounter.stage.name} 방어에 나설 군단을 선택하세요.`; saveCampaign(); return; }
  campaign.corps = encounter.index; campaign.at = encounter.stage.id; campaign.from = encounter.from; campaign.destination = roster[encounter.index].target; campaign.invasion = false; campaign.notice = `${encounter.stage.name}에 적이 주둔 중이다. 전투를 시작한다.`; startBattle(encounter.stage);
}
// 중립 세력(외교로 동맹·전쟁을 정하지 않은 세력)은 중립을 유지하다가, 아군 군단이 그 도시에 진입하면 즉시 전쟁이 된다 (명세 23).
function enterNeutralCity(corps, stage) {
  if (!breaksPeace(stage)) return; const lord = dipOf(stage), was = peaceName(lord), wasTruce = relationOf(dipOf(stage)).status === 'truce';
  addAffinity(playerFaction(), lord, wasTruce ? -WAR_COST.truce : -10, wasTruce ? '휴전 파기(군단 진입)' : '영토 침범'); setDiplomacy(lord, 'war', true);
  showDiplomacyResult(`${lord}군과 전쟁 돌입`, [`${corpsName(corps)}이(가) ${was} 도시 ${stage.name}에 진입했습니다.`, `관계: ${was} → 전쟁`, '외교 없이 영토에 들어가 전쟁이 시작되었고, 이 도시의 군단과 교전합니다.'], false);
}
const AI_BATTLE_CHANCE = 0.6;   // 전쟁 중인 AI 쌍이 턴마다 전투를 시작할 확률
let aiDiplomacyOn = true;   // 타 세력끼리의 외교·전투 사건 (시험에서 끌 수 있다)
let aiSeed = 0;   // 시험·측정 도구가 바꾸는 난수 시드 (게임 중에는 0)
const aiRoll = tag => { let h = 2166136261; for (const ch of tag + '|' + campaign.turn + '|' + aiSeed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };   // 턴·태그로 정해지는 결정적 난수 (저장·시험에서 같은 결과)
const AI_REL_TEXT = { war: '서로 공격할 수 있는 전쟁 상태가 되었습니다.', truce: '10턴 동안 서로 침공하지 않습니다.', ally: '서로 돕는 동맹이 되었습니다.', neutral: '서로 간섭하지 않는 중립 상태가 되었습니다.' };
const aiTotalPow = f => allForces().filter(x => x.active && forceFaction(x) === f).reduce((n, x) => n + forcePow(x), 0);
const aiBorder = (a, b) => STAGES.some(s => s.owner === 'enemy' && s.faction === a && s.links.some(l => { const t = stageById(l); return t.owner === 'enemy' && t.faction === b; }));   // 도시끼리 맞닿음
const aiWarPressure = (key, border) => 0.12 * (campaign.turn - 1) + (border ? 0.3 : 0) + 0.2 * aiRoll('w' + key) - 0.004 * (key.startsWith('P|') ? affinityOf(playerFaction(), key.slice(2)) : campaign.affinity[key] || 0);   // 중립→전쟁 압력(명세 44): 턴마다 +0.12, 국경이 맞닿으면 +0.3, 결정적 난수 ≤0.2. 0.6 이상이면 30%/턴, 1 이상이면 확정 → 국경 있으면 약 8턴, 없으면 약 10턴 안에 전쟁
function aiDeclareWarOnPlayer() {   // AI 세력이 플레이어에게도 같은 압력으로 선전포고한다 (플레이어와 중립이면)
  for (const f of aiFactions()) {
    const r = campaign.relations[f]; if (!r || r.status !== 'neutral' || factionDead(f) || campaign.turn < (r.lock || 0) || affinityOf(playerFaction(), f) >= 30 || goodwillList(f).some(g => g.peace)) continue;
    const border = STAGES.some(s => s.owner === 'enemy' && s.faction === f && s.links.some(l => stageById(l).owner === 'player')), p = aiWarPressure('P|' + f, border) - (hostagesOf(f).some(h => h.kind === 'hostage') ? GIFT.hostage.pressure : 0);
    if (p >= 1 || p >= 0.6 && aiRoll('dp' + f) < 0.3) { const A0 = affinityOf(playerFaction(), f); addAffinity(playerFaction(), f, -WAR_COST.neutral, '선전포고'); setDiplomacy(f, 'war', true); aiNews('A', `${f}군이 선전포고`, [`${f}군이 ${playerFaction()}군에 선전포고했습니다.`, `관계: 중립 → 전쟁 · 사유: ${border ? '국경이 맞닿음' : '시간이 지나 긴장이 고조됨'}`, `호감도 ${A0} (${affinityStage(A0).name})`, '외교 없이 전쟁이 시작되었습니다.'], false, '외교'); }
  }
}
// 명세 68 교착 외교 압력: 세계 전체의 도시 소유가 quiet 턴 넘게 안 바뀌면 AI 끼리 중립→전쟁 압력에 초과 턴마다 step 을 더하고 휴전 제안·수락 점수를 0 으로 한다. 호감도 ≥30 쌍은 그대로 평화. 끄는 값 on:false
const AI_STALL_WAR = { on: true, quiet: 8, step: 0.15 };   // 켬: 완전 정체 판 1→0, 외교 차단(D) 34→24%
function aiStallTurns() {
  if (!AI_STALL_WAR.on) return 0;
  const sig = STAGES.map(s => s.owner + s.faction).join(); if (campaign.lastSig !== sig) { campaign.lastSig = sig; campaign.lastChange = campaign.turn; }
  return Math.max(0, campaign.turn - (campaign.lastChange ?? campaign.turn) - AI_STALL_WAR.quiet);
}
function aiDiplomacyStep() {   // AI 세력 쌍의 관계를 전력비·국경·공통의 적·호감도(명세 62)로 정한다. 변하면 사유·호감도와 함께 알린다 (명세 36 AI-S-04)
  if (!aiDiplomacyOn) return;
  affinityStep(); aiGiftStep(); aiDeclareWarOnPlayer(); const stall = aiStallTurns();
  for (const key of Object.keys(campaign.aiRelations)) {
    const [a, b] = key.split('|'); if (FACTION_ALLIES[a] === b || factionDead(a) || factionDead(b)) continue;
    const r = campaign.aiRelations[key], was = r.status, A0 = affinityOf(a, b); if (campaign.turn < (r.lock || 0) || campaign.aiBattles.some(x => pairKey(x.att, x.def) === key)) continue;   // 영토 침범으로 시작된 전쟁은 한동안 바뀌지 않는다
    const cool = (campaign.aiCool || {})[key] || 0; let next = null, why = '', expired = false, trial = null;
    if (was === 'truce' && campaign.turn >= r.truceUntil) { expired = true; next = A0 >= TRUCE_RULE.calmA ? 'neutral' : 'war'; why = `휴전 기간이 끝남 · 호감도 ${A0}${A0 >= TRUCE_RULE.calmA ? ` ≥ ${TRUCE_RULE.calmA}이라 중립으로 복귀` : ` < ${TRUCE_RULE.calmA}이라 전쟁`}`; }
    else {
      const pa = aiTotalPow(a), pb = aiTotalPow(b), R = pa / Math.max(1, pb), S = Math.max(R, 1 / R), strong = R >= 1 ? a : b, weak = strong === a ? b : a, border = aiBorder(a, b);
      const common = commonEnemy(a, b), recent = Object.entries(campaign.aiLast || {}).some(([k, t]) => k.endsWith('|' + key) && campaign.turn - t <= 3), cand = [];
      const power = `전력 ${strong}군이 ${weak}군의 ${S.toFixed(2)}배`;
      if (['neutral', 'truce'].includes(was) && common && allyAllowed(a, b) && campaign.turn % 3 === 0 && cool <= campaign.turn) trial = ['ally', '둘 다 같은 세력과 전쟁 중(공통의 적)'];
      else if (was === 'neutral') cand.push(['war', A0 >= 30 ? 0 : aiWarPressure(key, border) + AI_STALL_WAR.step * stall, `${power}, ${border ? '국경이 맞닿음' : '시간이 지나 긴장이 고조됨'}`], ['truce', recent && !stall ? 0.7 : 0, '최근 교전으로 소모']);
      else if (was === 'war') cand.push(['truce', stall ? 0 : (S >= 1.5 ? 0.8 : 0) + (recent ? 0.4 : 0), `${weak}군이 열세(${power})${recent ? ', 최근 교전으로 소모' : ''}`]);
      else if (was === 'ally') cand.push(['war', common || A0 >= 40 ? 0 : 0.7, '공통의 적이 사라짐']);   // 신뢰 단계(≥40) 동맹은 유지. 동맹 파기는 전쟁
      cand.sort((x, y) => y[1] - x[1]); const top = cand[0];
      if (!trial && top && (top[1] >= 1 || top[1] >= 0.6 && aiRoll('d' + key) < 0.3)) { if (top[0] === 'truce') trial = ['truce', top[2]]; else { next = top[0]; why = top[2]; } }   // 점수 1 이상이면 확정, 0.6 이상이면 소량의 난수(결정적)로 결정
      if (trial) {   // 제안(휴전·동맹)은 호감도 확률식으로 판정한다 — 약한 쪽이 제안자, 거절되면 호감도 하락·3턴 쿨다운
        if (cool > campaign.turn) continue;
        const p = diplomacyChance(weak, strong, trial[0]);
        if (aiRoll('ai|' + trial[0] + '|' + key) * 100 < p) { next = trial[0]; why = `${trial[1]} · 성공률 ${Math.round(p)}%`; }
        else { addAffinity(a, b, trial[0] === 'ally' ? -4 : -2, '제안 거절'); (campaign.aiCool ||= {})[key] = campaign.turn + 3; continue; }
      }
    }
    if (!next) continue;
    const delta = expired ? 0 : next === 'ally' ? 10 : next === 'truce' ? 5 : next === 'war' ? -(WAR_COST[was] || 5) : 0;
    if (next === 'truce' && r.status !== 'truce') r.truceSince = campaign.turn; else if (next !== 'truce') delete r.truceSince;
    r.status = next; r.truceUntil = next === 'truce' ? campaign.turn + 10 : 0; r.since = campaign.turn;
    if (next === 'truce') for (const f of enemyForces) { const st = stageById(f.at), fac = forceFaction(f), other = fac === a ? b : fac === b ? a : null; if (f.active && f.role !== 'garrison' && other && !isField(st) && stageFaction(st) === other) sendBack(f); }   // 휴전하면 상대 도시에서 나간다
    addAffinity(a, b, delta, next === 'war' ? (was === 'ally' ? '동맹 파기' : '선전포고') : next === 'ally' ? '동맹 성립' : next === 'truce' ? '휴전 성립' : '');
    const A1 = affinityOf(a, b), aff = `호감도 ${A0}${A1 !== A0 ? ' → ' + A1 : ''} (${affinityStage(A1).name})`;
    aiNews([a, b].some(f => relationOf(f).status === 'ally') ? 'A' : 'B', `${a}군 ↔ ${b}군: ${RELATION_NAME[next]}`, [`관계: ${RELATION_NAME[was]} → ${RELATION_NAME[next]} · 사유: ${why}`, aff, AI_REL_TEXT[next]], next !== 'war', '타 세력 외교');
  }
}
const aiForcesOf = ids => ids.map(forceById).filter(f => f && f.active);
const aiPow = ids => aiForcesOf(ids).reduce((n, f) => n + forcePow(f), 0);
function aiAttrition(ids, rate) {   // 뒤에서부터 병사만 줄인다. 이름 있는 장수의 생사는 aiHeroFates 가 정한다
  for (const f of aiForcesOf(ids)) {
    const { units, growth } = f.army; let n = Math.floor((units.length - (f.role === 'garrison' ? 0 : 1)) * rate + aiRoll('loss|' + f.id + '|' + units.length));   // 명세 135: 군단이 작으면 한 명에 못 미치는 손실이 대부분이라 버리지 않고 확률로 바꾼다
    for (let i = units.length - 1; i >= 0 && n > 0; i--) if (!namedRosterUnit(units[i])) { units.splice(i, 1); growth.splice(i, 1); n--; }
    if (!units.length) f.active = false;
  }
}
function planAiBattle(att, def) {   // 공격 세력의 군단이 앞 들판에서 상대 도시를 노린다 (명세 113). 쉬는 군단·최근 교전한 도시·전력 열세(침공 비율 미만)는 제외
  let best = null; const busy = new Set(campaign.aiBattles.flatMap(b => [...b.aIds, ...b.dIds]));
  for (const s of STAGES.filter(x => x.owner === 'enemy' && x.faction === def && !roster.some(c => c.at === x.id && c.units.some(Boolean)))) {
    const last = campaign.aiLast && campaign.aiLast[s.id + '|' + pairKey(att, def)]; if (last != null && campaign.turn - last <= 3) continue;
    const a = enemyForces.filter(f => f.active && f.role !== 'garrison' && !busy.has(f.id) && !(f.rest > 0) && forceFaction(f) === att && f.army.units.length && (f.at === s.id || isField(stageById(f.at)) && reaches(att, f.at, s) && !aiEngaged(f))), d = allForces().filter(f => f.active && !busy.has(f.id) && f.at === s.id && forceFaction(f) === def);
    if (!a.length || !d.length || aiPow(a.map(f => f.id)) < homePow(s, aiPow(d.map(f => f.id)) + reliefPow(s, def)) * AI_RULE.attack) continue;
    if (!best || a.length > best.a.length) best = { s, a, d };
  }
  return best ? makeAiBattle(att, def, best.s.id, best.a, best.d) : null;
}function aiEngaged(force) {   // 전투 중이거나, 적대 세력 군단이 지키는 도시에 들어와 있으면 그 도시를 점령하기 전에는 나아가지 않는다
  if (campaign.aiBattles.some(b => b.aIds.includes(force.id) || b.dIds.includes(force.id))) return true;
  const s = stageById(force.at), fa = forceFaction(force); if (!s || s.owner !== 'enemy' || !s.faction || s.faction === fa || FACTION_ALLIES[fa] === s.faction || aiRel(fa, s.faction).status !== 'war') return false;
  if (roster.some(c => c.at === s.id && c.units.some(Boolean))) return false;   // 아군 군단이 있는 도시는 아군과의 전투가 우선
  return allForces().some(f => f.active && f.at === s.id && forceFaction(f) === s.faction);
}
const leaderName = f => Sim.U[f.army.leader] ? Sim.U[f.army.leader].name : f.army.name;
let aiWinnerOverride = null;   // 시험에서 승패를 정한다
const aiSideText = (b, ids, side) => {   // 시작 때 인원 → 지금 인원 (3개 군단부터는 합계로 줄여 보여 준다). 지원 군단은 소속을 붙인다
  const list = aiForcesOf(ids); if (!list.length) return '없음';
  if (list.length <= 3) return list.map(f => `${leaderName(f)} 군단${side && forceFaction(f) !== side ? '(' + forceFaction(f) + '군 지원)' : ''} ${b.u0[f.id]}→${f.army.units.length}명`).join(' · ');
  return `${leaderName(list[0])} 군단 외 ${list.length - 1}개 · 합계 ${list.reduce((n, f) => n + b.u0[f.id], 0)}→${list.reduce((n, f) => n + f.army.units.length, 0)}명`;
};
let aiSupportUsed = new Set();   // 이번 턴에 이미 지원을 나간 군단 (한 턴에 한 전투만 지원)
function aiSupporters(side, other, stageId, taken) {   // side 의 동맹이 연결된 도시에서 보내는 지원 군단 (최대 2개, 전력 순)
  const s = stageById(stageId), out = [];
  for (const f of enemyForces) {
    if (!f.active || f.role === 'garrison' || taken.has(f.id) || aiSupportUsed.has(f.id) || !f.army.units.length) continue;
    const fac = forceFaction(f); if (fac === side || fac === other || !alliedFactions(side, fac) || alliedFactions(other, fac)) continue;
    const here = stageById(f.at); if (!(f.at === stageId || reaches(fac, f.at, s) && (isField(here) || here.faction === fac)) || aiEngaged(f)) continue;
    out.push(f);
  }
  return out.sort((a, b) => forcePow(b) - forcePow(a)).slice(0, 2);
}
function makeAiBattle(att, def, stageId, aForces, dForces) {
  aForces = aForces.filter(f => f.role !== 'garrison'); dForces = [...new Map(dForces.concat(guardsAt(stageById(stageId)).filter(f => forceFaction(f) === def)).map(f => [f.id, f])).values()];
  const taken = new Set([...aForces, ...dForces].map(f => f.id)), aSup = aiSupporters(att, def, stageId, taken); aSup.forEach(f => taken.add(f.id)); const dSup = [...aiSupporters(def, att, stageId, taken), ...reliefForces(stageById(stageId), def).filter(f => !taken.has(f.id))];
  [...aSup, ...dSup].forEach(f => aiSupportUsed.add(f.id)); aForces = [...aForces, ...aSup]; dForces = [...dForces, ...dSup];
  const sup = [...aSup, ...dSup].map(f => `${forceFaction(f)}군 ${leaderName(f)} 군단(${stageById(f.at).name})`);
  const aIds = aForces.map(f => f.id), dIds = dForces.map(f => f.id), ra = forceRations(aForces), rd = forceRations(dForces), aPow = Math.round(fedPow(aForces, ra)), dPow = homePow(stageById(stageId), fedPow(dForces, rd)), win = aiWinnerOverride || (aPow * (0.85 + 0.3 * aiRoll('wa' + att)) > dPow * (0.85 + 0.3 * aiRoll('wd' + def)) ? att : def);
  const u0 = {}; for (const f of [...aForces, ...dForces]) u0[f.id] = f.army.units.length;
  const q = Math.min(aPow, dPow) / Math.max(1, Math.max(aPow, dPow)), lossL = Math.min(0.45, 0.25 + 0.2 * (1 - q)), lossW = 0.1 + 0.05 * q;   // 손실률: 패자 25~45%(전력 차가 클수록 큼), 승자 10~15% (설계값)
  return { id: campaign.turn * 10 + campaign.aiBattles.length, att, def, stage: stageId, round: 0, aIds, dIds, sup, u0, lossL, lossW, startA: aPow, startD: dPow, winner: win, faction0: stageById(stageId).faction };
}
function settleAiBattle(b) { while (!b.done && b.round < 2) stepAiBattle(b); campaign.aiBattles = campaign.aiBattles.filter(x => !x.done); }
function announceAiBattle(b) {
  for (const ids of [b.aIds, b.dIds]) { const fs = aiForcesOf(ids); feedForces(fs, forceRations(fs)); }   // 명세 121: 벌어진 전투만 군량을 쓴다
  campaign.aiBattles.push(b);
  settleAiBattle(b);   // 시작·진행·결과·도시 상태 변경을 같은 턴에 처리하고, 알림은 결과 한 건으로 묶는다
}// 아군에게 적용되는 외교 규칙을 모든 세력에 똑같이 적용한다: 중립·휴전 세력의 도시에 군단이 들어가면 즉시 전쟁이 되고, 동맹 도시는 그냥 지나간다. 전쟁이 되면 그 도시에서 바로 전투가 시작된다.
const aiFactions = () => FACTIONS.filter(f => f !== playerFaction());
const factionStages = f => STAGES.filter(s => s.owner === 'enemy' && s.faction === f);
function campaignCapital(f) { return isLord(f) ? lordStages(f)[0]?.id : (campaign.capitals && campaign.capitals[f]) || CAPITALS[f]; }
const isCapital = s => s.owner === 'player' ? !!s.capital : campaignCapital(s.faction) === s.id;   // ★ 표시·수도 판정 (아군이 점령한 옛 수도는 원래 표시 유지)
const factionDead = f => isLord(f) ? !lordStages(f).length : !!(campaign.dead && campaign.dead[f]);
const NEWS_MODES = ['all', 'important', 'off'], NEWS_NAME = { all: '모두', important: '중요만', off: '끄기' };
function aiNews(level, title, lines, ok, kind) {   // A: 즉시 팝업 / B: 턴 끝 '이번 턴 소식' 한 장 / C: 기록만. 설정(소식: 모두·중요만·끄기)에 따라 달라진다
  const mode = campaign.newsMode || 'important'; campaign.newsLog ||= []; campaign.newsLog.push({ turn: campaign.turn, title }); if (campaign.newsLog.length > 30) campaign.newsLog.shift();
  if (mode !== 'off' && level !== 'C') (campaign.digest ||= []).push({ title, line: lines[0] || '' });   // 명세 95: A·B 모두 N턴 요약에 한 줄 (C 는 기록만) ('이번 턴 소식' 팝업은 없앴다)
  if (level === 'A' || (mode === 'all' && level === 'B')) showDiplomacyResult(title, lines, ok, kind);
}
const nearPlayer = s => !!s && (s.owner === 'player' || hostsPlayer(s) || roster.some(c => c.units.some(Boolean) && touches(c.at, s)));   // 내 도시·내 군단이 있거나 연결된 곳
const aiNewsLevel = (stage, factions) => nearPlayer(stage) || isCapital(stage) || factions.some(f => relationOf(f).status === 'ally') ? 'A' : 'B';
function relocateCapitals() {   // 수도를 잃은 세력은 천도하고, 도시가 하나도 없으면 멸망한다 (여러 번 불러도 같은 결과)
  campaign.dead ||= {}; campaign.capitals ||= { ...CAPITALS };
  for (const f of aiFactions()) {
    if (campaign.dead[f]) continue;
    const cap = stageById(campaignCapital(f)), mine = factionStages(f); if (cap && cap.owner === 'enemy' && cap.faction === f) continue;
    if (!mine.length) {
      campaign.dead[f] = campaign.turn; enemyForces.forEach(x => { if (x.active && forceFaction(x) === f) x.active = false; });
      aiNews('A', `${f}군 멸망`, [`${f}군이 마지막 도시를 잃고 멸망했습니다.`, '관계 표에 멸망으로 표시되며 더는 외교할 수 없습니다.'], false, '세력 소식'); continue;
    }
    const score = s => enemyForces.filter(x => x.active && x.at === s.id && forceFaction(x) === f).reduce((n, x) => n + forcePow(x), 0) * 100 + s.links.length;
    const next = mine.slice().sort((a, b) => score(b) - score(a))[0], old = cap ? cap.name : '수도';
    campaign.capitals[f] = next.id; aiNews('A', `${f}군 천도: ${next.name}`, [`${f}군이 ${old}을(를) 잃고 ${next.name}(으)로 천도했습니다.`, `외교는 새 수도 ${next.name}에서 진행합니다.`], true, '세력 소식');
  }
  ensureCapitalGuards();
}
function aiCaptureCity(st, att, def, defenders) {   // 아군이 점령할 때와 같은 규칙: 도시 소속이 바뀌고, 수비 군단은 제 편 도시로 물러나며 수도에서 밀리면 궤멸한다
  for (const f of enemyForces) if (!f.fac) f.fac = forceFaction(f);   // 소속이 바뀌기 전에 모든 군단의 소속을 고정
  const capital = campaignCapital(def); captureAffinity(att, def, st, capital === st.id);
  for (const f of defenders) { if (f.role === 'garrison') { f.active = false; f.army.units = []; f.army.growth = []; continue; } driveOut(f); }
  st.faction = att; st.owner = att === playerFaction() ? 'player' : 'enemy'; resetCityGuards(st, captureRatio(st)); relocateCapitals();
}
function aiEnterCity(force) {
  if (!aiDiplomacyOn) return;
  const s = stageById(force.at), fa = forceFaction(force);
  if (s && isField(s)) { if (aiEntries) (aiEntries[s.id] ||= []).push(force); else resolveAiEntry(s, fa, [force]); return; }
  if (!s || s.owner !== 'enemy' || !s.faction || s.faction === fa) return;
  const key = pairKey(fa, s.faction), r = s.faction === INDEP ? INDEP_REL : campaign.aiRelations[key]; if (!r || FACTION_ALLIES[fa] === s.faction) return;
  const was = r.status; if (was === 'ally') return;
  if (was !== 'war') {
    addAffinity(fa, s.faction, was === 'truce' ? -WAR_COST.truce : -10, was === 'truce' ? '휴전 파기(군단 진입)' : '영토 침범'); r.status = 'war'; r.truceUntil = 0; r.lock = campaign.turn + 8; const lead = Sim.U[force.army.leader] ? Sim.U[force.army.leader].name : force.army.name;
    aiNews(aiNewsLevel(s, [fa, s.faction]), `${fa}군 ↔ ${s.faction}군: 전쟁`, [`${fa}군 ${lead} 군단이 ${RELATION_NAME[was]} 중인 ${s.faction}군의 ${s.name}에 진입했습니다.`, `관계: ${RELATION_NAME[was]} → 전쟁`, '외교 없이 영토에 들어가 전쟁이 시작되었습니다.'], false, '타 세력 외교');
  }
  if (aiEntries) { (aiEntries[s.id] ||= []).push(force); return; }   // 한 턴의 이동이 끝난 뒤 도시별로 한 번에 처리한다 (같은 도시에 여럿이 들어오면 하나의 전투)
  resolveAiEntry(s, fa, [force]);
}
let aiEntries = null;   // 이번 턴 이동으로 적대 도시에 들어간 군단 {도시 id: [군단]}
function resolveAiEntry(s, fa, group) {   // 도시 하나에 들어온 한 세력의 군단들 — 같은 턴에 전투 시작·진행·결과·도시 상태 변경까지 처리
  if (isField(s)) {   // 명세 111: 들판에서 마주친 전쟁 상대와 야전. 아군 군단이 있으면 아군과의 전투가 먼저다
    const foes = hostileAt(s.id, fa), me = group.filter(f => f.active && f.at === s.id); if (!me.length || !foes.length || foes.some(x => !x.army)) return;
    const def = forceFaction(foes.reduce((a, b) => forcePow(b) > forcePow(a) ? b : a)); announceAiBattle(makeAiBattle(fa, def, s.id, me, foes.filter(f => forceFaction(f) === def))); return;
  }
  if (s.faction === fa || roster.some(c => c.at === s.id && c.units.some(Boolean))) return;
  const def = s.faction, key = pairKey(fa, def), all = allForces().filter(f => f.active && f.at === s.id && forceFaction(f) === def);
  if (!all.length) {   // 지키는 군단이 없으면 아군과 똑같이 바로 점령한다 (수도도 마찬가지)
    const wasCap = isCapital(s); aiCaptureCity(s, fa, def, []);
    aiNews(wasCap ? 'A' : nearPlayer(s) ? 'B' : 'C', `${s.name} 무방비 점령`, [`${fa}군이 ${def}군의 ${s.name}을(를) 전투 없이 점령했습니다.`, `${s.name}: ${def}군 소유 → ${fa}군 소유로 바뀜 (${wasCap ? '수도 함락' : '점령'})`], true, '타 세력 전투 · 결과'); return;
  }
  if (aiRel(fa, def).status !== 'war') { group.filter(f => f.active && f.at === s.id).forEach(sendBack); return; }   // 먼저 온 군단이 싸움을 끝내 전쟁이 아니면 늦게 온 군단은 돌아간다
  const last = campaign.aiLast && campaign.aiLast[s.id + '|' + key]; if (last != null && campaign.turn - last <= 3) return;   // 같은 도시·같은 쌍은 3턴 안에 다시 싸우지 않는다 (공성 상태로 대기)
  announceAiBattle(makeAiBattle(fa, def, s.id, group.filter(f => f.active && f.at === s.id), all));
}
function aiResolveEntries(entries) {   // 팝업은 마지막으로 도착한 군단의 이동 안내에 붙여, 그 이동이 보이는 시점에 함께 뜬다
  for (const sid of Object.keys(entries)) {
    const s = stageById(sid), byFaction = {}; for (const f of entries[sid]) (byFaction[forceFaction(f)] ||= []).push(f);
    for (const a of Object.keys(byFaction)) for (const b2 of Object.keys(byFaction)) if (a !== b2 && byFaction[a] && byFaction[b2] && alliedFactions(a, b2)) { byFaction[a].push(...byFaction[b2]); delete byFaction[b2]; }   // 동맹 세력이 같은 도시를 함께 공격하면 한 전투 (앞선 세력이 공격 주체)
    for (const fa of Object.keys(byFaction)) {
      const group = byFaction[fa], last = group[group.length - 1]; popupSink = [];
      try { resolveAiEntry(s, fa, group); } finally {
        const got = popupSink; popupSink = null; if (!got.length) continue;
        const entry = campaign.movement.slice().reverse().find(m => m.forceId === last.id);
        if (entry) entry.popups = (entry.popups || []).concat(got); else got.forEach(p => showDiplomacyResult(p.title, p.lines, p.ok, p.kind));
      }
    }
  }
}
function stepAiBattle(b) {   // 한 라운드: 1 → 진행 팝업, 2 → 결과 팝업·도시 상태 변경
  const st = stageById(b.stage), loser = b.winner === b.att ? b.def : b.att, loserIds = loser === b.att ? b.aIds : b.dIds, winnerIds = loser === b.att ? b.dIds : b.aIds;
  b.round++;
  if (b.round === 1) {   // 진행: 피해의 절반을 입는다
    aiAttrition(loserIds, b.lossL / 2); aiAttrition(winnerIds, b.lossW / 2);
  } else {   // 결과
    aiAttrition(loserIds, b.lossL / 2); aiAttrition(winnerIds, b.lossW / 2); b.done = true; aiHeroFates(b); for (const h of aiHeroesOf(aiForcesOf([...b.aIds, ...b.dIds]))) Sim.trainGain(h.key, h.g, AI_TRAIN.battle, 'enemy');
    const capture = b.winner === b.att, aText = aiSideText(b, b.aIds, b.att), dText = aiSideText(b, b.dIds, b.def);
    let city, attLine, defLine;
    if (isField(st)) {   // 들판: 이긴 쪽이 남고 진 쪽은 물러난다
      const back = aiForcesOf(loserIds).filter(f => f.at === st.id).map(sendBack).filter(Boolean)[0], line = f => f === b.winner ? '들판을 차지' : back ? back.name + '(으)로 후퇴' : '흩어짐';
      city = `${st.name}: ${b.winner}군이 길을 차지함`; attLine = `${b.att}군: ${line(b.att)} · ${aText}`; defLine = `${b.def}군: ${line(b.def)} · ${dText}`;
    } else if (capture) {   // 공격 성공: 수도를 포함해 도시 소속이 바뀌고, 공격 군단이 입성한다
      const wasCap = isCapital(st), defs = aiForcesOf(b.dIds); aiCaptureCity(st, b.att, b.def, defs); for (const f of aiForcesOf(b.aIds).filter(x => forceFaction(x) === b.att)) { f.siege = null; if (f.at !== st.id) { moveArmy(f, st.id); aiMoved.add(f.id); } }
      city = `${st.name}: ${b.def}군 소유 → ${b.att}군 소유로 바뀜 (${wasCap ? '수도 함락' : '점령'})`; attLine = `${b.att}군: ${st.name} 입성 · ${aText}`;
      const mobileDefs = defs.filter(f => f.role !== 'garrison'), back = mobileDefs.find(f => f.active);
      defLine = `${b.def}군: 도시수비군 해체${back ? ' · 기동군단 ' + stageById(back.at).name + '(으)로 후퇴' : mobileDefs.length ? ' · 기동군단 궤멸' : ''} · ${dText}`;
    } else {   // 방어 성공: 쳐들어갔거나 앞 들판에 진을 쳤던 공격 군단은 떠나온 도시로 물러난다
      const names = aiForcesOf(b.aIds).filter(f => f.at === st.id || isField(stageById(f.at))).map(sendBack).filter(Boolean).map(s => s.name)[0] || '';
      city = `${st.name}: ${b.def}군 소유 유지 (점령 실패)`; attLine = `${b.att}군: ${names}(으)로 후퇴 · ${aText}`; defLine = `${b.def}군: ${st.name} 방어 성공 · ${dText}`;
    }
    const level = aiNewsLevel(st, [b.att, b.def]), sup = b.sup && b.sup.length ? [`지원 요청: ${b.sup.join(' · ')}이(가) 연결된 도시에서 합류했습니다.`] : [];
    const help = [b.att, b.def].some(f => relationOf(f).status === 'ally') && !roster.some(c => c.at === st.id && c.units.some(Boolean)) ? ['개입 가능: 다음 턴 이 도시나 연결된 도시로 군단을 이동하면 합류할 수 있습니다.'] : [];   // 명세 36 AI-S-08 1단계
    campaign.aiLast ||= {}; campaign.aiLast[st.id + '|' + pairKey(b.att, b.def)] = campaign.turn;
    if (b.winner !== b.att) for (const f of aiForcesOf(b.aIds)) f.rest = 3;   // 공격에 실패한 군단은 3턴 재정비 (재공격 루프 차단)
    aiNews(level, `${st.name} 전투: ${b.winner}군 승리`, [`${b.att}군(공격) ⚔${b.startA} → ${b.def}군(수비) ⚔${b.startD}: ${b.winner === b.att ? b.att + '군이 ' + b.def + '군을 공격해 이겼습니다.' : b.def + '군이 공격을 막아냈습니다.'}`, ...sup, `공격 ${b.att}군: ${aText}`, `수비 ${b.def}군: ${dText}`, city, attLine, defLine, ...help], true, '타 세력 전투');
  }
}
function aiBattleStep() {   // 타 세력 전투: 시작 → 진행(다음 턴) → 결과(그다음 턴) 팝업
  if (!aiDiplomacyOn) return;
  for (const b of campaign.aiBattles) stepAiBattle(b);
  campaign.aiBattles = campaign.aiBattles.filter(b => !b.done);
  for (const key of Object.keys(campaign.aiRelations)) {
    const [x, y] = key.split('|'); if (campaign.aiRelations[key].status !== 'war') continue;
    if (factionDead(x) || factionDead(y) || campaign.aiBattles.some(b => pairKey(b.att, b.def) === key)) continue;
    const [att, def] = aiRoll('o' + key) < 0.5 ? [x, y] : [y, x], b = planAiBattle(att, def); if (!b) continue;
    const R = b.startA / Math.max(1, b.startD); if (aiRoll('b' + key) >= (R >= 1.2 ? AI_BATTLE_CHANCE : 0.3)) continue;   // 전력비 1.2 이상이면 60%, 그 미만(어려움에서만 가능)은 30%
    announceAiBattle(b);
  }
  for (const att of aiFactions()) {   // 독립 도시 공격 (독립 쪽은 기동 군단이 없어 먼저 치지 않는다)
    const key = pairKey(att, INDEP); if (factionDead(att) || campaign.aiBattles.some(b => pairKey(b.att, b.def) === key)) continue;
    const b = planAiBattle(att, INDEP); if (!b) continue;
    const R = b.startA / Math.max(1, b.startD); if (aiRoll('b' + key) >= (R >= 1.2 ? AI_BATTLE_CHANCE : 0.3)) continue;
    announceAiBattle(b);
  }
}
function turnOptionButtons(x, y, gap = 8) {   // 턴 진행 중 팝업에서도 바꿀 수 있는 소식 표시 토글. x 는 버튼 2개 폭 기준이라 가운데로 보정
  const bw = mb(112, 280); button('campaign:opt:move', x, y, bw, tb(28), '적 이동: ' + MOVE_NAME[campaign.moveMode || 'skip'], false, 12); button('campaign:opt:news', x + bw + gap, y, bw, tb(28), '소식: ' + NEWS_NAME[campaign.newsMode || 'important'], false, 12);   // 명세 88 F2: 적 이동 안내 기본은 건너뛰기 — 여기서 상세로 되돌린다
}
const isTurnOpt = id => !!id && id.startsWith('campaign:opt:');
const MOVE_MODES = ['detail', 'skip'], MOVE_NAME = { detail: '상세', skip: '건너뛰기' };   // 턴 진행 중 적 군단 이동 안내: 상세(군단마다 한 장씩) / 건너뛰기(아군과 상호작용하는 것만)
const moveConcerns = m => { const s = stageById(m.to), mine = x => x.owner === 'player' || hostsPlayer(x); return m.team === 'player' || !!(m.popups && m.popups.length) || !!movementEncounter(m) || !!s && (mine(s) || isField(s) && warring(playerFaction(), m.faction) && s.links.some(id => mine(stageById(id)))); };   // 내 도시·군단과 맞닿는 이동 (전쟁 중인 적이 내 도시 앞 들판에 서는 것 포함)
function skipEnemyMoves() {   // 건너뛰기: 적 군단 이동 안내는 생략하되, 아군(도시·군단·동맹 주둔)과 맞닿는 이동·팝업이 딸린 이동은 남겨 반드시 팝업으로 알린다
  if ((campaign.moveMode || 'skip') !== 'skip') return;
  campaign.movement = campaign.movement.filter(moveConcerns);
  campaign.movementPage = 0;
}
function restFatigue() {   // 명세 97 §2: 진행하기 1턴마다 모든 군단의 저장 피로 −FT.rest (원작: 전략 턴 휴식)
  const rest = g => { if (g && g.ft) g.ft = Math.max(0, g.ft - Sim.FT.rest) || undefined; };
  for (const c of roster) (c.growth || []).forEach(rest); for (const f of [...enemyForces, ...cityGuards]) ((f.army && f.army.growth) || []).forEach(rest);
}
function endCampaignTurn() {
  if (pendingPrisoners().length) return;
  autoDisbandEmpty();   // 전투 손실 등으로 완전히 비어 버린 군단은 진행 시작 때 해제한다
  enemyForces.forEach(fixForceLeader); roster.forEach(fixCorpsLeader);
  processTraining();   // 명세 83 D3: 예약한 훈련은 진행하기 맨 앞(turn++ 전)에 경험치로 바뀐다
  inTurnFlow = true;
  campaign.turn++; for (const k in campaign.wounds) if (campaign.wounds[k] < campaign.turn) delete campaign.wounds[k]; restFatigue(); hostageStep(); processCustodyTurn(); heroDebuts(); aiRecruitStep(); campaign.movement = []; campaign.movementPage = 0; campaign.pendingEncounter = null; aiSupportUsed = new Set(); aiMoved = new Set();
  for (const [faction, relation] of Object.entries(campaign.relations)) if (relation.status === 'truce' && campaign.turn >= relation.truceUntil) { const A = affinityOf(playerFaction(), faction), calm = A >= TRUCE_RULE.calmA; relation.status = calm ? 'neutral' : 'war'; relation.truceUntil = 0; delete relation.truceSince; relation.since = campaign.turn; campaign.notice = `${faction}군과의 휴전이 끝나 ${calm ? '중립' : '전쟁'} 상태로 돌아갔다.`; showDiplomacyResult(`${faction}군과 ${calm ? '중립 복귀' : '전쟁 재개'}`, ['휴전 기간이 끝났습니다.', `호감도 ${A} (${affinityStage(A).name}) ${calm ? `≥ ${TRUCE_RULE.calmA}이라 중립으로 복귀` : `< ${TRUCE_RULE.calmA}이라 전쟁`}`, `관계: 휴전 → ${calm ? '중립' : '전쟁'}`], calm); }
  campaign.marchNote = [];
  roster.forEach(corps => attachPopups(() => {
    const from = corps.at;
    if (corps.target && !combatReadyCorps(corps)) { if (corps.units.some(Boolean)) campaign.marchNote.push(`${stageById(from).name}의 군단: ${namedRosterUnit(corps.units[0]) ? '장수가 모두 부상이라' : '군단장이 없어'} 떠나지 못함`); corps.target = null; }
    if (corps.target) {   // 명세 113: 한 턴에 한 구간. 남은 명령은 다음 턴에 잇고, 들판에서 적을 만나면 싸울지 물러날지 고른다. 포위망은 이동 명령으로 넘지 않는다
      const P = playerFaction(), goal = stageById(corps.target), open = marchPath(corps), path = open.length || friendlyCity(goal) || isField(goal) ? open : route(from, corps.target), to = path.length > 1 ? haltAt(P, from, path[1]) : from, stop = stageById(to);
      if (open.length > 1) corps.route = { path: open, foes: [...new Set((corps.route?.foes || []).concat(risky(open)))] };
      if (to === from) { campaign.marchNote.push(`${corpsName(corps)}(${stageById(from).name}): ${sealed(stageById(from), playerFaction()) ? '포위당해 나가지 못함' : `${stageById(corps.target).name}(으)로 가는 길이 막힘`}`); corps.target = null; }
      else if (breaksPeace(stop) && !(corps.warOk || [stageSide(goal)]).includes(dipOf(stop))) { campaign.marchNote.push(`${corpsName(corps)}(${stageById(from).name}): ${peaceName(dipOf(stop))} ${dipOf(stop)}군의 ${stop.name} 앞에서 멈춤`); corps.target = null; }   // 고를 때 알리지 않은 전쟁은 시작하지 않는다
      else { moveArmy(corps, to); if (to === corps.target) corps.target = null; }
    }
    if (from === corps.at) return;
    if (corps.at !== corps.siege) corps.siege = null;   // 옮기면 포위는 그만둔다. 포위한 도시로 쳐들어갈 때는 싸움이 끝날 때까지 포위망이 남는다
    enterNeutralCity(corps, stageById(corps.at)); logMove(corps, from);
  }));
  playerSiege();
  flushMovePopups();   // 아군 군단의 이동 때문에 생긴 팝업(첫 이동)은 AI 쪽 사건보다 먼저 띄운다
  for (const f of enemyForces) if (f.rest > 0) f.rest--;
  relocateCapitals(); aiDiplomacyStep(); aiBattleStep(); advanceEnemyForces(); economyStep(); replenishPlayer(); reinforceEnemies(); reinforceCityGuards(); aiWorkStep(); aiTrainStep(); econWarning(); relocateCapitals(); if (completeCampaignIfWon()) { inTurnFlow = false; diplomacyResult = null; diplomacyQueue = []; return; }   // 마지막 도시가 포위로 항복한 경우
  pendingSummary = { turn: campaign.turn - 1, moves: campaign.movement.map(m => ({ name: m.name, team: m.team, faction: m.faction, from: m.from, to: m.to })) }; skipEnemyMoves(); saveCampaign();
  if (!campaign.movement.length) continueCampaignTurn(); else flushMovePopups();
}
// 장수 대사 (명세 148): [승낙(투항·등용), 거절(포로 수용도 이것), 처형, 추방]
const HERO_LINES = {
  guan: ['의로써 대하니 의로써 갚겠소. 이 청룡도를 빌려드리리다.', '내 목은 가져가도 내 절개는 가져가지 못하오.', '옥은 부서져도 흰빛을 잃지 않는 법. 베시오.', '떠나라 하니 떠나겠소. 허나 그간의 정은 잊지 않겠소.'],
  dian: ['밥과 술만 넉넉하면 문은 내가 지키겠소!', '내 쌍극이 지킬 분은 따로 있소.', '서서 죽게 해 주시오. 누워 죽는 건 내 성미에 안 맞소.', '문지기도 필요 없다는 거요? 허, 알겠소.'],
  zhao: ['백성을 아끼는 분이라면 이 창을 맡기겠습니다.', '마음에 둔 주군이 있어 따를 수 없습니다.', '한 점 부끄러움이 없으니 두려울 것도 없소.', '부름이 있으면 천 리라도 달려오겠습니다. 강녕하십시오.'],
  huang: ['늙은 활이라도 아직 쓸 만하다는 걸 보여 드리지!', '늙었다고 마음까지 쉽게 굽는 줄 아시오?', '이 나이에 전장에서 죽으니 호사로군.', '늙었다 내치시는가! 아직 활시위는 팽팽하거늘.'],
  diao: ['이 몸이 쓰일 곳이 있다면 기꺼이 춤추겠어요.', '제 마음은 그리 쉽게 얻으실 수 없답니다.', '꽃은 지는 때를 탓하지 않아요.', '달이 구름 뒤로 숨듯, 조용히 물러가겠습니다.'],
  kong: ['천하를 편안케 할 뜻이 있으시다면 계책을 올리지요.', '제 부채가 향할 곳은 이미 정해져 있습니다.', '별이 지는군요. 이 또한 하늘의 뜻입니다.', '때가 아닌 듯하니 밭이나 갈러 돌아가겠습니다.'],
  lubu: ['좋다! 천하에 너와 이 여포가 있으면 무엇이 두렵겠느냐!', '나를 묶어 두었다고 이긴 줄 아느냐!', '이 여포가… 겨우 이런 곳에서!', '나를 버려? 후회하게 될 것이다!'],
  hua: ['흥, 내 칼이 아깝긴 한 모양이군. 좋다!', '관문을 지키던 이 화웅이 쉽게 꺾일 줄 아느냐!', '술이 식기도 전이로군… 쳐라!', '나 없이 선봉을 누가 서는지 두고 보겠다.'],
  jang: ['무인으로 인정해 주시니 이 창으로 답하겠습니다.', '패했을 뿐, 마음까지 진 것은 아니오.', '불이 약해 도적을 못 태운 것이 한이오. 베시오.', '어디에 있든 무인의 길은 하나입니다. 가겠습니다.'],
  xun: ['한실을 바로 세우실 뜻이라면 돕겠습니다.', '뜻이 다른 분께 계책을 드릴 수는 없습니다.', '향이 꺼지듯 가는군요. 뜻만은 남길 바랍니다.', '빈 찬합을 받은 기분입니다. 부디 바른길을 가십시오.'],
  yan: ['하북 제일의 칼을 얻었으니 기뻐하시오!', '하북의 상장이 머리를 숙일 것 같으냐!', '방심했다… 단 한 번의 방심이었다!', '선봉을 내치다니, 하북이 웃겠소.'],
  wen: ['형제의 이름을 걸고 싸워 드리지!', '안량과 나는 섬길 주인을 바꾸지 않는다!', '형님, 곧 따라가겠소!', '좋소. 내 창을 알아볼 자는 많소.'],
  gao: ['말은 줄이겠소. 함진영으로 답하지요.', '…….', '…베시오. 할 말은 없소.', '명이라면 따르겠습니다. 부디 간언에 귀를 기울이십시오.'],
  xia: ['이 한쪽 눈으로 똑똑히 지켜보겠다. 실망시키지 마라!', '눈은 내줘도 의리는 못 내준다!', '아비의 피와 어미의 정기로 받은 몸, 부끄럽지 않게 가겠다!', '맹덕이 알면 웃겠군. 좋다, 간다.'],
  guo: ['재미있는 분이군요. 술값은 내주시는 거죠?', '당신은 질 겁니다. 이유를 열 가지쯤 댈까요?', '아쉽네요. 술이 아직 남았는데.', '몸도 안 좋던 참입니다. 푹 쉬러 가지요.'],
  gong: ['백마를 내주시오. 북방의 바람을 보여 드리리다.', '백마장군은 남의 마구간에 들지 않소!', '역경의 누각이 높아도 소용없었구나….', '백마와 함께라면 어디든 내 땅이오.'],
  yuan: ['사세삼공의 이름이 함께하면 천하가 따를 것이오.', '감히 이 원본초에게 무릎을 꿇으라는 것이냐!', '하늘이 원씨를 버리시는가….', '명문을 내치다니, 천하가 비웃을 것이오.'],
  cao: ['하하! 적의 그릇을 보고 배우는 것도 즐겁군.', '나를 부리겠다고? 꿈이 크구나!', '내가 천하를 저버릴지언정… 허, 여기까지인가.', '좋다. 다음에는 내가 그대를 거두러 오지.'],
  dong: ['좋지! 고기와 술, 보물은 넉넉히 준비해라!', '이놈들! 내가 누군 줄 알고!', '내 배에 불을 붙여도 사흘은 탈 것이다!', '흥, 미오로 돌아가 실컷 먹기나 하겠다.'],
  zhanghe: ['전장은 늘 변하는 것. 이번 변화는 마음에 듭니다.', '아직 형세가 끝나지 않았습니다.', '마지막 진형이 이리 무너지는군요.', '지형이 바뀌면 진을 옮기는 법이지요.'],
  xuhuang: ['밝은 주인을 만나는 것이 평생의 소원이었습니다.', '공은 공, 사는 사. 따를 수 없소.', '군율대로 하시오. 원망은 없소.', '군령이라면 받들겠습니다.'],
  xuchu: ['배고프다. 밥 주면 싸운다!', '싫다! 우리 주공 지켜야 한다!', '묶지 마라. 도망 안 간다.', '나 가라고? …소는 데려가도 되나?'],
  sima: ['과분한 말씀. 미력하나마 보태겠습니다.', '병이 깊어 벼슬을 감당하지 못합니다.', '조금만 더… 기다렸으면 되었을 것을.', '물러나 낚시나 하지요. 급할 것 없습니다.'],
  lijue: ['헤헤, 이기는 쪽이 내 편이지!', '장안을 주면 생각해 보지!', '잠깐, 잠깐! 말로 하자니까!', '쳇, 챙길 건 챙겨서 나간다!'],
  chengong: ['이번에는 사람을 바로 보았기를 바라오.', '내 계책을 듣지 않은 주인이라도 배반은 않소.', '어서 군법을 밝히시오. 돌아보지 않겠소.', '또 내 말이 쓰이지 않는구려. 가겠소.'],
  lulingqi: ['아버지 못지않은 무예를 보여 줄게!', '아버지를 두고 내가 갈 것 같아?', '여포의 딸답게… 울지 않을 거야!', '흥! 말 한 필이면 어디든 갈 수 있어!'],
  liubei: ['백성을 편히 할 수 있다면 기꺼이 함께하겠소.', '형제들과의 맹세를 저버릴 수 없소.', '운장, 익덕… 약속을 못 지켜 미안하네.', '짚신을 삼던 몸이니 어디서든 살아가겠소.'],
  zhangfei: ['좋아! 술부터 가져와라, 말은 그다음이다!', '장익덕이 항복하는 꼴은 못 볼 거다!', '목을 칠 테면 쳐라! 눈 하나 깜짝할 줄 아느냐!', '뭐라고! …에잇, 술이나 한 동이 들고 가겠다!'],
  caopi: ['그대의 그릇이 나를 담을 만한지 보겠소.', '나를 길들이려는 건 헛수고요.', '문장만은 썩지 않고 남겠지.', '괜찮소. 돌려받을 날이 있을 테니.'],
  liushan: ['여기도 즐겁습니다. 음식이 맛있네요.', '음… 아버지께 여쭤봐야 해요.', '무, 무서워요… 아프지 않게 해 주세요.', '나가라고요? 저녁은 먹고 가도 되나요?'],
  yuantan: ['동생보다 나를 높이 본다면 손을 잡지!', '원씨의 맏이가 남의 밑에 설 수 없다!', '아우 놈만 좋은 일을 시키는구나!', '맏이를 내치다니 눈이 없구나!'],
  machao: ['서량의 말발굽 소리를 들려주겠다!', '금마초의 창은 꺾이지 않는다!', '아버지, 원수를 갚지 못하고 갑니다!', '초원은 넓다. 내 갈 길을 가겠다.'],
  pangtong: ['못생긴 얼굴만 보고 내치지 않으니 됐소.', '봉황은 아무 나무에나 앉지 않소.', '낙봉이라… 이름이 문제였나.', '고을 하나 맡기기엔 내가 너무 컸지. 허허.'],
  jiangwei: ['배움에 끝이 없듯 충의에도 끝이 없습니다.', '제 쓸개는 말만큼이나 큽니다. 굽히지 않습니다.', '뜻을 잇지 못해… 그것만이 분합니다.', '언젠가 다시 깃발을 들 날이 있을 겁니다.'],
  weiyan: ['드디어 알아보는군! 내가 직접 길을 뚫지!', '누가 감히 나를 죽일 수 있느냐!', '내 뒤통수에 반골이 있다더냐? 헛소리!', '그 계책만 썼어도! 에이, 간다!'],
  fazheng: ['은혜도 원한도 꼭 갚는 사람입니다. 아시겠지요?', '이 일은 잊지 않겠습니다. 정말로요.', '원한 목록에 한 줄 더 적지 못하는군.', '적어 두겠습니다. 오늘 날짜까지.'],
  xiahouyuan: ['사흘에 오백 리! 어디든 먼저 가 있겠소!', '발이 묶였다고 마음까지 묶일까!', '너무 서둘렀나… 이번만은 늦고 싶군.', '떠나는 것도 빨라야지. 벌써 갔소!'],
  caoren: ['성 하나 맡기시오. 무너지지 않게 하겠소.', '성은 내줘도 사람은 내주지 않소.', '끝까지 지키지 못한 것이 부끄럽구나.', '성문은 닫고 가겠소. 잘 지키시오.'],
  mizhu: ['재물과 마음을 함께 보태겠습니다.', '집안을 걸고 모신 분이 따로 있습니다.', '재물은 두고 가도 뜻은 가져가겠소.', '장사꾼은 떠날 때도 셈을 맑게 합니다.'],
  lady_mi: ['도움이 된다면 여기 머물겠습니다.', '제가 돌아갈 곳은 한 곳뿐입니다.', '아이만은… 부디 아이만은 살려 주세요.', '짐은 가볍게 꾸리겠습니다. 안녕히 계세요.'],
  haomeng: ['대우만 확실하다면 나쁠 것 없지.', '밤길이나 조심하시오.', '일을 벌일 때 조금만 더 빨랐어도….', '흥, 나도 마음이 떠난 지 오래요.'],
  yujin: ['군율을 바로 세우는 일이라면 맡겠습니다.', '군법에 적과 손잡는 조항은 없소.', '물이 차오르는 꿈을 꾸었소. 이것이었나.', '군령은 군령. 짐을 싸겠습니다.'],
  yuejin: ['작다고 얕보지 마시오. 성벽은 내가 먼저 넘소!', '키는 작아도 기개는 작지 않소!', '선봉으로 왔으니 선봉으로 가겠소!', '다음 성벽에서 봅시다!'],
  caohong: ['내 말을 내드리지요. 대신 빌린 돈은 갚으시오.', '천하에 나는 없어도 되나 주공은 없으면 안 되오.', '창고 열쇠는… 아니, 말 안 하겠소.', '밀린 녹봉은 셈해 주시는 거요?'],
  caozhen: ['병사들과 같은 밥을 먹게만 해 주시오.', '가문의 깃발을 바꿀 수는 없소.', '병사들은 살려 보내 주시오. 부탁이오.', '병사들에게 인사만 하고 떠나겠소.'],
  caoxiu: ['천 리를 달려온 보람이 있군요!', '가문의 천리마는 주인을 바꾸지 않소.', '분해서 등창이 날 지경이군!', '말 머리를 돌리면 그만이지요.'],
  yanyan: ['늙은이를 예로 대하니 어찌 따르지 않겠나.', '우리 고을에 머리 잘린 장군은 있어도 항복한 장군은 없다!', '베려면 벨 것이지 웬 소란인가!', '늙은이는 고향 산천이나 보러 가겠네.'],
  zangba: ['태산의 형제들도 함께 데려오겠소.', '태산 사나이는 의리로 삽니다.', '형제들에게는 손대지 마시오.', '태산으로 돌아가면 그만이오.'],
  gaolan: ['알아주는 곳에서 싸우는 것이 낫겠지요.', '아직은 창을 거꾸로 쥘 때가 아니오.', '모함에 죽느니 칼에 죽는 편이 낫소.', '장합에게 안부나 전해 주시오.'],
  quyi: ['쇠뇌병을 주시오. 기병쯤은 웃으며 막지.', '나를 부릴 그릇이 못 되는군.', '공이 크면 목이 위태롭다더니.', '공을 세우고 쫓겨나는 게 처음도 아니오.'],
  jushou: ['제 계책을 끝까지 들어 주신다면 남겠습니다.', '식솔이 하북에 있습니다. 어서 죽이십시오.', '황하를 건널 때 이미 돌아오지 못할 줄 알았소.', '간언이 쓰이지 않으니 떠나는 것이 옳습니다.'],
  tianfeng: ['바른말을 꺼리지 않는다면 돕겠소!', '듣기 좋은 말은 못 하오. 돌아가시오.', '주인을 잘못 고른 것도 내 죄. 슬퍼할 것 없소.', '간언하다 쫓겨나는 것, 익숙한 일이오.'],
  shenpei: ['하북의 법도를 세우게 해 주신다면 따르겠소.', '화살이 적었던 것이 한일 뿐이다!', '내 주인이 북쪽에 계시니 북쪽을 보고 죽겠다!', '남쪽으로는 한 걸음도 가지 않겠소.'],
  caoxing: ['활 쓸 자리만 있으면 됩니다.', '다음 화살은 빗나가지 않을 거다.', '눈을 맞히고도 내가 먼저 가는군.', '활 한 자루면 먹고는 삽니다.'],
  yuanxi: ['싸움은 싫지만… 그러겠습니다.', '형님과 아우를 두고 갈 수 없습니다.', '자리가 차군요. 머리가 천 리를 간다는데.', '차라리 잘됐습니다. 조용히 살겠습니다.'],
  chenglian: ['말 달릴 곳만 있으면 됩니다!', '적토마 뒤를 따르던 몸이다!', '한 번만 더 적진을 가르고 싶었는데!', '말은 제 것이니 타고 가겠습니다!'],
  songxian: ['제 말을 잃지 않게만 해 주시오.', '아직은 마음이 서지 않소.', '밧줄을 쥐던 손이 묶이다니.', '언젠가 이럴 줄 알았소.'],
  weixu: ['사람을 알아보시는군요. 따르겠소.', '내가 그리 가벼워 보이시오?', '배반의 값을 이렇게 치르는가.', '나도 미련은 없소.'],
  houcheng: ['술 한 잔 나누게 해 준다면 기꺼이!', '술을 빚어 와도 소용없소!', '마지막으로 술 한 잔만….', '술 때문에 또 쫓겨나는구려.'],
  chunyuqiong: ['창고는 맡겨만 주시오. 딸꾹!', '취하지 않았다! 안 간다!', '코가 시리군… 술기운이 깨는구나.', '술병은 챙겨 가도 되겠지?'],
  hanmeng: ['군량 호송이라면 자신 있습니다.', '맡은 수레를 버리지 않겠소.', '군량도 목숨도 지키지 못했구나.', '수레 하나만 내주시오.'],
  jiangyiqu: ['북소리에 맞춰 싸우겠소!', '내 북은 적을 위해 울리지 않는다!', '항복? 한 글자도 말하지 않겠다!', '북채는 두고 가겠소.'],
  guotu: ['현명한 선택이십니다. 제가 다 꾸며 두었지요.', '때가 아닙니다. 값을 더 부르시지요.', '제 탓이 아닙니다! 다른 자들이!', '누가 저를 헐뜯었습니까? 이름을 대십시오!'],
  fengji: ['미운 자와도 일은 함께합니다.', '내 충심만은 의심받고 싶지 않소.', '말 한마디가 칼이 되어 돌아오는군.', '누구의 참소인지 짐작은 갑니다.'],
  mifang: ['헤헤, 목숨만 살려 주신다면야.', '혀, 형님께 혼납니다!', '살려 주시오! 성이라도 바치겠소!', '저, 저는 아무 짓도 안 했는데요!'],
  zhangmiao: ['가난한 이를 돕는 분이라면 벗이 되겠소.', '벗을 한 번 저버린 걸로 충분하오.', '벗을 의심한 대가로군.', '벗도 많으니 갈 곳은 있습니다.'],
  zhangchao: ['의를 위해 모인다면 단에 먼저 오르겠소.', '맹세의 피가 아직 마르지 않았소.', '끝내 구원병은 오지 않는가….', '의병을 일으키던 때로 돌아가면 됩니다.'],
  zhangyang: ['어려운 사람을 돕는 일이라면 함께하지요.', '벗이 곤경에 있는데 등질 수는 없소.', '부하를 나무라지 마시오. 내가 덕이 없었소.', '원망하지 않소. 다들 잘 지내시오.'],
  xuelan: ['연주 땅을 다시 밟을 수 있다면 좋소.', '맡은 성은 끝까지 지킨다!', '성과 함께 가는 것뿐이오.', '새 일자리를 찾아봐야겠군.'],
  lifeng_lu: ['별가 자리 하나면 만족합니다.', '아직 구원군이 올 것이오!', '끝내 원군은 없었구나.', '짐은 얼마 없습니다.'],
  wangkai: ['문서 일이라면 맡겨 주십시오.', '붓을 꺾을지언정 뜻은 못 꺾소.', '마지막 글이나 남기게 해 주시오.', '붓 한 자루 챙겨 떠나겠습니다.'],
  yinli: ['장부 정리부터 하지요.', '도장은 함부로 찍는 것이 아닙니다.', '장부를 다 못 맞추고 가는군.', '인수인계는 해 두었습니다.'],
  xusi: ['사신이 필요하시면 불러 주십시오.', '저는 말을 전할 뿐, 편을 바꾸진 않습니다.', '사신의 목은 베지 않는 법이거늘!', '떠나는 길도 사신처럼 예를 갖추지요.'],
  yuanshang: ['내 얼굴을 봐서라도 좋은 자리를 주시오.', '아버지의 뒤를 이을 몸이다!', '요동까지 가서 살길을 찾으려 했건만!', '형이 꾸민 일이지? 틀림없다!'],
  gaogan: ['병주를 아는 사람은 나뿐이오.', '외숙의 은혜를 저버릴 수 없소.', '호관의 문을 더 굳게 닫을 것을!', '산길은 내가 잘 아니 걱정 마시오.'],
  xinping: ['집안이 무사하다면 따르겠습니다.', '형제가 갈라진 것으로 족합니다.', '가솔들은 죄가 없소.', '집안을 먼저 챙기러 가겠습니다.'],
  chenlin: ['격문 한 장이면 두통도 낫게 해 드리지요.', '제 붓은 이미 화살처럼 시위를 떠났습니다.', '시위에 얹힌 화살이라 쏘지 않을 수 없었소.', '떠나는 글은 길게 쓰지 않겠습니다.'],
  lvweihuang: ['성벽 일이라면 자신 있소.', '벽을 지키는 자는 등을 보이지 않소.', '벽이 무너지듯 가는군.', '다른 벽을 지키러 가겠소.'],
  lvkuang: ['형제가 함께라면 가겠습니다.', '아우와 상의도 없이는 못 하오.', '아우야, 먼저 간다!', '아우도 데려가게 해 주시오.'],
  lvxiang: ['형이 간다면 저도 갑니다.', '형님이 허락하지 않을 겁니다.', '형님, 기다려 주시오!', '형님 계신 곳으로 가겠습니다.'],
  mayan: ['보병은 제가 이끌지요.', '쉽게 창을 내리지 않겠다!', '장판의 먼지가 눈에 선하군.', '다음에는 다른 깃발 아래 있겠군요.'],
  zhangyi_yuan: ['형세를 보니 이쪽이 옳겠소.', '아직 저울질이 끝나지 않았소.', '저울이 이쪽으로 기울 줄이야.', '판을 옮길 때가 됐군.'],
  jiaochu: ['유주 사람들도 설득해 보겠습니다.', '피로 맺은 맹세가 있소.', '먼저 달려든 내 탓이지!', '유주로 돌아가겠소.'],
  lvyang: ['먼저 손 내미시니 따르지요.', '신의를 시험하지 마시오.', '줄을 잘못 섰구나.', '새 줄을 찾아봐야겠습니다.'],
  guoyuan: ['평양으로 가는 길은 제가 압니다.', '외삼촌이 누구신지 아시오?', '강을 반쯤 건넜을 때였지….', '강 건너로 가겠소.'],
  lidian: ['다툼보다 학문을 좋아합니다. 그래도 괜찮다면요.', '사사로운 원한으로 움직이지 않습니다.', '읽던 책을 다 못 읽었군요.', '책 몇 권만 가져가겠습니다.'],
  chengyu: ['해를 떠받드는 꿈을 꾸었지요. 이곳이었나 봅니다.', '열 겹으로 숨겨도 제 마음은 보이실 텐데요.', '많이도 살렸고 많이도 죽였습니다. 됐습니다.', '문 닫고 지내는 것도 늙은이에게는 좋지요.'],
  xunyou: ['말은 아끼겠습니다. 계책으로 보여 드리지요.', '드릴 말씀이 없습니다.', '열두 가지 계책은 가슴에 묻고 가겠소.', '비밀은 지키겠습니다. 안심하십시오.'],
  manchong: ['법은 누구에게나 같아야 합니다. 그것만 약속하십시오.', '법대로 하시오. 청탁은 받지 않소.', '법을 집행하던 몸, 법에 따르겠소.', '규정에 따라 인수를 반납합니다.'],
  liuye: ['벽력거 설계도를 보시겠습니까?', '아직 도면을 보여 드릴 수 없습니다.', '도면은… 태워 주시오.', '수레와 도면은 가져가겠습니다.'],
  lvqian: ['병사와 백성을 함께 먹이겠습니다.', '이 보검은 그대의 것이 아니오.', '칼은 어진 이에게 전해 주시오.', '고을 사람들에게 미안하군요.'],
  guanping: ['아버지께 부끄럽지 않게 싸우겠습니다.', '아버지 곁이 제 자리입니다!', '아버지, 먼저 가겠습니다!', '아버지께 돌아가겠습니다.'],
  zhoucang: ['무거운 칼은 내가 메겠소!', '내가 모실 분은 수염 긴 장군뿐이오!', '칼은 저승까지 메고 가겠소!', '산으로 돌아가면 반길 놈들이 많소.'],
  sunqian: ['말로 푸는 일이라면 제게 맡기십시오.', '혼인 자리를 주선할 수는 있어도 전향은 어렵습니다.', '말로도 풀리지 않는 일이 있군요.', '떠날 때도 좋은 말만 남기겠습니다.'],
  jianyong: ['누워서 들어도 되겠소? 그럼 좋소.', '하하, 농담도 잘하시는군.', '이런, 웃기지도 않는 결말이군.', '일어나기 귀찮은데… 꼭 가야 하오?'],
  yangchou: ['기회는 먼저 잡는 사람의 것이지요.', '아직 기회가 익지 않았소.', '욕심이 반걸음 빨랐군.', '돌아올 기회는 늘 있습니다.'],
  dongzhao: ['이름과 자리는 제가 만들어 드리지요.', '명분이 아직 모자랍니다.', '명분이야 산 사람이 만드는 것이지요.', '떠날 명분쯤은 제가 쓰겠습니다.'],
  yangfeng: ['천자를 모셨던 몸이오. 섭섭지 않게 대해 주시오.', '백파의 사내는 묶인다고 굽히지 않아!', '잔치 자리인 줄 알았더니….', '산으로 가면 또 모이는 법이지.'],
  tiankai: ['청주를 아는 장수가 필요하시겠지요.', '맡은 땅을 두고 떠날 수 없소.', '청주를 끝내 지키지 못했구나.', '빈 땅이라도 지키러 가겠소.'],
  yangang: ['기병과 함께라면 어디든 좋소.', '백마의 이름에 먹칠할 수 없다!', '쇠뇌에 진 것이 분하다!', '말 한 필이면 됩니다.'],
  gongsunxu: ['흑산의 군사도 불러오겠습니다.', '아버지를 구하러 가야 합니다!', '횃불을 올렸는데… 닿지 않았군요.', '흑산으로 가겠습니다.'],
  guanjing: ['법과 셈은 제가 맡지요.', '주인을 곤경에 두고 홀로 살 수 없소.', '말을 달려 적진에 들 것을. 이제 따라갑니다.', '주인을 잘못 모신 죄라 여기겠습니다.'],
  gongsunfan: ['발해의 군사를 보태지요.', '일가를 등질 수는 없소.', '형님께 면목이 없구나.', '발해로 돌아가겠소.'],
  gongsundu: ['요동의 말과 인삼을 내드리리다.', '요동의 왕은 나요. 남의 신하가 아니오.', '바다 건너까지 다스렸는데 허망하구나.', '요동은 멀고 나는 바쁘오. 가겠소.'],
  gongsunkang: ['득이 되는 쪽을 택하는 것이 요동의 법이지요.', '손님의 목도 베어 본 나요. 쉽게 보지 마시오.', '내가 벤 자들이 기다리겠군.', '찬 바람이 그립던 참이오.'],
  gongsungong: ['조용히 지낼 수만 있다면 좋습니다.', '몸도 약한데 무엇을 바라십니까.', '차라리 편히 쉬겠군요.', '조용한 곳을 찾아가겠습니다.'],
  gongsunyuan: ['좋소! 연왕 자리는 천천히 논합시다.', '나를 신하로? 내가 왕이다!', '항복 사신을 보내겠다! 잠깐!', '이쪽이 아니면 저쪽에 붙으면 되지.'],
  xuyou: ['아만도 맨발로 나를 맞았소. 잘 대접하시오.', '내 계책값이 그리 싼 줄 아시오?', '내가 없었으면 그 성은 못 얻었어!', '나 없이 잘되나 봅시다.'],
  xunchen: ['형세를 말씀드리자면, 맞는 선택입니다.', '일가가 나뉘어도 저는 제 길을 갑니다.', '아우들에게 안부를 전해 주시오.', '순씨 집안은 갈 곳이 많습니다.'],
  xinpi: ['옷자락을 붙들고라도 바른말을 하겠습니다.', '옷자락을 놓으시지요.', '형님 댁 식솔이 먼저 기다리겠군.', '옷자락은 놓아 드리겠습니다.'],
  chenzhen: ['두 나라를 잇는 일이라면 맡겠습니다.', '속에 가시를 품은 말씀이군요.', '맹약을 보지 못하고 가는구나.', '다음에는 사신으로 뵙지요.'],
  gaorou: ['억울한 옥사는 밤을 새워 풀겠습니다.', '판결문에 거짓은 쓰지 않습니다.', '옥리에게 외투를 덮어 준 적이 있었지….', '미결 문서는 모두 처리해 두었습니다.'],
  qianzhao: ['북방 오랑캐는 내가 달래 보지요.', '벗을 위해 목을 걸었던 몸이오.', '벗의 관을 메던 날이 떠오르는군.', '국경으로 가겠습니다.'],
  hanjuzi: ['진을 세울 자리를 봐 두었소.', '오소는 아직 지킬 수 있다!', '불길이 여기까지 오는구나.', '짐수레를 얻어 타고 가겠소.'],
  suiyuanjin: ['창고는 밤새 지키겠습니다.', '횃불을 치워라! 어림없다!', '깨어 있었어야 했는데….', '밤길은 익숙합니다.'],
  zhaorui: ['맡은 일은 묵묵히 하겠습니다.', '쉽게 이름을 바꾸지 않소.', '불빛이 밝구나….', '조용히 떠나겠습니다.'],
  zhangnan_yuan: ['남피까지 길을 열겠소!', '유주 병사들이 지켜보고 있다!', '싸우다 죽지 못해 아쉽군!', '유주에서 다시 시작하겠소.'],
  lifu: ['성안 사정은 제가 잘 압니다.', '포위도 뚫었던 몸이오. 가두어 보시오.', '이번에는 나갈 구멍이 없군.', '포위를 뚫는 것보다는 쉽군요.'],
  yinkui: ['흑산 사정은 제가 밝습니다.', '맡은 고을을 버릴 수 없소.', '고을 사람들만은 살려 주시오.', '고을 일은 잘 부탁합니다.'],
  shenrong: ['성문 여는 법은 제가 잘 압니다.', '숙부의 눈이 무섭소!', '문을 연 손이 먼저 묶이는군.', '나가는 문은 알고 있습니다.'],
  jiaxu: ['살길을 찾다 보니 여기로군요. 잘 부탁드립니다.', '지금은 아니라고 답하는 것이 서로에게 이롭습니다.', '제 셈이 틀린 것은 처음이군요.', '문을 닫고 사람을 만나지 않겠습니다. 안심하시지요.'],
  caoang: ['아버지와는 다른 길도 걸어 보겠습니다.', '아버지를 배반할 수 없습니다.', '아버지께 드린 말은 잘 달리고 있겠지요.', '아버지께 인사드리러 가겠습니다.'],
  caozhi: ['일곱 걸음이면 답시 한 수를 드리지요.', '술 한 잔에 마음까지 팔 수는 없소.', '콩대를 태워 콩을 삶는구나….', '낙수의 물가로 가 시나 짓겠습니다.'],
  simalang: ['백성의 짐을 덜어 주신다면 돕겠습니다.', '아우들이 저를 보고 있습니다.', '약이 모자란 병사들에게 먼저 나눠 주시오.', '고향에서 아우들을 가르치겠습니다.'],
  haozhao: ['작은 성 하나면 십만도 막아 보이지요.', '내 성문은 말로 열리지 않소.', '무덤은 검소하게. 무기는 쓸 데가 있소.', '다음 성에서 사다리를 치우며 기다리겠소.'],
  wenpin: ['강물을 막듯 국경을 지키겠습니다.', '지키지 못한 땅이 있는데 어찌 쉽게 따르겠소.', '땅도 사람도 지키지 못해 눈물만 나는군.', '강가 마을로 가겠습니다.'],
};
const SPEAK = { join: ['합류', 0], no: ['거절', 1], hold: ['포로로 수용', 1], die: ['처형', 2], out: ['추방', 3] };
let heroLine = null;   // 장수의 한마디 { key, kind, text } — 저장하지 않는다
const speak = (key, kind) => { const l = HERO_LINES[key]; heroLine = l ? { key, kind: SPEAK[kind][0], text: l[SPEAK[kind][1]] } : null; };
function drawHeroLine() {   // 아무 곳이나 누르면 닫힌다
  const { key, kind, text } = heroLine, w = mb(760, 1000), h = mb(220, 290), x = (VW - w) / 2, y = (VH - h) / 2, px = mb(150, 200), tx = x + px + 44, size = mb(24, 32);
  btns = []; ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0, 0, VW, VH); panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  ctx.fillStyle = '#172b29'; ctx.fillRect(x + 20, y + 20, px, h - 40); drawUnitIcon(key, x + 24, y + 24, px - 8, h - 48);
  label(`${Sim.U[key].name} · ${kind}`, tx, y + mb(42, 52), mb(20, 26), COLORS.goldSel, 'left', w - px - 70);
  wrapPx('“' + text + '”', w - px - 74, size * FS).slice(0, 3).forEach((t, i) => label(t, tx, y + mb(90, 106) + i * size * 1.4, size, COLORS.silver, 'left', w - px - 64));   // label 은 글자를 FS 배로 그린다
  label(mobile ? '화면을 터치하면 닫힙니다' : '클릭하거나 Enter 를 누르면 닫힙니다', x + w - 20, y + h - mb(20, 28), mb(13, 22), COLORS.silver2, 'right');
}
// 포로는 전투 편성과 분리하고 원 소속·성장치를 보존한다.
let custodyPage = 0, turnSummary = null, pendingSummary = null, inTurnFlow = false;   // turnSummary: 새 턴 시작 때 띄우는 N턴 요약 {turn, lines}
let custodyRoll = tag => aiRoll('custody|' + tag);
const pendingPrisoners = () => (campaign.prisoners || []).filter(p => p.owner === playerFaction() && p.status === 'pending');
const recruitmentChance = p => Math.min(0.8, 0.2 + Math.max(0, campaign.turn - p.turn) * 0.05 + 0.03 * (courtOf(p.owner).post.tut || 0) + (100 - loyalOf(p.key)) * PLOT.loyalUp);
const turnPopupsOpen = () => !!(diplomacyResult || diplomacyQueue.length || campaign.movement.length || campaign.pendingEncounter || allyChoice || warnMove);
const custodyOpen = () => (turnSummary && !turnPopupsOpen()) || pendingPrisoners().length;   // 명세 95: N턴 요약은 그 턴의 팝업을 다 본 뒤 마지막에   // 사망·포로·투항 장수 소식은 전략 화면에서 따로 띄우지 않고 N턴 요약에만 싣는다
function custodyCorps(ref) {
  if (!ref) return null;
  const id = ref.slice(2);
  return ref.startsWith('p:') ? roster.find(c => c.id === +id) : forceById(id.startsWith('guard:') ? id : +id);
}
const custodyFaction = ref => ref && ref.startsWith('p:') ? playerFaction() : custodyCorps(ref) ? forceFaction(custodyCorps(ref)) : null;
function battleCorpsRef(u) {
  if (!u) return null;
  if (u.forceId != null) return 'e:' + u.forceId;
  if (String(u.army.corps).startsWith('ally:')) return 'e:' + String(u.army.corps).slice(5);
  return 'p:' + u.army.corps;
}
function heroCorpsRef(key) {
  const c = roster.find(c => c.units.includes(key)); if (c) return 'p:' + c.id;
  const f = enemyForces.find(f => f.army.units.includes(key)); return f ? 'e:' + f.id : null;
}
function custodyHolder(faction, stage) {
  if (faction === playerFaction()) { const c = roster.find(c => c.at === stage && combatReadyCorps(c)) || roster.find(combatReadyCorps); return c ? 'p:' + c.id : null; }
  const f = enemyForces.find(f => f.active && forceFaction(f) === faction && f.at === stage) || enemyForces.find(f => f.active && forceFaction(f) === faction);
  return f ? 'e:' + f.id : null;
}
function detachHero(key) {
  for (const c of roster) for (let i = 0; i < c.units.length; i++) if (c.units[i] === key) { c.units[i] = null; c.growth[i] = null; c.target = null; }
  for (const f of enemyForces) {
    for (let i = f.army.units.length - 1; i >= 0; i--) if (f.army.units[i] === key) { f.army.units.splice(i, 1); f.army.growth.splice(i, 1); }
    fixForceLeader(f);
  }
}
function placeCustodyHero(p, faction, ref, city) {
  if (heroCorpsRef(p.key) || campaign.fallen.includes(p.key) || !STAGES.some(s => stageFaction(s) === faction)) return false;
  const preferred = custodyFaction(ref) === faction && (faction !== playerFaction() || ref.startsWith('p:')) ? custodyCorps(ref) : null, base = stageFaction(stageById(city)) === faction ? city : refuge(faction, city);   // 새 군단은 들판이나 남의 도시가 아니라 제 도시에 선다
  if (faction === playerFaction()) {
    let c = [preferred, ...roster].find(c => c && c.units.some(k => !k));
    if (!c && roster.length < ROSTER_MAX) { c = { id: Math.max(0, ...roster.map(c => c.id)) + 1, name: Sim.U[p.key].name + ' 군단', at: base, target: null, units: Array(Sim.ARMY_MAX).fill(null), growth: Array(Sim.ARMY_MAX).fill(null) }; roster.push(c); }
    if (!c) return false;
    if (!c.units.some(Boolean)) c.at = base;   // 전멸하고 남은 빈 군단은 마지막 싸움터에 있다
    delete campaign.loyal[p.key]; const slot = c.units.findIndex(k => !k); c.units[slot] = p.key; c.growth[slot] = { ...p.growth };
    return true;
  }
  let f = [preferred, ...enemyForces.filter(f => forceFaction(f) === faction)].find(f => f && f.role !== 'garrison' && f.army.units.length < Sim.ARMY_MAX);
  if (!f) {
    f = { id: Math.max(-1, ...enemyForces.map(f => f.id)) + 1, fac: faction, at: base, home: base, active: true, level: stageById(base).level, role: 'expedition', army: { team: 'enemy', role: 'expedition', name: '', at: [18, 18], leader: p.key, units: [], growth: [], formation: 'block', trig: { t: 60, near: 12 } } }; enemyForces.push(f);
  }
  if (faction !== p.origin) delete campaign.loyal[p.key];   // 새 주인을 만나면 충성은 처음부터 (탈출해 돌아간 장수는 그대로)
  if (!f.active || !f.army.units.length) f.at = base;   // 전멸해 쉬던 군단은 마지막 싸움터가 아니라 도시에서 다시 일어선다
  const leaderMissing = !f.army.units.some(namedRosterUnit);
  if (leaderMissing) { f.army.units.unshift(p.key); f.army.growth.unshift({ ...p.growth }); f.army.leader = p.key; } else { f.army.units.push(p.key); f.army.growth.push({ ...p.growth }); }
  f.active = true; f.army.name = faction + '군 · ' + Sim.U[f.army.leader].name + ' 부대'; return true;
}
const roninFaction = key => FACTIONS.find(f => FACTION_HEROES[f].includes(key));   // 역사상 소속 (등용 보너스·기본 합류처)
const roninList = () => Object.entries(campaign.ronin || {}).filter(([k]) => !heroCorpsRef(k) && !(campaign.fallen || []).includes(k)).map(([key, r]) => ({ key, ...r, stage: stageById(r.at) }));
// ── 관직 (명세 105, 삼국 토탈워 참고): 도시가 늘면 작위가 오르고 자리가 열린다. 장수 한 명은 한 자리, 군주는 맡지 않는다. 임명은 다음 턴 진행부터 효과. 수치는 설계값 ──
const RANKS = [['군벌', 1], ['후', 4], ['공', 9], ['왕', 16], ['황제', 26]];   // [작위, 필요한 도시 수]. 작위 단계 = 태수 자리 수
const half = p => Math.ceil((p || 0) / 2);
const COURT = [   // rank: 열리는 작위 단계 / p: 등급 점수(계열이 안 맞으면 절반)
  { id: 'pm', name: '승상', civil: true, rank: 1, text: p => `세력 수입 +${Math.round(3 * p)}%` }, { id: 'gen', name: '대장군', civil: false, rank: 1, text: p => `전투 공격 +${p}%` },
  { id: 'agr', name: '대사농', civil: true, rank: 2, text: p => `군단 유지비 −${Math.round(3 * p)}%` }, { id: 'car', name: '거기장군', civil: false, rank: 2, text: p => `전투 방어 +${p}%` },
  { id: 'sec', name: '상서령', civil: true, rank: 3, text: p => `훈련 경험치 +${Math.round(6 * p)}%` }, { id: 'cav', name: '표기장군', civil: false, rank: 3, text: p => `군단 보충 +${half(p)}명/턴` },
  { id: 'tut', name: '태부', civil: true, rank: 4, text: p => `등용·투항 +${Math.round(3 * p)}%p` }, { id: 'grd', name: '위장군', civil: false, rank: 4, text: p => `도시 수비 보충 +${half(p)}명` },
];
const govText = key => isCivil(key) ? `산출 +${officeP(key) * 10}%` : `식량 +${half(officeP(key))} · 수비 보충 +${half(officeP(key))}명`;
const OFFICE_P = { SS: 5, S: 4, A: 3, B: 2, C: 1, D: 1 }, GOV_PAY = 1;
const officeP = key => OFFICE_P[Sim.GRADE[key]] || 1, officePay = key => half(officeP(key));
const isCivil = key => ['mage', 'cleric'].includes(Sim.U[key].cls);
const officeFit = (key, civil) => officeP(key) * (isCivil(key) === civil ? 1 : 0.5);
const rankOf = f => RANKS.filter(([, n]) => cityCount(f) >= n).length;
function officeBook() {   // 플레이어의 유효한 임명 { post: { 관직: { k: 장수, t: 임명 턴 } }, gov: { 도시: … }, free: 맡은 자리가 없는 장수 } — 부대를 떠난 장수·잃은 도시·닫힌 자리는 거른다
  const P = playerFaction(), rank = rankOf(P), src = campaign.office, free = new Set(rosterHeroes().map(h => h.key)), post = {}, gov = {}; free.delete(rulerKey(P));
  for (const o of COURT) { const e = src.post[o.id]; if (e && o.rank <= rank && free.delete(e.k)) post[o.id] = e; }
  for (const [id, e] of Object.entries(src.gov)) if (Object.keys(gov).length < rank && stageById(id)?.owner === 'player' && free.delete(e.k)) gov[id] = e;
  return { post, gov, free: [...free] };
}
function fillCourt(f, book, budget = Infinity) {   // 빈자리를 계열이 맞는 가장 높은 등급으로 채운다 (AI·자동 임명 공용). 녹봉이 budget 을 넘으면 비워 둔다
  const rank = rankOf(f), t = f === playerFaction() ? campaign.turn : 0, free = book.free.sort((a, b) => officeP(b) - officeP(a));
  const take = (civil, pay) => { const i = free.findIndex(k => isCivil(k) === civil && pay(k) <= budget); if (i < 0) return null; const [k] = free.splice(i, 1); budget -= pay(k); return { k, t }; };
  for (const o of COURT) if (o.rank <= rank && !book.post[o.id]) { const e = take(o.civil, officePay); if (e) book.post[o.id] = e; }
  for (const s of STAGES.filter(s => stageFaction(s) === f && !book.gov[s.id]).sort((a, b) => cityYield(b) - cityYield(a))) { if (Object.keys(book.gov).length >= rank) break; const e = take(true, () => GOV_PAY) || take(false, () => GOV_PAY); if (!e) break; book.gov[s.id] = e; }
  return book;
}
const NO_COURT = { post: {}, gov: {}, pay: 0 };
function courtOf(f) {   // 세력의 지금 관직 효과 { post: { 관직: p }, gov: { 도시: { civil, p } }, pay: 녹봉 합 }
  const mine = f === playerFaction(); if (!FACTIONS.includes(f) || !rankOf(f) || !mine && campaign.turn < 2) return NO_COURT;
  const book = mine ? officeBook() : fillCourt(f, { post: {}, gov: {}, free: enemyForces.filter(x => x.active && x.role !== 'garrison' && forceFaction(x) === f).flatMap(x => x.army.units).filter(k => namedRosterUnit(k) && k !== rulerKey(f)) }, (factionIncome(f, NO_COURT).total - factionUnits(f) * ECON.unit) / 2);   // AI 는 남는 수입의 절반까지만 녹봉으로
  const C = { post: {}, gov: {}, pay: 0 }, on = e => e.t < campaign.turn;
  for (const o of COURT) { const e = book.post[o.id]; if (e) { C.pay += officePay(e.k); if (on(e)) C.post[o.id] = officeFit(e.k, o.civil); } }
  for (const [id, e] of Object.entries(book.gov)) { C.pay += GOV_PAY; if (on(e)) C.gov[id] = { civil: isCivil(e.k), p: officeP(e.k) }; }
  return C;
}
function setOffice(kind, id, key) {   // kind: 'post' | 'gov'. key 가 null 이면 해임
  const book = officeBook(); if (key && !book.free.includes(key)) return false;
  if (kind === 'gov' && key && !book.gov[id] && Object.keys(book.gov).length >= rankOf(playerFaction())) return false;
  if (key) book[kind][id] = { k: key, t: campaign.turn }; else delete book[kind][id];
  campaign.office = { post: book.post, gov: book.gov }; saveCampaign(); return true;
}
// ── 계략 (명세 124, 코에이 삼국지 14 참고): 군량을 내고 턴마다 한 번. 효과·대상은 원작을 옮겼고 수치는 설계값. AI 는 쓰지 않는다 ──
const PLOT = { wit: 0.05, foeWit: 0.04, min: 0.05, max: 0.85, unrest: 0.1, loyalUp: 0.004, chaos: 3, desert: 0.1, loyal: 25, leave: 25, rift: 25, caught: 5, calm: { truce: 0.08, ally: 0.15 } };   // wit·foeWit: 지모 1당 성공률 / unrest: 혼란한 도시 가산 / loyalUp: 떨어진 충성 1당 투항·구호탄랑 확률 / leave: 충성이 이 이하면 떠난다 / caught: 들켰을 때 호감도 / calm: 독립 군주와 휴전·동맹일 때 지역회유 가산(명세 147)
const PLOTS = {
  poison: { name: '매복지독', cost: 30, base: 0.45, note: `내 도시와 이어진 도시에 첩자를 보냅니다 — ${PLOT.chaos}턴 혼란(산출 0), 수비병 ${PLOT.desert * 100}% 이탈` },
  split: { name: '이간', cost: 50, base: 0.4, note: `장수의 충성 −${PLOT.loyal} — 투항·구호탄랑이 쉬워지고, ${PLOT.leave} 이하면 떠나 내 도시의 재야가 됩니다` },
  calm: { name: '지역회유', cost: 80, base: 0.2, note: '내 도시와 이어진 독립 도시를 싸우지 않고 얻습니다' },
  wolf: { name: '구호탄랑', cost: 90, base: 0.1, note: '수도 밖 적 도시의 군단장을 부추깁니다 — 도시는 독립하고 군단은 흩어집니다' },
  tiger: { name: '이호경식', cost: 60, base: 0.4, note: `두 세력의 호감도 −${PLOT.rift} — 동맹이 흔들리고 전쟁이 나기 쉬워집니다` },
};
const loyalOf = key => campaign.loyal[key] ?? 100;
const wit = key => key ? officeFit(key, true) : 0;   // 지모: 문관은 등급 점수, 무관은 절반 (장수에게 지력 수치가 따로 없다)
const plotter = f => (f === playerFaction() ? rosterHeroes().map(h => h.key) : enemyForces.filter(x => x.active && forceFaction(x) === f).flatMap(x => x.army.units).filter(namedRosterUnit)).reduce((a, k) => wit(k) > wit(a) ? k : a, null);
const inUnrest = s => (campaign.unrest[s.id] || 0) > campaign.turn;
function plotTargets(id) {   // 대상 목록 [{ t: 대상 id, name, side, state, foes: 세력들, up: 상황 가산, icon }]
  const P = playerFaction(), friend = f => f === P || relationOf(f).status === 'ally', near = s => s.links.some(l => stageById(l).owner === 'player'), side = f => f === INDEP ? INDEP : isLord(f) ? `독립(${f})` : f + '군', chaos = s => inUnrest(s) ? PLOT.unrest : 0;
  const corps = enemyForces.filter(f => f.active && f.role !== 'garrison' && f.army.units.length && !friend(forceFaction(f)) && !aiEngaged(f)), guards = s => `수비 ${guardsAt(s).reduce((n, g) => n + g.army.units.length, 0)}명${inUnrest(s) ? ' · 혼란' : ''}`;
  if (id === 'poison') return STAGES.filter(s => s.owner !== 'player' && near(s) && !friend(dipOf(s))).map(s => ({ t: s.id, name: s.name, side: side(dipOf(s)), state: guards(s), foes: [dipOf(s)], up: chaos(s) - (campaignCapital(stageFaction(s)) === s.id ? PLOT.unrest : 0) }));
  if (id === 'calm') return STAGES.filter(s => stageFaction(s) === INDEP && near(s) && !besieged(s) && !enemyForces.some(f => f.active && f.at === s.id)).map(s => ({ t: s.id, name: s.name, side: side(dipOf(s)), state: guards(s), foes: [dipOf(s)], up: chaos(s) + (PLOT.calm[relationOf(dipOf(s)).status] || 0) - { small: 0, medium: 0.05, large: 0.1 }[citySize(s)] }));
  if (id === 'split') return captives().map(p => ({ t: p.key, icon: p.key, name: Sim.U[p.key].name, side: `포로 · ${p.origin}군`, state: `충성 ${loyalOf(p.key)}`, foes: [p.origin], up: 0 }))
    .concat(corps.sort((a, b) => near(stageById(b.at)) - near(stageById(a.at))).flatMap(f => f.army.units.filter(k => namedRosterUnit(k) && k !== rulerKey(forceFaction(f))).map(k => ({ t: k, icon: k, name: Sim.U[k].name, side: `${forceFaction(f)}군 · ${stageById(f.at).name}`, state: `충성 ${loyalOf(k)}`, foes: [forceFaction(f)], up: 0 }))));
  if (id === 'wolf') return corps.filter(f => { const s = stageById(f.at), k = f.army.leader, own = forceFaction(f); return !isField(s) && stageFaction(s) === own && campaignCapital(own) !== s.id && !besieged(s) && namedRosterUnit(k) && k !== rulerKey(own); }).map(f => ({ t: String(f.id), icon: f.army.leader, name: Sim.U[f.army.leader].name, side: `${forceFaction(f)}군 · ${stageById(f.at).name}`, state: `충성 ${loyalOf(f.army.leader)}`, foes: [forceFaction(f)], up: chaos(stageById(f.at)) + (100 - loyalOf(f.army.leader)) * PLOT.loyalUp }));
  const live = FACTIONS.filter(f => f !== P && !factionDead(f));
  return live.flatMap((a, i) => live.slice(i + 1).map(b => [a, b])).filter(([a, b]) => FACTION_ALLIES[a] !== b && aiRel(a, b).status !== 'war').map(([a, b]) => ({ t: pairKey(a, b), name: `${a} ↔ ${b}`, side: RELATION_NAME[aiRel(a, b).status], state: `호감도 ${affinityOf(a, b)}`, foes: [a, b], up: -affinityOf(a, b) / 400 }));
}
const plotChance = (id, x) => Math.max(PLOT.min, Math.min(PLOT.max, PLOTS[id].base + PLOT.wit * wit(plotter(playerFaction())) - PLOT.foeWit * Math.max(...x.foes.map(f => wit(plotter(f)))) + x.up));
const plotBlock = id => campaign.plot === campaign.turn ? '이번 턴에는 이미 썼습니다' : grainRoom(playerFaction(), PLOTS[id].cost) < 1 ? `군량 부족 (−${PLOTS[id].cost})` : '';
function runPlot(id, t) {   // 계략 실행 → { ok, msg }. 결과는 바로 나온다
  const x = plotTargets(id).find(x => x.t === t), why = x ? plotBlock(id) : '이제 쓸 수 없는 대상입니다', P = playerFaction(); if (why) return { ok: false, msg: why };
  const p = plotChance(id, x), pct = `(${Math.round(p * 100)}%)`, s = stageById(t), done = (ok, msg) => { (campaign.digest ||= []).push({ title: PLOTS[id].name, line: msg }); return { ok, msg: `${msg} ${pct}` }; };
  spendGrain(P, PLOTS[id].cost); campaign.plot = campaign.turn;
  if (custodyRoll(`plot|${id}|${t}`) >= p) { for (const f of x.foes) addAffinity(P, f, -PLOT.caught, '계략 발각'); return done(false, `${x.name}: 들켰습니다${x.foes[0] === INDEP ? '' : ` — ${x.foes.join('·')}군 호감도 −${PLOT.caught}`}`); }
  if (id === 'poison') {
    campaign.unrest[s.id] = campaign.turn + 1 + PLOT.chaos; let n = 0;   // +1: 산출은 턴이 넘어간 뒤에 계산한다
    for (const g of guardsAt(s)) { const k = Math.min(g.army.units.length - 1, Math.ceil(g.army.units.length * PLOT.desert)); g.army.units.length -= k; g.army.growth.length -= k; n += k; }
    return done(true, `${s.name}이(가) ${PLOT.chaos}턴 혼란 · 수비병 ${n}명 이탈`);
  }
  if (id === 'calm') { s.owner = 'player'; delete campaign.unrest[s.id]; campaign.econOwner[s.id] = P; resetCityGuards(s, captureRatio(s)); relocateCapitals(); const r = done(true, `${s.name}이(가) 우리 편이 되었습니다`); completeCampaignIfWon(); return r; }   // econOwner: 싸워 얻은 도시가 아니라 혼란이 없다
  if (id === 'tiger') { const [a, b] = x.foes, d = addAffinity(a, b, -PLOT.rift, '이호경식'); return done(true, `${a}군과 ${b}군의 호감도 ${d}`); }
  const leave = (key, at) => { const f = enemyForces.find(f => f.army.units.includes(key)), growth = { ...f.army.growth[f.army.units.indexOf(key)] }; detachHero(key); delete campaign.loyal[key]; campaign.ronin[key] = { at, cool: 0, growth }; };
  if (id === 'wolf') {
    const f = forceById(+t), c = stageById(f.at), own = forceFaction(f); for (const k of f.army.units.filter(namedRosterUnit)) leave(k, c.id);
    f.active = false; f.army.units = []; f.army.growth = []; aiCaptureCity(c, INDEP, own, enemyForces.filter(o => o.active && o.at === c.id && forceFaction(o) === own)); resetCityGuards(c);
    return done(true, `${x.name}이(가) ${own}군에 등을 돌려 ${c.name}이(가) 독립했습니다`);
  }
  campaign.loyal[t] = Math.max(0, loyalOf(t) - PLOT.loyal); if (loyalOf(t) > PLOT.leave || captives().some(p => p.key === t)) return done(true, `${x.name}의 충성이 ${loyalOf(t)}(으)로 떨어졌습니다`);
  const at = stageById(enemyForces.find(f => f.army.units.includes(t)).at), home = at.links.map(stageById).find(s => s.owner === 'player') || stageById(playerCapital()).owner === 'player' && stageById(playerCapital()) || STAGES.find(s => s.owner === 'player'); leave(t, home.id);
  return done(true, `${x.name}이(가) ${x.foes[0]}군을 떠나 ${home.name}에 왔습니다 — 등용해 보세요`);
}
function exileCheck(key) {   // 추방 가능 여부 → 사유 문자열('' 이면 가능)
  const c = roster.find(c => c.units.includes(key)); if (!c) return '부대에 없습니다';
  return key === rulerKey(playerFaction()) ? '군주' : c.units.filter(namedRosterUnit).length < 2 ? '군단의 마지막 장수' : '';
}
function exileHero(key) {   // 명세 129: 장수를 내보낸다 — 있던 도시(들판이면 가까운 내 도시)의 재야가 된다. 레벨은 남고 장비는 보유로 돌아온다
  const why = exileCheck(key); if (why) return { ok: false, msg: why };
  const P = playerFaction(), c = roster.find(c => c.units.includes(key)), i = c.units.indexOf(key), { item, ...growth } = c.growth[i] || Sim.levelStats(key, 'player', 1), at = isField(stageById(c.at)) ? refuge(P, c.at) || c.at : c.at;
  c.units[i] = c.growth[i] = null; fixCorpsLeader(c); if (item) addItem(item); delete campaign.loyal[key];
  for (const seats of [campaign.office.post, campaign.office.gov]) for (const id of Object.keys(seats)) if (seats[id].k === key) delete seats[id];   // 돌아와도 옛 자리가 살아나지 않는다
  const booked = (campaign.training || []).find(t => t.k === key); if (booked) { campaign.grain[P] = grainOf(P) + booked.p; campaign.training = campaign.training.filter(t => t !== booked); }
  campaign.ronin[key] = { at, cool: campaign.turn + RECRUIT.cool, growth }; saveCampaign();
  return { ok: true, msg: `${Sim.U[key].name}을(를) 추방했습니다 — ${stageById(at).name}의 재야${item ? ` · ${Sim.ITEMS[item].name} 회수` : ''}` };
}
const recruitChance = (key, f) => Math.min(RECRUIT.max, RECRUIT.base + (roninFaction(key) === f ? RECRUIT.kin : 0) + 0.03 * (courtOf(f).post.tut || 0));
function recruitCheck(key, P = playerFaction()) {   // 플레이어 등용 가능 여부 → 사유 문자열('' 이면 가능)
  const r = campaign.ronin?.[key]; if (!r || heroCorpsRef(key)) return '이미 다른 곳에 있습니다';
  if (stageFaction(stageById(r.at)) !== P) return `${stageById(r.at).name}을(를) 차지해야 합니다`;
  if (r.cool > campaign.turn) return `다시 찾아가려면 ${r.cool - campaign.turn}턴`;
  if (grainRoom(P, RECRUIT.cost) < 1) return `군량 부족 (−${RECRUIT.cost})`;
  if (roster.every(c => c.units.every(Boolean)) && roster.length >= ROSTER_MAX) return '군단에 빈 자리가 없습니다';
  return '';
}
function recruitRonin(key) {   // 플레이어 등용 시도: 군량을 쓰고 확률로 합류, 실패하면 대기
  const P = playerFaction(), why = recruitCheck(key, P); if (why) return { ok: false, msg: why };
  const r = campaign.ronin[key], name = Sim.U[key].name, p = recruitChance(key, P); spendGrain(P, RECRUIT.cost);
  if (custodyRoll('ronin|' + key + '|' + r.cool) < p && placeCustodyHero({ key, growth: r.growth || Sim.levelStats(key, 'player', 1) }, P, null, r.at)) {
    delete campaign.ronin[key]; campaign.notice = `${name} 등용 성공! ${stageById(r.at).name}의 군단에 합류했다.`; return { ok: true, msg: `${name} 등용 성공 (${Math.round(p * 100)}%)` };
  }
  r.cool = campaign.turn + RECRUIT.cool; return { ok: false, msg: `${name}이(가) 거절했습니다 (${Math.round(p * 100)}%) — ${RECRUIT.cool}턴 뒤 다시` };
}
function aiRecruitStep() {   // 턴 진행: AI 세력은 자기 도시의 재야를 턴마다 확률로 등용한다 (군량 여유가 있을 때)
  const lines = [];
  for (const r of roninList()) {
    const f = r.stage.owner === 'enemy' ? r.stage.faction : null; if (!f || !FACTIONS.includes(f) || factionDead(f) || grainRoom(f, RECRUIT.cost) < 1) continue;
    if (custodyRoll('aironin|' + r.key) >= RECRUIT.ai + (roninFaction(r.key) === f ? RECRUIT.aiKin : 0)) continue;
    spendGrain(f, RECRUIT.cost);
    if (placeCustodyHero({ key: r.key, growth: r.growth || enemyGrowth(r.key) }, f, null, r.at)) { delete campaign.ronin[r.key]; lines.push(`${Sim.U[r.key].name} → ${f}군 등용(${r.stage.name})`); }
  }
  if (lines.length) aiNews('B', '재야 등용', lines, true, '세력 소식');
  return lines;
}
function heroDebuts() {   // 명세85: 등장 시기가 된 장수는 자기 세력 수도로 합류한다 (세력이 멸망했으면 나오지 않음). 한 번만 처리
  const done = campaign.debuted ||= [], lines = [];
  for (const [f, list] of Object.entries(FACTION_HEROES)) for (const key of list) {
    if (done.includes(key) || debutTurn(key) <= 1 || debutTurn(key) > campaign.turn) continue;
    if (campaign.prisoners.concat(campaign.hostages || []).some(p => p.key === key)) { done.push(key); continue; }   // 재야로 먼저 등용됐다가 포로·인질이 된 장수는 다시 나오지 않는다 (둘이 되면 저장이 열리지 않았다)
    const ronin = campaign.ronin?.[key], cap = f === playerFaction() ? playerCapital() : campaignCapital(f), st = stageById(cap);
    if (factionDead(f) || !st || stageFaction(st) !== f) { if (!ronin) done.push(key); continue; }   // 재야는 세력이 없어져도 재야로 남는다
    done.push(key); const growth = ronin?.growth || (f === playerFaction() ? Sim.levelStats(key, 'player', 1) : enemyGrowth(key));
    if (placeCustodyHero({ key, growth }, f, null, cap)) { lines.push(`${Sim.U[key].name} → ${f}군 합류`); if (ronin) delete campaign.ronin[key]; }
  }
  if (lines.length) { (campaign.digest ||= []).push({ title: '장수 등장', line: lines.join(' · ') }); if (lines.some(t => t.endsWith(playerFaction() + '군 합류'))) campaign.notice = lines.filter(t => t.endsWith(playerFaction() + '군 합류')).join(' · ') + '! ' + (campaign.notice || ''); }
  return lines;
}
function custodyAction(key, action) {
  const p = campaign.prisoners.find(p => p.key === key); if (!p) return false;
  const name = Sim.U[key].name, owner = p.owner;
  if (action === 'hold') { p.status = 'held'; campaign.custodyNews.push(owner + '군이 ' + name + '을(를) 포로로 수용했습니다.'); return true; }
  if (action === 'execute') {
    campaign.prisoners.splice(campaign.prisoners.indexOf(p), 1); campaign.fallen.push(key);
    campaign.custodyNews.push(owner + '군이 ' + name + '을(를) 처형했습니다.'); resolveSuccession(new Set([key])); return true;
  }
  if (action !== 'recruit' || p.lastAttempt === campaign.turn) return false;
  p.lastAttempt = campaign.turn;
  const at = custodyCorps(p.heldBy)?.at || p.at;
  if (custodyRoll('recruit|' + key) < recruitmentChance(p) && placeCustodyHero(p, owner, p.heldBy, at)) {
    campaign.prisoners.splice(campaign.prisoners.indexOf(p), 1); campaign.custodyNews.push(owner + '군이 ' + name + ' 투항에 성공했습니다.');
    resolveSuccession(new Set([key]), '이탈'); return true;
  }
  p.failed = true; campaign.custodyNews.push(owner + '군의 ' + name + ' 투항이 실패했습니다. 이번 턴 재시도 불가.'); return false;
}
function autoCustody(p, fresh = false) {
  if (fresh && custodyRoll('execute|' + p.key) < 0.15) custodyAction(p.key, 'execute');
  else if (!custodyAction(p.key, 'recruit') && campaign.prisoners.includes(p)) p.status = 'held';
}
function recordHeroFate(info) {
  if (campaign.fallen.includes(info.key) || campaign.prisoners.some(p => p.key === info.key)) return false;
  detachHero(info.key);
  const name = Sim.U[info.key].name;
  if (!info.captured || !FACTIONS.includes(info.owner) || info.owner === info.origin) {
    campaign.fallen.push(info.key); campaign.custodyNews.push(info.origin + '군 ' + name + '이(가) 전사했습니다.'); resolveSuccession(new Set([info.key])); return true;
  }
  const p = { key: info.key, origin: info.origin, owner: info.owner, originRef: info.originRef, home: info.home, heldBy: info.heldBy, at: info.at, growth: { ...info.growth }, turn: campaign.turn, lastAttempt: -1, failed: false, status: 'pending' };
  campaign.prisoners.push(p); campaign.custodyNews.push(info.origin + '군 ' + name + '이(가) ' + info.owner + '군에 포박되었습니다.');
  if (p.owner !== playerFaction()) autoCustody(p, true); return true;
}
function processCustodyTurn() {
  for (const p of [...campaign.prisoners]) {
    if (p.turn >= campaign.turn) continue;
    const own = s => s && stageFaction(s) === p.origin;
    const home = own(stageById(p.home)) ? p.home : STAGES.find(s => own(s) && s.id === campaignCapital(p.origin))?.id || STAGES.find(own)?.id;
    if (home && custodyRoll('escape|' + p.key) < 0.05 && placeCustodyHero(p, p.origin, p.originRef, home)) {
      campaign.prisoners.splice(campaign.prisoners.indexOf(p), 1); campaign.custodyNews.push(Sim.U[p.key].name + '이(가) 탈출하여 ' + p.origin + '군 ' + stageById(home).name + '(으)로 복귀했습니다.'); continue;
    }
    if (p.owner !== playerFaction()) autoCustody(p);
  }
}
function aiHeroFates(b) {
  if (b.custodyDone) return; b.custodyDone = true;
  const cases = [];
  for (const [ids, faction] of [[b.aIds, b.att], [b.dIds, b.def]]) for (const f of aiForcesOf(ids)) for (let i = 0; i < f.army.units.length; i++) {
    const key = f.army.units[i], rate = faction === b.winner ? b.lossW : b.lossL;
    if (!namedRosterUnit(key) || isHurt(key) || custodyRoll('casualty|' + b.stage + '|' + key) >= rate) continue;
    const owner = faction === b.att ? b.def : b.att;
    cases.push({ key, origin: forceFaction(f), originRef: 'e:' + f.id, home: f.home || f.at, at: b.stage, owner, heldBy: custodyHolder(owner, b.stage), captured: custodyRoll('capture|' + b.stage + '|' + key) < 0.5, growth: { ...(f.army.growth[i] || enemyGrowth(key)) } });
  }
  for (const c of cases) { const w = c.captured ? 0 : Sim.woundRoll(c.key, custodyRoll('wound|' + c.key), custodyRoll('stage|' + c.key)); if (w) hurtHero(c.key, w); else recordHeroFate(c); }
  for (const f of aiForcesOf(b.winner === b.att ? b.dIds : b.aIds)) seizeWounded(f, b.winner, b.stage);
}
function drawCustody() {
  const list = pendingPrisoners(), manage = list.length > 0, CN = mb(5, 4), rp = mb(92, 104), lines = manage ? [] : turnSummary ? turnSummary.lines : campaign.custodyNews, shown = manage ? Math.min(CN, list.length) : Math.min(9, lines.length), ph = Math.min(680, Math.max(300, (manage ? 210 : 180) + shown * (manage ? rp : 48))), fy = 20 + ph - mb(74, 92);
  ctx.fillStyle = COLORS.ink; ctx.fillRect(0, 0, VW, VH); panel(20, 20, 1240, ph, COLORS.gold, 3);
  label(turnSummary && !manage ? `${turnSummary.turn}턴 요약 · ${campaignDate(turnSummary.turn)}` : manage ? '전투 후 포로 처우 결정' : '장수 전사·부상·포로 일괄 보고', 50, 58, 27, COLORS.gold);
  drawUnitIcon(manage && list[0] ? list[0].key : rulerKey(playerFaction()), 1100, 36, 92, 96);
  if (!manage) {
    const pages = Math.max(1, Math.ceil(lines.length / 9)); custodyPage = Math.max(0, Math.min(custodyPage, pages - 1));
    lines.slice(custodyPage * 9, custodyPage * 9 + 9).forEach((line, i) => label(line, 52, 132 + i * 48, line.startsWith('■') ? 22 : 19, line.startsWith('■') ? COLORS.gold : COLORS.silver));
    if (pages > 1) { button('custody:prev', 52, fy, 150, tb(46), '◀ 이전', false); button('custody:next', 220, fy, 150, tb(46), '다음 ▶', false); label((custodyPage + 1) + '/' + pages, 420, fy + mb(24, 43), 18, COLORS.silver); }
    button('custody:report-close', 1030, fy, 190, tb(46), '확인', true, 20); return;
  }
  const pages = Math.max(1, Math.ceil(list.length / CN)); custodyPage = Math.max(0, Math.min(custodyPage, pages - 1));
  label('투항 확률은 억류 기간에 따라 상승 · 실패한 턴에는 처형·포로만 선택 가능', 50, 98, 18, COLORS.silver2);
  list.slice(custodyPage * CN, custodyPage * CN + CN).forEach((p, i) => {
    const y = 130 + i * rp, holder = custodyCorps(p.heldBy), holderName = holder ? (holder.army ? holder.army.name : corpsName(holder)) : p.owner + '군 수용소';
    panel(40, y, 1200, mb(82, 96), COLORS.silver2, 1); drawUnitIcon(p.key, 56, y + 6, 64, mb(70, 84));
    label(Sim.U[p.key].name + ' · ' + p.origin + '군 · 억류 ' + (campaign.turn - p.turn) + '턴', 132, y + mb(24, 28), 21, COLORS.gold, 'left', 516);
    label(holderName + ' 포로 · Lv' + p.growth.lv, 132, y + mb(56, 68), 16, COLORS.silver, 'left', 516);
    const by = y + mb(17, 5), bh = tb(48);
    button('custody:execute:' + p.key, 656, by, 170, bh, '처형', false, 20);
    button('custody:hold:' + p.key, 846, by, 170, bh, '포로', false, 20);
    if (p.lastAttempt === campaign.turn) { panel(1036, by, 170, bh, COLORS.dim, 1); label('투항 실패', 1121, by + bh / 2, 18, COLORS.dim, 'center'); }
    else button('custody:recruit:' + p.key, 1036, by, 170, bh, '투항 ' + Math.round(recruitmentChance(p) * 100) + '%', true, 20);
  });
  if (pages > 1) { button('custody:prev', 52, fy, 150, tb(46), '◀ 이전', false); button('custody:next', 220, fy, 150, tb(46), '다음 ▶', false); label((custodyPage + 1) + '/' + pages, 420, fy + mb(24, 43), 18, COLORS.silver); }
  label('남은 처우 ' + list.length + '명', 1080, fy + mb(24, 43), 20, COLORS.gold);
}
const spareHero = c => (c ? c.units.findIndex((key, i) => i > 0 && namedRosterUnit(key)) : -1);   // 투항병의 새 군단을 맡을 장수의 칸
function applyBattleResults() {
  if (!S || !campaign.battle || S.custodyApplied) return; S.custodyApplied = true;
  eatRations(S.armies.filter(A => A.ration && A.state !== 'support').map(A => A.ration));   // 끝까지 나오지 않은 지원군은 쓰지 않는다
  for (const A of S.armies) if (A.relief && A.forceId != null) aiSupportUsed.add(A.forceId);   // 원군도 한 턴에 한 전투만

  const growthOf = u => ({ lv: u.lv, xp: Math.floor(u.xp), maxHp: u.maxHp, maxMp: u.maxMp, atk: Sim.itemBase(u, 'atk'), df: Sim.itemBase(u, 'df'), ad: Sim.itemBase(u, 'ad'), md: Sim.itemBase(u, 'md'), aa: u.aa, hr: u.hr, sp: u.sp, ar: Sim.itemBase(u, 'ar'), dr: Sim.itemBase(u, 'dr'), item: u.item, sg: u.sg || undefined, ft: Math.round(u.ft) || undefined });   // 아이템 보정은 빼고 저장 (떼면 사라지도록) · 피로는 다음 전투로 이어진다(명세 97 §2)
  const foeFaction = campaign.battle.faction || S.armies.filter(A => A.team === 'enemy' && A.forceId != null).map(A => forceFaction(forceById(A.forceId)))[0];   // 들판은 주인이 없다
  const lost = u => u.dead && !u.wound;   // 부상 장수는 군단에 남는다 (명세 138)
  const fates = S.units.filter(u => lost(u) && namedRosterUnit(u.key)).map(u => {
    const originRef = heroCorpsRef(u.key) || battleCorpsRef(u), origin = custodyFaction(originRef) || (u.originTeam === 'player' ? playerFaction() : foeFaction);
    const captor = u.captor && { army: { corps: u.captor.corps }, forceId: u.captor.forceId };
    const captorRef = captor ? battleCorpsRef(captor) : null, owner = custodyFaction(captorRef) || (u.captor?.team === 'player' ? playerFaction() : foeFaction);
    const heldBy = custodyCorps(captorRef) ? captorRef : custodyHolder(owner, campaign.battle.id);
    return { key: u.key, origin, originRef, home: custodyCorps(originRef)?.home || custodyCorps(originRef)?.at || campaign.battle.id, owner, heldBy, at: campaign.battle.id, captured: !!u.captured, growth: growthOf(u) };
  });
  for (const u of S.units.filter(x => !lost(x) && x.originTeam === 'player')) {
    const corps = roster.find(c => c.id === u.army.corps); if (corps && Number.isInteger(u.rosterSlot)) corps.growth[u.rosterSlot] = growthOf(u);
  }
  for (const u of S.units.filter(x => lost(x) && x.originTeam === 'player')) {
    const corps = roster.find(c => c.id === u.army.corps); if (!corps || !Number.isInteger(u.rosterSlot)) continue; corps.units[u.rosterSlot] = null; corps.growth[u.rosterSlot] = null; if (u.item && !u.captured) campaign.items[u.item] = (campaign.items[u.item] || 0) + 1;
  }
  for (const u of S.units.filter(x => x.army && x.army.ally && lost(x))) { const force = enemyForces.find(f => 'ally:' + f.id === String(u.army.corps)), slot = force ? force.army.units.indexOf(u.key) : -1; if (slot >= 0) { force.army.units.splice(slot, 1); force.army.growth.splice(slot, 1); } }   // 동맹군(아군 편 AI 군단)의 손실도 전략맵 병력에 반영 (군단장 칸은 남긴다)
  { const used = new Set(); for (const u of S.units.filter(x => x.originTeam === 'enemy' && x.team === 'enemy' && !lost(x))) { const force = enemyForces.find(f => f.id === u.forceId); if (!force) continue; const i = force.army.units.findIndex((k, j) => k === u.key && !used.has(force.id + ':' + j)); if (i < 0) continue; used.add(force.id + ':' + i); const g = force.army.growth[i]; if (g && Number.isFinite(g.maxHp)) Object.assign(g, namedRosterUnit(u.key) ? growthOf(u) : { ft: Math.round(u.ft) || undefined }); } }   // 명세 97 §2·133: 적 군단도 피로가, 장수는 경험치까지 이어진다 (성장치가 저장된 칸만 — 빈 칸에 만들면 병사 등급 보정이 빠진다)
  for (const u of S.units.filter(x => x.originTeam === 'enemy' && (lost(x) || x.team === 'player'))) { const force = enemyForces.find(f => f.id === u.forceId); if (!force) continue; const slot = force.army.units.indexOf(u.key); if (slot >= 0) { force.army.units.splice(slot, 1); force.army.growth.splice(slot, 1); } }
  for (const force of enemyForces) if (force.active && !force.army.units.includes(force.army.leader)) { const next = force.army.units.find(key => namedRosterUnit(key)); if (next) { force.army.leader = next; setEnemyRole(force, stageById(force.home) || stageById(force.at), force.role || 'garrison', force.level); } else force.active = false; }   // 군단장이 쓰러져도 군단에 이름 있는 장수가 남아 있으면 이어받고, 없으면 군단이 사라진다
  for (const u of S.units.filter(x => !x.dead && x.originTeam === 'enemy' && x.team === 'player' && !String(x.forceId).startsWith('guard:'))) {
    let corps = roster.find(c => c.units.some((x, i) => !x && i > 0)), slot = corps ? corps.units.findIndex((x, i) => !x && i > 0) : -1;
    if (!corps && roster.length < ROSTER_MAX) {
      const units = Array(Sim.ARMY_MAX).fill(null), growth = Array(Sim.ARMY_MAX).fill(null), newId = Math.max(...roster.map(c => c.id)) + 1;
      if (namedRosterUnit(u.key)) { units[0] = u.key; growth[0] = growthOf(u); slot = -1; }
      else {
        const donor = roster.filter(c => S.armies.some(A => A.team === 'player' && A.corps === c.id)).map(c => ({ c, slot: spareHero(c) })).find(x => x.slot > 0);   // 함께 싸운 군단의 장수만 새 군단을 맡는다
        if (!donor) continue;
        units[0] = donor.c.units[donor.slot]; growth[0] = donor.c.growth[donor.slot]; donor.c.units[donor.slot] = null; donor.c.growth[donor.slot] = null; units[1] = u.key; growth[1] = growthOf(u); slot = -1;
      }
      corps = { id: newId, name: `신규 군단 ${newId}`, at: isField(campaign.battle) ? campaign.from && campaign.invasion ? campaign.from : roster[campaign.corps].at : S.over === 'win' ? campaign.battle.id : refuge(playerFaction(), campaign.battle.id, campaign.from) || roster[campaign.corps].at, target: null, units, growth }; roster.push(corps);
    }
    if (corps && slot >= 0) { corps.units[slot] = u.key; corps.growth[slot] = growthOf(u); }
  }
  for (const f of cityGuards) {
    const units = S.units.filter(u => u.forceId === f.id); if (!units.length) continue;
    const survivors = units.filter(u => !u.dead && !u.fled && u.team === u.originTeam);
    f.army.units = survivors.map(u => u.key); f.army.growth = survivors.map(growthOf); f.active = f.army.units.length > 0;
  }
  fates.forEach(recordHeroFate); for (const u of S.units) if (u.dead && u.wound && namedRosterUnit(u.key)) hurtHero(u.key, u.wound);
  if (S.over && !S.overWhy) for (const A of S.armies) if (A.team === (S.over === 'win' ? 'enemy' : 'player') && A.state !== 'support') { const x = A.forceId != null ? forceById(A.forceId) : roster.find(c => c.id === A.corps) || enemyForces.find(f => 'ally:' + f.id === String(A.corps)); if (x) seizeWounded(x, S.over === 'win' ? playerFaction() : foeFaction, campaign.battle.id); }   // 격파: 후퇴 명령이나 시간 초과로 끝난 전투는 빼고 센다
  roster.forEach(fixCorpsLeader);
}
// 아이템 획득 (명세 12 보강): 전투 승리 시 쓰러뜨린 적에게서 드롭 + 지역 첫 점령 보상. 확률·보상표는 설계 추정.
const DROP_POOL = Object.keys(Sim.ITEMS).filter(k => !Sim.ITEMS[k].unique), DROP_RATE = { soldier: 0.02, captain: 0.15, hero: 0.35 };
const CAPTURE_REWARD = ['ironsword', 'armor', 'bowguard', 'charm', 'seal_ar', 'seal_dr', 'ironsword', 'armor', 'bowguard', 'warsword', 'banner', 'wardrum', 'goldmail', 'tally'];   // 명세 97 §10: 피로·군단장 장비 5종을 뒤에 더한다
const addItem = k => { campaign.items[k] = (campaign.items[k] || 0) + 1; return Sim.ITEMS[k].name; };
function battleDrops() {   // S: 방금 승리한 전투
  const got = []; for (const u of S.units) if (u.originTeam === 'enemy' && u.dead && !u.captured) { const T = Sim.U[u.key], rate = T.generic ? DROP_RATE.soldier : T.name.startsWith('적 ') || T.synthetic ? DROP_RATE.captain : DROP_RATE.hero; if (S.rnd() < rate) got.push(addItem(DROP_POOL[Math.floor(S.rnd() * DROP_POOL.length)])); }
  return got;
}
function captureReward(stage) { if (stage.stage < 2 || campaign.rewarded[stage.id]) return ''; campaign.rewarded[stage.id] = true; return addItem(CAPTURE_REWARD[(stage.stage - 2) % CAPTURE_REWARD.length]); }
// 정찰은 인접 지역, 외교는 상대 세력의 아무 도시에서나 진행한다 (명세 147).
const corpsNear = stage => roster.map((c, i) => ({ c, i })).filter(({ c }) => c.units.some(Boolean) && touches(c.at, stage));
const RELATION_NAME = { neutral: '중립', ally: '동맹', truce: '휴전', war: '전쟁' };
const relationText = faction => { const r = relationOf(faction); return r === INDEP_REL ? '교섭 전' : r.status === 'truce' ? `휴전 ${Math.max(0, r.truceUntil - campaign.turn)}턴` : RELATION_NAME[r.status]; };
// ---- 호감도·성공 확률·제안 (명세 62 A1~A6) ----
const relBetween = (a, b) => a === playerFaction() ? relationOf(b) : b === playerFaction() ? relationOf(a) : aiRel(a, b);
const cityCount = f => isLord(f) ? lordStages(f).length : f === playerFaction() ? STAGES.filter(s => s.owner === 'player').length : STAGES.filter(s => s.owner === 'enemy' && s.faction === f).length;
const commonEnemy = (a, b) => FACTIONS.some(t => t !== a && t !== b && !factionDead(t) && relBetween(a, t).status === 'war' && relBetween(b, t).status === 'war');
function addAffinity(a, b, delta, why) {   // 호감도 변경은 모두 여기를 지난다: -100..100 으로 자르고, 사유가 있으면 최근 변화로 기록하며, 단계가 바뀌면 소식을 낸다
  const key = pairKey(a, b), A = campaign.affinity; if (A && !(key in A) && (isLord(a) || isLord(b))) A[key] = affinityOf(a, b); if (!A || !(key in A) || !delta) return 0;
  const before = A[key]; if (Math.abs(before + delta) > Math.abs(before)) { const x = delta / (Math.abs(before) > 90 ? 8 : Math.abs(before) > 80 ? 4 : Math.abs(before) > 60 ? 2 : 1), base = Math.trunc(x); delta = base + (aiRoll('aff|' + key + '|' + before + '|' + delta) < Math.abs(x - base) ? Math.sign(x) : 0); }   // 극단으로 더 치우치는 변화는 |A|>60 에서 절반, >80 에서 1/4, >90 에서 1/8 (소수는 결정적 확률 반올림이라 ±1 시간 변화도 평균 1/2·1/4 로 이어진다) — 장기전 포화(±100) 완화(설계값)
  A[key] = Math.max(-100, Math.min(100, before + delta)); const d = A[key] - before; if (!d) return 0;
  if (why) campaign.affLast[key] = { turn: campaign.turn, delta: d, why };
  const s0 = affinityStage(before).name, s1 = affinityStage(A[key]).name;
  if (s0 !== s1) { const mine = [a, b].includes(playerFaction()); aiNews(mine ? 'B' : 'C', `${a}군 ↔ ${b}군 관계: ${s0} → ${s1}`, [`호감도 ${before} → ${A[key]}${why ? ' (' + why + ')' : ''}`], d > 0, '외교'); if (mine) (campaign.dipLog ||= []).push(`${a === playerFaction() ? b : a}군 호감도 ${s0} → ${s1}${why ? '(' + why + ')' : ''}`); }
  return d;
}
function diplomacyChance(a, b, action) {   // a 가 b 에게 휴전·동맹을 제안할 때 성공률(%) — 하한 5, 상한 휴전 90·동맹 85
  const key = pairKey(a, b), A = affinityOf(a, b), C = commonEnemy(a, b) ? (action === 'ally' ? 25 : 15) : 0, rho = cityCount(b) / Math.max(1, cityCount(a)), F = DIP_CHANCE.fatigue * ((campaign.truceStreak || {})[key] || 0), T = a === playerFaction() ? goodwillBonus(b) : 0, H = a === playerFaction() && hostagesOf(b).some(h => h.kind === 'hostage') ? GIFT.hostage.allyBonus : 0;   // T: 조공·송환 뒤 휴전 성공률 보너스, H: 인질 체류 중 동맹 성공률 보너스 (명세 72)
  const W = rho >= 2 ? -12 : rho >= 1.25 ? -5 : rho >= 0.8 ? 0 : rho >= 0.5 ? 5 : 10;
  if (action === 'ally') return Math.max(DIP_CHANCE.min, Math.min(DIP_CHANCE.maxAlly, DIP_CHANCE.ally + 0.8 * (A - 10) + C + W + H));
  return Math.max(DIP_CHANCE.min, Math.min(DIP_CHANCE.maxTruce, (relBetween(a, b).status === 'war' ? DIP_CHANCE.truceWar : DIP_CHANCE.truceOther) + 0.6 * A + C + W - F + T));
}
function allyAllowed(a, b) {   // 동맹 조건: 중립·휴전이고 호감도 +30 이상, 또는 휴전 10턴 이상 지속 + 호감도 +10 이상
  const r = relBetween(a, b), A = affinityOf(a, b); if (!['neutral', 'truce'].includes(r.status)) return false;
  return A >= 30 || r.status === 'truce' && A >= 10 && campaign.turn - (r.truceSince ?? r.since ?? r.truceUntil - 20) >= 10;
}
function diplomacyOption(a, b, action) {   // {ok, p(%), why}: 버튼 활성 여부·성공률·불가 이유
  const st = relBetween(a, b).status, cool = a === playerFaction() ? (campaign.dipCool || {})[b] || 0 : (campaign.aiCool || {})[pairKey(a, b)] || 0;
  if (factionDead(b)) return { ok: false, p: 0, why: '멸망한 세력' };
  if (action === 'war') return st === 'war' ? { ok: false, p: 0, why: relBetween(a, b) === INDEP_REL ? '이미 공격할 수 있는 상대' : '이미 전쟁 중' } : { ok: true, p: 100, cost: WAR_COST[st] || 5 };
  if (cool > campaign.turn) return { ok: false, p: 0, why: `다음 외교 가능: ${cool - campaign.turn}턴 후` };
  let why = '';
  if (action === 'truce') { if (st === 'ally') why = '동맹 중에는 휴전이 필요 없습니다'; else if (st === 'truce' && relBetween(a, b).truceUntil - campaign.turn > 5) why = `휴전 ${relBetween(a, b).truceUntil - campaign.turn}턴 남음 — 5턴 이하에서 갱신`; else if (st !== 'war' && ((campaign.truceStreak || {})[pairKey(a, b)] || 0) >= TRUCE_RULE.maxRenew) why = `연속 휴전 한도(${TRUCE_RULE.maxRenew}회) — 전투 뒤 다시`; }
  else if (st === 'ally') why = '이미 동맹'; else if (st === 'war') why = isLord(b) ? '휴전을 먼저 맺어야 합니다' : '전쟁 중에는 동맹 불가'; else if (!allyAllowed(a, b)) why = '호감도 +30 이상 또는 휴전 10턴 후(+10 이상)';
  return why ? { ok: false, p: 0, why } : { ok: true, p: diplomacyChance(a, b, action) };
}
function proposeDiplomacy(target, action) {   // 플레이어 제안: 성공 확률 판정 → 성립(setDiplomacy)·거절(호감도 하락·3턴 쿨다운). 같은 턴 같은 제안은 결과가 같다(aiRoll)
  const P = playerFaction(), opt = diplomacyOption(P, target, action); if (!opt.ok) return { ok: false, blocked: opt.why };
  const was = relationOf(target).status, before = affinityOf(P, target);
  if (action === 'war') { addAffinity(P, target, -opt.cost, was === 'ally' ? '동맹 파기' : was === 'truce' ? '휴전 파기' : '선전포고'); setDiplomacy(target, 'war', false, [`호감도 ${before} → ${affinityOf(P, target)} (${affinityStage(affinityOf(P, target)).name})`]); (campaign.truceStreak ||= {})[pairKey(P, target)] = 0; return { ok: true, war: true, before, after: affinityOf(P, target) }; }
  if (aiRoll('dip|' + target + '|' + action) * 100 < opt.p) {
    if (action === 'truce' && was === 'truce') { const k = pairKey(P, target); (campaign.truceStreak ||= {})[k] = (campaign.truceStreak[k] || 0) + 1; }
    addAffinity(P, target, action === 'truce' ? 5 : 10, action === 'truce' ? '휴전 성립' : '동맹 성립'); if (action === 'truce' && was === 'truce') addAffinity(P, target, -TRUCE_RULE.renewCost * campaign.truceStreak[pairKey(P, target)], '연속 휴전 갱신'); setDiplomacy(target, action, false, [`성공률 ${Math.round(opt.p)}% · 호감도 ${before} → ${affinityOf(P, target)} (${affinityStage(affinityOf(P, target)).name})`]); return { ok: true, chance: opt.p, before, after: affinityOf(P, target) };
  }
  addAffinity(P, target, action === 'truce' ? -2 : -4, '제안 거절'); (campaign.dipCool ||= {})[target] = campaign.turn + 3; diplomacyView = null;
  showDiplomacyResult('외교 거절', [`${target}군이 ${action === 'truce' ? '휴전' : '동맹'} 제안을 거절했습니다. (성공률 ${Math.round(opt.p)}%)`, `호감도 ${before} → ${affinityOf(P, target)} (${affinityStage(affinityOf(P, target)).name})`, '다음 외교는 3턴 뒤부터 가능합니다.'], false, '외교');
  return { ok: false, refused: true, chance: opt.p };
}
// ---- 호감도 올리기 (명세 72): 선물·조공·사절·포로 송환·인질·원군 보상. 수치는 모두 설계값. 끄는 값 GIFT.on=false ----
const GIFT = { on: true, ceil: 25, coolGift: 3, coolTribute: 6, coolEnvoy: 6, coolHostage: 15, windowTurns: 10, windowCap: 15, small: { cost: 30, gain: 5 }, large: { cost: 70, gain: 10 },
  tribute: { cost: 60, mul: 1.5, max: 120, reset: 12, gain: 6, until: 6, bonus: 10, rho: 1.5 }, envoy: { turns: 2, gain: 7, risk: 0.15, riskA: -10 }, ret: { gain: 12, bonus: 10, until: 3 },
  hostage: { turns: 10, gain: 8, tick: 2, tickCap: 5, allyBonus: 10, pressure: 0.3, max: 2 }, aid: { gain: 5, cool: 3 } };
const GIFT_PAIR_MUL = [['공손찬', '원소', 0.5], ['여포', '조조', 0.5], ['원소', '조조', 0.5], ['원소', '장양', 0.75], ['여포', '원소', 0.75], ['여포', '유비', 0.75], ['공손도', '원소', 0.75]].reduce((o, [a, b, m]) => (o[pairKey(a, b)] = m, o), {});
const AI_GIFT = { on: false, every: 6, cost: 40, gain: 5, minGrain: 120, toPlayer: false };   // AI 끼리 조공(약세→강세). 기본 끔 — 명세 65 군량 소비 지표를 흐리지 않도록 확정 뒤에 켠다
let diplomacyTab = 'talk', upliftSel = null, upliftPick = false, upliftPage = 0, upliftPickPage = 0;
const envoyMul = k => ({ SS: 1.3, S: 1.15, A: 1.15, B: 1 })[Sim.GRADE[k]] ?? 0.85, returnMul = k => ({ SS: 1.5, S: 1.25, A: 1.25 })[Sim.GRADE[k]] ?? 1;
const wealthMul = g => g <= 100 ? 1 : g <= 160 ? 0.75 : 0.5, wealthName = g => g <= 100 ? '궁핍' : g <= 160 ? '보통' : '풍족';
const giftRecent = key => ((campaign.giftLog || {})[key] || []).filter(([t]) => campaign.turn - t < GIFT.windowTurns);
const hostagesOf = f => (campaign.hostages || []).filter(h => h.to === f);
const goodwillList = f => ((campaign.goodwill || {})[f] || []).filter(g => g.until > campaign.turn);
const goodwillBonus = f => Math.min(15, goodwillList(f).reduce((n, g) => n + g.bonus, 0));
function chanceWith(P, t, action, dA) {   // 호감도가 dA 만큼 바뀐다고 가정한 성공률 (미리보기용, 상태는 되돌린다)
  const key = pairKey(P, t), old = affinityOf(P, t); campaign.affinity[key] = Math.max(-100, Math.min(100, old + dA));
  try { return diplomacyChance(P, t, action); } finally { campaign.affinity[key] = old; }
}
function giftGain(P, t, base, flat) {   // 선물: 기본 × 쌍 배율 × 부유도 × 연속 감쇠 (최소 1) → 친선 상한 25·10턴 창 한도 +15 로 자른다. 조공(flat)은 배율·감쇠 없음
  const key = pairKey(P, t), A = affinityOf(P, t), rec = giftRecent(key), n = rec.length, used = rec.reduce((s, [, d]) => s + d, 0);
  const raw = flat ? base : Math.max(1, Math.round(base * Math.min(GIFT_PAIR_MUL[key] ?? 1, A <= -35 ? 0.5 : 1) * wealthMul(grainOf(t)) * (1 - 0.25 * Math.min(n, 3))));
  const room = GIFT.windowCap - used, ceilRoom = GIFT.ceil - A;
  return { gain: Math.max(0, Math.min(raw, ceilRoom, room)), raw, room, ceilRoom, wait: rec.length ? Math.max(1, rec[0][0] + GIFT.windowTurns - campaign.turn) : 0 };
}
function giftAfford(P, cost) { const up = campaign.econLog[P]?.upkeep || 0; return grainOf(P) - up - cost >= ECON.warn ? '' : `군량 부족(필요 ${cost + up + ECON.warn}, 가용 ${grainOf(P)})`; }
// ── 훈련 (명세 83): 군량을 내고 장수 경험치를 산다. 확정 즉시 차감·같은 턴 해제 시 환불·진행하기 맨 앞에 지급 ──
const trainXp = (lv, f = playerFaction()) => Math.round(TRAIN.gain(lv) * (1 + 0.06 * (courtOf(f).post.sec || 0)));   // 상서령 가산
const AI_TRAIN = { keep: 0.5, battle: 75 };   // 명세 125: keep: AI 는 창고의 이 비율을 넘는 군량으로만 훈련한다 / battle: 화면 없이 치른 전투 한 번의 경험치 (실제 전투의 장수 1인 중앙값 76)
const aiHeroesOf = fs => fs.filter(f => f.active && f.role !== 'garrison').flatMap(f => f.army.units.map((key, i) => ({ key, g: f.army.growth[i] }))).filter(h => namedRosterUnit(h.key) && h.g);
function aiTrainStep() {   // 턴 진행: AI 세력도 플레이어와 같은 비용·경험치·인원으로 레벨이 낮은 장수부터 훈련한다
  for (const f of FACTIONS) {
    if (f === playerFaction() || factionDead(f) || campaign.famine[f]) continue; let n = 0;
    for (const { key, g } of aiHeroesOf(enemyForces.filter(x => forceFaction(x) === f)).sort((a, b) => a.g.lv - b.g.lv || (a.g.xp || 0) - (b.g.xp || 0))) {
      const cost = TRAIN.cost(g.lv); if (n >= TRAIN.max || g.lv >= TRAIN.maxLv || giftAfford(f, cost) || grainOf(f) - cost < storeCap(f) * AI_TRAIN.keep) break;
      spendGrain(f, cost); Sim.trainGain(key, g, trainXp(g.lv, f), 'enemy'); n++;
    }
  }
}
function trainRows() { return rosterHeroes().map(h => { const g = roster[h.ci].growth[h.slot], lv = Math.max(1, Math.min(Sim.MAX_LEVEL, Math.floor(g && g.lv) || 1)); return { ...h, lv, xp: (g && g.xp) || 0, need: Sim.XP_NEED(lv), cost: TRAIN.cost(lv), gain: trainXp(lv), locked: lv >= TRAIN.maxLv }; }); }
function trainCheck(sel, rows = trainRows()) {   // sel: 훈련시킬 장수 키 Set → { n, total(예약분+신규 군량), net(이번에 더 내는 군량, 음수면 환불), why(앞선 사유 하나) }
  const P = playerFaction(), held = new Map((campaign.training || []).map(t => [t.k, t.p])), byKey = new Map(rows.map(r => [r.key, r]));
  let fresh = 0, add = 0, kept = 0, freed = 0;
  for (const [k, p] of held) if (sel.has(k)) kept += p; else freed += p;
  for (const k of sel) if (!held.has(k) && byKey.has(k)) { fresh++; add += byKey.get(k).cost; }
  const net = add - freed, why = [...sel].some(k => byKey.has(k) && byKey.get(k).locked) ? '최대 레벨 — 더 훈련할 수 없습니다' : fresh && (campaign.famine[P] || 0) > 0 ? '기근 중 — 훈련할 수 없습니다' : sel.size > TRAIN.max ? `이번 턴 훈련은 최대 ${TRAIN.max}명까지` : net > 0 ? giftAfford(P, net) : '';
  return { n: sel.size, fresh, total: kept + add, net, freed, add, why };
}
function trainConfirm(sel) {   // 통과하면 군량을 맞춰 내고(해제분 환불·신규분 차감) 예약을 바꾼다. 실패하면 사유 문자열을 돌려주고 아무것도 바꾸지 않는다. spendGrain 은 쓰지 않는다(보충 지출 표시와 섞이지 않게)
  const rows = trainRows(), c = trainCheck(sel, rows); if (c.why) return c.why;
  const P = playerFaction(), kept = new Map((campaign.training || []).filter(t => sel.has(t.k)).map(t => [t.k, t.p]));
  campaign.grain[P] = grainOf(P) - c.net; campaign.training = rows.filter(r => sel.has(r.key)).map(r => ({ k: r.key, p: kept.has(r.key) ? kept.get(r.key) : r.cost })).concat([...kept].filter(([k]) => !rows.some(r => r.key === k)).map(([k, p]) => ({ k, p })));   // 목록에 없는 장수(불러온 뒤 인질이 된 예약)의 지불액은 지우지 않는다 — 진행하기에서 환불
  campaign.notice = campaign.training.length ? `훈련 예약 ${campaign.training.length}명 · 군량 −${c.total} — 진행하기를 누르면 경험치를 얻습니다` : `훈련 예약을 모두 취소했습니다 (군량 +${c.freed})`; return '';
}
function processTraining() {   // endCampaignTurn 맨 앞: 예약 장수에게 경험치 지급(획득량은 실행 시점 레벨 기준). 장수가 없으면 지불액 환불
  const list = campaign.training || []; if (!list.length) return;
  const P = playerFaction(), news = []; let n = 0, spent = 0;
  for (const { k, p } of list) {
    const h = rosterHeroes().find(x => x.key === k), name = Sim.U[k] ? Sim.U[k].name : k, g0 = h && roster[h.ci].growth[h.slot];
    if (!h || (g0 && g0.lv >= TRAIN.maxLv)) { campaign.grain[P] = grainOf(P) + p; const why = !h ? ((campaign.prisoners || []).some(x => x.key === k) ? '포로' : (campaign.fallen || []).includes(k) ? '전사' : '부대 밖') : '최대 레벨'; news.push(`  ${name} 훈련 취소 — ${why} (군량 +${p} 환불)`); continue; }
    const g = roster[h.ci].growth[h.slot] ||= { ...Sim.levelStats(k, 'player', 1), xp: 0 }, r = Sim.trainGain(k, g, trainXp(Math.max(1, g.lv || 1)), 'player'); n++; spent += p;
    news.push(r.to > r.from ? `  ${name} Lv${r.from} → Lv${r.to} (${r.ms.map(m => `${m.name}: ${Sim.MILESTONES.find(x => x.lv === m.lv).text(k)}`).join(' · ')})`.replace(' ()', '') + (n => n.length > Sim.growNodes(k, r.from).length ? ` · ${n.length}차 병종 ${n.pop().name}` : '')(Sim.growNodes(k, r.to)) + (r.to >= Sim.MAX_LEVEL ? ' · 최대 레벨' : '') : `  ${name} +${r.add} 경험 (${g.xp}/${Sim.XP_NEED(g.lv)})`);
  }
  campaign.trainNews = [n ? `■ 훈련 — ${n}명 · 군량 −${spent}` : '■ 훈련 — 실행된 훈련 없음', ...news]; campaign.training = [];
}
const tributeCost = t => { const s = (campaign.tributeStreak || {})[t], n = s && campaign.turn - s.last < GIFT.tribute.reset ? s.n : 0; return Math.min(GIFT.tribute.max, Math.round(GIFT.tribute.cost * Math.pow(GIFT.tribute.mul, n))); };
const upliftHeroes = () => rosterHeroes().filter(x => x.slot !== 0 && !(campaign.hostages || []).some(h => h.key === x.key)).map(x => ({ ...x, name: Sim.U[x.key].name, grade: Sim.GRADE[x.key] || '-', corps: corpsName(roster[x.ci]) }));
const upliftPrisoners = t => (campaign.prisoners || []).filter(p => p.owner === playerFaction() && p.origin === t);
function upliftOptions(t) {   // 선택지 6개의 {id, name, cost, gainText, ok, why, lines}. 불가 사유는 우선순위(멸망·관계·군량·쿨다운·한도·상한·대상) 중 가장 앞선 하나만
  const P = playerFaction(), st = relationOf(t).status, key = pairKey(P, t), A = affinityOf(P, t), dead = factionDead(t), cool = (campaign.giftCool || {})[key] || 0, ec = campaign.envoyCool || {}, turn = campaign.turn, out = [];
  const first = (...r) => (r.find(([bad]) => bad) || [0, ''])[1];
  const preview = (g, extra = '') => { const s1 = affinityStage(A + g).name, s0 = affinityStage(A).name, tp = Math.round(chanceWith(P, t, 'truce', g)), t0 = Math.round(diplomacyChance(P, t, 'truce')); return [`호감도 +${g} (${s0}${s0 === s1 ? '' : ' → ' + s1}) · 휴전 ${t0}% → ${tp}%${extra}`]; };
  const gift = (id, name, d) => {
    const g = giftGain(P, t, d.gain), why = first([dead, '멸망한 세력'], [!isLord(t) && st === 'war', '전쟁 중 — 휴전 제안, 조공(항복금), 포로 송환만 가능'], [giftAfford(P, d.cost), giftAfford(P, d.cost)], [cool > turn, `다음 선물 가능: ${cool - turn}턴 후`], [g.room <= 0, `10턴 한도(+${GIFT.windowCap}) 도달 — ${g.wait}턴 뒤`], [g.ceilRoom <= 0, `이미 충분히 우호적 — 선물로는 +${GIFT.ceil} 까지`]);
    out.push({ id, name, cost: `군량 ${d.cost}`, gainText: why ? '—' : `+${g.gain}`, ok: !why, why, gain: g.gain, lines: why ? [] : [...preview(g.gain), `군량 −${d.cost} · 받는 쪽 군량 ${wealthName(grainOf(t))} · 다음 선물 ${GIFT.coolGift}턴 뒤`] });
  };
  gift('gift_s', '선물(소)', GIFT.small); gift('gift_l', '선물(대)', GIFT.large); if (isLord(t)) return out;   // 독립 군주에게는 선물만
  { const c = tributeCost(t), g = giftGain(P, t, GIFT.tribute.gain, true), rho = cityCount(t) / Math.max(1, cityCount(P));
    const why = first([dead, '멸망한 세력'], [st === 'ally', '동맹 중에는 조공이 필요 없습니다'], [rho < GIFT.tribute.rho, `상대 도시가 우리의 ${GIFT.tribute.rho}배 이상일 때만 (지금 ${rho.toFixed(1)}배)`], [giftAfford(P, c), giftAfford(P, c)], [cool > turn, `다음 선물·조공 가능: ${cool - turn}턴 후`], [g.room <= 0, `10턴 한도(+${GIFT.windowCap}) 도달 — ${g.wait}턴 뒤`], [g.ceilRoom <= 0, `이미 충분히 우호적 — 조공으로는 +${GIFT.ceil} 까지`]);
    out.push({ id: 'tribute', name: '조공', cost: `군량 ${c}`, gainText: why ? '—' : `+${g.gain}`, ok: !why, why, gain: g.gain, lines: why ? [] : [...preview(g.gain, ` (+평화 효과 휴전 성공률 +${GIFT.tribute.bonus}%p)`), `군량 −${c} (연속 시 비용 상승, ${GIFT.tribute.reset}턴 쉬면 초기화) · ${GIFT.tribute.until}턴 동안 선전포고 없음${st === 'war' ? ' · 전쟁 중이면 휴전 제안 +10%p' : ''}`] }); }
  { const heroes = upliftHeroes(), g = Math.min(GIFT.envoy.gain, GIFT.ceil - A), ec0 = ec[t] || 0;
    const why = first([dead, '멸망한 세력'], [st === 'war', '전쟁 중에는 사절을 보낼 수 없습니다'], [hostagesOf(t).some(h => h.kind === 'envoy'), '이미 사절 파견 중'], [ec0 > turn, `다음 사절 가능: ${ec0 - turn}턴 후`], [GIFT.ceil - A <= 0, `이미 충분히 우호적 — 사절로는 +${GIFT.ceil} 까지`], [!heroes.length, '보낼 수 있는 장수가 없습니다 (군단장 제외)']);
    out.push({ id: 'envoy', name: '사절', cost: `장수 ${GIFT.envoy.turns}턴`, gainText: why ? '—' : `+${Math.round(GIFT.envoy.gain * 0.85)}~${Math.round(GIFT.envoy.gain * 1.3)}`, ok: !why, why, gain: g, lines: why ? [] : [`장수 1명을 ${GIFT.envoy.turns}턴 보내 복귀 때 호감도 +${GIFT.envoy.gain}×등급 배율(0.85~1.3)`, A < GIFT.envoy.riskA ? `※ 냉담 이하 세력이라 억류 위험 ${GIFT.envoy.risk * 100}% — 억류되면 포로가 됩니다` : '억류 위험 없음 (호감도 보통 이상)'] }); }
  { const ps = upliftPrisoners(t), r = ec['ret|' + t] || 0;
    const why = first([dead, '멸망한 세력'], [!ps.length, `${t}군 출신 포로가 없습니다`], [r > turn, '이 세력에는 한 턴에 1명만 송환할 수 있습니다']);
    out.push({ id: 'return', name: '포로 송환', cost: `포로 1명`, gainText: why ? '—' : `+${GIFT.ret.gain}~${Math.round(GIFT.ret.gain * 1.5)}`, ok: !why, why, gain: GIFT.ret.gain, lines: why ? [] : [`포로를 돌려보내 호감도 +${GIFT.ret.gain}×등급 배율(1.0~1.5), 휴전 성공률 +${GIFT.ret.bonus}%p ${GIFT.ret.until}턴`, `대가: 그 장수를 우리 편으로 만들 기회(투항 확률 영구 포기)${st === 'war' ? ' · 전쟁 중이면 돌려보낸 장수가 다시 우리와 싸웁니다' : ''}`] }); }
  { const heroes = upliftHeroes(), h0 = ec['host|' + t] || 0, mine = (campaign.hostages || []).filter(h => h.kind === 'hostage');
    const why = first([dead, '멸망한 세력'], [!['neutral', 'truce'].includes(st), '중립·휴전 상태에서만 보낼 수 있습니다'], [mine.length >= GIFT.hostage.max, `인질은 동시에 ${GIFT.hostage.max}명까지`], [mine.some(h => h.to === t), '이미 인질을 보낸 세력입니다'], [h0 > turn, `다음 인질 가능: ${h0 - turn}턴 후`], [!heroes.length, '보낼 수 있는 장수가 없습니다 (군단장 제외)']);
    out.push({ id: 'hostage', name: '인질', cost: `장수 ${GIFT.hostage.turns}턴`, gainText: why ? '—' : `+${GIFT.hostage.gain}`, ok: !why, why, gain: GIFT.hostage.gain, lines: why ? [] : [`장수를 ${GIFT.hostage.turns}턴 보내 즉시 호감도 +${GIFT.hostage.gain}, 체류 중 ${GIFT.hostage.tick}턴마다 +1(최대 +${GIFT.hostage.tickCap}), 동맹 성공률 +${GIFT.hostage.allyBonus}%p`, '※ 그 세력과 전쟁이 시작되면 인질은 상대의 포로가 됩니다'] }); }
  return out;
}
function heroOut(x, to, kind, turns) {   // 군단에서 장수를 빼 hostages 에 보관 (성장치·자리 보존)
  const c = roster[x.ci], growth = { ...c.growth[x.slot] }; c.units[x.slot] = null; c.growth[x.slot] = null;
  const h = { kind, key: x.key, growth, to, corpsId: c.id, slot: x.slot, since: campaign.turn, until: campaign.turn + turns, gained: 0, captured: false };
  (campaign.hostages ||= []).push(h); return h;
}
function runUplift(t, id, arg) {   // 선택지 실행 — 성공하면 결과 팝업을 띄우고 true. 같은 턴 같은 입력은 같은 결과(aiRoll)
  const P = playerFaction(), opt = upliftOptions(t).find(o => o.id === id); if (!GIFT.on || !opt || !opt.ok) return false;
  const key = pairKey(P, t), A0 = affinityOf(P, t), s0 = affinityStage(A0).name, turn = campaign.turn, log = (campaign.giftLog ||= {});
  const stage = () => { const s1 = affinityStage(affinityOf(P, t)).name; return `${s0}${s0 === s1 ? '' : ' → ' + s1}`; };
  if (id === 'gift_s' || id === 'gift_l' || id === 'tribute') {
    const flat = id === 'tribute', d = id === 'gift_l' ? GIFT.large : id === 'gift_s' ? GIFT.small : { cost: tributeCost(t), gain: GIFT.tribute.gain }, g = giftGain(P, t, d.gain, flat);
    spendGrain(P, d.cost); const got = addAffinity(P, t, g.gain, flat ? '조공' : '선물'); (log[key] ||= []).push([turn, got]); (campaign.giftCool ||= {})[key] = turn + (flat ? GIFT.coolTribute : GIFT.coolGift);
    if (flat) { const s = (campaign.tributeStreak ||= {})[t]; campaign.tributeStreak[t] = { n: (s && turn - s.last < GIFT.tribute.reset ? s.n : 0) + 1, last: turn }; (campaign.goodwill ||= {})[t] = [...goodwillList(t), { until: turn + GIFT.tribute.until, bonus: GIFT.tribute.bonus, peace: true }]; }
    showDiplomacyResult(flat ? '조공 전달' : '선물 전달', [`${t}군이 ${flat ? '조공' : '선물'}을 받았습니다. 호감도 +${got} (${stage()})`, `군량 −${d.cost}`, flat ? `${GIFT.tribute.until}턴 동안 ${t}군은 선전포고하지 않고, 휴전 제안 성공률 +${GIFT.tribute.bonus}%p` : `다음 선물 가능: ${GIFT.coolGift}턴 후`], true, '호감도 올리기');
    (campaign.dipLog ||= []).push(`${t}군에 ${flat ? '조공' : '선물'} (호감도 +${got})`); return true;
  }
  if (id === 'envoy' || id === 'hostage') {
    const x = upliftHeroes().find(h => h.key === arg); if (!x) return false; const name = Sim.U[x.key].name;
    if (id === 'envoy') {
      const h = heroOut(x, t, 'envoy', GIFT.envoy.turns); h.captured = A0 < GIFT.envoy.riskA && aiRoll('env|' + x.key) < GIFT.envoy.risk; (campaign.envoyCool ||= {})[t] = turn + GIFT.coolEnvoy;
      showDiplomacyResult('사절 파견', [`${name}이(가) ${t}군에 사절로 떠났습니다. ${GIFT.envoy.turns}턴 뒤 돌아옵니다.`, A0 < GIFT.envoy.riskA ? `냉담 이하 세력이라 억류될 위험이 있습니다 (${GIFT.envoy.risk * 100}%).` : '복귀 때 호감도가 오릅니다.'], true, '호감도 올리기');
    } else {
      const h = heroOut(x, t, 'hostage', GIFT.hostage.turns); h.gained = 0; const got = addAffinity(P, t, GIFT.hostage.gain, '인질');
      showDiplomacyResult('인질 파견', [`${name}이(가) ${t}군에 인질로 떠났습니다. 호감도 +${got} (${stage()})`, `${GIFT.hostage.turns}턴 동안 체류하며 동맹 성공률이 오르고 선전포고가 늦어집니다.`, `※ ${t}군과 전쟁이 시작되면 ${name}은(는) 포로가 됩니다.`], true, '호감도 올리기');
    }
    return true;
  }
  if (id === 'return') {
    const p = upliftPrisoners(t).find(q => q.key === arg); if (!p) return false;
    const chance = recruitmentChance(p), mul = returnMul(p.key); campaign.prisoners.splice(campaign.prisoners.indexOf(p), 1); (campaign.envoyCool ||= {})['ret|' + t] = turn + 1;
    const city = campaignCapital(t); placeCustodyHero(p, t, p.originRef, city);
    const got = addAffinity(P, t, Math.round(GIFT.ret.gain * mul), '포로 송환'); (campaign.goodwill ||= {})[t] = [...goodwillList(t), { until: turn + GIFT.ret.until, bonus: GIFT.ret.bonus }];
    showDiplomacyResult('포로 송환', [`${Sim.U[p.key].name}을(를) ${t}군에 돌려보냈습니다 (투항 기회 ${Math.round(chance * 100)}% 포기). 호감도 +${got} (${stage()})`, `${GIFT.ret.until}턴 동안 ${t}군 휴전 제안 성공률 +${GIFT.ret.bonus}%p`], true, '호감도 올리기');
    (campaign.dipLog ||= []).push(`${t}군에 ${Sim.U[p.key].name} 송환 (호감도 +${got})`); return true;
  }
  return false;
}
function seizeHostage(h) {   // 전쟁이 시작됐거나 사절이 억류된 경우: 장수가 상대의 포로(held)가 된다
  const P = playerFaction(), cap = campaignCapital(h.to), name = Sim.U[h.key].name;
  campaign.prisoners.push({ key: h.key, origin: P, owner: h.to, originRef: 'p:' + h.corpsId, home: playerCapital(), heldBy: custodyHolder(h.to, cap), at: cap, growth: { ...h.growth }, turn: campaign.turn, lastAttempt: -1, failed: false, status: 'held' });
  (campaign.hostLog ||= []).push(`${name} — ${h.to}군에 억류됨 (${h.kind === 'envoy' ? '사절' : '인질'})`);
  showDiplomacyResult(h.kind === 'envoy' ? '사절 억류' : '인질 억류', [`${name}이(가) ${h.to}군의 포로가 되었습니다.`, h.kind === 'envoy' ? '냉담한 세력에 보낸 사절이 돌아오지 못했습니다.' : `${h.to}군과 전쟁이 시작되어 인질이 포로가 되었습니다.`], false, '호감도 올리기');
}
function returnHeroOf(h) {   // 원래 군단·칸으로 돌려놓는다 (비어 있지 않으면 빈 칸 아무 데나)
  const c = roster.find(x => x.id === h.corpsId); if (c && !c.units[h.slot]) { c.units[h.slot] = h.key; c.growth[h.slot] = { ...h.growth }; return true; }
  return placeCustodyHero({ key: h.key, growth: h.growth }, playerFaction(), 'p:' + h.corpsId, stageById(playerCapital()).id);
}
function hostageStep() {   // 턴 종료(campaign.turn++ 직후): 전쟁 시 억류 → 만료 귀환(+호감도) → 인질 체류 보너스 → 만료 기록 정리
  const P = playerFaction(), keep = [], ev = [];
  for (const h of campaign.hostages || []) {
    const name = Sim.U[h.key].name, dead = factionDead(h.to);
    if (!dead && relationOf(h.to).status === 'war') { seizeHostage(h); continue; }
    if (h.kind === 'hostage' && !dead && h.gained < GIFT.hostage.tickCap && (campaign.turn - h.since) % GIFT.hostage.tick === 0 && campaign.turn <= h.until) { h.gained += addAffinity(P, h.to, 1, '인질 체류') || 0; }
    if (dead || campaign.turn >= h.until) {
      if (h.captured && !dead) { seizeHostage(h); continue; }
      returnHeroOf(h); if (h.kind === 'hostage') (campaign.envoyCool ||= {})['host|' + h.to] = campaign.turn + GIFT.coolHostage; let line = `${name} 귀환 (${h.to}군 ${h.kind === 'envoy' ? '사절' : '인질'}${dead ? ', 세력 멸망' : ''})`;
      if (h.kind === 'envoy' && !dead) { const g = Math.max(0, Math.min(Math.round(GIFT.envoy.gain * envoyMul(h.key)), GIFT.ceil - affinityOf(P, h.to))), got = addAffinity(P, h.to, g, '사절'); line += ` 호감도 +${got}`; }
      (campaign.hostLog ||= []).push(line); ev.push(line); continue;
    }
    keep.push(h);
  }
  campaign.hostages = keep;
  for (const k of Object.keys(campaign.giftLog || {})) { campaign.giftLog[k] = giftRecent(k); if (!campaign.giftLog[k].length) delete campaign.giftLog[k]; }
  for (const f of Object.keys(campaign.goodwill || {})) { campaign.goodwill[f] = goodwillList(f); if (!campaign.goodwill[f].length) delete campaign.goodwill[f]; }
  if (ev.length) showDiplomacyResult('사절·인질 소식', ev, true, '호감도 올리기');
}
function aidReward() {   // 동맹을 도와 싸워 이기면 그 동맹과 호감도 +5 (동맹당 3턴에 1회) — 버튼 없음
  const P = playerFaction(), ad = campaign.aidLast ||= {};
  for (const f of new Set((lastHelpIds || []).map(forceById).filter(Boolean).map(forceFaction))) {
    if (f === P || relationOf(f).status !== 'ally' || ad[f] != null && campaign.turn - ad[f] < GIFT.aid.cool) continue;
    ad[f] = campaign.turn; const got = addAffinity(P, f, GIFT.aid.gain, '원군'); if (got) (campaign.dipLog ||= []).push(`${f}군 원군 보상 (호감도 +${got})`);
  }
}
function aiGiftStep() {   // AI 끼리 조공 (AI_GIFT.on): 약세(전력비·도시비 1.5배 열세)가 중립·휴전 중인 강세에게 군량을 바친다. 플레이어와는 하지 않는다(toPlayer 끔)
  if (!AI_GIFT.on || campaign.turn % AI_GIFT.every) return;
  const live = aiFactions().filter(f => !factionDead(f));
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], key = pairKey(a, b), st = aiRel(a, b).status, A = affinityOf(a, b); if (!['neutral', 'truce'].includes(st) || A >= GIFT.ceil) continue;
    const pa = aiTotalPow(a), pb = aiTotalPow(b), weak = pa < pb ? a : b, strong = weak === a ? b : a, wp = Math.min(pa, pb), sp = Math.max(pa, pb);
    if (!(sp / Math.max(1, wp) >= 1.5 || cityCount(strong) / Math.max(1, cityCount(weak)) >= GIFT.tribute.rho)) continue;
    if (grainOf(weak) < AI_GIFT.minGrain + (campaign.econLog[weak]?.upkeep || 0) || ((campaign.giftCool ||= {})[key] || 0) > campaign.turn || aiRoll('aigift|' + key) >= 0.25) continue;
    spendGrain(weak, AI_GIFT.cost); campaign.giftCool[key] = campaign.turn + GIFT.coolTribute; const got = addAffinity(weak, strong, Math.max(1, Math.round(AI_GIFT.gain * Math.min(GIFT_PAIR_MUL[key] ?? 1, A <= -35 ? 0.5 : 1))), '조공');
    aiNews('C', `${weak}군 → ${strong}군 조공`, [`${weak}군이 군량 ${AI_GIFT.cost} 을 ${strong}군에 바쳤습니다 (호감도 +${got}).`], true, '타 세력 외교');
  }
}
function affinityStep() {   // 매 턴: 전쟁 −1, 휴전 2턴마다 +1(≤60), 동맹 +1(≤100), 공통의 적 +1(≤40), 선두(도시 40%↑) 견제 4턴마다 −1. 시간 변화는 '최근 변화' 에 남기지 않는다
  const live = FACTIONS.filter(f => !factionDead(f)), total = STAGES.length; campaign.warSince ||= {}; campaign.truceStreak ||= {};
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], key = pairKey(a, b), st = relBetween(a, b).status, A = affinityOf(a, b);
    if (st === 'war') { if (!(key in campaign.warSince)) campaign.warSince[key] = campaign.turn; else if (campaign.turn - campaign.warSince[key] >= 5) campaign.truceStreak[key] = 0; if (campaign.turn % WAR_DECAY_EVERY === 0 && A > WAR_DRIFT_FLOOR) addAffinity(a, b, -1); } else delete campaign.warSince[key];
    if (st === 'truce' && campaign.turn % TRUCE_RULE.driftEvery === 0 && A < TRUCE_RULE.driftCap) addAffinity(a, b, 1);
    if (st === 'ally' && A < 100) addAffinity(a, b, 1);
    if (['neutral', 'truce'].includes(st) && commonEnemy(a, b) && A < 40) addAffinity(a, b, 1);
  }
  if (campaign.turn % 4 === 0) for (const f of live) if (cityCount(f) / total >= 0.4) for (const o of live) if (o !== f) addAffinity(o, f, -1);
}
function captureAffinity(att, def, stage, wasCap) {   // 도시 점령: 일반 도시 -12, 상대 수도 -25, 그 쌍의 휴전 피로 초기화
  const key = pairKey(att, def), cl = campaign.capLast ||= {}; if (!wasCap && cl[key] === campaign.turn) return; cl[key] = campaign.turn;   // 같은 턴 같은 쌍의 연속 점령은 한 번만 반영 (수도는 항상) — 한 세력이 도시를 쓸어 담을 때 호감도가 -100 에 붙는 것을 막는다
  addAffinity(att, def, wasCap ? -25 : -12, `${campaign.turn}턴 ${stage.name} 점령`); if (campaign.truceStreak) campaign.truceStreak[pairKey(att, def)] = 0;
}
function useMapTool(stage) {
  const tool = mapTool; mapTool = null;
  if (stage.owner === 'player') { if (tool === 'diplomacy') showDiplomacyResult('외교 실패', ['아군 지역과는 외교할 수 없습니다.', '다른 세력의 도시를 선택하세요.'], false); else campaign.notice = '적이 있는 지역을 선택하세요.'; return; }
  if (tool === 'diplomacy') {
    if (!diplomable(stage)) { showDiplomacyResult('외교 실패', [`${stage.name}에서는 외교를 할 수 없습니다.`, '들판과 주인 없는 땅에는 외교할 상대가 없습니다.'], false); return; }
    diplomacyView = dipOf(stage); diplomacyTab = 'talk'; upliftSel = null; upliftPick = false; upliftPage = 0; campaign.notice = `${diplomacyView}군과의 외교 선택`; return;
  }
  const near = corpsNear(stage); if (!near.length) { campaign.notice = `${stage.name}은 군단이 같은 지역이나 연결된 지역에 있어야 합니다.`; return; }
  if (tool === 'scout') { scoutView = stage.id; campaign.notice = `${stage.name} 정찰 보고`; return; }
}
let popupSink = null;   // 이동 한 건을 처리하는 동안 생긴 팝업을 모아 두는 곳 — 그 이동이 표시되는 쪽에서 띄운다
function attachPopups(run) {
  const before = campaign.movement.length; popupSink = [];
  try { run(); } finally {
    const got = popupSink; popupSink = null;
    if (got.length) { if (campaign.movement.length > before) campaign.movement[campaign.movement.length - 1].popups = got; else got.forEach(p => showDiplomacyResult(p.title, p.lines, p.ok, p.kind)); }
  }
}
function flushMovePopups() {   // 지금 보이는 이동 안내의 팝업을 띄운다
  const m = campaign.movement[campaign.movementPage]; if (!m || !m.popups) return;
  const list = m.popups; m.popups = null; list.forEach(p => showDiplomacyResult(p.title, p.lines, p.ok, p.kind));
}
function showDiplomacyResult(title, lines, ok = true, kind = '') { if (popupSink) { popupSink.push({ title, lines, ok, kind }); return; } SND.play('news'); const r = { title, lines, ok, kind }; if (diplomacyResult) diplomacyQueue.push(r); else diplomacyResult = r; campaign.notice = title; }   // 외교 행위의 결과는 항상 팝업으로 알린다
function setDiplomacy(faction, status, silent = false, extra = []) {   // silent: 호출한 쪽이 따로 결과 팝업을 띄울 때
  const before = relationText(faction);
  const relation = campaign.relations[faction] || (campaign.relations[faction] = { status: 'neutral', truceUntil: 0 });
  const wasAlly = relation.status === 'ally';
  if (status === 'truce' && relation.status !== 'truce') relation.truceSince = campaign.turn; else if (status !== 'truce') delete relation.truceSince;   // 최초 휴전 시작 턴: 갱신해도 유지 (동맹 조건 '휴전 10턴')
  relation.status = status; relation.truceUntil = status === 'truce' ? campaign.turn + 20 : 0; relation.since = campaign.turn; if (status === 'war') for (const h of hostagesOf(faction)) { seizeHostage(h); campaign.hostages = campaign.hostages.filter(x => x !== h); }   // 전쟁이 시작되면 그 세력에 보낸 사절·인질은 포로가 된다
  const evicted = []; if (wasAlly && status !== 'ally') for (const corps of roster) { const st = stageById(corps.at); if (corps.units.some(Boolean) && st && st.owner === 'enemy' && dipOf(st) === faction) { const back = alliedBack(corps, st); if (back) { corps.at = back.id; corps.target = null; evicted.push(`${corpsName(corps)} → ${back.name}`); } } }   // 동맹이 깨졌으니 그 도시에 머무를 수 없다
  if (wasAlly && status !== 'ally') for (const f of enemyForces) if (f.active && forceFaction(f) === faction && stageById(f.at).owner === 'player') sendBack(f);   // 내 도시에 있던 그 세력의 군단도 돌아간다
  const roster0 = roster[campaign.corps]; if (evicted.length && roster0) campaign.at = roster0.at;
  campaign.notice = `${faction}군과 ${status === 'truce' ? '20턴 휴전' : RELATION_NAME[status]} 상태가 되었다.`; diplomacyView = null; saveCampaign();
  if (!silent) showDiplomacyResult(`${faction}군과의 외교: ${status === 'war' ? '전쟁 선포' : status === 'truce' ? '휴전 성립' : '동맹 성립'}`, [`관계: ${before} → ${relationText(faction)}`, status === 'war' ? '즉시 서로 공격할 수 있습니다.' : status === 'truce' ? `20턴 동안(${campaign.turn + 20}턴까지) 서로 침공하지 않습니다.` : '동맹이 되었습니다.' + (FACTION_ALLIES[faction] ? ` ${FACTION_ALLIES[faction]}군과는 상호 동맹 관계입니다.` : ''), ...extra, ...evicted.map(e => `주둔 군단 철수: ${e}`)], status !== 'war');
}
function finishField(win) {   // 들판 싸움 뒤처리 (명세 111): 이긴 쪽이 들판에 남아 하던 명령을 잇고, 진 쪽은 물러난다. 도시 주인은 바뀌지 않는다
  const F = campaign.battle, active = roster[campaign.corps], from = campaign.from, foes = new Map(S.armies.filter(A => A.team === 'enemy' && A.forceId != null).map(A => [A.forceId, A]));
  for (const f of enemyForces.filter(f => f.active && f.at === F.id && foes.has(f.id))) if (win || foes.get(f.id).routed) sendBack(f);
  if (win) { aidReward(); const drops = battleDrops(); campaign.notice = `${F.name}에서 이겼다.${drops.length ? ' 전리품: ' + drops.join(', ') + '.' : ''}`; }
  else { campaign.notice = `${F.name}에서 졌다.`; for (const c of roster) if (c !== active && c.at === F.id) sendBack(c); }
  if (campaign.invasion && from && from !== F.id) active.at = from;   // 옆에서 도우러 온 군단은 제자리로
  else if (!win) { const back = sendBack(active); if (back) campaign.notice += ` ${corpsName(active)}은 ${back.name}(으)로 물러났다.`; }
}
let capturedOnWin = false;   // 승리 화면이 뜨는 순간 도시가 먼저 내 것이 되므로, 원래 내 도시였는지(방어) 점령이었는지를 따로 기억한다
function finishCity(active) {   // 도시 싸움 뒤처리: 이기면 점령(또는 방어), 지면 후퇴하고 침공당한 도시는 빼앗긴다
  const won = !!S && S.over === 'win', beaten = new Set(S ? S.armies.filter(A => A.team === 'enemy' && (won || A.routed)).map(A => A.forceId) : []);   // 적 편으로 싸운 군단만 물러난다 — 아군 편 동맹 수비군·원군은 그 도시에 남는다
  for (const f of enemyForces.filter(f => f.active && beaten.has(f.id) && campaign.battle && f.at === campaign.battle.id)) won && !campaign.invasion ? driveOut(f) : sendBack(f);
  if (won && campaign.battle) {
    aidReward();   // 동맹을 도와 이기면 호감도 +5 (명세 72 U6)
    const keep = isAllyCity(campaign.battle), drops = battleDrops();   // keep: 동맹 중립 세력의 도시를 요격해 지킨 경우 — 점령하지 않고 그 세력의 도시로 유지
    if (keep) campaign.notice = `${campaign.battle.name} 방어에 성공했다. 동맹 ${campaign.battle.faction}군의 도시로 유지된다.${drops.length ? ' 전리품: ' + drops.join(', ') + '.' : ''}`;
    else if (campaign.battle.owner === 'player' && !capturedOnWin) campaign.notice = `${campaign.battle.name} 방어에 성공했다.${drops.length ? ' 전리품: ' + drops.join(', ') + '.' : ''}`;
    else { if (campaign.battle.faction && campaign.battle.faction !== playerFaction()) captureAffinity(playerFaction(), dipOf(campaign.battle), campaign.battle, campaignCapital(campaign.battle.faction) === campaign.battle.id); campaign.battle.owner = 'player'; resetCityGuards(campaign.battle, captureRatio(campaign.battle)); for (const f of enemyForces) if (f.active && f.role !== 'garrison' && f.at === campaign.battle.id && ['neutral', 'truce'].includes(relationOf(forceLord(f)).status)) sendBack(f); relocateCapitals(); const prize = captureReward(campaign.battle); campaign.notice = `${eulReul(campaign.battle.name)} 점령했다.${captureNote(campaign.battle)}${prize ? ' 점령 보상: ' + prize + '.' : ''}${drops.length ? ' 전리품: ' + drops.join(', ') + '.' : ''}`; }
    return;
  }
  const lost = campaign.invasion && campaign.battle && campaign.battle.owner === 'player' ? campaign.battle : null;
  campaign.notice = `${campaign.battle ? campaign.battle.name : '전장'}에서 후퇴했다.`; if (lost) enemyTakesCity(lost); if (campaign.from) active.at = campaign.from;
  for (const c of roster) if (lost && c.at === lost.id || c === active && !friendlyCity(stageById(c.at))) sendBack(c);   // 성을 잃은 군단과, 포위 진에서 쳐들어갔다 졌거나 떠나온 도시를 그사이 잃은 군단은 가까운 아군 도시로
}
function finishBattle() {
  if (tutorialBattle) { if (S && S.over === 'win') finishTutorialBattle(); else startTutorialBattle(true); return; }   // 연습 전투: 승리면 전략 화면으로, 패배면 다시 도전 (캠페인 정산 없음)
  const turnEncounter = campaign.pendingEncounter; applyBattleResults(); const active = roster[campaign.corps], lostHome = S && S.over !== 'win' && campaign.invasion && campaign.battle && campaign.battle.id === playerCapital();
  if (S && campaign.battle && isField(campaign.battle)) finishField(S.over === 'win'); else finishCity(active);
  if (lostHome) { defeatCampaign(`${stageById(playerCapital()).name} 방어에 실패하여 원정에 패배했습니다.`); return; }
  campaign.at = active.at; campaign.destination = active.target; campaign.from = null; campaign.battle = null; campaign.invasion = false; capturedOnWin = false; S = null; state = 'map'; overAt = 0; menuOpen = false; supportOpen = formOpen = false; unitListOpen = false; selectMode = false; centerMap();
  if (completeCampaignIfWon()) return;
  if (turnEncounter) finishMovementStep(); else saveCampaign();
}
const army = () => S.armies[armyIdx];
const ctrlOf = () => army().ctrl;
const activePlayerArmies = () => S.armies.filter(A => A.team === 'player' && !A.ally && A.units.length && (!A.support || A.state !== 'support'));
const corpsKey = A => String(A.corps);
const supportArmies = () => S.armies.filter(A => A.team === 'player' && A.support && A.state === 'support' && A.units.some(u => !u.dead && u.out));
const redeployArmies = () => S.armies.filter(A => A.team === 'player' && (!A.ally || A.ownedGuard) && A.units.some(u => !u.dead && u.out && u.retreated));   // 명세 97 §1: 철수한 유닛이 있는 군단 (재출진 대상)
const redeployWaitOf = A => Math.min(...A.units.filter(u => !u.dead && u.out && u.retreated).map(u => Sim.redeployWait(S, u)));
const supportCount = () => supportArmies().length + redeployArmies().length;
const START_ORDER_NAME = { idle: '자유', charge: '돌격', stop: '방어' };
let startOrder = (() => { try { const v = localStorage.getItem('sgsp-start-order'); return START_ORDER_NAME[v] ? v : 'idle'; } catch (e) { return 'idle'; } })();   // 명세 97 §9
const nextCorps = () => { const all = activePlayerArmies(), l = all.filter((A, i) => all.findIndex(B => corpsKey(B) === corpsKey(A)) === i), n = l.findIndex(A => corpsKey(A) === corpsKey(army())); return (l[(n + 1) % l.length] || army()).id; };   // 내 군단이 모두 사라지고 도시 수비군만 싸우는 중이면 바꿀 군단이 없다
const alive = u => Sim.live(u);
let look = null, mini = null, miniPtr = -1;   // look: 미니맵으로 잠시 둘러보기, mini: 이번 프레임 미니맵 영역, miniPtr: 미니맵을 누르고 있는 포인터
function lookAt(p) { look = { x: (p.x - mini.x) / mini.k, y: (p.y - mini.y) / mini.k, until: T + 4 }; }
const inMini = p => mini && p.x >= mini.x && p.x < mini.x + mini.w && p.y >= mini.y && p.y < mini.y + mini.h;
function camTarget() { const u = ctrlOf(), z = Z(); if (look && T < look.until) return [look.x - VPW / z / 2, look.y - vh / z / 2]; return u ? [u.x - VPW / z / 2, u.y - vh / z / 2] : [cam.x, cam.y]; }
function clampCam() { const z = Z(), fit = (c, world, view) => view >= world ? (world - view) / 2 : Math.max(0, Math.min(world - view, c)); cam.x = fit(cam.x, WW, VPW / z); cam.y = fit(cam.y, WH, vh / z); }   // 화면이 맵보다 넓으면(축소) 가운데 정렬
function snapCam() { const [x, y] = camTarget(); cam.x = x; cam.y = y; clampCam(); }
const toWorld = (sx, sy) => [(sx - LEFT_W) / Z() + cam.x, (sy - TB_H) / Z() + cam.y];
const inView = (x, y) => x >= LEFT_W && x < VW && y >= TB_H && y < TB_H + vh;
const tcx = t => (t + 0.5) * TILE, tcy = t => (t + 0.5) * TILE + 8;

// ---------- 그리기 도구 ----------
const TOUCH = 86, MIN_FONT = 22;   // 모바일: 812×375 에서 캔버스가 0.5208 배로 줄어 보이므로 44 CSS px = 가상 85 이상, 글자는 11 CSS px = 가상 21 이상
const tb = h => mobile ? Math.max(h, TOUCH) : h;   // 모바일 터치 최소 높이
const mb = (pc, mob) => mobile ? mob : pc;   // 화면별 PC/모바일 치수 선택
const listN = () => mobile ? 5 : 8;   // 군단 선택 목록(이동)의 한 쪽 줄 수 — 모바일은 줄 높이를 86px 로 키운 만큼 줄인다
function label(s, x, y, size, col, align = 'left', maxW, edge = 'rgba(0,0,0,.8)') {   // maxW: 넘치면 글자를 가로로 눌러 영역 밖으로 나가지 않게 한다 (모바일 겹침 방지) / edge: 글자 윤곽색 (어두운 글자를 금 바탕에 쓸 때 바탕색으로 윤곽을 없앤다)
  size = Math.round(size * FS / wz); if (mobile && wz === 1 && !worldDraw) size = Math.max(size, MIN_FONT);
  ctx.font = `bold ${size}px ${UI_STYLE.font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size / 5; ctx.strokeStyle = edge; ctx.lineJoin = 'round'; if (maxW && mobile) { ctx.strokeText(s, x, y, maxW); ctx.fillStyle = col; ctx.fillText(s, x, y, maxW); } else { ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); }
}
function panel(x, y, w, h, border, bw = 2, fill = UI_STYLE.panel) {
  ctx.fillStyle = fill; ctx.fillRect(x,y,w,h);
  ctx.strokeStyle = border; ctx.lineWidth = bw; ctx.strokeRect(x,y,w,h);
  if(w < 36 || h < 20) return;
  ctx.fillStyle = UI_STYLE.bevelLight;
  ctx.fillRect(x+2,y+2,w-4,2); ctx.fillRect(x+2,y+4,2,h-8);
  ctx.fillStyle = UI_STYLE.bevelDark;
  ctx.fillRect(x+2,y+h-4,w-4,2); ctx.fillRect(x+w-4,y+4,2,h-8);
  if(w >= 350 && h >= 180) {
    // 넓은 창의 네 모서리에만 청동 꺾쇠를 넣어 목록과 본문 공간을 비운다.
    ctx.fillStyle = border;
    for(const cx of [x+5,x+w-15]) for(const cy of [y+5,y+h-7]) {
      ctx.fillRect(cx,cy,10,2);
      ctx.fillRect(cx===x+5?cx:cx+8,cy===y+5?cy:cy-6,2,8);
    }
  }
}
function bar(x,y,w,h,p,col) {
  const filled=w*Math.max(0,Math.min(1,p));
  ctx.fillStyle=UI_STYLE.track; ctx.fillRect(x,y,w,h);
  ctx.fillStyle=col; ctx.fillRect(x,y,filled,h);
  if(h>=5){ctx.fillStyle=UI_STYLE.bevelLight;ctx.fillRect(x,y,filled,1);ctx.fillStyle=UI_STYLE.bevelDark;ctx.fillRect(x,y+h-1,w,1);}
}
function drawButtonFace(x,y,w,h,on,primary=false,hover=false,press=false) {
  const fill=primary ? (press?COLORS.goldTrim:hover?COLORS.goldSel:COLORS.gold)
    : press?UI_STYLE.pressed:on?UI_STYLE.selected:hover?UI_STYLE.hover:UI_STYLE.button;
  panel(x,y,w,h,primary?COLORS.goldTrim:on?COLORS.gold:hover?COLORS.silver2:UI_STYLE.border,on?3:2,fill);
  if(on && !primary){ctx.fillStyle=COLORS.goldSel;ctx.fillRect(x+4,y+5,3,h-10);}
  return fill;
}
function button(id, x, y, w, h, text, on, size = 16, o = {}) {
  const hover=!o.off && !mobile && hoverId===id, press=!o.off && pressId===id && T-pressT<.12, primary=!!o.primary;
  const fill=drawButtonFace(x,y,w,h,on && !o.off,primary && !o.off,hover,press);
  if(o.off) dimOver({x,y,w,h});
  label(text,x+w/2,y+h/2,size,o.off?COLORS.dim:primary?COLORS.ink:on?COLORS.goldSel:COLORS.silver,'center',mobile?w-12:undefined,primary && !o.off?fill:undefined);
  if(o.key && !mobile) label(String(o.key),x+w-8,y+9,10,o.off?COLORS.dim:primary?COLORS.ink:COLORS.silver2,'right',undefined,primary?fill:undefined);
  btns.push({id,x,y,w,h,on:!!on,primary,off:!!o.off,hover,press});
}
let soundOpen = false;   // 명세 134: 소리 창 (로비·지도·전투 메뉴의 소리 버튼). 열려 있는 동안 다른 입력은 받지 않는다
const soundRect = () => { const w = mb(460, 760), h = tb(44) * 3 + mb(100, 104); return { x: (VW - w) / 2, y: (VH - h) / 2, w, h }; };
function drawSoundPanel() {
  const { x, y, w, h } = soundRect(), ih = tb(44), st = ih + 10, bw = mb(64, 110); btns = [];
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0, 0, VW, VH); panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel); label('소리', x + 24, y + 30, 24, COLORS.gold);
  [['bgm', '배경음', SND.mode === 'all'], ['sfx', '효과음', SND.mode !== 'off']].forEach(([k, name, on], i) => {
    const ry = y + 56 + i * st, v = SND.vol[k], rx = x + w - 24; label(name, x + 28, ry + ih / 2, mb(18, 24), COLORS.silver);
    button('snd:' + k + ':-', rx - bw * 2 - 130, ry, bw, ih, '−', false, 24, { off: v <= 0 }); label(on ? Math.round(v * 100) + '%' : '꺼짐', rx - bw - 65, ry + ih / 2, mb(18, 24), on ? COLORS.goldSel : COLORS.dim, 'center'); button('snd:' + k + ':+', rx - bw, ry, bw, ih, '+', false, 24, { off: on && v >= 1 });
  });
  const ry = y + 56 + 2 * st, cw = (w - 58) / 2; button('snd:mode', x + 24, ry, cw, ih, SND.label, SND.mode !== 'off', mb(16, 22), { key: 'M' }); button('snd:close', x + 34 + cw, ry, cw, ih, '닫기', false, mb(16, 22), { primary: true, key: 'Esc' });
}
function soundButton(x,y,w,h) {
  const mode=SND.mode,on=mode!=='off',s=mobile?3:2;
  button('sound',x,y,w,h,'',on);
  const caption=({all:'모두',sfx:'효과음',off:'끔'})[mode];
  const contentWidth=11*s+caption.length*(mobile?22:14);
  const cx=x+Math.round((w-contentWidth)/2)+5*s,cy=y+h/2;
  ctx.save();ctx.translate(cx,cy);ctx.scale(s,s);
  ctx.fillStyle=on?COLORS.goldSel:COLORS.silver2;
  ctx.fillRect(-5,-1,2,3);
  for(let i=0;i<3;i++)ctx.fillRect(-3+i,-1-i,1,3+2*i);
  if(on){
    ctx.fillRect(1,-1,1,3);
    if(mode==='all'){ctx.fillRect(3,-2,1,5);ctx.fillRect(2,-3,1,1);ctx.fillRect(2,3,1,1);}
  }else for(let i=0;i<5;i++){ctx.fillRect(i,i-2,1,1);ctx.fillRect(i,2-i,1,1);}
  ctx.restore();
  label(caption,cx+6*s,cy,14,on?COLORS.goldSel:COLORS.silver);
}
const hrCount = () => ({ talent: roninList().filter(r => stageFaction(r.stage) === playerFaction()).length, captive: captives().filter(p => p.lastAttempt !== campaign.turn).length });
const recruitLabel = () => { const n = hrCount(), t = n.talent + n.captive; return '임면' + (t ? ` (${t})` : ''); };   // 명세 105·119: (내 도시의 재야 + 투항을 권할 수 있는 포로)
const trainLabel = () => (campaign.training || []).length ? `훈련 (예약 ${campaign.training.length}명)` : '훈련';   // 명세 83 R9
const sprOff = id => !!(stratPractice && stratPractice.step >= 1 && stratPractice.step <= 6 && !practiceAllows(id));   // 명세 80 R3: 실습 중 허용 목록 밖 버튼은 흐리게(사유는 배너)
const LUBU_ART_KEYS=new Set([...FACTION_HEROES['여포'],'f_xian','f_bing']);
const LUBU_COMMON_ART={sword:'lubu_sword',spear:'lubu_spear',archer:'lubu_archer',mage:'lubu_mage',healer:'lubu_mage'};
const LUBU_TROOP_SPRITES={sword:'sword',esword:'sword',spear:'spear',shield:'shield',eshield:'shield_spear',archer:'archer',earcher:'archer',cav:'cav',ecav:'cav',mage:'mage',emage:'mage',healer:'healer'};
const CAO_ART_KEYS=new Set([...FACTION_HEROES['조조'],'f_qing','f_hubao']);
const LIU_ART_KEYS=new Set([...FACTION_HEROES['유비'],'f_bai','f_dan']);
const factionUnit=(u,faction,keys)=>keys.has(u.key)||u.army?.name?.startsWith(faction+'군')||!Sim.GRADE[u.key]&&u.team==='player'&&playerFaction()===faction&&!u.army?.name?.includes('동맹군')||u.team==='enemy'&&enemyForces.some(f=>f.id===u.forceId&&forceFaction(f)===faction);
const lubuFactionUnit=u=>factionUnit(u,'여포',LUBU_ART_KEYS),caoFactionUnit=u=>factionUnit(u,'조조',CAO_ART_KEYS),liuFactionUnit=u=>factionUnit(u,'유비',LIU_ART_KEYS);
const WEAPON_OF = { sword: ['sword', 'twin'], spear: ['spear', 'lance', 'glaive', 'halberd'] };   // 검병·창병 장수의 무기는 병종에 맞는 것만 고정으로 인정한다 (서황의 도끼·대극사의 극 등 안 맞는 고정 무기는 병종 무기로 바꾼다)
// 병과 공통 동작과 별개로 장수 원화에 그려진 고유 무기를 표시한다.
const SIGNATURE_WEAPONS={lubu:'halberd',guan:'glaive',dian:'twin',hua:'axe',zhangfei:'serpentSpear'};
const styleOf = u => { const lubu=lubuFactionUnit(u),cao=caoFactionUnit(u),liu=liuFactionUnit(u),common=(lubu||cao||liu)&&LUBU_COMMON_ART[u.key];let style = STYLES[common||u.style]; if (style.teamBase && u.team === 'enemy') { const b = STYLES[ENEMY_BASE_STYLE[style.teamBase]]; style = { ...style, body: b.body, trim: b.trim, skin: b.skin, ...(b.horse ? { horse: b.horse } : {}), ...(style.enemyHelm ? { helmColor: style.enemyHelm } : {}) }; } if(LUBU_ART_KEYS.has(u.key))style={...style,battleStyle:u.key==='jang'?u.style:u.key};if(A_HERO_MODEL_KEYS.has(u.key))style={...style,battleStyle:'a_'+u.key};if(cao)style={...style,caoMotion:true};if(liu)style={...style,liuMotion:true};if(lubu)style={...style,lubuMotion:true,lubuSprite:LUBU_ART_KEYS.has(u.key)?u.key:LUBU_TROOP_SPRITES[u.key]};   // 여포군 장수는 세력 전용 도트, 병사는 병종 공통 도트를 사용
  if(u.key)style={...style,unitKey:u.key};
  if(BATTLE_ART.roster && u.dismounted)style={...style,horse:null,unitPose:'foot'};
  if(BATTLE_ART.roster && u.meleeMode)return {...style,weapon:'sword',unitPose:'melee'};
  if(Object.hasOwn(SIGNATURE_WEAPONS,u.key))return {...style,weapon:SIGNATURE_WEAPONS[u.key]};
  return !(style.fixedWeapon && WEAPON_OF[u.category]?.includes(style.weapon)) && (u.category === 'sword' || u.category === 'spear') ? { ...style, weapon: u.category === 'spear' ? 'spear' : 'sword' } : style; };
const battleArtOk = () => {
  if(BATTLE_ART.ready&&!BATTLE_ART.deferred)return true;
  const keys=new Set(S.units.map(u=>battleModelKey(styleOf(u),u.team)));
  if(BATTLE_ART.deferred){
    for(const key of keys){
      const model=BATTLE_ART.models.get(key);
      if(!model?.idle)continue;
      const extra=key+(BATTLE_ART.roster.has(key+'_foot')?'_foot':'_melee');
      if(BATTLE_ART.models.has(extra)&&!BATTLE_ART.models.get(extra).idle)BATTLE_ART.want([extra]);
    }
  }
  return battleArtReady([...keys]);
};
const stText = u => u.captured ? '포박' : u.wound ? '부상' : u.dead ? '전사' : u.fled ? '도주' : u.out ? '철수' : u === u.army.ctrl && u.team === 'player' && (!S.auto || u.manual) ? '조작' : (ORDER_NAME[u.order.type] || '자유');
const mpText = (u, full) => !u.maxMp ? '—' : u.maxMp >= 999 ? '무한' : full ? `${Math.floor(u.mp)}/${u.maxMp}` : Math.floor(u.mp);   // 법사·책사 장수의 기력 999 는 사실상 무한이라 숫자 대신 '무한'
const hpCol = (p, current = COLORS.ally) => p > 0.3 ? current : p > 0.1 ? '#999999' : COLORS.danger;
function actionInfo(u) {   // 현재 Space/행동 버튼이 쓰는 것: 선택한 스킬(마법·축복·계책) > 특수기 > 화살
  const k = Sim.skills(u)[u.spellSel], spell = k && SPELL[k];
  const special = !spell && u.special ? Sim.specialOf(u) : null;
  const name = spell ? spell.name : special ? special.name : u.range > 0 ? '화살' : '공격';
  const cd = spell ? Math.max(u.cdT, S.lock.player) : special ? u.spT : u.range > 0 ? u.cdT : 0;
  return { name, cd: Math.max(0, cd), ready: cd <= 0 && (!spell || u.mp >= spell.mp) };
}
const cooldownText = a => a.cd > 0 ? a.cd.toFixed(1) + '초' : a.ready ? '준비' : '불가';

// ---------- 월드 그리기 ----------
function drawUnitFeet(u,style=styleOf(u)) {   // 땅에 붙는 것(그림자·팀 링·효과 고리)은 모든 몸체보다 먼저 그린다
  const x = u.x, y = u.y, ally = u.team === 'player', mine = u === ctrlOf();
  drawUnitGround(ctx, x, y, u.r, !!style.horse, mine ? COLORS.gold : ally ? COLORS.ally : COLORS.danger, !ally && !mine, wz, mine);   // 팀 표시(아트방향 5-5): 아군 청 실선 / 적 주홍 점선 / 조작 중 금
  { const marks = [...(u.buffs || []).map(b => [true, b.col]), [u.ftDebuffT > 0, '#ff9a4a'], ...Object.entries(u.auraOn || {}).filter(([, on]) => on).map(([k]) => [true, Sim.AURAS[k].col])].filter(m => m[0]), pulse = 0.45 + 0.3 * Math.sin(T * 6);   // 효과가 켜져 있는 동안 발밑에 색 고리 (공격 금·방어 청·피로 디버프 주황)
    if (marks.length) { ctx.save(); marks.forEach((m, i) => { ctx.globalAlpha = pulse; drawBattleRing(ctx,x,y+u.r*0.35,u.r*(1.6+i*0.28),u.r*(1.6+i*0.28)*0.55,m[1]); }); ctx.restore(); }
    const TA = Sim.AURAS[Sim.aurasOf(u)[0]]; if (TA) { ctx.save(); ctx.globalAlpha = 0.16 + 0.06 * Math.sin(T * 3); drawBattleRing(ctx,x,y+u.r*0.35,Sim.AURA_RANGE,Sim.AURA_RANGE*0.55,TA.col,true); ctx.restore(); } }   // 병종 성장 오라의 범위
}
function drawUnitBody(u, alpha, style=styleOf(u)) {
  const x = u.x, y = u.y;
  const swing = u.anim > 0 ? -1.3 + 2.6 * (1 - u.anim / 0.28) : 0.9;
  const k = Math.max(0, Math.min(1, u.hitT / (u.hitDuration || 0.35))), mag = (u.hitMag || 1) * (u.hitState < 0 ? 1.25 : u.hitState > 0 ? 0.55 : 1), ds = Math.cos(u.hitAng) >= 0 ? 1 : -1;   // 상성 우세는 짧은 방어 반응, 불리는 강한 경직
  const ox = Math.cos(u.hitAng) * 7 * mag * k + Math.sin(T * 100) * 2.5 * k, oy = Math.sin(u.hitAng) * 5 * mag * k;
  ctx.save(); ctx.translate(Math.round(ox), Math.round(oy));
  drawBattleBody(ctx, x, y, BATTLE_UNIT_RADIUS, u.face, style, { alpha, team:u.team, pose: heroPose(u, style, S.t), effectStyle: heroAnimationEffect(u), flash: u.flash > 0, t: T + u.id, moving: u.moving, weaponAng: u.face + swing - ds * 0.9 * mag * k, weaponLen: u.r * (u.isLeader ? 4.4 : 3.4) });
  ctx.restore();
}
function unitOverlay(u, controls) {
  const x = u.x, y = u.y, ally = u.team === 'player', mine = u === ctrlOf(), other = ally && (controls ? controls.has(u) : activePlayerArmies().some(A => A !== army() && A.ctrl === u)), style = styleOf(u);
  const frame = BATTLE_ART.roster && BATTLE_ART.models.get(battleModelKey(style,u.team))?.idle?.[battleDirection(u.face)];
  const head = y - (frame ? frame.footY * battleUnitScale(style) : battleSpriteHeight(BATTLE_UNIT_RADIUS,style));
  const top = head - (u.special ? 13 : u.maxMp && ally ? 10 : 7);
  return {u,x,y,head,top,ally,mine,other,style};
}
function unitLabelRank(info) {
  return info.mine ? 0 : !info.ally ? 3 : info.u.isLeader ? 1 : 2;
}
function drawUnitStatus({u,x,y,head,top,ally,mine,other},occupied,minNamePx) {
  const w = u.r * 2.4;
  if(ally || u.hp < u.maxHp || u.isLeader){
    const mp=u.maxMp && ally, skill=u.special && Sim.specialOf(u), bx=x-w/2;
    bar(bx,top,w,4,u.hp/u.maxHp,u.dying?'#ff884b':hpCol(u.hp/u.maxHp,ally?COLORS.ally:COLORS.danger));
    if(u.dying){
      ctx.fillStyle='#54211a';ctx.fillRect(bx-6,top-2,5,9);
      ctx.fillStyle='#ffca74';ctx.fillRect(bx-5,top-1,3,4);ctx.fillRect(bx-5,top+4,3,2);
    }
    if(mp)bar(bx,top+5,w,2,u.mp/u.maxMp,'#8a6aff');
    if(skill)bar(bx,top+(mp?8:5),w,2.5,1-Math.max(0,u.spT)/skill.cd,u.spT<=0?COLORS.gold:'#c7822f');
  }
  if (mine || other) { ctx.fillStyle = mine ? COLORS.gold : COLORS.ally; ctx.beginPath(); ctx.moveTo(x - 7, top - 14); ctx.lineTo(x + 7, top - 14); ctx.lineTo(x, top - 4); ctx.closePath(); ctx.fill(); }
  const named = (u.named && !Sim.U[u.key].synthetic) || u.isLeader, form = u.army.formation;
  if (!ally && form !== 'block' && u === Sim.anchorOf(u.army)) {   // 명세 139: 적 군단의 진형. 초록 = 지금 우리 진형이 유리, 빨강 = 불리, 흐림 = 바꾸는 중
    const pixels = Math.max(Math.round(12 * FS / wz), minNamePx), ry = Math.ceil(pixels / 2), ty = top - ry - 3 - (named ? pixels + 1 : 0), v = Sim.formEdge(army().formation, form), busy = S.t < (u.army.formAt || 0);
    occupied.push({ x, y: ty, rx: pixels + 2, ry, name: true });
    label(FORMATION_NAME[form] + (busy ? '…' : ''), x, ty, pixels * wz / FS, busy ? COLORS.silver2 : v > 0 ? COLORS.heal : v < 0 ? COLORS.danger : COLORS.silver, 'center');
  }
  if (named) {
    const current = u.named ? (ally ? COLORS.goldSel : '#ff9a8a') : ally ? COLORS.silver : '#ffb0a0';
    // label은 월드 줌을 나누고 반올림한다. 먼저 화면 기준 하한을 월드 픽셀로 올림한다.
    const pixels=Math.max(Math.round(12*FS/wz),minNamePx);
    const ry=Math.ceil(pixels/2), rx=Math.ceil(pixels*u.name.length/2)+2, ty=top-ry-(mine||other?16:3);
    // 이름은 제 머리 위에만 둔다. 앞 순위 이름과 겹치면 옮기지 않고 생략한다.
    if(occupied.some(b=>b.name && Math.abs(x-b.x)<rx+b.rx && Math.abs(ty-b.y)<ry+b.ry)) return;
    occupied.push({x,y:ty,rx,ry,name:true});
    label(u.name,x,ty,pixels*wz/FS,hpCol(u.hp/u.maxHp,current),'center');
  }
}
// 명세 112 성문 — 완성된 문루와 파손 단계별 잔해. 땅은 성문이 열린 모습으로 굽고, 닫힌 문은 성벽처럼 칸마다 소품으로 세운다. 무너지면 양옆 벽 소품을 걷고 잔해를 땅에 깐다
const GATE_RISE = 40, gateSprites = new Map();
// Extend the depth of the lower roof only when the matching upper floor is loaded.
function gateEave(w) { return galleryRise(w) ? 10 : 0; }
function gateArtHeight(w, frame) {
  return frame === 5 ? (galleryRise(w) ? Sim.WALL.deep : 2) * TILE : TILE * 2 + GATE_RISE + gateEave(w) + galleryRise(w);
}
function gatePanel(w, frame, above = false) {
  const key = ['panel', w, frame, above, BATTLE_ART.breachAtlas.height].join();
  if (gateSprites.has(key)) return gateSprites.get(key);
  const c = document.createElement('canvas'), h = gateArtHeight(w, frame);
  c.width = w * SCENE_DENSITY; c.height = h * SCENE_DENSITY;
  const g = c.getContext('2d');
  g.scale(SCENE_DENSITY, SCENE_DENSITY);
  const atlas = BATTLE_ART.breachAtlas, rise = galleryRise(w);
  if (frame === 5) {
    const extra = h - 2 * TILE;
    if (extra) {
      g.save();
      g.translate(0, above ? 0 : 2 * TILE);
      paintBreachReturns(g, atlas, w, extra, above);
      g.restore();
    }
    if (above) g.translate(0, extra);
    paintBreach(g, atlas, frame, w, 2 * TILE);
  } else {
    if (rise) paintGallery(g, atlas, frame, w, rise);
    g.translate(0, rise);
    paintBreach(g, atlas, frame, w, h - rise);
  }
  gateSprites.set(key, c);
  return c;
}
function gateSprite(n, col, frame, above) {   // n: 문 너비(칸) / col: 왼쪽부터 몇째 칸
  // 기존 시트의 worn: 0 멀쩡 · 1 금 감 · 2 부서지기 직전 · 3 잔해
  const worn = frame === 5 ? 3 : Math.max(0, frame - 1);
  const key = [n, col, frame, above, BATTLE_ART.gateAtlas?.height].join();
  if (gateSprites.has(key)) return gateSprites.get(key);
  const D = SCENE_DENSITY, deep = TILE * 2, c = document.createElement('canvas'), g = c.getContext('2d'), box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
  c.width = TILE * D; c.height = gateArtHeight(n * TILE, frame) * D; g.scale(D, D);
  if (BATTLE_ART.breachAtlas) {
    const panel = gatePanel(n * TILE, frame, above);
    g.drawImage(panel, col * c.width, 0, c.width, c.height, 0, 0, TILE, c.height / D);
    gateSprites.set(key, c); return c;
  }
  if (BATTLE_ART.gateAtlas) {
    paintGateTile(g, BATTLE_ART.gateAtlas, n, col, worn, TILE, GATE_RISE);
    gateSprites.set(key, c); return c;
  }
  // 네트워크 오류로 시트를 못 받은 경우에도 길을 막는 문은 표시한다.
  let seed = 97 * col + 31 * n + 7; const rnd = m => (seed = seed * 16807 % 2147483647) % m;
  if (worn > 2) for (let i = 0; i < 9; i++) { const x = rnd(TILE - 12), y = rnd(deep - 8), stone = i % 3 === 0; box(x + 1, y + 2, stone ? 8 : 14, 5, 'rgba(20,14,8,.45)'); box(x, y, stone ? 8 : 14, stone ? 6 : 3, stone ? '#a29883' : i % 2 ? '#7a5534' : '#5b3a20'); box(x, y, stone ? 8 : 14, 1, stone ? '#c4b99f' : '#a57746'); }
  else {
    box(0, 0, TILE, deep, '#6f4c2c'); for (let y = 0; y < deep; y += 8) { box(0, y, TILE, 1, '#94693f'); box(0, y + 7, TILE, 1, '#452d18'); } box(0, deep - 5, TILE, 5, '#a57746');   // 문루 바닥
    for (let x = 0; x < TILE; x += 8) { box(x, deep, 8, GATE_RISE, x % 16 ? '#5b3a20' : '#684527'); box(x, deep, 1, GATE_RISE, '#35210f'); }   // 문짝
    for (const y of [deep + 6, deep + GATE_RISE - 14]) { box(0, y, TILE, 6, '#4b525c'); box(0, y, TILE, 1, '#8b95a1'); for (let x = 4; x < TILE; x += 10) box(x, y + 2, 3, 3, '#b4bdc8'); }   // 쇠띠와 못
    const mid = (n / 2 - col) * TILE; if (mid >= 0 && mid <= TILE) { box(mid - 1.5, deep, 3, GATE_RISE, '#1d1208'); box(mid - 9, deep + 17, 5, 5, '#d9b45c'); box(mid + 4, deep + 17, 5, 5, '#d9b45c'); }
    for (let i = 0; i < worn * 3; i++) { const x = rnd(TILE - 6), y = deep + rnd(GATE_RISE - 14); box(x, y, 3 + worn, 9 + worn * 2, '#140c05'); box(x + 3 + worn, y + 2, 1, 6, '#c08a52'); }   // 뚫린 자국
    box(0, deep + GATE_RISE - 3, TILE, 3, '#24170c');
  }
  gateSprites.set(key, c); return c;
}
function battleTerrain() {
  const view = S.map.slice(); view.walls = S.map.walls; view.stairs = S.map.stairs; view.yard = S.map.yard;
  view.fort = S.map.fort; view.gateList = S.map.gateList; view.siegeSeed = campaign?.battle?.mapSeed;
  for (const [i, g] of S.map.gates || []) view[i] = g.path;
  terrain = buildTerrain(view, Sim.MW, Sim.MH, TILE, S.theme); syncGates();
}
const gateWorn = g => g.hp > 0 ? Math.min(2, Math.floor((1 - g.hp / g.maxHp) * 3)) : g.broken ? 3 : 4;   // 4: 수비군이 열고 나간 문 (아무것도 없음)
// The display clock follows simulation time. Keep transient motion out of the
// terrain cache and the minimap, including during a defender's sortie.
function gateFrame(g) {
  const worn = gateWorn(g);
  if (worn === 4) return -1;
  if (worn === 3) return 5;
  return g.hp === g.maxHp ? 0 : worn + 1;
}
function trackGate(g, i) {
  const state = terrain.gateMotion[i] ??= { hp: g.hp, time: S.t };
  const x = g.x0 * TILE, w = (g.x1 - g.x0 + 1) * TILE, base = (g.y0 + 2) * TILE;
  if (S.t < state.time || (!g.hp && !g.broken) || g.hp > state.hp) state.fx = null;
  else if (state.hp > g.hp && (g.broken || !state.fx || S.t - state.fx.start >= .12)) {
    const fallen = !!g.broken;
    const spark = S.fx.findLast(f => f.kind === 'spark' && f.y === base - TILE - 14 && f.x >= x && f.x < x + w);
    const hit = spark?.x ?? x + w / 2;
    const wings = fallen ? terrain.objects.filter(o => o.wallIndex != null && !S.map.walls.has(o.wallIndex)
      && Math.abs(o.x + o.w / 2 - x - w / 2) <= w / 2 + Sim.GATE.fall * TILE) : [];
    state.fx = { start: S.t, fallen, x, w, base, hit, wings };
  }
  state.time = S.t; state.hp = g.hp;
  if (state.fx && S.t - state.fx.start >= (state.fx.fallen ? 1.15 : .34)) state.fx = null;
}
function syncGates() {   // 성문 상태가 바뀐 때만 소품을 다시 만든다
  const M = S.map;
  if (!M.gateList?.length) return;
  terrain.gateMotion ??= [];
  M.gateList.forEach(trackGate);
  const key = M.gateList.map(gateFrame).join();
  if (terrain.gateKey === key) return;
  terrain.gateKey = key;
  terrain.objects = (terrain.objects || []).filter(o => !o.gate && (o.wallIndex != null ? M.walls.has(o.wallIndex) :
    o.w !== TILE || M.walls.has(Sim.ti(o.x / TILE, o.base / TILE - 1))));
  for (const [i, g] of M.gateList.entries()) {
    const frame = gateFrame(g);
    if (frame === -1) continue;
    const ruin = frame === 5, wide = ruin ? Sim.GATE.fall : 0, n = g.x1 - g.x0 + 1 + wide * 2;
    if (ruin && BATTLE_ART.rampart?.edges) {
      const left = g.x0 - wide - 1, right = g.x1 + wide + 1;
      terrain.objects = terrain.objects.map(o => {
        if (o.wallIndex == null || o.stair || o.w !== TILE || o.h !== WALL_ART_H) return o;
        const tx = o.wallIndex % Sim.MW;
        if (tx !== left && tx !== right) return o;
        return brokenWallEnd(o, tx === left ? -1 : 1, BATTLE_ART.rampart.edges, TILE);
      });
    }
    const h = gateArtHeight(n * TILE, frame), above = ruin && M.fort[2] > 0;
    const base = ruin && h > TILE * 2 ? (M.fort[1] + 1) * TILE : (g.y0 + 2) * TILE;
    for (let k = 0; k < n; k++) {
      const x = g.x0 - wide + k;
      if (x < 0 || x >= Sim.MW) continue;
      terrain.objects.push({ gate: true, motion: terrain.gateMotion[i], image: gateSprite(n, k, frame, above),
        x: x * TILE, y: base - h, w: TILE, h, base, sort: ruin ? -1 : base - TILE * .6, alpha: 1 });
    }
  }
  if (terrain.miniBase) refreshFortMini(terrain, TILE);
}

// Split the buckled lintel, doors and posts into independently falling pieces.
// A fixed ground clip hides their lower edges as they settle into the heaps.
function drawGateFall({ x, w, base, wings, start }) {
  const t = S.t - start;
  if (t >= .65 || !BATTLE_ART.breachAtlas) return;
  const rise = galleryRise(w), h = gateArtHeight(w, 4), D = SCENE_DENSITY;
  ctx.save();
  const top = Math.min(base - h, ...wings.map(o => o.y)) - 6;
  ctx.beginPath(); ctx.rect(x - TILE * 3, top, w + TILE * 6, Math.max(base, ...wings.map(o => o.base)) - top); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  for (const o of wings) {
    const sign = o.x + o.w / 2 < x + w / 2 ? -1 : 1;
    const tower = o.w !== TILE;
    // Break the flanks along the mortar joints. The heavy base gives way
    // before the watch room, with a separate trajectory for the roof.
    const rows = tower ? (o.h > 120 ? [0, 28, 57, 86, 118, 146, o.h] : [0, 31, 62, 90, o.h]) : [0, 18, 36, 54, 72, 96, 122, o.h].filter((y, i, a) => !i || y > a[i - 1] && y <= o.h);
    for (let i = rows.length - 2; i >= 0; i--) {
      const y = rows[i], h = rows[i + 1] - y;
      const delay = (tower ? .19 : .25) - y * .001 + (sign > 0 ? .03 : 0);
      const p = Math.max(0, (t - delay) / .36);
      if (p >= 1) continue;
      ctx.save();
      ctx.translate(o.x + o.w / 2 - sign * Math.round((9 + i * 4) * p), o.y + h / 2 + y + Math.round((o.h - y + 16) * p * p));
      ctx.rotate(sign * (i % 2 ? .56 : -.64) * p);
      ctx.globalAlpha = Math.min(1, 3 * (1 - p));
      ctx.drawImage(o.image, 0, y * D, o.w * D, h * D, -o.w / 2, -h / 2, o.w, h);
      ctx.restore();
    }
  }
  const sheet = gatePanel(w, t < .065 ? 3 : 4);
  for (const side of [-1, 1]) {
    const half = w / 2, lag = side > 0 ? .04 : 0;
    const piece = (left, top, width, height, delay, duration, spin, drift) => {
      const p = Math.max(0, (t - delay - lag) / duration);
      if (p >= 1) return;
      const sx = side < 0 ? left : w - left - width;
      ctx.save();
      ctx.translate(x + sx + width / 2 + side * Math.round(drift * p), base - h + top + height / 2 + Math.round((h - top + 30) * p * p));
      ctx.rotate(side * spin * p);
      ctx.drawImage(sheet, sx * D, top * D, width * D, height * D, -width / 2, -height / 2, width, height);
      ctx.restore();
    };
    const post = Math.round(w * .21);
    const lintel = rise + Math.round((h - rise) * 38 / 104);
    piece(0, lintel, post, h - lintel, .18, .32, .4, 21);
    piece(post, lintel, half - post, h - lintel, .065, .28, -.62, 19);
    piece(0, rise, half, lintel - rise, .1, .41, -.36, 7);
    if (rise) {
      const ridge = Math.round(rise * .48);
      piece(0, ridge, half, rise - ridge, .115, .37, -.56, 14);
      piece(0, 0, half, ridge, .155, .43, -.48, 6);
    }
  }
  ctx.restore();
}
function drawGateDebris({ x, w, base, start, fallen, hit }) {
  const t = S.t - start;
  ctx.save();
  let seed = 31 + x + Math.floor(start * 100);
  const rand = n => (seed = seed * 16807 % 2147483647) % n;
  if (fallen) {
    // Stagger two low dust fronts underneath the falling eaves and towers.
    for (let i = 0; i < 24; i++) {
      const side = i % 2 ? 1 : -1, u = rand(100) / 100;
      const p = (t - .21 - u * .2 - rand(8) / 100) / .65;
      const px = x + w / 2 + side * (u * (w / 2 + 38) + p * 25);
      const py = base - 10 - rand(19) - p * 23;
      if (p < 0 || p >= 1) continue;
      const r = Math.round(5 + Math.sqrt(p) * 21);
      ctx.globalAlpha = .62 * (1 - p);
      ctx.fillStyle = i % 3 ? '#b89267' : '#e0bf8a';
      for (let j = -4; j <= 4; j++) {
        const half = Math.round(r * Math.sqrt(1 - j * j / 19));
        const top = Math.round(j * r / 6);
        ctx.fillRect(Math.round(px) - half, Math.round(py) + top, half * 2, Math.round((j + 1) * r / 6) - top);
      }
    }
  }
  for (let i = 0; i < (fallen ? 52 : 7); i++) {
    const tile = fallen && i % 3 !== 0, side = i % 2 ? 1 : -1;
    const dt = t - (tile ? .12 + rand(23) / 100 : 0);
    const ox = fallen ? x + w / 2 + side * rand(w / 2 + (tile ? 45 : 0)) : hit;
    const px = ox + side * dt * (30 + rand(94));
    const py = base - (tile ? 52 + rand(49 + galleryRise(w)) : 44) - dt * (48 + rand(96)) + dt * dt * (fallen ? 470 : 870);
    const size = (fallen ? 3 : 2) + rand(fallen ? 7 : 4), spin = rand(10) - 5;
    if (dt < 0 || py > base - 3) continue;
    ctx.save(); ctx.translate(Math.round(px), Math.round(py)); ctx.rotate(spin * (dt + .6));
    ctx.globalAlpha = Math.min(1, (base - py) / 14, fallen ? 1 : (.34 - dt) * 10);
    ctx.fillStyle = tile ? '#302a31' : '#542419'; ctx.fillRect(-size / 2, 0, size, tile ? 5 : 3);
    ctx.fillStyle = tile ? '#827967' : '#b45d30'; ctx.fillRect(-size / 2, 0, size - 1, tile ? 3 : 2);
    ctx.fillStyle = tile ? '#cfb690' : '#ffca70'; ctx.fillRect(-size / 2, 0, size - 2, 1);
    ctx.restore();
  }
  ctx.restore();
}
function drawGateBars(occupied) {   // 닫힌 성문의 이름과 남은 내구
  const gates = S.map.gateList || [];
  for (const [i,g] of gates.entries()) if (g.hp > 0) {
    const x = (g.x0 + g.x1 + 1) / 2 * TILE;
    const roof = (g.y0 + 2) * TILE - gateArtHeight((g.x1 - g.x0 + 1) * TILE, 0) - 21;   // 지붕 위 → 문 위쪽 → 더 위: 병사와 이름을 가리지 않는 첫 자리
    const y = [roof, g.y0 * TILE - 4, roof - 34, roof - 68].find(y => !occupied.some(p => Math.abs(p.x-x)<p.rx+49 && Math.abs(p.y-y-4)<p.ry+17)) ?? roof;
    ctx.fillStyle = '#20181bea'; ctx.fillRect(x-49,y-12,98,33);
    ctx.fillStyle = COLORS.goldTrim; ctx.fillRect(x-49,y-12,98,1);
    label((gates.length > 1 ? '성문 ' + (i+1) : '관문') + (g.crew ? ' 수리' : ''), x, y, 15, g.crew ? COLORS.heal : COLORS.goldSel, 'center');
    bar(x-44,y+10,88,7,g.hp/g.maxHp,S.attacker === 'player' ? COLORS.danger : COLORS.ally);
  }
}
// 성벽 위의 네 줄은 뒤 난간과 앞 성가퀴 사이의 걷는 길 안에만 그린다. foot: 그림 위 끝에서 첫 줄 발까지 · row: 줄 간격 · stair: 계단 한 단 · edge: 망루·벽 끝 옆 칸에서 안쪽으로 당기는 거리
const WALL_WALK = { foot: 27, row: 21, stair: 12, edge: 7 };
function onMove(u, f) { const a = f(u.tx, u.ty), p = u.mv ? Math.min(1, u.mv.t / u.mv.dur) : 0; return p ? a * (1 - p) + f(u.mv.nx, u.mv.ny) * p : a; }
function wallHeight(u) { return onMove(u, (x, y) => Sim.height(S, Sim.ti(x, y))); }
function wallLift(u) {
  const F = S.map.fort; if (!F) return 0;
  return onMove(u, (x, y) => { const h = Sim.height(S, Sim.ti(x, y)); return h < Sim.WALL.top ? h * WALL_WALK.stair : (y - F[0] + .5) * TILE + 8 - (F[1] + 1 - F[0]) * TILE + WALL_ART_H - WALL_WALK.foot - (y - F[0]) * WALL_WALK.row; });
}
function wallNudge(u) {
  const walk = (x, y) => x >= 0 && x < Sim.MW && S.map.walls.get(Sim.ti(x, y)) === 1;
  return onMove(u, (x, y) => walk(x, y) ? WALL_WALK.edge * (walk(x + 1, y) - walk(x - 1, y)) : 0);
}
function drawWorld() {
  if(terrain.battleAtlasReady===false&&BATTLE_ART.terrainObjects)battleTerrain();
  syncGates();
  const z = Z(), vw = VPW / z, vhh = vh / z, D = terrain.density || 1, camX = Math.round(cam.x * z) / z, camY = Math.round(cam.y * z) / z; wz = z; worldDraw = true;   // 화면 픽셀에 맞춰 움직여야 도트가 반짝이지 않는다
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.beginPath(); ctx.rect(LEFT_W, TB_H, VPW, vh); ctx.clip();
  ctx.fillStyle = COLORS.ink; ctx.fillRect(LEFT_W, TB_H, VPW, vh); ctx.drawImage(terrain, camX * D, camY * D, vw * D, vhh * D, LEFT_W, TB_H, VPW, vh);
  ctx.translate(LEFT_W, TB_H); ctx.scale(z, z); ctx.translate(-camX, -camY);
  const tileBox = (tx, ty, col, fill) => { if (fill) { ctx.fillStyle = fill; ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE); } ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2); };
  const c = ctrlOf();
  if (c && alive(c)) { tileBox(c.tx, c.ty, COLORS.gold, 'rgba(255,211,77,.16)'); if (c.mv) tileBox(c.mv.nx, c.mv.ny, 'rgba(255,211,77,.5)'); }   // 조작 캐릭터가 서 있는 칸
  const focus = new Set(army().units.filter(u => alive(u) && u.order.type === 'attack' && u.order.target && alive(u.order.target)).map(u => u.order.target));
  for (const t of focus) tileBox(t.tx, t.ty, COLORS.danger, 'rgba(255,90,74,.18)');   // 집중 공격 표적
  for (const m of marks) { const tx = Math.floor(m.x / TILE), ty = Math.floor(m.y / TILE), g = 1.4 - m.t; ctx.strokeStyle = m.col; ctx.globalAlpha = m.t / 0.7; ctx.lineWidth = 3; ctx.strokeRect(tx * TILE - g * 6, ty * TILE - g * 6, TILE + g * 12, TILE + g * 12); ctx.globalAlpha = 1; }
  for (const f of S.fx) {
    const fallen = f.kind === 'fall' && S.units.find(u => u.id === f.unitId);
    if (f.kind !== 'rock' && f.kind !== 'oil') drawBattleEffect(ctx, f, T, fallen && styleOf(fallen), fallen?.team);
  }
  const seen = S.units.filter(u => alive(u) && !(u.x < cam.x - 60 || u.x > cam.x + vw + 60 || u.y < cam.y - 90 || u.y > cam.y + vhh + 60));
  const props = (terrain.objects || []).filter(o => o.x < cam.x + vw && o.x + o.w > cam.x && o.y < cam.y + vhh && o.base > cam.y), hidden = new Set();
  // 프레임 안에서 발밑·몸·이름표가 같은 스타일을 사용한다. 다음 프레임의 전환과 승하마는 다시 읽는다.
  const controls=new Set(activePlayerArmies().filter(A=>A!==army()).map(A=>A.ctrl));
  const lifted=seen.map(u=>[u,wallLift(u)]).filter(([,h])=>h).map(([u,h])=>[u,h,u.x,u.y]);for(const [u,h] of lifted){u.x+=wallNudge(u);u.y-=h;}   // 그리는 동안만 올린다 (아래에서 되돌림)
  const fort=S.map.fort, lift=new Map(lifted), top=u=>wallHeight(u)>Sim.WALL.top*.7||fort&&fort[2]<0&&u.y>(S.map.gateList[0].y0+2)*TILE&&u.y<(fort[1]+.4)*TILE;   // 성벽 위, 또는 성문 앞 통로 (문루에 가리지 않게)
  const overlays=seen.map(u=>({...unitOverlay(u,controls),sort:top(u)?(fort[1]+1-.6)*TILE+.02+u.y*1e-5:u.y+(lift.get(u)||0)}));   // 계단 위의 병사는 서 있는 칸의 앞뒤 순서를 따른다
  for(const {u,style} of overlays)if(!lift.has(u))drawUnitFeet(u,style);
  // 가림 검사는 해당 소품과 세로 범위가 겹치는 인물만 확인한다.
  const byY=overlays.slice().sort((a,b)=>a.sort-b.sort);
  // A connected gallery fades as one facade instead of vertical strips.
  for (const m of terrain.gateMotion || []) m.blocked = false;
  for(const o of props){
    let lo=0, hi=byY.length, blocked=false;
    const side=o.brokenEnd||0, mid=o.x+o.w*(2+side)/4, reach=o.w*(side?.225:.45);   // 무너진 단면은 서 있는 벽 한 칸만 병사를 가린다 (잔해 쪽은 아님)
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(byY[m].sort<=o.y+6)lo=m+1;else hi=m;
    }
    for(let i=lo;i<byY.length && byY[i].sort<o.sort;i++){
      const info=byY[i];
      if(o.stair||lift.has(info.u)||Math.abs(info.x-mid)>=reach)continue;
      blocked=true;
      if(info.mine||focus.has(info.u))hidden.add(info);
    }
    if (o.gate) o.motion.blocked ||= blocked;
    else o.alpha+=((blocked ? .4 : 1)-o.alpha)*.15;
  }
  for (const m of terrain.gateMotion || []) {
    m.alpha ??= 1;
    m.alpha += ((m.blocked ? .46 : 1) - m.alpha) * .15;
  }
  const gateFx = terrain.gateMotion?.map(m => m.fx).filter(f => f && f.x < cam.x + vw + 100 && f.x + f.w > cam.x - 100) || [];
  const layers=byY.concat(props.map(o=>({o,sort:o.sort})));
  for (const f of gateFx) if (f.fallen) layers.push({ fall: f, sort: -.5 });
  layers.sort((a,b)=>a.sort-b.sort);
  for(const d of layers){
    if (d.fall) { drawGateFall(d.fall); continue; }
    if(d.u){if(lift.has(d.u))drawUnitFeet(d.u,d.style);drawUnitBody(d.u,undefined,d.style);continue;}
    const o=d.o, hit=o.motion?.fx;
    const shake=hit && !hit.fallen ? Math.round(2*Math.sin((S.t-hit.start)*60)*Math.max(0,1-(S.t-hit.start)*6)) : 0;
    ctx.globalAlpha=hit?.fallen ? Math.min(1,(S.t-hit.start)*4) : o.motion?.alpha ?? o.alpha;
    ctx.drawImage(o.image,o.x,o.y+shake,o.w,o.h);ctx.globalAlpha=1;
  }
  for(const info of hidden)drawUnitBody(info.u,.45,info.style);
  for (const f of gateFx) drawGateDebris(f);
  for (const f of S.fx) if (f.kind === 'rock' || f.kind === 'oil') drawDrop(f);
  ctx.drawImage(battleGlaze(S.theme, VPW, vh), camX, camY, vw, vhh);
  overlays.sort((a,b)=>unitLabelRank(a)-unitLabelRank(b)||a.y-b.y);
  const screenH=cv.clientHeight || (mobile?375:VH);
  const minNamePx=Math.ceil(9*VH/(screenH*wz));
  const occupied=overlays.map(({x,y,head})=>({x,y:(head+y)/2,rx:13,ry:(y-head)/2}));
  for(const {x,head,top,ally,u} of overlays){
    if(ally || u.hp<u.maxHp || u.isLeader)occupied.push({x,y:(head+top)/2,rx:u.r*1.2,ry:(head-top)/2});
  }
  for(const info of overlays)drawUnitStatus(info,occupied,minNamePx);
  for(const [u,,x,y] of lifted){u.x=x;u.y=y;}
  drawGateBars(occupied);
  for (const p of S.proj) { if (p.big) { ctx.save(); ctx.translate(p.x, p.y); ctx.scale(2, 2); ctx.translate(-p.x, -p.y); drawBattleProjectile(ctx, p); ctx.restore(); } else drawBattleProjectile(ctx, p); }   // 강궁 화살(p.big): 그리기 배율 2배
  for (const t of S.texts) { if (t.k && t.k !== 'sys' && !SHOW[t.k]) continue; ctx.globalAlpha = Math.min(1, t.t * 2); label(String(t.s), t.x, t.y, 18, t.col, 'center'); ctx.globalAlpha = 1; }
  ctx.restore(); wz = 1; worldDraw = false;
}

// ---------- HUD (PC) ----------
function drawPortrait(u, x, y, w, h, click = true) {   // 한 칸 초상: 클릭 = 조작 캐릭터로 선택(그 군단으로 전환), 더블클릭 = 화면 이동
  const on = u === ctrlOf(), cx = x + w / 2, k = h / 36;
  panel(x, y, w, h, on ? COLORS.gold : UI_STYLE.border, on ? 3 : 1);
  ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, w - 2, h - 2); ctx.clip(); ctx.globalAlpha = u.dead ? 0.25 : u.out ? 0.45 : 1;
  drawBattlePortrait(ctx, x+2, y+2, w-4, h-7*k, styleOf(u), { t: T, team:u.team }); ctx.restore();
  if (!u.dead && !u.out) bar(x + 2, y + h - 4, w - 4, 3 * k, u.hp / u.maxHp, hpCol(u.hp / u.maxHp));
  if (u.dead) label('✕', cx, y + h / 2, 22, COLORS.danger, 'center'); else if (u.out) label('철', cx, y + h / 2, 16, COLORS.silver2, 'center');
  if (click) btns.push({ id: 'slot' + u.id, x, y, w, h });
}
function drawToolbar() {
  panel(0,0,VW,TB_H,COLORS.goldTrim,2,UI_STYLE.panel);
  const u = ctrlOf();
  label('조작: ' + army().name + (u ? ' · ' + u.name : ''), 12, 20, 17, COLORS.gold);
  label('Space 행동 · ← → 장수 · ↑ ↓ 군단', 12, 44, 14, COLORS.silver2);
  [['화면', 800], ['전투', 968], ['메뉴', 1179]].forEach(([s, x]) => label(s, x, 8, 12, COLORS.silver2, 'center'));
  button('m:zoom', 748, 18, 104, 34, '거리 ×' + Z(), false);   // 거리·속도·자동은 시스템 버튼 바로 왼쪽에 붙인다
  button('m:speed', 860, 18, 104, 34, '속도 ×' + SPEEDS[speedIdx], false);
  button('cmd:auto', 972, 18, 104, 34, S.auto ? '자동 ON' : '자동 OFF', S.auto);
  button('cmd:menu', 1084, 18, 190, 34, '시스템', false);
}
// 능력치 실시간 표기: 버프·오라·피로가 반영된 현재값 하나만 쓰고, 기본값보다 오르면 초록·내리면 주황으로 칠한다.
class StatText extends String { constructor(t, col) { super(t); this.col = col; } }
const FATIGUE_KEYS = ['atk', 'df', 'ad', 'md', 'sp'];
function statShow(u, key) {
  const base = Math.round(u[key]), live = Math.round(combatStat(u, key) * (FATIGUE_KEYS.includes(key) ? Sim.fatigueMultiplier(u) : 1)), sfx = key === 'aa' ? '%' : '';
  return new StatText(live + sfx, live === base ? null : live > base ? '#7dff9a' : '#ff9a7d');
}
const combatStat = (u, key) => Sim.combatStat(S, u, key);
function drawLeftPanel() {
  panel(0, TB_H, LEFT_W, vh, 'rgba(255,255,255,.2)', 1);
  const u = ctrlOf(); if (!u) return;
  const rows = [['체력', `${Math.ceil(u.hp)}/${u.maxHp}`], ['기력', mpText(u, true)], ['피로', Math.round(Sim.effectiveFt(u))], ...(u.generic ? [] : [['경험', u.lv >= Sim.MAX_LEVEL ? '최고' : `${Math.floor(u.xp)}/${Sim.XP_NEED(u.lv)}`]]), ['공격', statShow(u, 'atk')], ['방어', statShow(u, 'df')], ['공효', statShow(u, 'ar')], ['방효', statShow(u, 'dr')], ['궁방', statShow(u, 'ad')], ['술방', statShow(u, 'md')], ['회피', statShow(u, 'aa')], ['회복', statShow(u, 'hr')], ['기동', statShow(u, 'sp')], ['상성', u.category ? matchupShort(u.category) : '—'], ['상태', stText(u)]];
  label(u.name, 10, TB_H + 18, 20, hpCol(u.hp / u.maxHp, COLORS.gold)); if (u.sg) label(gradeTag(u.sg), LEFT_W - 6, TB_H + 18, 13, Sim.SOLDIER_GRADE_COLOR[u.sg], 'right'); label(battleClass(u) + (u.generic ? '·' + u.subclass : ' Lv' + u.lv), 10, TB_H + 42, u.grow && u.grow.length ? 13 : 16, COLORS.silver);
  bar(8, TB_H + 58, LEFT_W - 16, 5, u.hp / u.maxHp, hpCol(u.hp / u.maxHp));
  rows.forEach((r, i) => { const y = TB_H + 76 + i * 21.5, [v, size] = fitText(r[1], 16, LEFT_W - 58); label(r[0], 10, y, 16, COLORS.silver2); label(v, LEFT_W - 8, y, size, r[1] && r[1].col ? r[1].col : r[0] === '체력' ? hpCol(u.hp / u.maxHp, COLORS.silver) : r[0] === '피로' && r[1] > 50 ? '#ffb04d' : COLORS.silver, 'right'); });
}
function drawSpellPanel() {
  const u = ctrlOf(), sk = u ? Sim.skills(u) : []; if (!sk.length) return;
  const x = LEFT_W + 8, y = TB_H + 8, locked = S.lock.player > 0;
  panel(x, y, 210, 30 + sk.length * 28, locked ? COLORS.danger : COLORS.gold, 2);
  label(locked ? `술법 잠금 ${Math.ceil(S.lock.player)}초` : `${u.name} 술법 (Space)`, x + 8, y + 15, 16, locked ? COLORS.danger : COLORS.gold);
  sk.forEach((k, i) => { const q = skillInfo(u, k), ok = SPECIAL[k] ? q.ok : u.mp >= q.mp && !locked; label(SPECIAL[k] ? `${i + 1} ${q.name}  ${q.cd > 0 ? Math.ceil(q.cd) + '초' : '—'}` : `${i + 1} ${q.name}  기력 ${q.mp}`, x + 8, y + 44 + i * 28, 16, u.spellSel === i ? COLORS.gold : ok ? COLORS.silver : COLORS.dim); if (u.spellSel === i) label('◀', x + 196, y + 44 + i * 28, 16, COLORS.gold, 'right'); btns.push({ id: 'spell:' + i, x, y: y + 30 + i * 28, w: 210, h: 28 }); });
}
// 조이스틱과 원형 행동 버튼은 동일한 도트 다각형을 쓴다.
function dialPath(cx,cy,r) {
  ctx.beginPath();
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.round((cx+Math.cos(a)*r)/2)*2,y=Math.round((cy+Math.sin(a)*r)/2)*2;
    if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.closePath();
}
function drawStick() {
  if (!stick && (selectMode || menuOpen || S.over)) return;
  const cx=stick?stick.ox:160, cy=stick?stick.oy:VH-TOUCH-128;
  ctx.save(); ctx.globalAlpha=stick ? .68 : .38;
  dialPath(cx,cy,STICK_R);ctx.fillStyle=UI_STYLE.glass;ctx.fill();
  ctx.strokeStyle=COLORS.goldTrim;ctx.lineWidth=3;ctx.stroke();
  if(stick){
    dialPath(cx+stick.kx,cy+stick.ky,30);
    ctx.fillStyle=stick.dir?COLORS.gold:UI_STYLE.button;ctx.fill();ctx.strokeStyle=COLORS.silver2;ctx.stroke();
  } else label('누른 채 끌기',cx,cy,16,COLORS.silver,'center');
  ctx.restore();
}
function drawPad() {   // 보조키 윈도우: 마우스로 누르고 있으면 계속 이동, 가운데 = 행동
  if (!padVisible) return;
  const bs = mobile ? 84 : 52, g = mobile ? 4 : 3, head = mobile ? 0 : 24, w = bs * 3 + g * 4 + (mobile ? 0 : 6), h = bs * 3 + g * 4 + head;
  const x0 = mobile ? 14 : VW - w - 10, y0 = mobile ? VH - h - 14 : TB_H + vh - h - 10;
  if (!mobile) { panel(x0, y0, w, h, COLORS.silver2, 2, UI_STYLE.glass); label('보조키', x0 + w / 2, y0 + 12, 16, COLORS.silver2, 'center'); }
  PAD.forEach(([n, dx, dy, ch], i) => {
    const x = x0 + (mobile ? 0 : 5) + g + (i % 3) * (bs + g), y = y0 + head + g + Math.floor(i / 3) * (bs + g), on = padDir && padDir[0] === dx && padDir[1] === dy && (dx || dy);
    drawButtonFace(x,y,bs,bs,on);
    label(mobile && !dx && !dy ? '●' : ch, x + bs / 2, y + bs / 2, dx || dy ? 26 : 16, on ? COLORS.gold : COLORS.silver, 'center');
    btns.push({ id: 'pad:' + dx + ',' + dy, x, y, w: bs, h: bs });
  });
}
function fitText(s, size, maxW, minSize = 10) {   // 열 폭에 맞춰 글자를 minSize 까지 줄이고, 그래도 넘치면 끝을 … 로 자른다 (PC 표 전용)
  s = String(s); const w = t => (ctx.measureText(t) || { width: 0 }).width;
  for (; size >= minSize; size--) { ctx.font = `bold ${size}px ${UI_STYLE.font}`; if (w(s) <= maxW) return [s, size]; }
  while (s.length > 1 && w(s + '…') > maxW) s = s.slice(0, -1);
  return [s + '…', minSize];
}
function dimOver(b) { ctx.fillStyle = UI_STYLE.disabled; ctx.fillRect(b.x, b.y, b.w, b.h); }   // 눌러도 아무 일 없는 버튼을 흐리게
function drawTable() {
  const y0 = TB_H + vh; ctx.fillStyle = COLORS.ink; ctx.fillRect(0, y0, VW, tblH); ctx.fillStyle = 'rgba(255,211,77,.35)'; ctx.fillRect(0, y0, VW, 2);
  const A = army(), compact = tblCompact, names = tblAbility ? ['이름', '공격', '방어', '궁방', '술방', '회피', '회복', '상태'] : ['이름', '병종', '체력', '기력·피로', '상태'], rh = 22, headH = 54, cw = VPW / Math.max(Sim.ARMY_MAX, A.units.length), dataY = y0 + headH, hpRow = tblAbility ? -1 : 2, hy = y0 + 6;
  if (!compact) names.forEach((r, i) => label(r, 10, dataY + 12 + i * rh, 15, COLORS.silver2));
  panel(LEFT_W + 1, y0 + 2, VPW - 2, tblH - 4, UI_STYLE.border, 2, UI_STYLE.glass);
  // 머리줄: 진형 · 행동지침 · 군단 전환 · 지원 · 전투력 (명세 75)
  button('form:' + A.id, 154, hy, 84, 30, '진형 ' + FORMATION_NAME[A.formation] + formMark(formVs(A)), formOpen, 14);
  [['idle', '자유', 244], ['stop', '방어', 322], ['charge', '돌격', 400], ['retreat', '후퇴', 478]].forEach(([id, title, x]) => button('order:' + A.id + ':' + id, x, hy, 74, 30, title, A.order === id, 14));
  button('armyT', 576, hy, 118, 30, '군단 전환', false, 14, {off:activePlayerArmies().length < 2});
  button('cmd:support', 698, hy, 118, 30, `지원 ${supportCount()}`, supportOpen, 14, {off:!supportCount()});
  button('cmd:switch', 822, hy, 96, 30, A.switched ? '전환 해제' : '병종 전환', !!A.switched, 14, {key:'X'});
  if(A.switched){ctx.fillStyle=COLORS.gold;ctx.fillRect(828,hy+25,84,2);}
  if (canDrop()) [['rock', 926], ['oil', 1006]].forEach(([k, x]) => { const [text, off] = dropText(k); button('drop:' + k, x, hy, 74, 30, DROP_NAME[k] + (/\d/.test(text) ? ' ' + text : ''), false, 13, { off }); });   // 명세 143: 내 성을 지킬 때
  else [['left', '◀ 우회', 926], ['right', '우회 ▶', 1006]].forEach(([id, title, x]) => button('order:' + A.id + ':' + id, x, hy, 74, 30, title, A.order === id, 14, { off: !Sim.canFlank(S) }));   // 명세 137
  label(`⚔ ${Sim.battlePower(A)} · ${A.name}`, 1090, hy + 15, 15, COLORS.goldSel, 'left', 182);
  if (compact) return;
  A.units.forEach((u, c) => {
    const x = LEFT_W + c * cw, isSel = u === ctrlOf(), gone = u.dead || u.out;
    if (isSel) { ctx.fillStyle = 'rgba(223,190,128,.18)'; ctx.fillRect(x, dataY, cw, tblH - headH); ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2; ctx.strokeRect(x + 1, dataY + 1, cw - 2, tblH - headH - 3); }
    if (!gone && hpRow >= 0) { ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = hpCol(u.hp / u.maxHp); ctx.fillRect(x + 3, dataY + 2 + hpRow * rh, (cw - 6) * u.hp / u.maxHp, rh - 4); ctx.restore(); }
    const col = u.dead ? COLORS.danger : u.out ? COLORS.dim : isSel ? COLORS.goldSel : COLORS.silver;
    const cells = tblAbility ? [u.name, statShow(u, 'atk'), statShow(u, 'df'), statShow(u, 'ad'), statShow(u, 'md'), statShow(u, 'aa'), statShow(u, 'hr'), stText(u)] : [`${u.name}${u.generic ? '' : ' Lv' + u.lv}`, CATEGORY_NAME[u.category], Math.ceil(u.hp), `${mpText(u)} · ${Math.round(Sim.effectiveFt(u))}`, stText(u)];
    cells.forEach((v, i) => {
      const [txt, size] = fitText(v, cw > 100 ? 15 : 13, cw - 4);
      label(txt, x + cw / 2, dataY + 12 + i * rh, size, v && v.col ? v.col : !tblAbility && i === 2 ? hpCol(u.hp / u.maxHp, col) : !tblAbility && i === 3 && u.ft > 50 ? '#ffb04d' : col, 'center');
    });
    btns.push({ id: 'col' + u.id, x, y: dataY, w: cw, h: tblH - headH });
  });
}

// ---------- HUD (모바일) ----------
let unitListOpen = false;   // 모바일 부대원 팝업
function mobBtn2(id, x, y, l1, l2, on, dim) {   // 86px 두 줄 버튼
  drawButtonFace(x,y,TOUCH,TOUCH,on && !dim);
  if (dim) dimOver({x,y,w:TOUCH,h:TOUCH});
  label(l1, x + TOUCH / 2, y + TOUCH * 0.32, 16, dim ? COLORS.dim : on ? COLORS.goldSel : COLORS.silver, 'center', TOUCH - 8); label(l2, x + TOUCH / 2, y + TOUCH * 0.7, 16, dim ? COLORS.dim : on ? COLORS.goldSel : COLORS.silver, 'center', TOUCH - 8);
  btns.push({ id, x, y, w: TOUCH, h: TOUCH });
}
function drawToolbarMobile() {   // 하단 한 줄 (버튼 13개 × 86px): 군단 전환 · 지원 · 진형 · 행동지침 4 · ◀ 조작 초상 ▶ · 군단장 초상 · 부대원 팝업
  const ORDERS = [['idle', '자유'], ['stop', '방어'], ['charge', '돌격'], ['retreat', '후퇴']], y0 = VH - TOUCH - 4, X = [8, 97, 186, 289, 399, 509, 619, 722, 811, 900, 1003, 1092, 1181], A = army(), cur = ctrlOf(), lead = A.leader, n = supportCount();
  panel(0, y0 - 4, VW, TOUCH + 8, UI_STYLE.border, 1, UI_STYLE.glass);
  mobBtn2('armyT', X[0], y0, '군단', '전환', false, activePlayerArmies().length < 2);
  mobBtn2('cmd:support', X[1], y0, '지원', String(n), supportOpen, !n);
  button('form:' + A.id, X[2], y0, TOUCH, TOUCH, FORMATION_NAME[A.formation] + formMark(formVs(A)), formOpen, 15); label('진형', X[2] + TOUCH / 2, y0 + 16, 11, COLORS.silver2, 'center');
  ORDERS.forEach(([id, title], k) => button('order:' + A.id + ':' + id, X[3 + k], y0, TOUCH, TOUCH, title, A.order === id, 16));
  if (Sim.canFlank(S) && !tutorialBattle) [['left', '◀', 916], ['right', '▶', 1016]].forEach(([id, mark, x]) => mobBtn2('order:' + A.id + ':' + id, x, y0 - TOUCH - 10, mark, '우회', A.order === id, false));   // 명세 137: 들판 전투에서만, 술법 버튼 아래에
  if (canDrop()) [['rock', 916], ['oil', 1016]].forEach(([k, x]) => { const [text, off] = dropText(k); mobBtn2('drop:' + k, x, y0 - TOUCH - 10, DROP_NAME[k], text, false, off); });
  // 같은 크기의 터치 영역을 두고 행동 지침 사이에 24px 여백을 확보한다.
  [COLORS.silver2, COLORS.gold, '#f19279'].forEach((color, i) => {
    ctx.fillStyle = color; ctx.fillRect(X[i+4]+24, y0+TOUCH-12, TOUCH-48, 3);
  });
  button('m:prevUnit', X[7], y0, TOUCH, TOUCH, '◀', false, 26);
  if (cur) drawPortrait(cur, X[8], y0, TOUCH, TOUCH);
  button('m:nextUnit', X[9], y0, TOUCH, TOUCH, '▶', false, 26);
  if (lead) drawPortrait(lead, X[10], y0, TOUCH, TOUCH, false);
  mobBtn2('cmd:switch', X[12], y0, A.switched?'전환 중':'병종', A.switched?'해제':'전환', !!A.switched, false);
  ctx.fillStyle=A.switched?COLORS.goldSel:UI_STYLE.border;ctx.fillRect(X[12]+10,y0+42,66,2);
  mobBtn2('m:unitlist', X[11], y0, '부대원', `${A.units.length}/${S.units.filter(u => u.army === A).length}`, unitListOpen, false);
}
const unitListOf = () => { const list = S.units.filter(u => u.army === army()).slice(0, 18), h = Math.ceil(list.length / 6) * 89; return { list, h, y: 615 - h }; };
function drawUnitList() {   // 부대원 팝업(상태창 위에 그린다): 한 줄 6명, 초상 86px (간격 3), 누르면 그 장수를 조작하고 닫힌다
  const { list, h, y } = unitListOf();
  panel(1, y - 3, 6 * 89 + 2, h + 2, COLORS.gold, 2, UI_STYLE.panel);
  list.forEach((u, i) => drawPortrait(u, 4 + (i % 6) * 89, y + Math.floor(i / 6) * 89, TOUCH, TOUCH));
}
function drawMobileSide() {   // 상단: 화면 → 전투 → 메뉴 순으로 86px 터치 버튼을 한 줄에 둔다 (오른쪽 위는 미니맵)
  const y = 4, xs = [6, 162, 318, 474];
  button('m:zoom', xs[0], y, 150, TOUCH, '거리 ×' + Z(), false, 17);
  button('m:speed', xs[1], y, 150, TOUCH, '속도 ×' + SPEEDS[speedIdx], false, 17);
  button('cmd:auto', xs[2], y, 150, TOUCH, S.auto ? '자동 ON' : '자동 OFF', S.auto, 17);
  button('cmd:menu', xs[3], y, 150, TOUCH, '시스템', false, 17);
}
function roundBtn(id, cx, cy, r, title, sub, col, on) {
  dialPath(cx,cy,r); ctx.fillStyle=on?UI_STYLE.selected:UI_STYLE.glass; ctx.fill();
  ctx.strokeStyle=col;ctx.lineWidth=3;ctx.stroke();
  dialPath(cx,cy,r-5);ctx.strokeStyle=UI_STYLE.bevelLight;ctx.lineWidth=2;ctx.stroke();
  label(title, cx, cy - (sub ? 12 : 0), r > 60 ? 22 : 17, COLORS.silver, 'center', r * 1.8); if (sub) label(sub, cx, cy + 16, r > 60 ? 22 : 15, col, 'center');
  btns.push({ id, x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, cx, cy, r });
}
const skillInfo = (u, k) => SPECIAL[k] ? { name: Sim.specialOf(u).name, short: Sim.specialOf(u).name, mp: 0, cd: Math.max(0, u.spT), locked: false, ok: u.spT <= 0 } : { name: SPELL[k].name, short: SPELL[k].short || SPELL[k].name, mp: SPELL[k].mp, cd: Math.max(0, u.cdT), locked: S.lock.player > 0, ok: u.mp >= SPELL[k].mp && u.cdT <= 0 && !(S.lock.player > 0) };   // 마법·축복 한 줄 요약(PC 패널·모바일 스킬 버튼 공용)
const skillPos = i => [960 + i % 2 * 100, 288 + Math.floor(i / 2) * 96];
function drawActionsMobile() {   // 오른쪽 행동 영역: 행동 버튼 + (마법·축복 2개 이상이면) 스킬 버튼 줄
  const u = ctrlOf(); if (!u) return;
  const primary = actionInfo(u), sk = Sim.skills(u);
  roundBtn('m:act', 1196, 500, 68, primary.name, cooldownText(primary), primary.ready ? COLORS.gold : COLORS.silver2, primary.ready);
  if (sk.length > 1) sk.forEach((k, i) => {
    const q = skillInfo(u, k), sel = u.spellSel === i, bless = !!SPECIAL[k], short = u.mp < q.mp;
    const sub = q.locked ? '잠금' : q.cd > 0 ? q.cd.toFixed(1) : bless ? '준비' : short ? '부족' : '기력 ' + q.mp;
    const [x, y] = skillPos(i); roundBtn('m:skill:' + i, x, y, 44, q.short, sub, sel ? COLORS.gold : q.locked ? COLORS.danger : q.ok ? COLORS.silver : COLORS.silver2, sel);
  });
}
function drawMobileStatus() {   // 전장을 가리지 않도록 조작에 필요한 핵심 수치만 고정 카드로 표시한다
  if (!SHOW.status) return;
  const u = ctrlOf(); if (!u) return;
  const x = 6, y = 96, w = 346, orange = '#ffb469';
  panel(x, y, w, 184, UI_STYLE.border, 1, UI_STYLE.glass);
  label(u.name, x + 10, y + 20, 20, hpCol(u.hp / u.maxHp, COLORS.gold), 'left', 130);
  label(u.generic ? (u.sg ? gradeTag(u.sg) : '') : 'Lv' + u.lv, x + w - 10, y + 20, 15, orange, 'right');
  label(`${u.generic ? catName(u.key) : battleClass(u)} · ${itemName(u)}`, x + 10, y + 43, 14, COLORS.silver, 'left', w - 20);
  bar(x + 10, y + 54, w - 20, 8, u.hp / u.maxHp, hpCol(u.hp / u.maxHp));
  label(`체력 ${Math.ceil(u.hp)}/${u.maxHp}`, x + 10, y + 79, 15, COLORS.silver);
  label(`기력 ${mpText(u, true)}`, x + w - 10, y + 79, 15, COLORS.silver, 'right');
  label(`공격 ${statShow(u, 'atk')}`, x + 10, y + 106, 15, COLORS.silver);
  label(`방어 ${statShow(u, 'df')}`, x + w - 10, y + 106, 15, COLORS.silver, 'right');
  label(`피로 ${Math.round(Sim.effectiveFt(u))}`, x + 10, y + 133, 15, Sim.effectiveFt(u) > 50 ? orange : COLORS.silver);
  label(`상태 ${u.dying?'빈사':stText(u)}`, x + w - 10, y + 133, 15, u.dying?orange:COLORS.silver, 'right');
  label(`상성 ${matchupShort(u.category)}`, x + 10, y + 160, 14, COLORS.silver2);
  label(`지형 ${terrainName(u)}`, x + w - 10, y + 160, 14, COLORS.silver2, 'right');
}

const itemName = u => u.item ? `${Sim.ITEMS[u.item].unique ? '★ ' : ''}${Sim.ITEMS[u.item].name}` : WEAPON_NAME[(styleOf(u) || {}).weapon] || '—';
const terrainName = u => { const t = S.map[Sim.ti(u.tx, u.ty)]; return t === 4 && S.theme === 'riverside' ? '여울' : ['평지', '숲', '바위', '물', '길'][t] || '—'; };   // 길과 여울은 같은 칸 번호다. 강변 전장에서만 여울
const WEAPON_NAME = { glaive: '청룡언월도', halberd: '방천화극', lance: '창', twin: '쌍철극', sword: '검', spear: '창', bow: '활', crossbow: '쇠뇌', fan: '부채', axe:'대부', serpentSpear:'장팔사모' };
function drawStatGrid(u, x, y, w, fs, col = COLORS.gold) {   // 원작 능력치 창과 같은 줄 구성
  const rh = fs + 9, top = rh * 1.5 + 6, c = w / 3, orange = '#ff9a3c', vx = Math.max(fs, mobile ? MIN_FONT : 0) * 2.2, cell = (k, v, i, r, span = 1) => { label(k, x + 8 + i * c, y + top + r * rh, fs, orange); label(String(v), x + 8 + i * c + vx, y + top + r * rh, fs, v && v.col ? v.col : COLORS.silver); };
  label(u.name, x + 8, y + 2 + rh * 0.5, fs + 2, hpCol(u.hp / u.maxHp, col)); if (!u.generic) label('레벨 ' + u.lv, x + w - 8, y + 2 + rh * 0.5, fs, orange, 'right');
  const terrain = terrainName(u), wp = itemName(u);
  const hr = statShow(u, 'hr'); label('체력', x + 8, y + top, fs, orange); label(Math.ceil(u.hp) + '/' + u.maxHp, x + 8 + vx, y + top, fs, hpCol(u.hp / u.maxHp, COLORS.silver)); label('회복', x + 8 + 2 * c, y + top, fs, orange); label(String(hr), x + 8 + 2 * c + vx, y + top, fs, hr.col || COLORS.silver);
  cell('공격', statShow(u, 'atk'), 0, 1); cell('방어', statShow(u, 'df'), 1, 1); cell('회피', statShow(u, 'aa'), 2, 1);
  cell('공효', statShow(u, 'ar'), 0, 2); cell('방효', statShow(u, 'dr'), 1, 2); cell('궁방', statShow(u, 'ad'), 2, 2);
  cell('술방', statShow(u, 'md'), 0, 3); cell('피로', Math.round(Sim.effectiveFt(u)), 1, 3); cell('기동', statShow(u, 'sp'), 2, 3);
  label('상태', x + 8, y + top + 4 * rh, fs, orange); label(stText(u), x + 8 + vx, y + top + 4 * rh, fs, COLORS.silver); label('지형', x + 8 + 1.6 * c, y + top + 4 * rh, fs, orange); label(terrain, x + 8 + 1.6 * c + Math.max(vx, fs * 2.6), y + top + 4 * rh, fs, COLORS.silver);
  label('장비', x + 8, y + top + 5 * rh, fs, orange); label(wp, x + 8 + fs * 3, y + top + 5 * rh, fs, COLORS.silver);
  return top + 5 * rh + 14;
}
function drawSelectUI() {   // 선택 단계: 원작 상태창처럼 능력치 창 + 확정 버튼, 전투는 멈춰 있다 (적을 눌렀으면 그 적의 정보)
  const u = selTarget && alive(selTarget) ? selTarget : ctrlOf(); if (!u) return; const foe = u.team === 'enemy';
  const col = foe ? COLORS.danger : COLORS.gold, title = foe ? '적 정보 · 전투 일시정지' : '캐릭터 선택 · 전투 일시정지';
  if (mobile) { panel(VW / 2 - 230, 8, 460, 40, col, 2, UI_STYLE.panel); label(title, VW / 2, 28, 20, col, 'center'); }
  else label(title, LEFT_W + VPW / 2, TB_H + 22, 20, col, 'center');
  const z = Z(), sx = LEFT_W + (u.x - cam.x) * z, sy = TB_H + (u.y - cam.y) * z, w = mobile ? 380 : 300, h = mobile ? 260 : 232;
  if (foe) { ctx.strokeStyle = COLORS.danger; ctx.lineWidth = 3; ctx.strokeRect(sx - 20 * z, sy - 36 * z, 40 * z, 44 * z); }   // 가리킨 적 표시
  const actionY = mobile ? VH - TOUCH - 10 : TB_H + vh - 70, x = Math.max(LEFT_W + 6, Math.min(LEFT_W + VPW - w - 6, sx + 36)), y = Math.max(mobile ? 58 : TB_H + 40, Math.min(mobile ? actionY - h - 12 : TB_H + vh - h - 90, sy - h / 2));
  panel(x, y, w, h, col, 3, UI_STYLE.panel);
  const gh = drawStatGrid(u, x, y, w, mobile ? 17 : 16, col);
  if (u.range > 0) label('사거리 ' + Math.round(u.range / TILE) + '칸', x + 8, y + gh + mb(12, 20), 15, COLORS.silver2);
  if (u.spells && u.spells.length) label(u.spells.map(k => SPELL[k].name).join('·'), x + w - 8, y + gh + mb(12, 20), 14, COLORS.silver2, 'right', w - 16);
  button('sel:ok', mobile ? VW / 2 - (foe ? 150 : 220) : LEFT_W + VPW / 2 - 110, actionY, mobile ? (foe ? 300 : 210) : 220, mobile ? TOUCH : 44, foe ? (mobile ? '확정 · 집중 공격' : '확정: 집중 공격 (Enter)') : (mobile ? '확정' : '확정 (Enter)'), true, 18);
  if (!foe) { const solo = !!(u.order && u.order.solo); button('sel:solo', mobile ? VW / 2 + 10 : LEFT_W + VPW / 2 + 120, actionY, mobile ? 210 : 150, mobile ? TOUCH : 44, solo ? '후퇴 취소' : '개인 후퇴', solo, 18); }   // 선택한 이 장수 한 명만 후퇴 (앞에 대상이 있어도 이동)
}
function drawMenu() {   // 시스템: PC·모바일 공통 기능을 용도별 두 영역으로 구분한다
  const display = [['m:sound', SND.mode === 'off' ? SND.label : `소리: 배경음 ${SND.mode === 'all' ? Math.round(SND.vol.bgm * 100) : 0} · 효과음 ${Math.round(SND.vol.sfx * 100)}`, SND.mode !== 'off'], ['m:pausesel', `캐릭터 선택 일시정지: ${SHOW.pauseSel ? 'ON' : 'OFF'}`, SHOW.pauseSel], ['m:dmg', `피해량 표시: ${SHOW.dmg ? 'ON' : 'OFF'}`, SHOW.dmg]];
  if (mobile) display.push(['m:status', `조작 장수 정보: ${SHOW.status ? 'ON' : 'OFF'}`, SHOW.status]);
  else display.push(['m:compact', tblCompact ? '하단 장수 정보: 축소' : '하단 장수 정보: 확대', !tblCompact], ['m:abil', tblAbility ? '하단 표 내용: 능력치' : '하단 표 내용: 상태']);
  const game = [['m:startorder', `시작 명령: ${START_ORDER_NAME[startOrder]}`], ['m:tutorial', '조작법 다시 보기'], ['m:mode', mobile ? 'PC 화면으로 전환' : '모바일 화면으로 전환'], ['m:restart', '전투 다시 시작'], ['m:close', mobile ? '전투로 돌아가기' : '전투로 돌아가기 (Esc)']];
  const ih = mobile ? TOUCH : 42, st = ih + 10, w = mobile ? 860 : 760, h = 112 + Math.max(display.length, game.length) * st, x = (VW - w) / 2, y = (VH - h) / 2, gap = 18, cw = (w - 72 - gap) / 2;
  panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label(mobile ? '모바일 시스템' : 'PC 시스템', x + 24, y + 30, 24, COLORS.gold); label('설정 중에는 전투가 일시정지됩니다', x + w - 24, y + 30, 15, COLORS.silver2, 'right');
  label('전투 표시', x + 28, y + 68, 18, COLORS.gold); label('화면 · 게임', x + 44 + cw + gap, y + 68, 18, COLORS.gold);
  display.forEach((it, i) => button(it[0], x + 26, y + 82 + i * st, cw, ih, it[1], !!it[2], mobile ? 18 : 16));
  game.forEach((it, i) => button(it[0], x + 44 + cw + gap, y + 82 + i * st, cw, ih, it[1], false, mobile ? 18 : 16));
}
// 전략 화면 튜토리얼 (명세 외 요청): 새 게임 첫 진입 때 1회 자동, 이후 지도의 '도움말' 버튼. 페이지 = [제목, 줄들(문자열 또는 [PC, 모바일]), PC 강조 사각형, 모바일 강조 사각형]
let heroCloseT = -9;   // 장수 창 닫기 직후 0.4초는 아래 세력 현황 버튼으로 새는 더블 탭 무시
const STRAT_KEYS = ['campaign:scout', 'campaign:diplomacy', 'campaign:sortie', 'campaign:roster', 'campaign:train', 'campaign:recruit', 'campaign:save', 'campaign:load', 'campaign:heroes'];   // 명세 95 F11: 위에서 아래로 화면 순서   // 명세 80 R6·83 R7·86: 숫자 1~9 (버튼 배지와 같은 순서)
const STRAT_TUT = [
  ['목표', ['모든 도시를 점령하면 승리합니다.', `세력은 ${FACTIONS.join('·')} ${FACTIONS.length}곳입니다.`, '다른 세력과는 외교로 휴전·동맹을 맺을 수 있습니다.', ['아래 상자는 세력별 도시 수·관계, 위 버튼은 세력 장수 목록입니다.', '왼쪽 아래 세력 현황 버튼에서 도시 수·관계와 세력 장수를 봅니다.']], [[10, 604, 980, 102]], [[104, 630, 160, 86]]],
  ['지도 읽기', ['도시 색은 세력, 깃발 숫자는 주둔한 내 군단 수입니다.', ['★은 수도, 곡·병·요·교는 곡창·병영·요새·교역입니다.', '★은 수도입니다. 선택한 도시 위에만 유형 글자가 보입니다.'], ['글자가 없는 도시는 군현입니다.', '곡·병·요·교는 곡창·병영·요새·교역, 없으면 군현입니다.'], ['빈 곳 끌기·방향키·미니맵 클릭으로 지도를 움직입니다.', '빈 곳 끌기·왼쪽 위 미니맵 터치로 지도를 움직입니다.']], [[10, 10, 170, 120]], [[10, 10, 170, 120]]],
  ['출정', ['출정 → 군단 (도시 두 번 탭도 됨).', '지도에서 어디든 고르면 이동하고, 붉은 곳이면 공격합니다.', '한 턴에 한 구간: 도시 → 들판 → 도시 (이웃 도시까지 2턴).', '진행하기를 눌러야 실행되고, 도착할 때까지 이어집니다.'], [[1025, 400, 100, 36], [1025, 564, 210, 48]], [[1012, 308, 121, 86], [1012, 626, 250, 86]]],
  ['들판과 포위', ['군단은 도시 사이의 들판·나루·고개·산길을 꼭 거쳐 갑니다.', '거기서 적을 만나면 싸우거나 물러납니다. 져도 도시는 남습니다.', `적 도시에 도착하면 공격이나 포위(군단당 군량 −${SIEGE.cost})를 고릅니다.`, '포위당하면 포위군이 선 들판을 공격해야 드나들 수 있습니다.'], [], []],
  ['외교', ['외교 버튼을 누르고 지도에서 상대 세력의 도시를 선택합니다.', '휴전·동맹·전쟁 중에서 고르고 성공 확률이 표시됩니다.', '거절당하면 그 세력과 3턴간 쿨다운이 있습니다.', '중립 세력의 도시에 들어가면 전쟁이 시작됩니다.'], [[1135, 338, 100, 36]], [[1141, 214, 121, 86]]],
  ['군량', ['군량 칩: 보유량/창고 용량. 창고가 차면 넘친 만큼 버려집니다.', '유지비·이동·전투에 듭니다. 전투 때 모자라면 피로가 오릅니다.', '이동하지 않고 아군 도시에 머문 군단은 병력이 보충됩니다.', '군량 0 이면 기근: 보충 중단, 2턴째부터 병사가 탈영합니다.'], [[1025, 220, 210, 44]], [[1012, 120, 250, 86]]],
  ['전투와 포로', ['적 도시에 도착하면 공성전입니다. 닫힌 성문을 부수고 들어갑니다.', '이름 있는 장수는 체력 0 이 되면 전사·부상·포박 중 하나가 됩니다.', '포박한 적 장수는 전투 뒤 처형·포로·투항을 고릅니다.', '결과 화면에 장수와 병사의 상태가, 전투 기록에 피해량이 나옵니다.'], [], []],
  ['저장과 편성', ['저장·로드는 전략 화면에서만 할 수 있습니다.', ['배치는 군사 → 군단 편성, 상세는 세력 장수 버튼에서 봅니다.', '배치는 군사 → 군단 편성, 상세는 세력 현황 → 세력 장수에서 봅니다.'], '턴이 끝나면 턴 요약이 나오고 정찰로 도시를 살핍니다.', ['이 안내는 오른쪽 위 제목줄의 도움말 버튼으로 다시 봅니다.', '이 안내는 왼쪽 아래의 도움말 버튼으로 다시 봅니다.']], [[1025, 504, 210, 36], [1180, 26, 66, 30], [870, 604, 120, 32]], [[1012, 502, 250, 86], [10, 630, 86, 86], [104, 630, 160, 86]]],
  ['임면과 계략', ['임면 → 관직: 자리를 맡깁니다. 도시가 늘면 자리가 열립니다.', `임면 → 등용: 재야는 군량 ${RECRUIT.cost}, 포로는 턴마다 한 번 권합니다.`, '임면 → 추방: 장수를 내보냅니다. 재야가 되고 장비는 돌려받습니다.', '계략: 군량을 내고 턴마다 한 번 적을 흔듭니다.'], [[1025, 442, 100, 36], [1135, 442, 100, 36]], [[1012, 402, 121, 86], [1141, 402, 121, 86]]],
  ['병종 상성', [matchupChain() + '.', MU_RULE + '.', '장수 상세와 전투 정보창에 ▲강한 상대 ▼약한 상대로 나옵니다.', `장수는 Lv${Sim.GROW_LV.join('·')}에 병종이 한 단계씩 자랍니다 (군사 → 성장).`], [], []],
];
let stratTutToc = false;   // 명세 95 S7: 도움말 버튼으로 열면 목차부터
function finishStratTut() {
  stratTutStep = -1; stratTutToc = false; stratTutSeen = true;
  try { localStorage.setItem('sgsp-strat-tutorial', '1'); } catch (e) { /* 무시 */ }
}
function stratTutNav(a) {
  if (a === 'toc') { stratTutToc = true; return; }
  if (a.startsWith('go:')) { stratTutToc = false; stratTutStep = Math.max(0, Math.min(STRAT_TUT.length - 1, +a.slice(3))); return; }
  if (stratTutToc && a !== 'skip') { stratTutToc = false; return; }   // 목차에서 다음·이전 = 지금 쪽 보기
  if (a === 'prev') stratTutStep = Math.max(0, stratTutStep - 1); else if (a === 'next' && stratTutStep < STRAT_TUT.length - 1) stratTutStep++; else finishStratTut();   // 마지막 쪽의 다음·건너뛰기는 종료(본 것으로 기록)
}
function drawStratTutorial() {
  const pg = STRAT_TUT[stratTutStep], rects = stratTutToc ? [] : mobile ? pg[3] : pg[2], w = mobile ? 960 : 800, h = mobile ? 374 : 330, x = mobile ? 20 : 100, y = mobile ? 232 : 200;
  ctx.fillStyle = UI_STYLE.scrim; ctx.beginPath(); ctx.rect(0, 0, VW, VH); for (const r of rects) ctx.rect(r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8); ctx.fill('evenodd');   // 강조 영역은 구멍
  ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3; for (const r of rects) ctx.strokeRect(r[0] - 4, r[1] - 4, r[2] + 8, r[3] + 8);
  panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  if (stratTutToc) {   // 목차: PC 3열×3줄, 모바일 5열×2줄(터치 86)
    const cols = mobile ? 5 : 3, bw = (w - 60 - (cols - 1) * 10) / cols, bh = tb(44), top = y + mb(70, 56);
    label('전략 도움말 · 목차', x + w / 2, y + mb(34, 30), 22, COLORS.gold, 'center');
    STRAT_TUT.forEach((p, i) => button('stut:go:' + i, x + 30 + (i % cols) * (bw + 10), top + Math.floor(i / cols) * (bh + 10), bw, bh, `${i + 1}. ${p[0]}`, false, 17));
    button('stut:skip', x + w / 2 - 80, y + h - mb(62, TOUCH + 12), 160, tb(46), '닫기', true, 18); return;
  }
  label(`전략 도움말  ${stratTutStep + 1}/${STRAT_TUT.length}`, x + 30, y + 30, 18, COLORS.silver2, 'left', w - 60);
  label(pg[0], x + w / 2, y + mb(82, 78), mb(32, 34), COLORS.gold, 'center', w - 60);
  pg[1].forEach((l, i) => label(Array.isArray(l) ? l[mobile ? 1 : 0] : l, x + w / 2, y + mb(138, 130) + i * mb(36, 34), mb(20, 22), COLORS.silver, 'center', w - 50));
  const ty = y + h - mb(62, TOUCH + 12), last = stratTutStep === STRAT_TUT.length - 1;
  if (stratTutStep > 0) button('stut:prev', x + 30, ty, 150, tb(46), '이전', false, 18);
  button('stut:toc', x + 200, ty, 150, tb(46), '목차', false, 18);
  if (!last) button('stut:skip', x + w - 370, ty, 150, tb(46), '닫기', false, 18);
  button('stut:next', x + w - 190, ty, 160, tb(46), last ? '닫기' : '다음', true, 18);
}
// ---------- 명세 76: 전략 화면 실습형 튜토리얼 (연습 전투 직후 첫 진입 1회, 건너뛰기 없음, 끝나면 전부 되돌림) ----------
const STRAT_PRACTICE = { on: true, idle: 30 };   // on=false 면 읽기형 7쪽 자동 표시(긴급 롤백·시험). idle: 이 시간(초) 동안 행동이 없으면 배너가 깜박인다 (설계값)
const SPR_STEPS = [   // [이름, PC 문구들, 모바일 문구들] — 문구가 둘 이상이면 하위 상태(practiceSub)로 고른다. 완료 감지는 practiceAfter·stratPracticeTick
  ['도시 선택', ['지도에서 내 도시(깃발이 있는 곳)를 눌러 정보를 보세요'], ['지도의 내 도시(깃발)를 터치하세요']],
  ['이동 예약', ["오른쪽 '출정' 버튼을 누르세요", '움직일 군단을 목록에서 고르세요', '갈 곳을 고르면 예약됩니다 (연습이라 실행되지 않아요)'], ["오른쪽 '출정' 버튼을 터치하세요", '움직일 군단을 터치하세요', '갈 곳을 터치하세요 (연습이라 실행되지 않아요)']],
  ['진행하기', ["'진행하기'를 눌러 한 턴을 실행해 보세요 (예약한 이동은 취소되고, 끝나면 원래대로 돌아와요)", '한 턴이 진행됩니다. 안내 창을 읽고 닫으세요'], ["'진행하기'를 터치하세요 (끝나면 원래대로 돌아와요)", '안내 창을 읽고 닫으세요']],
  ['외교', ["'외교' 버튼을 누르고, 빛나는 다른 세력 도시를 선택하세요", '외교 창입니다. 휴전·동맹을 시도해 봐도 됩니다. 닫기를 누르세요'], ["'외교' 버튼을 터치하고 빛나는 도시를 터치하세요", '외교 창입니다. 닫기를 터치하세요']],
  ['군량', ['군량 칩을 눌러 보유량과 턴당 증감을 보세요. 닫기를 누르세요'], ['군량 칩을 터치해 보고, 닫으세요']],
  ['군단 편성', ["'군사' 버튼을 누르세요", "'군단 편성'을 눌러 열었다가 '전략으로'로 돌아오세요"], ["'군사' 버튼을 터치하세요", "'군단 편성'을 터치했다가 '전략으로'를 터치하세요"]],
];
const SPR_CARDS = {   // [제목, 줄들(문자열 또는 [PC, 모바일]), 버튼 글자]
  0: ['전략 화면 연습', ['6단계를 직접 눌러 봅니다. 건너뛸 수 없습니다.', '목표: 모든 도시를 점령하면 승리합니다.', '연습이 끝나면 한 일은 모두 되돌립니다. (저장되지 않음)'], '시작'],
  7: ['연습 끝', ['연습 중 한 일은 모두 되돌렸습니다. 지금부터 실제 1턴입니다.', '저장·로드는 전략 화면에서만 됩니다 (오른쪽 저장 버튼).', ['턴 요약·정찰·세력 장수 설명은 오른쪽 위 도움말 버튼에서 다시 봅니다.', '턴 요약·정찰·장수 설명은 왼쪽 아래 도움말에서 다시 봅니다.']], '실제 원정 시작'],
};
const SPR_BLOCK = /^(campaign:(help|factions|save|load|heroes|scout|news|diff|movemode|train|army:(?:train|grow)|recruit|scheme)(:|$)|save-slot:|stut:|tut:|title:|start-)/;   // 실습 중 어떤 단계에서도 막는 버튼
const practiceModal = () => !!(campaign.movement.length || diplomacyResult || diplomacyQueue.length || turnSummary || diplomacyView || econView || moveSelectOpen || state === 'roster' || campaign.pendingEncounter || warnMove || allyChoice);   // 모달 팝업·편성 화면: 안의 입력은 기존 규칙에 맡긴다
function beginStratIntro() {   // 연습 전투 승리 직후·(연습 전투를 끈) 새 게임 직후: 처음이면 실습, 실습을 끄면 기존 읽기형 7쪽
  if (stratTutSeen) return;
  if (STRAT_PRACTICE.on) startStratPractice(); else stratTutStep = 0;
}
function startStratPractice() {
  if (!STRAT_PRACTICE.on || stratTutSeen) return false;
  stratTutStep = -1; stratPractice = { step: 0, flags: {}, snap: JSON.stringify(campaignPayload()), stepT: T, advT: T, denyT: -9 };   // snap: 실습 시작 직후(턴 1, 새 게임 상태)
  return true;
}
function restoreSnapshot() {   // 실습 중 바뀐 세계·편성·외교·군량을 시작 스냅샷으로 되돌린다. 슬롯·activeSaveSlot·localStorage 는 건드리지 않는다
  const P = stratPractice, data = JSON.parse(P.snap);
  for (const k of Object.keys(campaign)) if (!(k in data.campaign)) delete campaign[k];   // Object.assign 만으로는 턴 진행 중 새로 생긴 필드가 남는다
  if (!restoreCampaign(data)) { stratPractice = null; S = null; state = 'title'; titleNotice = '연습 상태를 되돌리지 못해 처음 화면으로 돌아왔습니다.'; return false; }   // 방어: 스냅샷은 항상 유효해야 한다
  for (const k of Object.keys(aiGoal)) delete aiGoal[k]; aiSupportUsed = new Set();   // 저장하지 않는 AI 메모리 캐시
  Object.assign(campaign, { battle: null, pendingEncounter: null, movement: [], movementPage: 0, invasion: false, from: null, responsePage: 0 }); delete campaign.explore;
  resetTransientUi(); stratPractice = P; rosterSource = 0; rosterPage = 0; rosterTarget = null; rosterNew = null; rosterMode = 'select';
  startCampaign(); return true;
}
function finishStratPractice() {
  if (!restoreSnapshot()) return;
  stratPractice = null; stratTutSeen = true;
  try { localStorage.setItem('sgsp-strat-tutorial', '1'); } catch (e) { /* 무시 */ }
}
function practiceNext() {   // 카드의 버튼 (시작 카드 → 1단계, 끝 카드 → 실제 원정)
  const P = stratPractice; if (!P || state !== 'map') return;
  if (P.step === 0) { P.step = 1; P.flags = {}; P.advT = P.stepT = T; } else if (P.step === 7) finishStratPractice();
}
function practiceAllows(id) {   // 단계별 허용 버튼 (카메라 끌기·방향키·미니맵은 버튼이 아니라 항상 허용)
  const n = stratPractice.step;
  if (SPR_BLOCK.test(id)) return false;
  if (id.startsWith('campaign:army:')) return n === 6 && id === 'campaign:army:roster';   // 군사 창에서는 그 단계의 버튼만
  if (practiceModal()) return true;
  if (n === 0 || n === 7) return false;
  if (n === 1) return id.startsWith('stage:');
  if (n === 2) return id === 'campaign:sortie' || id.startsWith('campaign:move:') || id.startsWith('stage:');
  if (n === 3) return id === 'campaign:end';
  if (n === 4) return id === 'campaign:diplomacy' || id.startsWith('campaign:diplomacy:') || id.startsWith('stage:');
  if (n === 5) return id === 'campaign:econ' || id === 'campaign:econ:close';
  return id === 'campaign:move' || id === 'campaign:roster' || id.startsWith('roster:');
}
function practiceSub() {   // 한 단계 안의 하위 상태 (문구·강조 선택)
  const P = stratPractice, f = P.flags;
  if (P.step === 2) return f.reserved || (!moveSelectOpen && moveMode !== 'corps') ? 2 : moveSelectOpen ? 1 : 0;   // 출정 → 군단 → 도시
  if (P.step === 3) return f.ended ? 1 : 0;
  if (P.step === 4) return diplomacyView ? 1 : 0;
  if (P.step === 6) return f.roster || moveSelectOpen ? 1 : 0;
  return 0;
}
function practiceAfter(id) {   // 클릭 직후: 플레이어의 실제 행동으로 단계 완료 조건(flags)을 기록한다
  const P = stratPractice, f = P.flags, n = P.step;
  if (n === 1) { if (id.startsWith('stage:') && mapSel && stageById(mapSel) && stageById(mapSel).owner === 'player') f.city = true; }
  else if (n === 2) {   // 출정 → 군단 → 지도에서 갈 곳
    if (/^campaign:move:(act:go|\d+)$/.test(id) && moveMode === 'city') f.picked = true;
    else if (id.startsWith('stage:') && f.picked && roster.some(c => c.target)) { f.reserved = true; moveSelectOpen = false; moveMode = 'corps'; moveStep = null; }
  } else if (n === 4) { if (diplomacyView) f.dip = true; }
  else if (n === 5) { if (econView) f.econ = true; }
  else if (n === 6) { if (state === 'roster') f.roster = true; }
}
function practiceEndTurn() {   // 3단계: 이동 예약을 비우고 실제로 한 턴을 실행한다(AI·경제·요약 포함). 끝나면 stratPracticeTick 이 복원한다
  const P = stratPractice; if (!P || P.step !== 3 || P.flags.ended) return;
  mapTool = null; moveSelectOpen = false; moveMode = 'corps';
  for (const c of roster) c.target = null; campaign.destination = null;   // 아군 발 교전·전쟁 돌입을 원천 차단
  const t0 = campaign.turn;
  try { endCampaignTurn(); } catch (e) { console.error(e); if (restoreSnapshot()) P.flags.restored = true; return; }   // 방어: AI 단계 예외로 실습이 멈추지 않게
  P.flags.ended = campaign.turn > t0;
}
function practiceAdvance() {
  const P = stratPractice; P.step++; if (P.step === 7) campaign.notice = ''; P.advT = P.stepT = T; P.flags = {};
  moveSelectOpen = false; moveMode = 'corps'; mapTool = null;
  if (P.step === 4) {   // 외교: 화면 밖을 찾아다니지 않게 가장 가까운 외교 가능 수도로 카메라를 옮긴다
    const from = roster[0] && roster[0].at, list = STAGES.filter(diplomable), dist = s => route(from, s.id).length || 1e9;
    if (list.length) centerMap(list.reduce((a, b) => dist(b) < dist(a) ? b : a).id);
  }
}
function stratPracticeTick() {   // 프레임마다: 완료 조건이 맞으면 0.8초 뒤 다음 단계. 자동 통과 없음 (30초 무행동은 깜박임만)
  const P = stratPractice; if (!P || P.step < 1 || P.step > 6) return;
  const f = P.flags, n = P.step;
  if (n === 3 && f.ended && !f.restored && (campaign.pendingEncounter || allyChoice || warnMove || campaign.battle || !practiceModal() && !custodyOpen())) {   // AI 침공이 걸리면 바로 복원, 아니면 요약까지 모두 닫힌 뒤 복원
    const invaded = !!campaign.pendingEncounter; if (!restoreSnapshot()) return; f.restored = true; campaign.notice = invaded ? '연습 턴이 끝나 처음 상태로 돌아왔습니다' : campaign.notice;
  }
  const done = n === 1 ? f.city : n === 2 ? f.reserved : n === 3 ? f.restored : n === 4 ? f.dip && !diplomacyView && !diplomacyResult && !diplomacyQueue.length : n === 5 ? f.econ && !econView : f.roster && state === 'map';
  if (done && T - P.advT > 0.8) practiceAdvance();
}
function practiceTargets() {   // 지금 눌러야 할 버튼의 btns (금테 맥동)
  const n = stratPractice.step, sub = practiceSub(), by = id => btns.filter(b => b.id === id);
  if (n === 1) return by('stage:' + (roster[0] && roster[0].at));
  if (n === 2) return sub === 0 ? by('campaign:sortie') : sub === 1 ? btns.filter(b => /^campaign:move:(act:go|\d+)$/.test(b.id) && !b.off).slice(0, 1) : btns.filter(b => b.id.startsWith('stage:') && mapPick(stageById(b.id.slice(6))) && nearPick(roster[campaign.corps], stageById(b.id.slice(6))) && goldVisible(b));
  if (n === 3) return sub === 0 ? by('campaign:end') : [];
  if (n === 4) return sub === 1 ? by('campaign:diplomacy:close') : mapTool === 'diplomacy' ? btns.filter(b => b.id.startsWith('stage:') && diplomable(stageById(b.id.slice(6))) && goldVisible(b)) : by('campaign:diplomacy');
  if (n === 5) return by(econView ? 'campaign:econ:close' : 'campaign:econ');
  return by(state === 'roster' ? 'roster:back' : moveSelectOpen ? 'campaign:army:roster' : 'campaign:move');
}
function goldVisible(b) {   // 4단계 금테(도시 판정 사각형 + 바깥 4px)가 지도 창 안에 완전히 보이고 미니맵·배너·다른 버튼과 겹치지 않을 때만 그린다 (명세 78 B2, PC 공통)
  const s = stageById(b.id.slice(6)), sx = s.x - mcam.x, sy = s.y - mcam.y, r = mobile ? { x: sx - TOUCH / 2, y: sy - TOUCH / 2, w: TOUCH, h: TOUCH } : { x: sx - 36, y: sy - 28, w: 72, h: 70 };
  const hit = o => r.x - 4 < o.x + o.w && o.x < r.x + r.w + 4 && r.y - 4 < o.y + o.h && o.y < r.y + r.h + 4;
  return r.x - 4 >= 0 && r.y - 4 >= 0 && r.x + r.w + 4 <= MAP_VW && r.y + r.h + 4 <= VH && !hit(MAP_MINI) && !hit(stratBannerRect()) && !btns.some(o => !o.id.startsWith('stage:') && hit(o));
}
const textPx = (str, size) => [...String(str)].reduce((w, ch) => w + (/[ᄀ-ᇿ⺀-퟿☀-➿＀-￯]/.test(ch) ? size : ch === ' ' ? size * 0.3 : size * 0.6), 0);   // 글자 폭 추정(한글=글자 크기, 공백 .3, 나머지 .6) — test/mobile-touch.test.js 의 라벨 사각형과 같은 기준
function wrapPx(text, maxW, size) {   // 공백에서 줄바꿈 (폭 기준 — 글자 수 기준 wrapText 는 모바일 22px 에서 넘친다)
  const out = []; let cur = '';
  for (const word of String(text).split(' ')) { const t = cur ? cur + ' ' + word : word; if (!cur || textPx(t, size) <= maxW) cur = t; else { out.push(cur); cur = word; } }
  return out.concat(cur ? [cur] : out.length ? [] : ['']);
}
function stratBannerRect() {   // PC: 위쪽(미니맵과 오른쪽 패널 사이)이 기본, 팝업 버튼과 겹치면 하단 → 빈 띠. 모바일(명세 78 B1): 어떤 후보도 버튼(stage: 제외) 위를 덮지 않는다
  const clash0 = r => btns.some(o => !o.id.startsWith('stage:') && o.x < r.x + r.w && r.x < o.x + o.w && o.y < r.y + r.h && r.y < o.y + o.h);
  const clash = r => clash0(r) || (mobile && state === 'map' && r.x < MAP_MINI.x + MAP_MINI.w && MAP_MINI.x < r.x + r.w && r.y < MAP_MINI.y + MAP_MINI.h && MAP_MINI.y < r.y + r.h);   // 모바일 지도에서는 왼쪽 위 후보가 미니맵을 덮지 않는다
  if (!mobile) {
    const x = 200, w = 780, h = 56, top = 10, bot = VH - h - 8;
    for (const y of campaign.movement.length || custodyOpen() ? [bot, top] : [top, bot]) if (!clash({ x, y, w, h })) return { x, y, w, h };   // 이동 안내 창은 왼쪽 위를 차지하므로 하단을 먼저
    for (let y = top; y <= bot; y += 8) if (!clash({ x, y, w, h })) return { x, y, w, h };
    return { x, y: top, w, h };
  }
  const top = 8, h2 = 76, h3 = 100, center = y => ({ x: 190, y, w: 800, h: h2 });   // 왼쪽 후보는 세 줄까지(h3)
  const left = y => { const xs = btns.filter(o => !o.id.startsWith('stage:') && o.y < y + h3 && y < o.y + o.h).map(o => o.x); return { x: 6, y, w: Math.min(800, (xs.length ? Math.min(...xs) : 1e9) - 18), h: h3 }; };   // 그 띠에서 가장 왼쪽 버튼 앞까지
  const tc = center(top), bc = center(VH - h2 - 8), tl = left(top), bl = left(VH - h3 - 8);
  for (const r of state === 'roster' ? [tl, bl, tc, bc] : campaign.movement.length || custodyOpen() ? [bc, bl, tc, tl] : [tc, bc, tl, bl]) if (r.w >= (r.h === h3 ? 380 : 800) && !clash(r)) return r;   // 편성 화면은 머리줄 버튼이 상단 중앙을 지나므로 왼쪽 위 먼저, 이동 안내 창은 왼쪽 위를 차지하므로 하단 먼저
  for (let y = top; y <= VH - h2 - 8; y += 8) if (!clash(center(y))) return center(y);
  return tl;   // 모두 막히면 왼쪽 위를 강제로 쓴다 (버튼 앞에서 끊는다)
}
function drawStratPractice() {
  const P = stratPractice; if (!P || state === 'title') return;
  if (P.step === 0 || P.step === 7) {   // 시작·끝 카드 (읽기형 카드와 같은 치수)
    const c = SPR_CARDS[P.step], w = mobile ? 960 : 800, h = mobile ? 374 : 330, x = mobile ? 20 : 100, y = mobile ? 232 : 200;
    ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH);
    panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
    label(`전략 화면 연습  ${P.step === 0 ? '시작' : '끝'}`, x + 30, y + 30, 18, COLORS.silver2, 'left', w - 60);
    label(c[0], x + w / 2, y + mb(82, 78), mb(32, 34), COLORS.gold, 'center', w - 60);
    c[1].forEach((l, i) => label(Array.isArray(l) ? l[mobile ? 1 : 0] : l, x + w / 2, y + mb(138, 130) + i * mb(36, 34), mb(20, 22), COLORS.silver, 'center', w - 50));
    button('spr:next', x + w - 190, y + h - mb(62, TOUCH + 12), 160, tb(46), c[2], true, 17);
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(T * 6);
  for (const b of practiceTargets()) { ctx.save(); if (b.id.startsWith('stage:')) { ctx.beginPath(); ctx.rect(0, 0, MAP_VW, VH); ctx.clip(); } ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 3 + pulse * 3; ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8); ctx.restore(); }   // 도시 금테는 지도 창 밖(오른쪽 패널·HUD)으로 번지지 않게 자른다
  const texts = SPR_STEPS[P.step - 1][mb(1, 2)], text = `${P.step}/6 ${texts[Math.min(practiceSub(), texts.length - 1)]}`, R = stratBannerRect();
  const deny = T - P.denyT < 0.6, flash = T - P.stepT > STRAT_PRACTICE.idle && Math.floor(T * 2) % 2 === 0, lines = (mobile ? wrapPx(text, R.w - 124, MIN_FONT).slice(0, R.h >= 100 ? 3 : 2) : wrapText(text, 34).slice(0, 2));
  panel(R.x, R.y, R.w, R.h, deny ? COLORS.danger : flash ? '#fff' : COLORS.gold, 3, UI_STYLE.panel);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i < P.step - 1 ? COLORS.gold : UI_STYLE.border; ctx.beginPath(); ctx.arc(R.x + 18 + i * 15, R.y + R.h / 2, 5, 0, TAU); ctx.fill(); }
  lines.forEach((t, i) => label(t, R.x + 112, R.y + R.h / 2 + (i - (lines.length - 1) / 2) * mb(20, 28), mb(18, 17), deny ? COLORS.danger : flash ? '#fff' : COLORS.silver, 'left', R.w - 124));
}
function finishTutorial() {
  tutorialStep = -1; if (tutorialBattle) return;   // 연습 전투 안내는 연습이 끝날 때 기록한다 (finishTutorialBattle)
  tutorialSeen = true;
  try { localStorage.setItem('sgsp-tutorial', '1'); } catch (e) { /* 무시 */ }
}
const HAMMER_TIP = ['망치와 모루', '보병이 앞에서 적을 붙잡고(모루), 기병이 옆이나 뒤를 칩니다(망치).', `측면 공격은 피해 ×${Sim.SIDE_MUL[1]}, 후면 공격은 ×${Sim.SIDE_MUL[2]}입니다. 술법은 방향을 가리지 않습니다.`];
const TACTIC_TIP = ['진형 · 방어 · 우회 · 숲', '쐐기는 횡대에, 횡대는 호위에, 호위는 쐐기에 강합니다. 적의 머리 위에 진형이 보입니다.', '방어는 버틸수록 단단하고, 우회는 적의 옆을 칩니다. 숲은 화살·돌진을 막습니다.'];
function drawTutorial() {
  const pages = mobile ? [
    ['이동과 카메라', '전장 왼쪽을 누른 채 끌면 가상패드가 생기고, 손을 떼면 멈춥니다.', '끌지 않고 짧게 터치만 하면 그 자리의 장수 정보가 나옵니다.'],
    ['공격과 기술', '오른쪽 행동 버튼으로 특수기·술법을 사용합니다. 버튼 아래 숫자는 남은 쿨타임입니다.', '술법은 행동 버튼 왼쪽의 스킬 버튼을 눌러 바로 씁니다.'],
    ['부대 지휘', '오른쪽 아래에 부대들이 있습니다. 초상으로 조작 장수를, 아래 버튼으로 부대 명령을 내립니다.', '병사는 진형 자리를 지키며 싸웁니다. 돌격하면 쐐기 말고는 진형이 풀립니다.'],
    ['전투 정보', '왼쪽 위 전투 설정 아래에 조작 중인 장수의 능력치가 항상 표시됩니다.', '왼쪽 위의 화면·전투·군단·메뉴 그룹에서 필요한 기능을 선택합니다.'],
    ['병종 상성', matchupChain(), MU_RULE + ' · 정보창 ▲강 ▼약'],
    HAMMER_TIP, TACTIC_TIP
  ] : [
    ['이동과 카메라', '숫자패드 또는 WASD·QEZC로 8방향 이동합니다.', '[ · ] 키나 상단의 카메라 거리로 화면을 조정합니다.'],
    ['공격과 기술', 'Space로 특수기·술법을 사용합니다.', '1~6 키로 술법과 계책을 고릅니다. 보조키의 가운데 버튼으로도 사용할 수 있습니다.'],
    ['부대 지휘', '자유·자동은 진형을 지키며 싸우고, 돌격(F)은 쐐기가 아니면 진형을 풀고 난전합니다.', '후퇴한 병력은 해당 전투에 다시 돌아올 수 없습니다.'],
    ['전투 정보', '하단 상태창과 왼쪽 능력치 창에서 병력을 확인합니다.', '상단에서 자동·거리·속도를 조정하고 Esc로 시스템을 엽니다.'],
    ['병종 상성', matchupChain(), MU_RULE + ' · 정보창 ▲강 ▼약'],
    HAMMER_TIP, TACTIC_TIP
  ];
  const p = pages[tutorialStep], w = mobile ? 1040 : 780, h = mobile ? 400 : 340, x = (VW - w) / 2, y = mobile ? 150 : 190;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  label(`${tutorialBattle ? '연습 전투 안내' : '전투 튜토리얼'}  ${tutorialStep + 1}/${pages.length}`, x + 36, y + 42, 20, COLORS.silver2);
  label(p[0], x + w / 2, y + 100, 36, COLORS.gold, 'center');
  label(p[1], x + w / 2, y + 160, 20, COLORS.silver, 'center', w - 40); label(p[2], x + w / 2, y + 202, 20, COLORS.silver, 'center', w - 40);
  const ty = y + h - mb(74, TOUCH + 18);
  if (tutorialStep > 0) button('tut:prev', x + 36, ty, 160, tb(46), '이전', false, 18);
  if (!tutorialBattle) button('tut:skip', x + w / 2 - 80, ty, 160, tb(46), '건너뛰기', false, 18);   // 연습 전투 안내는 건너뛰기 없음 (쪽 넘김만)
  button('tut:next', x + w - 196, ty, 160, tb(46), tutorialStep === TUT_LAST ? '전투 시작' : '다음', true, 18);
}
const leaderYieldLine = () => S?.stats?.leaderSurrender ? `지휘관이 투항한 적 군단 ${S.stats.leaderSurrender}개` : null;   // 명세 66 E: 전투 중에는 알리지 않는다
// 전투가 끝난 때의 상태 (명세 149). 순서가 곧 표시 순서다
const FATES = { 전사: COLORS.danger, 포박: '#c9a0ff', 부상: '#ffb45a', 투항: COLORS.ally, 도주: COLORS.silver2, 후퇴: COLORS.silver2, 생존: COLORS.heal, 대기: COLORS.silver2 };
const fateOf = u => u.team !== u.originTeam ? '투항' : u.dead ? (u.captured ? '포박' : u.wound ? '부상' : '전사') : u.fled ? '도주' : u.out ? (['support', 'reserve'].includes(u.army.state) ? '대기' : '후퇴') : '생존';
function battleFates(side) {
  const order = Object.keys(FATES), all = S.units.filter(u => u.originTeam === side), tally = l => order.map(f => [f, l.filter(u => fateOf(u) === f).length]).filter(x => x[1]);
  const heroes = all.filter(u => u.named).sort((a, b) => order.indexOf(fateOf(a)) - order.indexOf(fateOf(b))), troops = all.filter(u => !u.named);
  return { heroes, heroTally: tally(heroes), troops: troops.length, troopTally: tally(troops) };
}
// 전투 기여 표(결과 화면): 이름 있는 장수는 한 명씩, 일반 병사는 병종별로 합산. 집계 정의는 sim.js `rp`.
let repLog = false, repSide = 'player', repPage = 0, repPages = 1;   // repLog: 전투 기록(피해량 표)을 보는 중
const repZero = () => ({ d: 0, t: 0, h: 0, s: 0 });
function battleReport(side) {
  const rows = [], gen = {}, sum = repZero(); let foe = 0;
  for (const u of S.units) {
    if (u.team !== side) continue;
    const r = u.rep || repZero(), live = !u.dead && !u.fled && !u.out;
    if (u.named) rows.push({ name: u.name, role: CATEGORY_NAME[u.category] || '', alive: live, mark: ' ' + fateOf(u).replace('전사', '✝'), n: 1, ...r });
    else { const g = gen[u.key] || (gen[u.key] = { name: Sim.U[u.key].name, role: '병사', alive: 0, n: 0, ...repZero() }); g.n++; if (live) g.alive++; for (const k in r) g[k] += r[k]; }
  }
  if (side === 'enemy' && S.stats.foeRep) foe = S.stats.foeRep;   // 투항 전 분량
  const all = [...rows, ...Object.values(gen)].sort((a, b) => b.d - a.d);
  for (const r of all) for (const k in sum) sum[k] += r[k];
  if (foe) { const g = all.find(r => r.role === '병사'); if (g) for (const k in foe) { g[k] += foe[k]; sum[k] += foe[k]; } else { all.push({ name: '투항 병사', role: '병사', alive: 0, n: 0, ...foe }); for (const k in foe) sum[k] += foe[k]; } }
  if (side === 'enemy') { const named = all.filter(r => r.role !== '병사'), sol = all.filter(r => r.role === '병사'); if (sol.length) { const m = { name: '일반 병사', role: '병사', alive: 0, n: 0, ...repZero() }; for (const r of sol) { m.alive += r.alive; m.n += r.n; for (const k in sum) m[k] += r[k]; } return { rows: [...named, m].sort((a, b) => b.d - a.d), sum }; } }
  return { rows: all, sum };
}
const repPerPage = () => mb(8, 5);
function repTurn(d) { if (S && S.over) repPage = (repPage + d + repPages) % repPages; }
function repToggle() { repSide = repSide === 'player' ? 'enemy' : 'player'; repPage = 0; }
function drawBattleReport(y0) {
  const { rows, sum } = battleReport(repSide), per = repPerPage(), pages = repPages = Math.max(1, Math.ceil(rows.length / per)), rh = mb(28, 32), n = v => String(Math.round(v)), fs = 18;
  if (repPage >= pages) repPage = 0;
  const X = mb({ name: 150, d: 640, t: 780, h: 920, s: 1060 }, { name: 120, d: 700, t: 870, h: 1040, s: 0 });
  const head = repSide === 'player' ? '아군' : '적군';
  label(`${head} 전투 기여 (${repPage + 1}/${pages}쪽)`, X.name, y0, fs, COLORS.gold);
  label('피해', X.d, y0, fs, COLORS.gold, 'right'); label('받은 피해', X.t, y0, fs, COLORS.gold, 'right'); label('회복', X.h, y0, fs, COLORS.gold, 'right'); if (X.s) label('자가회복', X.s, y0, fs, COLORS.gold, 'right');
  const maxD = Math.max(1, ...rows.map(r => r.d));
  rows.slice(repPage * per, repPage * per + per).forEach((r, i) => {
    const y = y0 + rh * (i + 1);
    ctx.fillStyle = repSide === 'player' ? 'rgba(80,140,255,.28)' : 'rgba(255,100,70,.28)'; ctx.fillRect(X.name - 10, y - rh / 2 + 2, (X.d - X.name + 20) * r.d / maxD, rh - 4);   // 피해량 비율 막대
    label(r.role === '병사' ? `${r.name} ${r.alive}/${r.n}` : `${r.name} ${r.role}${r.alive ? '' : r.mark}`, X.name, y, fs, r.alive || r.role === '병사' ? COLORS.silver : COLORS.silver2, 'left', 300);
    label(n(r.d), X.d, y, fs, '#fff', 'right'); label(n(r.t), X.t, y, fs, '#ff9a8a', 'right'); label(n(r.h), X.h, y, fs, '#7dff9a', 'right'); if (X.s) label(n(r.s), X.s, y, fs, '#7dff9a', 'right');
  });
  const yt = y0 + rh * (Math.min(per, rows.length - repPage * per) + 1);   // 마지막 쪽은 행이 적으면 합계를 끌어올린다
  label('합계', X.name, yt, fs, COLORS.gold); label(n(sum.d), X.d, yt, fs, COLORS.gold, 'right'); label(n(sum.t), X.t, yt, fs, COLORS.gold, 'right'); label(n(sum.h), X.h, yt, fs, COLORS.gold, 'right'); if (X.s) label(n(sum.s), X.s, yt, fs, COLORS.gold, 'right');
}
function drawBattleStatus(y0) {   // 전투 결과 본문: 양쪽 장수·병사가 어떻게 되었는지 (명세 149)
  const sides = ['player', 'enemy'].map(battleFates), bot = VH - tb(50) - 18, rh = 72, per = 2 * Math.max(1, Math.floor((bot - y0 - 96) / rh));
  repPages = Math.max(1, ...sides.map(s => Math.ceil(s.heroes.length / per))); if (repPage >= repPages) repPage = 0;
  sides.forEach((s, i) => {
    const x = 30 + i * 620, col = i ? COLORS.danger : COLORS.ally, fs = 17;
    panel(x, y0, 600, bot - y0, col, 2, UI_STYLE.panel);
    [[`${i ? '적군' : '아군'} 장수 ${s.heroes.length}명`, s.heroTally], [`${i ? '적군' : '아군'} 병사 ${s.troops}명`, s.troopTally]].forEach(([head, tally], j) => {
      const y = y0 + 26 + j * 34; label(head, x + 16, y, fs, COLORS.gold); let tx = x + 16 + textPx('아군 장수 000명  ', fs * FS);
      for (const [f, n] of tally) { const t = f + ' ' + n; label(t, tx, y, fs, FATES[f]); tx += textPx(t, fs * FS) + 14; }
    });
    s.heroes.slice(repPage * per, repPage * per + per).forEach((u, k) => {
      const cx = x + 12 + k % 2 * 292, cy = y0 + 84 + (k >> 1) * rh, f = fateOf(u);
      ctx.fillStyle = UI_STYLE.button; ctx.fillRect(cx, cy, 284, rh - 6); ctx.fillStyle = FATES[f]; ctx.fillRect(cx, cy, 5, rh - 6);
      drawUnitIcon(u.key, cx + 10, cy + 3, 58, 60, i ? 'enemy' : 'player');
      label(u.name, cx + 78, cy + 20, 18, COLORS.silver, 'left', 196); label(f === '부상' ? `부상 · ${Sim.WOUND.name[u.wound]} ${u.wound}턴` : f, cx + 78, cy + 47, 17, FATES[f], 'left', 196);
    });
  });
}

function drawOverlay(title, lines, col) {
  const result = !!(S && S.over);   // 승패 화면은 제목 문자열이 아니라 S.over 로 판정 (연습 전투는 '훈 련 완 료')
  if (result && repLog) lines = [`전투 기록 · ${Math.round(S.t)}초 · 격파 ${S.stats.kills} · 도주 ${S.stats.fled} · 손실 ${S.stats.lost}`];
  else if (result) lines = [...lines.slice(0, -1), leaderYieldLine(), !S.overWhy && !tutorialBattle && S.units.some(u => u.wound && u.dead && u.team === (S.over === 'win' ? 'enemy' : 'player')) ? '격파된 군단의 부상 장수는 전투 뒤 포박될 수 있습니다' : null, lines[lines.length - 1]].filter(Boolean);
  ctx.fillStyle = result ? UI_STYLE.panel : UI_STYLE.scrim; ctx.fillRect(0, 0, VW, VH);
  if (!result) { label(title, VW / 2, 230, 96, col, 'center'); lines.forEach((s, i) => label(s, VW / 2, 330 + i * 38, 22, COLORS.silver, 'center')); return; }
  { const leaders = ['player', 'enemy'].map(team => S.units.find(u => u.team === team && u.isLeader && Sim.U[u.key])?.key); if (leaders[0]) drawUnitIcon(leaders[0], 40, 14, 88, 104, 'player'); if (leaders[1]) drawUnitIcon(leaders[1], VW - 128, 14, 88, 104, 'enemy'); }
  label(title, VW / 2, 44, 60, col, 'center'); const ly = mb(28, 30);
  lines.forEach((s, i) => label(s, VW / 2, 96 + i * ly, mb(18, 20), i === lines.length - 1 ? COLORS.gold : COLORS.silver, 'center', VW - 40));
  if (repLog) drawBattleReport(200); else drawBattleStatus(96 + lines.length * ly - 6);
  const by = VH - tb(50) - 8, at = i => 50 + i * 240, go = (id, i, t, on = false) => button(id, at(i), by, 220, tb(50), t, on, 20);
  go('rep:log', 0, repLog ? '결과 보기' : '전투 기록'); if (repPages > 1) { go('rep:prev', 1, '이전 쪽'); go('rep:next', 3, '다음 쪽'); }   // 1쪽이면 무의미한 이전·다음은 숨긴다
  if (repLog) go('rep:side', 2, repSide === 'player' ? '적군 보기' : '아군 보기'); else if (repPages > 1) label(`${repPage + 1}/${repPages}쪽`, at(2) + 110, by + tb(50) / 2, 20, COLORS.silver, 'center');
  go('rep:done', 4, tutorialBattle && S.over === 'lose' ? '다시 도전' : '전략 화면으로', true);
}
function advanceBattleEvent() {
  const e = S.events[0];
  if (e && e.type === 'casualties' && (e.page || 0) + 1 < e.lines.length) e.page = (e.page || 0) + 1;
  else S.events.shift();
}
function drawEvent(e) {
  if (e.type === 'casualties') {
    const text = e.lines[e.page || 0], u = S.units.find(u => u.dead && text.startsWith((u.team === 'player' ? '아군 ' : '적군 ') + u.name + '이(가) '));
    // 판정과 일괄 이벤트는 유지하고, 표시만 기존 초상 대화창으로 한 명씩 넘긴다.
    e = { type: 'dialogue', unitId: u?.id, team: u ? u.team : e.team, key: u && u.style, speaker: u ? u.name : '전투 소식', text };
  }
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH);
  const col = e.team === 'enemy' ? COLORS.danger : COLORS.gold, w = e.type === 'dialogue' ? 760 : e.lines ? 820 : 700, h = e.type === 'dialogue' ? 150 : e.lines ? 92 + e.lines.length * 34 : 104, x = (VW - w) / 2, y = (VH - h) / 2;
  panel(x, y, w, h, col, 4, UI_STYLE.panel);
  if (e.type === 'dialogue') {
    panel(x + 14, y + 14, 112, h - 28, UI_STYLE.border, 2, UI_STYLE.button);
    const speaker = S.units.find(u => u.id === e.unitId);
    const portrait = speaker ? styleOf(speaker) : STYLES[e.key] || STYLES.captain;
    ctx.save(); ctx.beginPath(); ctx.rect(x + 15, y + 15, 110, h - 30); ctx.clip();
    drawBattlePortrait(ctx, x+18, y+18, 104, h-36, portrait, { t: T, team:e.team }); ctx.restore();
    label(e.speaker, x + 148, y + 42, 21, e.team === 'enemy' ? COLORS.danger : COLORS.goldSel); label(e.text, x + 148, y + 84, 22, COLORS.silver, 'left', w - 164);
  } else if (e.lines) { label(e.title, VW / 2, y + 40, 26, col, 'center'); e.lines.forEach((t, i) => label(t, VW / 2, y + 80 + i * 34, 19, COLORS.silver, 'center', w - 40)); }
  else label(e.text, VW / 2, y + 50, 24, col, 'center', w - 40);
  label(mobile ? '화면을 탭하여 계속' : '클릭 / Enter', x + w - 16, y + h - 14, 14, COLORS.silver2, 'right');
}
function loadInterfaceImage(name) {
  if (typeof Image !== 'function') return null;
  const image = new Image();
  image.src = 'src/assets/landscape-v450/' + name + '.png';
  return image;
}
const lobbyLandscape = loadInterfaceImage('river-fortress');
const campaignLandscape = loadInterfaceImage('central-plains');
const mapLandmarks = loadInterfaceImage('landmarks');

function drawArtBackdrop(){
  ctx.fillStyle='#172b27';ctx.fillRect(0,0,VW,VH);
  if (campaignLandscape?.naturalWidth) {
    ctx.save(); ctx.imageSmoothingEnabled=false; ctx.globalAlpha=.24;
    const w=campaignLandscape.naturalWidth,h=Math.round(w*VH/VW);
    ctx.drawImage(campaignLandscape,0,Math.floor((campaignLandscape.naturalHeight-h)/2),w,h,0,0,VW,VH); ctx.restore();
  }
}
function drawUnitIcon(key,x,y,w,h,team='player'){
  const unit=Sim.U[key];if(!unit)return;
  drawBattlePortrait(ctx,x,y,w,h,styleOf({...unit,key,category:Sim.unitCategory(key),team}),{team});
}
function drawTitleWeapons() {
  if (BATTLE_ART.titleWeapons.length !== 3) return;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = .84;
  for (const [i, weapon] of BATTLE_ART.titleWeapons.entries()) {
    ctx.drawImage(weapon, 350 + i * 196, 530, 188, 125);
  }
  ctx.restore();
}
function drawTitle() {
  if (lobbyLandscape?.naturalWidth) {
    ctx.save(); ctx.imageSmoothingEnabled=false;
    ctx.drawImage(lobbyLandscape, 0, 0, VW, VH); ctx.restore();
  }
  else drawArtBackdrop();
  const shade = ctx.createLinearGradient(0, 0, 0, VH);
  shade.addColorStop(0, 'rgba(23,30,32,.12)');
  shade.addColorStop(.55, 'rgba(27,39,37,.04)');
  shade.addColorStop(1, 'rgba(14,20,20,.60)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, VW, VH);
  drawTitleWeapons();
  const titleY = mb(125,112);
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 ' + mb(118,104) + 'px "Batang", "Noto Serif KR", serif';
  ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#38291f';
  ctx.strokeText('삼국', VW / 2, titleY);
  const gold = ctx.createLinearGradient(0, titleY - 52, 0, titleY + 52);
  gold.addColorStop(0, '#fff3c4'); gold.addColorStop(.55, '#efcf83'); gold.addColorStop(1, '#b5844c');
  ctx.fillStyle = gold; ctx.fillText('삼국', VW / 2, titleY); ctx.restore();
  label('v0.1.519', 24, 30, 16, COLORS.silver2);
  const py=mb(215,198),ph=mb(280,306);panel(342,py,596,ph,COLORS.goldTrim,2,UI_STYLE.panel);
  ctx.strokeStyle = '#554b39'; ctx.lineWidth = 1; ctx.strokeRect(347,py+5,586,ph-10);
  const by=py+110,bh=tb(68),status=titleSaveStatus(),saved=status==='saved';
  label('원정 준비',VW/2,py+42,28,COLORS.gold,'center');
  label(saved?'이어갈 원정을 저장 슬롯에서 선택하세요.':'세력을 선택해 새 원정을 시작하세요.',VW/2,py+78,mb(18,21),COLORS.silver,'center',550);
  button('title:new',saved?650:370,by,260,bh,'새 원정',false,23,{primary:!saved,key:saved?'N':'Enter'});
  button('title:load',saved?370:650,by,260,bh,saved?'원정 이어하기':status==='empty'?'저장된 원정 없음':'저장 슬롯 확인',false,22,{primary:saved,off:status==='empty',key:saved?'Enter':status==='unavailable'?'L':null});
  label(mobile?'조이스틱 이동 · 오른쪽 행동 · 적 탭 집중 공격':'이동 WASD·QEZC · 행동 Space · 군단 변경 ↑↓ · 시스템 Esc',VW/2,by+bh+36,16,COLORS.silver2,'center',550);
  if(!BATTLE_ART.ready)label(BATTLE_ART.error?'전투 리소스를 불러오지 못했습니다':'전투 리소스를 불러오는 중…',VW/2,py+ph-22,16,BATTLE_ART.error?COLORS.danger:COLORS.silver2,'center');
  if (titleNotice) label(titleNotice, VW / 2, py+ph+28, 18, COLORS.danger, 'center', 1100);
  if (!startFactionSelect && !saveSlotMode) soundButton(VW-mb(118,158),mb(64,76),mb(100,140),tb(36));
  if (saveSlotMode || startFactionSelect) {
    btns.length=0;
    ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH);
  }
  if (saveSlotMode) drawSaveSlots();
  if (startFactionSelect) {
    const cw = 300, ch = tb(210), py = mb(80, 24), ph = 430, by = py + mb(112, 104);
    panel(140, py, 1000, ph, COLORS.gold, 3, UI_STYLE.panel); label('시작 세력 선택', 640, py + mb(42, 38), 30, COLORS.gold, 'center');
    label('군주와 세력 성향을 확인하고 원정을 시작하세요.', 640, py + mb(78, 76), 17, COLORS.silver2, 'center', 960);
    PLAYABLE_FACTIONS.forEach((faction, i) => {
      const x = 170 + i * (cw + 20), y = by, capital = stageById(CAPITALS[faction]), info = startFactionInfo(faction), ruler = INITIAL_RULERS[faction];
      button(`start-faction:${faction}`, x, y, cw, ch, '', false, 1); drawUnitIcon(ruler, x + 12, y + 14, 108, ch - 28);
      label(faction + ' 세력', x + 136, y + 36, 25, FACTION_STYLE[faction].light); label('군주 ' + Sim.U[ruler].name, x + 136, y + 72, 17, COLORS.gold);
      label(START_FACTION_DESC[faction], x + 136, y + 112, 15, COLORS.silver, 'left', 150);
      label(`${capital.name} · 거점 ${info.cities} · 군단 ${info.corps}`, x + 136, y + 158, 14, COLORS.silver2, 'left', 150);
    });
    const footY=by+ch+12, footH=tb(48);
    if (!mobile) label(PLAYABLE_FACTIONS.map((f,i)=>(i+1)+' '+f).join(' · '),170,footY+footH/2,16,COLORS.silver,'left');
    button('start-faction:back',922,footY,188,footH,'돌아가기',false,mb(18,22),{key:'Esc'});
  }
}
function drawSaveSlots() {
  const title = saveSlotMode === 'new' ? '새 게임 슬롯 선택' : saveSlotMode === 'save' ? '저장 슬롯 선택' : '불러오기 슬롯 선택', py = mb(145, 60), pitch = mb(70, 94), sh = tb(54);
  panel(mb(390, 340), py, mb(500, 600), mb(370, 560), COLORS.gold, 3, UI_STYLE.panel); label(title, 640, py + mb(37, 37), 25, COLORS.gold, 'center');
  for (let slot = 1; slot <= SAVE_SLOTS; slot++) {
    const preview=slotPreview(slot), empty=preview.status==='empty';
    const summary=preview.status==='saved'?[preview.faction,preview.turn+'턴',stageById(preview.at)?.name].filter(Boolean).join(' · '):empty?'비어 있음':'현재 버전에서 불러올 수 없음';
    button(`save-slot:${slot}`, mb(430, 380), py + mb(70, 68) + (slot - 1) * pitch, mb(420, 520), sh, `${slot}번 · ${summary}`, slot === activeSaveSlot, 18,{off:saveSlotMode==='load' && empty});
  }
  label(saveSlotMode === 'save' ? '저장은 직접 눌러야 하며, 전략 화면에서만 할 수 있습니다. (자동 저장 없음)' : saveSlotMode === 'load' ? '저장했던 전략 화면 상태로 돌아갑니다.' : '새 원정은 저장 버튼으로 직접 저장해야 남습니다.', 640, py + mb(280, 368), 13, COLORS.silver2, 'center', mb(480, 570));
  button('save-slot:close', 540, py + mb(295, 390), 200, tb(44), '닫기', false, 17);
}
function drawMapFlag(x, y, faction, mark, highlight = false) {
  const style = FACTION_STYLE[faction] || FACTION_STYLE['여포'], w = highlight ? 40 : 34, h = highlight ? 30 : 27;
  ctx.save(); ctx.strokeStyle = highlight ? '#74e4da' : style.light; ctx.lineWidth = highlight ? 3 : 1.5;
  ctx.beginPath(); ctx.moveTo(x, y + 18); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.fillStyle = style.main; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y - h); ctx.lineTo(x + w - 8, y - h / 2 - 3); ctx.lineTo(x + w, y - 6); ctx.lineTo(x, y - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  label(FACTION_MARK[faction], x + w * .43, y - h / 2, 16, style.light, 'center');
  if (mark) label(mark, x + w + 8, y - 6, 12, style.light, 'center'); ctx.restore();
}
function capitalInfo(s) {   // 수도 수비 현황 (명세 62 B4): 정원·정예 비율·보충량, 70% 미만이면 경고 (적이 인접하면 주황)
  if (!isDefenseCapital(s)) return null;
  const n = guardsAt(s).reduce((x, g) => x + g.army.units.length, 0), cap = guardCap(s), low = n < cap * 0.7, k = cityKind(s), near = enemyForces.some(f => f.active && relationOf(forceLord(f)).status === 'war' && (f.at === s.id || s.links.includes(f.at)));
  return { n, cap, low, line1: low ? `★ 수도 수비 부족 (${n}/${cap})` : `★ 수도 · 수비 ${n}/${cap}명 · 정예 B 9할`, line2: `수도 증원 +${guardRefill(s)}명/${CAPITAL_REFILL.every}턴(군량 소모)`, col: low ? (near ? '#ffb06a' : COLORS.goldSel) : COLORS.silver2 };
}
const diplomable = s => s.owner !== 'player' && !isField(s) && !!s.faction && dipOf(s) !== INDEP;   // 외교 도구로 고를 수 있는 곳: 다른 세력과 독립 군주의 도시
const fieldFight = (c, s) => { const foes = hostileAt(s.id, playerFaction()); return `${shutIn(c) ? '출격' : foes.some(x => x.siege && stageById(x.siege).owner === 'player') ? '구원' : '야전'} · ⚔${foes.reduce((n, x) => n + armyPow(x), 0)}`; };   // 들판의 적을 칠 때의 표시
const standText = s => {   // 그곳에 선 군단: 내 군단 수, 세력별 군단 수와 전투력
  const n = roster.filter(c => c.at === s.id && c.units.some(Boolean)).length, by = {}; for (const f of enemyForces) if (f.active && f.at === s.id && f.army.units.length) (by[forceFaction(f)] ||= []).push(forcePow(f));
  return [...(n ? [`내 군단 ${n}개`] : []), ...Object.entries(by).map(([f, l]) => `${f}군 ${l.length}개 ⚔${l.reduce((a, b) => a + b, 0)}`)].join(' · ') || '비어 있음';
};
function siegeLines(s) {   // 포위당한 도시를 골랐을 때 두 줄: 누가·얼마나 버티는지 / 푸는 법
  const xs = besiegersOf(s), food = foodOf(s), camp = xs.find(x => x.at !== s.id);
  return [`${[...new Set(xs.map(armyFaction))].join('·')}군 ${xs.length}개 군단 포위 · ${food ? `식량 ${food}(${Math.ceil(food / Math.min(xs.length, SIEGE.maxCorps))}턴)` : '굶주림'}`, s.owner === 'player' && camp ? `풀기: 공격 → ${stageById(camp.at).name}` : '안의 군단은 포위군을 쳐야 나온다'];
}
function mapPick(s) {   // 명세 95: 지도에서 도시를 고르는 모드(정찰·외교·이동·공격)면 고를 수 있는 도시의 표시 글자, 고를 수 없으면 '', 모드가 아니면 null
  const c = roster[campaign.corps];
  if (mapTool === 'diplomacy') return diplomable(s) ? relationText(dipOf(s)) : '';
  if (mapTool === 'scout') return s.owner !== 'player' && !isField(s) && corpsNear(s).length ? '정찰 가능' : '';
  if (!c || moveSelectOpen) return null;
  if (moveMode === 'city') return s.id === c.at || shutIn(c) && !foeFields(c.at).includes(s) ? '' : marchable(s) ? (s.id === c.target ? '이동 취소' : '이동')   // 명세 131: 포위당하지 않았으면 어디든
    : s.id === c.target ? '공격 취소' : isField(s) ? fieldFight(c, s) : `공격 · 수비 ${guardCount(s)}/${guardCap(s)}${breaksPeace(s) ? ' · 전쟁' : ''}`;
  return null;
}
const REL_COL = { war: '#ff7d6a', truce: '#79bfff', neutral: '#d0d0d0', ally: '#7dff9a' };
const relationPairs = () => FACTIONS.filter(f => f !== playerFaction()).map(f => [playerFaction(), f]);   // 관계 표: 나 대 나머지 6세력 6쌍
const aiRelationPairs = () => { const ai = FACTIONS.filter(f => f !== playerFaction()), out = []; for (let i = 0; i < ai.length; i++) for (let j = i + 1; j < ai.length; j++) out.push([ai[i], ai[j]]); return out; };   // AI 끼리 15쌍 (외교·정찰 창에서 보여 줄 데이터, 표시는 3단계)
function drawRelationPanel() {
  const pairs = relationPairs(), x = 470, y = mobile ? 614 : 630, w = mobile ? 528 : 520, h = mobile ? 100 : 76, colW = mobile ? 258 : 168, rowH = 28, perRow = mobile ? 2 : 3;   // 모바일: 2열 3행 (글자가 커서)
  ctx.save(); ctx.fillStyle = UI_STYLE.glass; ctx.fillRect(x, y, w, h); ctx.strokeStyle = UI_STYLE.border; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h); ctx.restore();
  if (!mobile) label('세력 관계', x + 10, y + 14, 13, COLORS.gold);
    pairs.forEach(([a, b], i) => {
    const player = a === playerFaction() ? b : b === playerFaction() ? a : null, st = player ? relationOf(player) : FACTION_ALLIES[a] === b ? { status: 'ally' } : aiRel(a, b), col = REL_COL[st.status] || '#fff', cx = x + 10 + (i % perRow) * colW, cy = (mobile ? y + 18 : y + 30) + Math.floor(i / perRow) * rowH;
    swatch(a, cx, cy - 8, 8); swatch(b, cx + 9, cy - 8, 8);
    const nameW = mobile ? 66 : 72; label(mobile ? b : '나↔' + b, cx + 20, cy, 13, COLORS.silver, 'left', nameW); if (factionDead(a) || factionDead(b)) { label('멸망', cx + colW - 8, cy, 13, '#8a8a8a', 'right'); return; }   // 모바일은 글자가 커서 첫 글자만(여↔조) — 상태 글자와 겹치지 않게 양쪽 폭을 정한다
    label((player ? relationText(player) : st.status === 'truce' ? '휴전 ' + Math.max(0, st.truceUntil - campaign.turn) + '턴' : RELATION_NAME[st.status]) + '·' + affinityStage(affinityOf(a, b)).name, cx + colW - 8, cy, 13, col, 'right', colW - 20 - nameW - 8);
  });
}
// ---- 지도 카메라 (명세 43 1-4): 월드 1700×1200 중 왼쪽 1000×720 만 보인다. 빈 곳 드래그·방향키·휠·Home·미니맵으로 옮긴다 ----
const MAP_VW = 1000, MAP_MINI = { x: 10, y: 10, w: 170, h: 118 };   // 월드 2160×1500 비율 유지
// 원작 통로의 연결을 화면 좌표로 축약한다. 산길·황하 도하는 굽은 경유점으로 표시한다.
function mapRoadPoints(a, b) {
  if (b.kind === 'field') {   // 들판까지는 그 길의 절반. 바로 옆이 아니면 이어진 도시를 거쳐 그린다
    const near = b.links.includes(a.id) ? a : stageById(b.links.find(id => touches(id, a)) || b.links[0]); if (near !== a) return mapRoadPoints(a, near).concat(mapRoadPoints(near, b).slice(1));
    const p = mapRoadPoints(a, stageById(b.links.find(id => id !== a.id))), len = i => Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), out = [p[0]];
    for (let i = 1, left = p.slice(1).reduce((n, _, j) => n + len(j + 1), 0) / 2; i < p.length && left > len(i); left -= len(i), i++) out.push(p[i]);
    return out.concat([[b.x, b.y]]);
  }
  if (a.kind === 'field') return mapRoadPoints(b, a).reverse();
  const forward = MAP_ROAD_BENDS[a.id + '|' + b.id], reverse = MAP_ROAD_BENDS[b.id + '|' + a.id];
  return [[a.x,a.y], ...(forward || (reverse ? [...reverse].reverse() : [])), [b.x,b.y]];
}
function mapRoadPath(a, b) { ctx.beginPath(); mapRoadPoints(a,b).forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); }
function mapRoadMiddle(a, b) {
  const p = mapRoadPoints(a,b), lengths = p.slice(1).map((q,i) => Math.hypot(q[0]-p[i][0],q[1]-p[i][1])); let left = lengths.reduce((a,b)=>a+b,0)/2;
  for (let i=0;i<lengths.length;i++) { if (left <= lengths[i]) { const k = lengths[i] ? left/lengths[i] : 0; return {x:p[i][0]+(p[i+1][0]-p[i][0])*k,y:p[i][1]+(p[i+1][1]-p[i][1])*k}; } left-=lengths[i]; }
  return {x:a.x,y:a.y};
}
// ---------- 군단 이동 안내 팝업 도시 확대 연출 (명세 81 C) ----------
// 원본 mcam 은 건드리지 않고 그릴 때만 유효 카메라를 쓴다. 구간(seg) = { t0, dur, a, b, ease } 이고 값은 T 만 읽는다.
const MAP_FX = { K: 1.8, enter: 0.45, move: 0.40, moveFar: 0.60, far: 600, leave: 0.35, anchor: () => mobile ? { x: 700, y: 500 } : { x: 640, y: 400 } };   // 설계값: 배율·구간 길이(초)·도시가 놓일 화면 좌표(이동 안내 팝업·미니맵을 피한 오른쪽 아래)
const FX_EASE = { out: t => 1 - (1 - t) ** 3, in: t => t ** 3, inOut: t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2 };
const fxSeg = s => s.a + (s.b - s.a) * FX_EASE[s.ease](Math.max(0, Math.min(1, (T - s.t0) / s.dur)));
const fxStart = (a, b, dur, ease) => ({ t0: T, dur, a, b, ease });
const mapFxTarget = () => { if (state !== 'map') return null; const pe = campaign.pendingEncounter; if (pe && pe.stage) return pe.stage; const m = campaign.movement.length && campaign.movement[campaign.movementPage]; return m ? stageById(m.to) || null : null; };   // 이동 안내의 도착 도시 (교전 창이 이어지면 그 도시)
function mapFxTick() {   // 매 프레임: 원하는 도시가 바뀌면 구간을 현재 값에서 새로 시작한다 (점프 없음)
  const want = mapFxTarget(), reduce = typeof matchMedia === 'function' && !!matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (state !== 'map' || reduce) { mapFx = null; return; }
  if (!want && !mapFx) return;
  const f = mapFx ||= { id: null, e: fxStart(0, 0, 1, 'out'), cx: fxStart(0, 0, 1, 'inOut'), cy: fxStart(0, 0, 1, 'inOut') }, e = fxSeg(f.e);
  if (want) {
    if (f.id !== want.id) {
      const cur = { x: fxSeg(f.cx), y: fxSeg(f.cy) }, fresh = f.id === null && e < 0.001, dur = Math.hypot(want.x - cur.x, want.y - cur.y) > MAP_FX.far ? MAP_FX.moveFar : MAP_FX.move;
      f.cx = fresh ? fxStart(want.x, want.x, 1, 'inOut') : fxStart(cur.x, want.x, dur, 'inOut'); f.cy = fresh ? fxStart(want.y, want.y, 1, 'inOut') : fxStart(cur.y, want.y, dur, 'inOut'); f.id = want.id;
    }
    if (f.e.b !== 1) f.e = fxStart(e, 1, MAP_FX.enter, 'out');
  } else if (f.id !== null) { f.id = null; f.e = fxStart(e, 0, MAP_FX.leave, 'in'); }
  else if (e === 0 && T >= f.e.t0 + f.e.dur) mapFx = null;
}
function mapFxCamera() {   // 유효 카메라: 연출이 없으면 mcam 그대로 (k=1). e=0→1 로 배율 1→K, 기준점 mcam+앵커 → 도시. 월드 범위 clamp 는 하지 않는다
  const e = mapFx ? fxSeg(mapFx.e) : 0; if (e <= 0) return { k: 1, e: 0, x: mcam.x, y: mcam.y };
  const a = MAP_FX.anchor(), k = 1 + (MAP_FX.K - 1) * e, px = mcam.x + a.x + (fxSeg(mapFx.cx) - mcam.x - a.x) * e, py = mcam.y + a.y + (fxSeg(mapFx.cy) - mcam.y - a.y) * e;
  return { k, e, x: px - a.x / k, y: py - a.y / k };
}
let mcam = { x: 0, y: 0 }, mapSel = null, mapDrag = null, mapTap = null, factionStatusOpen = false, noticeSeen = '', noticeUntil = 0;   // mapTap: 모바일 도시 터치(손 뗄 때 선택) / factionStatusOpen: 세력 현황 팝업 / noticeUntil: 알림 토스트 끝 시각(T)
const MAP_TAP_SLOP = 12, NOTICE_SEC = 6;   // 12 가상px(≈6 CSS px) 넘게 움직이면 끌기, 알림은 6초 (명세 78 설계값 — 실기기에서 어색하면 8~16 사이로)   // mapSel: 오른쪽 패널에 보여 줄 선택 도시 id (없으면 현재 군단 도시)
const mapKeys = new Set();
const clampMcam = () => { mcam.x = Math.max(0, Math.min(WORLD_W - MAP_VW, mcam.x)); mcam.y = Math.max(0, Math.min(WORLD_H - VH, mcam.y)); };
function centerMap(id) { const s = stageById(id || (roster[campaign.corps] && roster[campaign.corps].at)); mapSel = null; if (s) { mcam.x = s.x - MAP_VW / 2; mcam.y = s.y - VH / 2; } clampMcam(); }
const mapFree = () => state === 'map' && !soundOpen && !custodyOpen() && !(stratTutStep >= 0 || (stratPractice && (stratPractice.step === 0 || stratPractice.step === 7)) || saveSlotMode || campaign.pendingEncounter || warnMove || allyChoice || diplomacyResult || diplomacyView || heroView || trainView || recruitView || scoutView || econView || factionStatusOpen || moveSelectOpen || campaign.movement.length);   // 팝업이 없을 때만 카메라 입력을 받는다
const inMapMini = p => p.x >= MAP_MINI.x && p.x < MAP_MINI.x + MAP_MINI.w && p.y >= MAP_MINI.y && p.y < MAP_MINI.y + MAP_MINI.h;
function miniJump(p) { mcam.x = (p.x - MAP_MINI.x) * (WORLD_W / MAP_MINI.w) - MAP_VW / 2; mcam.y = (p.y - MAP_MINI.y) * (WORLD_H / MAP_MINI.h) - VH / 2; clampMcam(); }
let seaTile, seaPattern;
function drawMapSea(g = ctx, fill = '#404c56') {
  g.fillStyle = fill; g.beginPath(); g.moveTo(2025, 0); g.lineTo(2025, 200);   // 명세84 해안선을 v0.1.400 에서 x −440 이동
  g.bezierCurveTo(2015, 260, 2020, 310, 1980, 340);
  g.bezierCurveTo(1955, 395, 1940, 470, 1900, 500); g.bezierCurveTo(1860, 525, 1835, 430, 1790, 405); g.bezierCurveTo(1740, 380, 1650, 375, 1610, 405);   // 요동반도: 평곽·양평이 땅 위에 오도록
  g.bezierCurveTo(1550, 455, 1590, 520, 1720, 550);
  g.bezierCurveTo(1810, 580, 1920, 550, 1995, 590);
  g.bezierCurveTo(2000, 700, 2040, 1250, 2010, WORLD_H);
  if(seaPattern && fill===seaPattern){
    g.save();
    for(const [width,color] of [[12,'#514339'],[8,'#b99e6c'],[4,'#91b6a9']]){
      g.lineWidth=width;g.strokeStyle=color;g.stroke();
    }
    g.restore();
  }
  g.lineTo(WORLD_W, WORLD_H); g.lineTo(WORLD_W,0); g.closePath(); g.fill();
}
const MAP_PROVINCE_LABELS = (() => {   // 소속 도시 평균에서 가장 가까운, 도시·산·지명·길·황하·다른 주 이름과 겹치지 않는 자리 (v0.1.400)
  const rects = [...STAGES.map(s => [s.x - 44, s.y - 50, s.x + 36, s.y + 36]), ...MAP_MOUNTAINS.flatMap(m => Array.from({ length: m.n }, (_, i) => { const x = m.x + i * m.dx, y = m.y + i * m.dy; return [x - 35, y - m.h - (i % 3) * 7, x + 36, y + 18]; })),
    ...[...MAP_MOUNTAINS.map(m => [m.name, m.lx, m.ly, 19]), ['황하', ...RIVER_LABEL, 23], ['발해', ...SEA_LABEL, 27]].map(([n, x, y, z]) => [x - n.length * z * .6, y - z * .7, x + n.length * z * .6, y + z * .7])], dots = [];
  const line = pts => pts.forEach((p, i) => { if (i) for (let t = 0; t < 1; t += .04) dots.push([pts[i - 1][0] + (p[0] - pts[i - 1][0]) * t, pts[i - 1][1] + (p[1] - pts[i - 1][1]) * t]); });
  for (const a of STAGES) for (const id of a.links) if (a.id < id) line(mapRoadPoints(a, stageById(id))); line(YELLOW_RIVER);
  return PROVINCES.map(p => {
    const c = p.ids.map(stageById), cx = c.reduce((n, s) => n + s.x, 0) / c.length, cy = c.reduce((n, s) => n + s.y, 0) / c.length, hw = p.name.length * 17, spots = [];
    for (let dx = -480; dx <= 480; dx += 12) for (let dy = -480; dy <= 480; dy += 12) spots.push([Math.round(cx + dx), Math.round(cy + dy)]);
    const box = ([x, y]) => [x - hw, y - 20, x + hw, y + 20], free = r => r[0] > 10 && r[2] < WORLD_W - 10 && r[1] > 10 && r[3] < WORLD_H - 10 && !rects.some(o => r[0] < o[2] && o[0] < r[2] && r[1] < o[3] && o[1] < r[3]) && !dots.some(([x, y]) => x > r[0] - 16 && x < r[2] + 16 && y > r[1] - 16 && y < r[3] + 16);
    const own = ([x, y]) => STAGES.reduce((m, s) => Math.hypot(s.x - x, s.y - y) < Math.hypot(m.x - x, m.y - y) ? s : m).region === p.name;   // 가장 가까운 도시가 이 주 소속인 자리만 (길이 바뀌어 기주 이름이 연주 복양 옆으로 밀려 가던 것)
    const [x, y] = spots.filter(q => own(q) && free(box(q))).sort((u, v) => Math.hypot(u[0] - cx, u[1] - cy) - Math.hypot(v[0] - cx, v[1] - cy))[0]; rects.push(box([x, y])); return [p.name, x, y];
  });
})();
// 명세 142: 점령지 색칠. 지도 칸마다 가장 가까운 도시의 세력 색을 덧칠하고 경계에 밝은 선을 긋는다. 주인이 바뀔 때만 다시 굽는다
const LAND_CELL = 4, LAND_W = WORLD_W / LAND_CELL, LAND_H = WORLD_H / LAND_CELL;
let landNear = null, landCanvas = null, landKey = '';
function paintedLand() {
  const owners = STAGES.map(stageFaction), key = owners.join(); if (landCanvas && key === landKey) return landCanvas; landKey = key;
  if (!landNear) { landNear = new Uint8Array(LAND_W * LAND_H); for (let y = 0; y < LAND_H; y++) for (let x = 0; x < LAND_W; x++) {
    const px = (x + .5) * LAND_CELL + 16 * Math.sin(y * .09) + 7 * Math.sin(y * .27 + x * .07), py = (y + .5) * LAND_CELL + 16 * Math.sin(x * .07 + 2) + 7 * Math.sin(x * .25 + y * .07);   // 경계를 물결지게
    let n = 0, bd = 1e9; STAGES.forEach((s, i) => { const d = (s.x - px) ** 2 + (s.y - py) ** 2; if (d < bd) { bd = d; n = i; } }); landNear[y * LAND_W + x] = n; } }
  const c = landCanvas ||= document.createElement('canvas'); c.width = LAND_W; c.height = LAND_H; const g = c.getContext('2d'), at = (x, y) => x < 0 || y < 0 || x >= LAND_W || y >= LAND_H ? null : owners[landNear[y * LAND_W + x]];
  for (let y = 0; y < LAND_H; y++) for (let x = 0, from = 0; x < LAND_W; x++) {
    const look = i => { const f = at(i, y); return !f ? '' : f + (f !== INDEP && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const o = at(i + dx, y + dy); return o && o !== f; }) ? '|' : ''); }, now = look(x); if (now === look(x + 1)) continue;   // 같은 색은 한 줄로 묶어 칠한다
    const [f, edge] = now.split(/(\|)/), style = FACTION_STYLE[f]; g.globalAlpha = edge ? .75 : f === INDEP ? .16 : .46; g.fillStyle = edge ? style.light : style.main; g.fillRect(from, y, x + 1 - from, 1); from = x + 1;
  }
  return c;
}
const provinceUnified = name => { const cities = STAGES.filter(s => provinceOf(s) === name); return cities.length > 0 && cities.every(s => stageFaction(s) === stageFaction(cities[0])); };
const cityIcons = new Map();
function cityIcon(tile, color) {   // 도시 그림에 세력 색을 덧칠한다 (명세 142)
  const key = tile + color; if (cityIcons.has(key)) return cityIcons.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 80; const g = c.getContext('2d'); g.drawImage(mapLandmarks, tile * 80, 0, 80, 80, 0, 0, 80, 80);
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .5; g.fillStyle = color; g.fillRect(0, 0, 80, 80); cityIcons.set(key, c); return c;
}
function drawCityGate(s, style, on) {
  if (mapLandmarks?.naturalWidth) {
    const tile = s.kind === 'gate' ? 2 : isCapital(s) ? 1 : 0;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cityIcon(tile,style.main),s.x-20,s.y-30,40,40);
    // A faction-coloured standard stays visible even in an unoccupied town.
    ctx.fillStyle = COLORS.ink; ctx.fillRect(s.x-19,s.y-13,10,14);
    ctx.fillStyle = on ? COLORS.goldSel : style.light; ctx.fillRect(s.x-18,s.y-12,2,15);
    ctx.fillStyle = style.main; ctx.fillRect(s.x-16,s.y-12,6,9);
    ctx.fillStyle = style.light; ctx.fillRect(s.x-16,s.y-12,6,2);
    ctx.restore(); return;
  }
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(2, 2);
  const block = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const timber = '#51392e', stone = '#9d9581', ink = '#232a29', trim = on ? '#ffe19a' : style.light;
  function tower(x, y, halfWidth) {
    block(x-halfWidth+1,y,halfWidth*2-2,5,timber);
    block(x-halfWidth+2,y+1,halfWidth*2-4,2,style.main);
    block(x-1,y+1,2,2,'#f4cf84');
    block(x-halfWidth-1,y-1,halfWidth*2+2,2,ink);
    block(x-halfWidth,y-2,halfWidth*2,1,trim);
    block(x-halfWidth+2,y-4,halfWidth*2-4,2,style.main);
    block(x-halfWidth+3,y-5,halfWidth*2-6,1,trim);
  }
  block(-11,5,22,2,'rgba(10,18,19,.55)');
  if (s.kind === 'gate') {
    block(-8,-4,16,3,timber);
    for (const x of [-7,7]) {
      block(x-3,-5,6,11,ink); block(x-2,-4,4,9,stone);
      block(x-2,2,2,1,'#69695b'); tower(x,-7,4);
    }
  } else {
    block(-10,-3,20,9,ink); block(-9,-2,18,7,stone);
    for (const x of [-9,-5,3,7]) block(x,-4,2,2,'#ccc3a7');
    block(-8,1,3,1,'#777668'); block(5,3,3,1,'#777668');
    block(-3,1,6,5,ink); block(-2,0,4,2,ink);
    tower(0,-6,7);
    if (isCapital(s)) tower(0,-11,5);
  }
  ctx.restore();
}
function drawFieldMark(f, big) {
  const side = big ? 30 : 15;
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fieldIcon(f.word), Math.round(f.x - side/2), Math.round(f.y - side/2), side, side);
  ctx.restore();
  if (big) label(f.name, f.x, f.y + 27, 13, '#f3eed8', 'center');
}
// A broken lower edge leaves the place name clear. Never change the pick rect.
function drawDestinationRing(s,small,attack,near,targeted,pulse){
  const color=attack?'#f46e54':'#e9bc63',light=attack?'#ffb49b':'#ffeb9e';
  const r=small?14:30, y=s.y-(small?0:4), gap=small?0:.77;
  ctx.save();ctx.translate(s.x,y);
  ctx.globalAlpha=near||targeted?1:.81;
  const path=()=>{
    ctx.beginPath();
    if(attack){
      const a=small?5:10;
      ctx.moveTo(-a,r);ctx.lineTo(-r,a);ctx.lineTo(-r,-a);
      ctx.lineTo(-a,-r);ctx.lineTo(a,-r);ctx.lineTo(r,-a);
      ctx.lineTo(r,a);ctx.lineTo(a,r);if(small)ctx.closePath();
    }else ctx.arc(0,0,r,Math.PI/2+gap,Math.PI*2.5-gap);
  };
  path();
  ctx.strokeStyle='#211916';ctx.lineWidth=near?7:4;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=near?4:2;ctx.stroke();
  if(near||targeted){
    ctx.fillStyle=light;
    for(const d of [-1,1]){
      const x=d*(r+4+Math.round(pulse*2));
      ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+d*6,-6);ctx.lineTo(x+d*6,6);ctx.closePath();
      ctx.strokeStyle='#1c1a18';ctx.lineWidth=3;ctx.stroke();ctx.fill();
    }
  }
  ctx.restore();
}
function drawDestinationTag({s,text,small,attack},cam,obstacles){
  const size=mobile?22:14;
  ctx.font=`bold ${size}px ${UI_STYLE.font}`;
  const width=Math.ceil(ctx.measureText(text)?.width||text.length*size)+16;
  const box=siegeBadgeBox(s,false,false,cam,obstacles,{w:width,h:size+8,gap:small?24:36});
  obstacles.push(box);
  const {x,y,w,h}=box,edge=attack?'#e68569':COLORS.goldTrim;
  const above=y<s.y, anchor=Math.max(x+7,Math.min(s.x,x+w-7));
  ctx.beginPath();ctx.moveTo(anchor,above?y+h:y);ctx.lineTo(s.x,s.y+(above?-1:1)*(small?15:above?32:41));
  ctx.strokeStyle='#1c1816';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle=attack?'#351d1bf2':'#292318f2';ctx.fillRect(x,y,w,h);
  ctx.fillStyle=edge;ctx.fillRect(x,above?y+h-2:y,w,2);
  label(text,x+w/2,y+h/2,14,attack?'#ffc6b4':COLORS.goldSel,'center',w-6);
}
function drawCitySelection(x,y,r) {
  const arm=Math.max(3,Math.round(r*.36));
  ctx.save(); ctx.beginPath();
  for (const dx of [-1,1]) for (const dy of [-1,1]) {
    ctx.moveTo(x+dx*(r-arm),y+dy*r); ctx.lineTo(x+dx*r,y+dy*r);
    ctx.lineTo(x+dx*r,y+dy*(r-arm));
  }
  ctx.strokeStyle='#161a21'; ctx.lineWidth=r>10?6:3; ctx.stroke();
  ctx.strokeStyle='#fff0ac'; ctx.lineWidth=r>10?3:1.5; ctx.stroke(); ctx.restore();
}
function drawSelectedCityHeader(city,faction,x,y,w) {
  ctx.fillStyle='#34332c'; ctx.fillRect(x,y-12,w,24);
  ctx.fillStyle=COLORS.goldSel; ctx.fillRect(x,y-12,3,24);
  if (isField(city)) { label(`${city.name} · ${fieldName(city)}`,x+8,y,mb(14,17),COLORS.goldSel,'left',w-14); return; }
  const lord=faction===INDEP && INDEP_LORD[city.id];
  const owner=lord && lord!=='공백' ? '독립('+lord+')' : faction;
  const kind=city.kind==='gate'?'관문':CITY_SIZES[citySize(city)].name;
  label(`${isCapital(city)?'★':''}${city.name} · ${owner} · ${kind} · ${city.grade}`,x+8,y,mb(lord?13:14,17),COLORS.goldSel,'left',w-14);
}
function drawMapMini(sel) {
  const m = MAP_MINI, k = m.w / WORLD_W;
  panel(m.x,m.y,m.w,m.h,COLORS.goldTrim,2,UI_STYLE.glass);
  if(mobile){
    const n=STAGES.filter(s=>s.owner==='player').length;
    panel(m.x,m.y+m.h+2,m.w,36,COLORS.goldTrim,1,UI_STYLE.glass);
    label(`점령 ${n}/${STAGES.length}`,m.x+m.w/2,m.y+m.h+20,15,COLORS.goldSel,'center');
  }

  ctx.save(); ctx.translate(m.x, m.y); ctx.scale(k, k); ctx.drawImage(paintedLand(), 0, 0, WORLD_W, WORLD_H); drawMapSea(); ctx.strokeStyle='#b7ac80';ctx.lineWidth=8;for(const a of STAGES)for(const id of a.links)if(a.id<id){mapRoadPath(a,stageById(id));ctx.stroke();} ctx.restore();
  ctx.strokeStyle = '#98918d'; ctx.lineWidth = 1.5; ctx.beginPath();
  YELLOW_RIVER.forEach(([x, y], i) => { if (i) ctx.lineTo(m.x + x * k, m.y + y * k); else ctx.moveTo(m.x + x * k, m.y + y * k); }); ctx.stroke();
  for (const s of STAGES) { const style = FACTION_STYLE[stageFaction(s)]; ctx.fillStyle = style.dark; ctx.fillRect(m.x + s.x * k - 2.5, m.y + s.y * k - 2.5, 5, 5); ctx.fillStyle = style.main; ctx.fillRect(m.x + s.x * k - 1.5, m.y + s.y * k - 1.5, 3, 3); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(m.x + mcam.x * k, m.y + mcam.y * k, MAP_VW * k, VH * k);
  if(sel) drawCitySelection(m.x+sel.x*k,m.y+sel.y*k,5);
}
// 포위 표식은 마지막에 그리되, 다른 도시·군기와 이미 배치한 표식도 가리지 않게 한다.
// 도시와 터치 판정은 그대로 두고 가까운 빈 자리부터 찾는다.
function siegeBadgeBox(s, starving, picking, cam, obstacles, tag) {
  const w = tag?.w ?? mb(starving ? 156 : 120, starving ? 230 : 174), h = tag?.h ?? mb(22,30);
  const left = cam.x+3, right = cam.x+MAP_VW/cam.k-w-3;
  const top = cam.y+3, bottom = cam.y+VH/cam.k-h-3;
  const above = s.y-(tag?.gap??51)-h-(picking?mb(14,24):0);
  let best, cost = Infinity;
  for (const y0 of [above, above-h-5, s.y+51, above-2*(h+5), s.y+56+h]) {
    const y = Math.max(top,Math.min(bottom,y0));
    for (const shift of [0, .16, -.16, .32, -.32, .45, -.45]) {
      const x = Math.max(left,Math.min(right,s.x-w/2+Math.round(shift*w)));
      let score = Math.abs(x+w/2-s.x)+Math.abs(y-above);
      for (const b of obstacles) {
        const dx = Math.min(x+w,b.x+b.w)-Math.max(x,b.x);
        if(dx>0) score += dx*Math.max(0,Math.min(y+h,b.y+b.h)-Math.max(y,b.y))*b.weight;
      }
      if(score<cost){cost=score;best={x,y,w,h,weight:12};}
      if(!score)return best;
    }
  }
  return best;
}
function drawSiegeBadges(badges,cam,places,pick,standing,sel,tags=[]) {
  if(!badges.length&&!tags.length)return;
  const k=cam.k;
  const obstacles=[
    {x:cam.x,y:cam.y,w:MAP_VW/k,h:78/k,weight:10},
    {x:cam.x,y:cam.y,w:184/k,h:166/k,weight:10},
    {x:cam.x,y:cam.y+620/k,w:(mobile?418:MAP_VW)/k,h:100/k,weight:10}
  ];
  for(const s of places){
    const field=isField(s),occupied=standing(s),picking=!!pick.get(s);
    const small=field&&!occupied&&(!picking||tags.length)&&s!==sel;
    const rx=small?12:occupied?58:field?49:44;
    const up=small?15:occupied||picking&&!tags.length?52:field?18:35;
    obstacles.push({x:s.x-rx,y:s.y-up,w:rx*2,h:up+(small?12:47),weight:small?1:5});
  }
  for(const tag of tags)drawDestinationTag(tag,cam,obstacles);
  for(const {s,text} of badges){
    const starving=!foodOf(s);
    const box=siegeBadgeBox(s,starving,!!pick.get(s),cam,obstacles);
    const {x,y,w,h}=box;
    obstacles.push(box);
    ctx.save();
    const edge=y>s.y?y:y+h, anchor=Math.max(x+8,Math.min(x+w-8,s.x));
    ctx.lineWidth=2;ctx.strokeStyle=starving ? COLORS.goldSel : '#d98a5c';
    ctx.beginPath();ctx.moveTo(anchor,edge);ctx.lineTo(s.x,s.y+(edge>s.y?38:-38));ctx.stroke();
    ctx.fillStyle='#50252a';ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h);
    label(text,x+w/2,y+h/2,mb(12,17),starving ? COLORS.goldSel : '#ffe1bb','center',w-10);
    ctx.restore();
  }
}
function drawStageMap() {
  ctx.fillStyle = UI_STYLE.panel; ctx.fillRect(0, 0, VW, VH);
  mapFxTick(); const cam = mapFxCamera(), corps = roster[campaign.corps], here = stageById(corps.at), sel = stageById(mapSel) || here, ox = cam.x, oy = cam.y, mx = mcam.x, my = mcam.y;   // ox·oy·k: 그리기용 유효 카메라, mx·my: 도시 판정(btns)용 원본 카메라
  const vis = (x, y, m = 70) => x >= ox - m && x <= ox + MAP_VW / cam.k + m && y >= oy - m && y <= oy + VH / cam.k + m;
  const stationedAt = s => roster.map((c, i) => ({ c, i })).filter(({ c }) => c.units.some(Boolean) && c.at === s.id);   // 이 도시에 주둔 중인 아군 군단
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, MAP_VW, VH); ctx.clip(); if (cam.k !== 1) ctx.scale(cam.k, cam.k); ctx.translate(-ox, -oy);
  ctx.fillStyle = '#182a25'; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  if (campaignLandscape?.naturalWidth) {
    ctx.save(); ctx.globalAlpha = .73; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(campaignLandscape, 0, 0, WORLD_W, WORLD_H); ctx.restore();
  }
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(paintedLand(), 0, 0, WORLD_W, WORLD_H); ctx.restore();
  const water=BATTLE_ART.groundTiles?.[2];
  if(water!==seaTile){seaTile=water;seaPattern=water?ctx.createPattern(water,'repeat'):null;}
  ctx.save();ctx.imageSmoothingEnabled=false;drawMapSea(ctx,seaPattern||'#404c56');ctx.restore();
  if (vis(...SEA_LABEL)) label('발해', ...SEA_LABEL, 27, '#b6d5da', 'center');
  for (const m of MAP_MOUNTAINS) {
    for (let i = 0; i < m.n; i++) {
      const x = m.x + i * m.dx, y = m.y + i * m.dy, h = m.h + (i % 3) * 7;
      if (!vis(x, y, 100)) continue;
      if (mapLandmarks?.naturalWidth) {
        // 떨어진 봉우리는 낮은 산등성이로 잇고, 같은 봉우리의 반복을 줄인다.
        const ridge=m.dx>70,offset=ridge?Math.round(13*Math.sin(i*2.3)):0;
        ctx.save(); ctx.imageSmoothingEnabled = false;
        ctx.translate(x,y+offset+18);
        if(ridge && i+1<m.n)ctx.drawImage(mapLandmarks,240,8,80,72,7,-33-offset,84,38);
        if(i%2)ctx.scale(-1,1);
        const width=ridge?92:71;
        ctx.drawImage(mapLandmarks,240,8,80,72,-Math.floor(width/2),-h-18,width,h+18); ctx.restore();
        continue;
      }
      ctx.beginPath(); ctx.moveTo(x - 35, y + 18); ctx.lineTo(x - 6, y - h); ctx.lineTo(x + 36, y + 18); ctx.closePath();
      ctx.fillStyle = '#77745c'; ctx.fill(); ctx.strokeStyle = '#414b3a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 6, y - h); ctx.lineTo(x + 36, y + 18); ctx.lineTo(x + 3, y + 7); ctx.closePath(); ctx.fillStyle = '#4a5743'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 6, y - h); ctx.lineTo(x - 14, y - h + 22); ctx.lineTo(x - 4, y - h + 15); ctx.lineTo(x + 8, y - h + 25); ctx.closePath(); ctx.fillStyle = '#c4b995'; ctx.fill();
    }
    if (vis(m.lx, m.ly)) label(m.name, m.lx, m.ly, 19, '#e0d4ad', 'center');
  }
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
  YELLOW_RIVER.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  for (const [width, color] of [[29, '#594f39'], [25, '#b99e6c'], [21, '#538580'], [16, seaPattern||'#28505a']]) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }
  // 하구에서 해안 경계만 끊고 바다와 같은 물결로 연결한다.
  ctx.beginPath();ctx.moveTo(...YELLOW_RIVER[YELLOW_RIVER.length-1]);ctx.lineTo(2024,804);ctx.stroke();
  ctx.restore();
  if (vis(...RIVER_LABEL)) label('황하', ...RIVER_LABEL, 23, '#bce6e8', 'center');
  for (const s of STAGES) for (const id of s.links) if(s.id<id) {
    mapRoadPath(s,stageById(id));ctx.strokeStyle='#111b18';ctx.lineWidth=9;ctx.stroke();ctx.strokeStyle='#bca873';ctx.lineWidth=3;ctx.stroke();
  }
  for (const [name, x, y] of MAP_PROVINCE_LABELS) if (vis(x, y)) { ctx.save(); ctx.shadowColor = '#080e16'; ctx.shadowBlur = 6; label(name, x, y, 28, provinceUnified(name) ? '#e7c879' : '#c4c7bb', 'center'); ctx.restore(); }
  for (const s of STAGES) if (besieged(s)) {   // 명세 111: 진을 친 들판에서 도시로 붉은 선, 도시 둘레에 붉은 띠
    const camps = [...new Set(besiegersOf(s).map(x => x.at))].filter(id => id !== s.id).map(id => stageById(id));
    paintBlockade(ctx, s, camps, mapRoadPath);
  }
  const targetRows = {}, standing = s => stationedAt(s).length > 0 || enemyForces.some(f => f.active && f.at === s.id && f.army.units.length);
  if (!campaign.movement.length) for (const [corpsIndex, c] of roster.entries()) if (c.target) {   // 이동 안내 중에는 지난 이동만 보인다
    const path = marchPath(c).map(stageById), goal = path[path.length - 1], row = targetRows[c.target] || 0, atk = !marching(c); targetRows[c.target] = row + 1; if (path.length < 2) continue;   // 명세 93: 공격은 붉은 선
    ctx.save(); ctx.strokeStyle = atk ? '#ff8a70' : '#75dcff'; ctx.lineWidth = 4; ctx.setLineDash([10, 7]); ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y); for (let i=1;i<path.length;i++) for(const [x,y] of mapRoadPoints(path[i-1],path[i]).slice(1))ctx.lineTo(x,y); ctx.stroke(); ctx.restore();
    const a = path[0], b = path[1], camp = fieldOf(a.id, b.id), mid = mapRoadMiddle(camp && standing(camp) ? camp : a, b), fx = mid.x, fy = mid.y - row * 24, commander = Sim.U[c.units[0]]?.name || corpsName(c);
    drawUnitIcon(c.units[0],fx-40,fy-40,36,48);drawMapFlag(fx, fy, playerFaction(), String(corpsIndex + 1)); label(commander, fx + 18, fy + 32, 12, FACTION_STYLE[playerFaction()].light, 'center');
    label(`${atk ? '공격' : '이동'} 예정 ${moveTurns(c)}턴`, goal.x, goal.y - 42 - row * 16, 13, atk ? '#ffc2b0' : '#bcecff', 'center');
  }
  campaign.movement.forEach((m, i) => { const a = stageById(m.from), b = stageById(m.to); if (!a || !b) return; const faction = m.team === 'player' ? playerFaction() : m.faction || a.faction, style = FACTION_STYLE[faction], highlight = i === campaign.movementPage; ctx.strokeStyle = style.light; ctx.lineWidth = highlight ? 11 : 7; mapRoadPath(a,b); ctx.stroke(); const mid = mapRoadMiddle(a,b), fx = mid.x, fy = mid.y; drawUnitIcon(m.team==='player'?roster[m.corpsIndex]?.units[0]:enemyForces.find(f=>f.id===m.forceId)?.army.leader,fx-40,fy-40,36,48,m.team); drawMapFlag(fx, fy, faction, String(m.team === 'player' ? (m.corpsIndex || 0) + 1 : (m.forceId ?? i) + 1), highlight); label(m.commander, fx + 20, fy + 32, 12, style.light, 'center'); });
  const badges = [], cityBtns = [], places = FIELDS.concat(STAGES), pick = new Map(places.map(s => [s, mapPick(s)]));   // 도시 판정은 연출과 무관하게 원본 mcam 기준 (연출 중 입력은 팝업이 막는다)
  for (const s of places) {
    if (!(s.x >= mx - 70 && s.x <= mx + MAP_VW + 70 && s.y >= my - 70 && s.y <= my + VH + 70)) continue;
    const field = isField(s); if (pick.get(s) === '' || field && mobile && !pick.get(s) && !standing(s)) continue;   // 고르는 모드에서 대상이 아닌 곳은 누를 수 없다. 빈 들판은 이웃 도시를 누르는 데 방해되지 않게 모바일에서 뺀다
    if (mobile) { cityBtns.push({ id: 'stage:' + s.id, x: s.x - mx - TOUCH / 2, y: s.y - my - TOUCH / 2, w: TOUCH, h: TOUCH }); continue; }   // 모바일: 86×86 터치 영역 (이웃 도시와 겹치면 hitBtn 이 가까운 쪽을 고른다)
    const x0 = Math.max(0, s.x - (field ? 18 : 36) - mx), x1 = Math.min(MAP_VW, s.x + (field ? 18 : 36) - mx), y0 = Math.max(0, s.y - (field ? 18 : 28) - my), y1 = Math.min(VH, s.y + (field ? 18 : 42) - my);
    if (x1 > x0 && y1 > y0) cityBtns.push({ id: 'stage:' + s.id, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  const destinations=!mapTool && moveMode==='city',pulse=.5+.5*Math.sin(Date.now()/220),tags=[];
  for (const s of places) {
    if (!vis(s.x, s.y)) continue;   // 화면 밖 도시는 그리지 않는다
    const on = s === here, faction = stageFaction(s), style = FACTION_STYLE[faction], targeted = s.id === (campaign.destination || corps.target), stationed = stationedAt(s), field = isField(s), pk = pick.get(s), small = field && !standing(s);
    if(destinations&&pk){
      const attack=!marchable(s),near=nearPick(corps,s);
      drawDestinationRing(s,small,attack,near,targeted,pulse);
      if((near||targeted)&&(!mobile||pk!=='이동'))tags.push({s,text:pk,small,attack});
    }
    if (field) drawFieldMark(s, !small || !!pk && !mobile && nearPick(corps, s) || s === sel);
    else {
    drawCityGate(s, style, on);
    if (faction === playerFaction()) { ctx.save(); ctx.strokeStyle = on ? COLORS.goldSel : '#7debd1'; ctx.lineWidth = 2.5; ctx.strokeRect(s.x - 22, s.y - 25, 44, 48); ctx.restore(); }
    const siege = siegeMapInfo(s);
    if (siege && vis(s.x,s.y,0)) badges.push({s,text:siege});
    label(`${isCapital(s) ? '★ ' : ''}${s.name}`, s.x, s.y + (on ? 32 : 26), 15, on ? COLORS.goldSel : '#f3eed8', 'center');
    { const kd = cityKind(s); if ((s.kind === 'gate' || kd.letter) && (!mobile || s === sel)) label(s.kind === 'gate' ? '관' : kd.letter, s.x - 24, s.y - 16, 13, COLORS.goldSel, 'center'); }   // 도시 유형 글자 (모바일은 선택한 도시만)
    }
    if (stationed.length) drawMapFlag(s.x + 12, s.y - 6, playerFaction(), String(stationed.length), stationed.some(({ i }) => i === campaign.corps));   // 주둔 아군: 깃발 + 군단 수
    { const own=stationed.find(({i})=>i===campaign.corps)||stationed[0],foes=enemyForces.filter(f=>f.active&&f.at===s.id&&f.army.units.length),foe=foes[0],both=field&&own&&foe;if(field&&foe)drawMapFlag(both?s.x-58:s.x+12,s.y-6,forceFaction(foe),String(foes.length));const key=both?null:own?.c.units[0]||foe?.army.leader;if(key)drawUnitIcon(key,s.x-42,s.y-48,36,48,own?'player':'enemy'); }   // 들판에 양쪽이 마주 서면 왼쪽 적, 오른쪽 내 깃발만
    if (targeted && !(destinations&&pk)) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(s.x, s.y, 27, 0, TAU); ctx.stroke(); }
    if (s === sel) drawCitySelection(s.x,small?s.y:s.y-6,small?15:24);
    { if (pk !== null) {   // 고르는 모드: 대상만 강조하고 나머지는 어둡게 눌러 선택할 수 없게 한다
      if (pk) {
        if(!destinations){
          ctx.save();ctx.strokeStyle=COLORS.gold;ctx.lineWidth=4+pulse*3;
          ctx.beginPath();ctx.arc(s.x,s.y,(small?16:32)+pulse*4,0,TAU);ctx.stroke();ctx.restore();
          label(pk,s.x,s.y-(small?28:40),14,COLORS.goldSel,'center');
        }
      }
      else if (!field) { ctx.save(); ctx.fillStyle = 'rgba(8,12,18,.32)'; ctx.beginPath(); ctx.arc(s.x, s.y, 24, 0, TAU); ctx.fill(); ctx.restore(); continue; }
    } }
  }
  drawSiegeBadges(badges,cam,places,pick,standing,sel,tags);
  ctx.restore();
  btns.push(...cityBtns);
  drawMapMini(sel);
  if (mobile) button('campaign:factions', 104, 630, 160, TOUCH, '세력 현황', false, 17, { off: sprOff('campaign:factions') });   // 명세 78 M1: 모바일은 세력 요약·관계 박스 대신 팝업 (지도 하단을 덮지 않는다)
  const helpBtn = () => button('campaign:help', mobile ? 10 : 1180, mobile ? 630 : 26, mobile ? TOUCH : 66, mobile ? TOUCH : 30, '도움말', false, mobile ? 17 : 14, { primary: true, off: sprOff('campaign:help') });   // 평상시에는 밝은 주 버튼, 단계 실습 중에는 입력 잠금 상태를 그대로 표시한다
  if (mobile) { helpBtn(); soundButton(272,630,136,TOUCH); }   // 명세 96
  if (!mobile) { drawRelationPanel(); button('campaign:heroes', 870, 604, 120, 32, '세력 장수', false, 15, { key: 9, off: sprOff('campaign:heroes') }); }   // 명세 80 R1: 세력 관계 상자 윗변에 붙인 탭(도시 판정보다 나중에 push 되어 클릭을 이긴다)
  if (mobile) drawMapPanelMobile(sel, stationedAt); else {
  panel(1005, 20, 250, 696, COLORS.gold, 3, UI_STYLE.panel);
  soundButton(1012,26,80,30);   // 명세 96: 소리 모두 → 효과음만 → 끔 (M)
  helpBtn();   // PC: 반투명 오른쪽 패널보다 나중에 그린다 (먼저 그리면 패널에 덮여 꺼진 버튼처럼 흐려 보였다)
  label('전략', 1130, 42, 24, COLORS.gold, 'center');
  label(`${campaign.turn}턴 · ${campaignDate(campaign.turn)}`, 1025, 78, 15, COLORS.silver, 'left', 210);   // 점령 수는 아래 목표 줄에만 (중복 제거)
  { const mode = moveSelectOpen ? '' : moveMode === 'city' ? '지도에서 갈 곳·칠 곳 선택' : mapTool === 'scout' ? '지도에서 정찰할 적 도시 선택' : mapTool === 'diplomacy' ? '지도에서 외교할 도시 선택' : '';   // 명세 80 R3: 모드 안내를 한 줄로 (세 모드 공통)
    label(mode || `이동 예정 ${roster.filter(c => c.target).length}개 군단`, 1130, 100, 14, mode ? COLORS.gold : COLORS.silver2, 'center'); }
  label(`목표: 모든 거점 점령 ${STAGES.length - unclaimedCities().length}/${STAGES.length}`, 1025, 120, 13, COLORS.gold);
  { const f = stageFaction(sel), st = stationedAt(sel), foes = enemyForces.filter(x => x.active && x.at === sel.id), lead = c => c.units[0] ? Sim.U[c.units[0]].name : corpsName(c);   // 선택한 도시 정보
    drawSelectedCityHeader(sel,f,1017,146,230);
    const out = isField(sel), ring = !out && besieged(sel), more = out ? wrapText('두 도시를 오가는 군단이 거치는 곳. 적을 만나면 싸웁니다.', 19) : ring ? siegeLines(sel) : null;   // 명세 111: 들판·포위당한 도시는 셋째·넷째 줄이 다르다
    { const ci = capitalInfo(sel); if (out) label(`도시수비대${sel.field === 'gate' ? '' : '·성벽'} 없이 싸우는 ${sel.word}`, 1025, 163, 12, COLORS.silver2); else if (ci) label(ci.line1, 1025, 163, 12, ci.col); else label(`도시수비 ${guardsAt(sel).reduce((n, g) => n + g.army.units.length, 0)}/${guardCap(sel)}명 · Lv${CITY_SIZES[citySize(sel)].level + cityKind(sel).lv} · 식량 ${foodOf(sel)}/${foodMax(sel)}`, 1025, 163, 12, sel.theme === 'fortress' ? '#ffb06a' : COLORS.silver2); }
    if (more) more.slice(0, 2).forEach((t, i) => label(t, 1025, 194 + i * 15, 12, ring ? '#ffb9a8' : COLORS.silver2, 'left', 210));
    else { const ci = capitalInfo(sel); wrapText(kindLine(sel), 19).slice(0, ci ? 1 : 2).forEach((t, i) => label(t, 1025, 194 + i * 15, 12, COLORS.silver2)); if (ci) label(ci.line2, 1025, 209, 12, COLORS.silver2); }
    if (out) { const [t, size] = fitText(standText(sel), 12, 210); label(t, 1025, 179, size, COLORS.silver); }
    else label(st.length ? (st.length === 1 ? `${lead(st[0].c)} 군단` : `${lead(st[0].c)} 군단 외 ${st.length - 1}`) : foes.length ? `${Sim.U[foes[0].army.leader]?.name || foes[0].army.name} 부대${foes.length > 1 ? ' 외 ' + (foes.length - 1) : ''}` : '기동 군단 없음', 1025, 179, 12, COLORS.silver);
  }
  drawGrainChip(1025, 220, 210, mobile ? 88 : 44);
  { const top = mobile ? 318 : 272, rows = mobile ? 0 : 2; label('내 군단', 1025, top, 11, COLORS.gold);
    roster.slice(0, rows).forEach((c, i) => label(`${i + 1}. ${c.units[0] ? Sim.U[c.units[0]].name : '—'} · ${stageById(c.at).name}${c.target ? (marching(c) ? ' → ' : ' ⚔ ') + stageById(c.target).name : siegeInfo(c)}`, 1025, top + 14 + i * 13, 10, i === campaign.corps ? COLORS.goldSel : COLORS.silver, 'left', 210));
    if (roster.length > rows) label(mobile ? `${roster.length}개 군단` : `외 ${roster.length - rows}개 군단`, 1025, top + 14 + rows * 13, 10, COLORS.silver2); }
  { const hd = (t, y) => { label(t, 1025, y, 11, COLORS.dim); const x0 = 1025 + Math.ceil(textPx(t, 11)) + 8; ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x0, y, 1235 - x0, 1); }; hd('조사', 328); hd('행동', 390); hd('시스템', 494); }   // 명세 80 R2: 그룹 머리글 (그리기만)
  button('campaign:scout', 1025, 338, 100, 36, '정찰', mapTool === 'scout', 16, { key: 1, off: sprOff('campaign:scout') }); button('campaign:diplomacy', 1135, 338, 100, 36, '외교', mapTool === 'diplomacy', 16, { key: 2, off: sprOff('campaign:diplomacy') });
  ctx.save(); ctx.globalAlpha = sprOff('campaign:scout') ? 0.45 : 1; ctx.strokeStyle = COLORS.gold; ctx.fillStyle = COLORS.gold; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(1043, 354, 6, 0, TAU); ctx.moveTo(1047.5, 358.5); ctx.lineTo(1054, 365); ctx.stroke();   // 정찰: 돋보기 (버튼 좌상단 기준 +18,+16)
  ctx.globalAlpha = sprOff('campaign:diplomacy') ? 0.45 : 1; ctx.beginPath(); ctx.moveTo(1153, 365); ctx.lineTo(1153, 348); ctx.stroke(); ctx.beginPath(); ctx.moveTo(1153, 348); ctx.lineTo(1166, 352); ctx.lineTo(1153, 357); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();   // 외교: 백기 (+18,+10..27)
  button('campaign:sortie', 1025, 400, 100, 36, '출정', marchOn(), 16, { key: 3, off: sprOff('campaign:sortie') }); button('campaign:move', 1135, 400, 100, 36, '군사', moveSelectOpen && moveAct === 'menu', 16, { off: sprOff('campaign:move') });   // 출정 = 이동·공격. 군사 = 군단 편성, 훈련, 성장 묶음. 숫자 4·5 는 바로 연다 (라벨 고정 — 상태는 안내줄·칩이 말한다)
  button('campaign:recruit', 1025, 442, 100, 36, recruitLabel(), false, 16, { key: 6, off: sprOff('campaign:recruit') }); button('campaign:scheme', 1135, 442, 100, 36, '계략', false, 16, { off: sprOff('campaign:scheme') });   // 명세 119: 훈련은 군사 창으로 옮겼다 (단축키 5 는 그대로)
  button('campaign:save', 1025, 504, 100, 36, '저장', false, 16, { key: 7, off: sprOff('campaign:save') }); button('campaign:load', 1135, 504, 100, 36, '로드', false, 16, { key: 8, off: sprOff('campaign:load') });
  button('campaign:end', 1025, 564, 210, 48, '진행하기', false, 18, { primary: true, off: sprOff('campaign:end') });   // primary(단색 금) — 켜짐(on)과 구분. 위 시스템 줄과 24 띄움, 단축키 없음
  panel(1025, 620, 210, 84, UI_STYLE.border, 1, 'rgba(0,0,0,.3)');   // 진행 안내 문구는 진행하기 버튼 아래
  wrapText(campaign.notice || '', 21).slice(0, 5).forEach((t, i) => label(t, 1130, 632 + i * 12, 11, COLORS.silver, 'center'));   // QA 83: 5줄 공지(전리품)가 잘리던 것 — 11px·5줄
  label('출정 → 저장 → 진행하기', 1130, 692, 11, COLORS.goldSel, 'center');
  { const x0 = 10, y0 = 636;   // 세력·군단 정보는 세력 관계 박스(470~990) 왼쪽
    panel(x0, y0, 450, 70, UI_STYLE.border, 1, UI_STYLE.glass);
    FACTIONS.forEach((f, i) => {
      const mine = f === playerFaction(), cities = mine ? STAGES.filter(s => s.owner === 'player').length : factionStages(f).length, n = mine ? roster.length : enemyForces.filter(x => x.active && forceFaction(x) === f).length, x = x0 + 10 + (i < 4 ? 0 : 225), y = y0 + 15 + (i < 4 ? i : i - 4) * 16;
      swatch(f, x, y - 5, 9); label(`${f}${mine ? '(나)' : ''} 거점 ${cities} · 기동군단 ${n}${factionDead(f) ? ' · 멸망' : ''}`, x + 15, y, 11, FACTION_STYLE[f].light, 'left', 195);
    });
    swatch(INDEP,x0+235,y0+58,9);
    label('독립 거점 '+factionStages(INDEP).length,x0+250,y0+63,11,FACTION_STYLE[INDEP].light);
  }
  }
  if (moveSelectOpen) drawMoveSelect();
  if (scoutView) drawScoutView();
  if (econView) drawEconView();
  if (trainView) drawTrainView();
  if (recruitView) drawRecruitView();
  if (factionStatusOpen && !heroView) { if (aiRelationsOpen) drawAiRelations(); else drawFactionStatus(); }   // 세력 장수 창(모바일 1240×708)이 세력 현황 위에 쌓이면 아래 팝업은 완전히 가려지므로 그리지도 판정하지도 않는다 (닫으면 복귀)
  if (diplomacyView) drawDiplomacyView();
  if (heroView) drawFactionHeroes();
  if (campaign.pendingEncounter) needsIntel(campaign.pendingEncounter) ? drawInvasionIntel() : drawResponseSelect();
  else if (campaign.movement.length) drawMovementNotice();
  if (diplomacyResult) drawDiplomacyResult();   // 팝업은 대응 군단·이동 안내 창 위에 그려야 버튼이 가려지지 않는다
  if (allyChoice) drawAllyChoice();
  if (warnMove) drawWarMoveWarn();
  if (saveSlotMode) drawSaveSlots();
  if (stratTutStep >= 0) drawStratTutorial();
}
function drawMapPanelMobile(sel, stationedAt) {   // 모바일: 오른쪽 패널을 터치 크기(86px 이상) 버튼 2열 격자로 다시 짠다
  const f = stageFaction(sel), W = 258;
  panel(1006, 4, 268, 712, COLORS.gold, 3, UI_STYLE.panel);
  label(campaign.turn+'턴',1262,23,15,COLORS.silver,'right');
  label(campaignDate(campaign.turn),1016,23,15,COLORS.silver);
  drawSelectedCityHeader(sel,f,1012,50,256);
  if (isField(sel) || besieged(sel)) (isField(sel) ? ['수비대·성벽 없는 길목', standText(sel)] : siegeLines(sel)).forEach((t, i) => label(t, 1016, 76 + i * 26, 15, isField(sel) ? COLORS.silver2 : '#ffb9a8', 'left', W));
  else {
  { const ci = capitalInfo(sel); if (ci) label(ci.line1, 1016, 76, 15, ci.col, 'left', W); else label(`도시수비 ${guardsAt(sel).reduce((n, g) => n + g.army.units.length, 0)}/${guardCap(sel)}명 · Lv${CITY_SIZES[citySize(sel)].level + cityKind(sel).lv}`, 1016, 76, 15, sel.theme === 'fortress' ? '#ffb06a' : COLORS.silver2, 'left', W); }
  { const ci = capitalInfo(sel); label(ci ? ci.line2 : kindLine(sel).split(' · ').slice(0, 2).join(' · '), 1016, 102, 15, COLORS.silver2, 'left', W); }
  }
  const rows = [120, 214, 308, 402, 502, 626], bw = 121, xs = [1012, 1141];
  drawGrainChip(1012, rows[0], 250, TOUCH);
  const o = id => ({ off: sprOff(id) });
  button('campaign:scout', xs[0], rows[1], bw, TOUCH, '정찰', mapTool === 'scout', 17, o('campaign:scout')); button('campaign:diplomacy', xs[1], rows[1], bw, TOUCH, '외교', mapTool === 'diplomacy', 17, o('campaign:diplomacy'));
  button('campaign:sortie', xs[0], rows[2], bw, TOUCH, '출정', marchOn(), 17, o('campaign:sortie')); button('campaign:move', xs[1], rows[2], bw, TOUCH, '군사', moveSelectOpen && moveAct === 'menu', 17, o('campaign:move'));
  button('campaign:recruit', xs[0], rows[3], bw, TOUCH, recruitLabel(), false, 17, o('campaign:recruit')); button('campaign:scheme', xs[1], rows[3], bw, TOUCH, '계략', false, 17, o('campaign:scheme'));
  button('campaign:save', xs[0], rows[4], bw, TOUCH, '저장', false, 17, o('campaign:save')); button('campaign:load', xs[1], rows[4], bw, TOUCH, '로드', false, 17, o('campaign:load'));
  button('campaign:end', 1012, rows[5], 250, TOUCH, '진행하기', false, 19, { primary: true, off: sprOff('campaign:end') });
  if (campaign.notice !== noticeSeen) { noticeSeen = campaign.notice; noticeUntil = T + NOTICE_SEC; }   // 알림은 글이 바뀔 때 6초만 띄운다 (같은 글이면 다시 안 띄움). 모드 안내는 아래 칩이 맡는다
  if (!(stratPractice && stratPractice.step >= 1 && stratPractice.step <= 6)) {   // 실습 1~6단계는 배너가 대신한다. 토스트·칩은 버튼이 아니므로 아래 도시·끌기 입력을 막지 않는다
    const chip = moveSelectOpen ? '' : moveMode !== 'corps' ? `이동·공격할 곳을 터치하세요 (어디든 가능 · 출정 버튼 = 뒤로)` : mapTool === 'scout' ? '정찰할 적 도시를 터치하세요 (빛나는 곳 · 내 군단과 같거나 이어진 도시)' : mapTool === 'diplomacy' ? '외교할 세력의 도시를 터치하세요(빛나는 곳)' : '';
    if (!chip) chipNotice = null; else if (chipNotice === null) chipNotice = campaign.notice;   // 칩이 처음 보일 때의 알림은 칩이 같은 말을 하므로 토스트를 생략한다 (글이 바뀌면 다시 6초)
    if (chip) { panel(190, 6, 800, 44, UI_STYLE.border, 1, UI_STYLE.glass); label(chip, 200, 28, 15, COLORS.goldSel, 'left', 780); }
    if (campaign.notice && T < noticeUntil && !trainView && !recruitView && !(chip && campaign.notice === chipNotice)) { const lines = wrapText(campaign.notice, 36).slice(0, 2), ty = chip ? 56 : 6; panel(190, ty, 800, 12 + lines.length * 28, UI_STYLE.border, 1, UI_STYLE.glass); lines.forEach((t, i) => label(t, 200, ty + 18 + i * 28, 15, COLORS.silver, 'left', 780)); }
  }
}
function drawFactionStatus() {   // 명세 78 M1: 모바일 지도 하단의 세력 요약·관계 박스를 대신하는 팝업 (같은 데이터·문구)
  const x = 100, y = 6, w = 1080, h = 708, rowH = 62, fy = y + h - TOUCH - 14, me = playerFaction();
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label('세력 현황', x + w / 2, y + 40, 28, COLORS.gold, 'center', w - 60);
  FACTIONS.forEach((f, i) => {
    const mine = f === me, cities = mine ? STAGES.filter(s => s.owner === 'player').length : factionStages(f).length, n = mine ? roster.length : enemyForces.filter(e => e.active && forceFaction(e) === f).length, ry = y + 96 + i * rowH, dead = factionDead(f);
    if (i % 2 === 0) { ctx.fillStyle = UI_STYLE.row; ctx.fillRect(x + 20, ry - rowH / 2 + 3, w - 40, rowH - 6); }
    swatch(f, x + 40, ry - 8, 16);
    label(`${f}${mine ? '(나)' : ''} · 거점 ${cities} · 기동군단 ${n}${dead ? ' · 멸망' : ''}`, x + 70, ry, 22, FACTION_STYLE[f].light, 'left', 560);
    if (!mine && !dead) label(`${relationText(f)} · ${affinityStage(affinityOf(me, f)).name}`, x + w - 40, ry, 22, REL_COL[relationOf(f).status] || '#fff', 'right', 380);
  });
  swatch(INDEP,x+40,y+88+7*rowH,16);
  label('독립 거점 '+factionStages(INDEP).length,x+70,y+96+7*rowH,22,FACTION_STYLE[INDEP].light);
  button('campaign:heroes', x + 40, fy, 240, TOUCH, '세력 장수', false, 20, {});   // 명세 80 R1: 모바일 세력 장수는 세력 관계 정보 곁(2탭)
  button('campaign:relations', x + 300, fy, 320, TOUCH, '다른 세력 관계', false, 20, {});
  button('campaign:factions:close', x + w - 40 - 200, fy, 200, TOUCH, '닫기', true, 20, {});
}
function drawInvasionIntel() {
  const encounter = campaign.pendingEncounter, forces = enemyForces.filter(f => f.active && f.at === encounter.stage.id), shown = forces.slice(0, mb(13, 7)), x = mb(300, 160), y = mb(80, 6), w = mb(680, 960), h = mb(560, 708);
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.danger, 3, UI_STYLE.panel);
  label(`${encounter.stage.name} 적 침공 정보`, x + w / 2, y + mb(42, 36), 27, '#ff9a7d', 'center');
  label(`적 ${forces.length}개 군단·${forces.reduce((n, f) => n + f.army.units.length, 0)}명 · 총 전투력 ⚔${forces.reduce((n, f) => n + forcePow(f), 0)}`, x + w / 2, y + mb(78, 74), 17, COLORS.goldSel, 'center', w - 40);
  shown.forEach((force, row) => { const commander = Sim.U[force.army.leader]?.name || force.army.name, role = force.role === 'garrison' ? '도시수비' : '기동'; label(`${commander} · ${role} Lv${forceLv(force)} · ${force.army.units.length}명 · ⚔${forcePow(force)}`, x + 55, y + mb(118, 146) + row * mb(27, 36), 15, COLORS.silver, 'left', w - 110); });
  if (forces.length > shown.length) label(`외 ${forces.length - shown.length}개 군단`, x + 55, y + mb(118, 146) + shown.length * mb(27, 36), 14, COLORS.silver2);
  label(enemyRolesAt(encounter.stage), x + w / 2, y + mb(99, 108), 13, COLORS.silver, mb('left', 'center'), w - 40);
  button('campaign:intel:continue', x + w / 2 - 110, y + h - mb(50, TOUCH + 10), 220, tb(36), encounter.guardDefense ? '수비군 자동 방어' : encounter.unopposed ? '확인 — 무방비 함락' : '대응 군단 선택', true, 16);
}
function drawMovementNotice() {
  const x = 10, y = 10, w = mb(420, 600), h = mb(150, 330), pages = campaign.movement.length, move = campaign.movement[campaign.movementPage];
  const encounter = movementEncounter(move), event = encounter ? encounter.capture ? '점령 발생' : isField(encounter.stage) ? '들판 교전 발생' : move.team === 'enemy' ? '요격 발생' : '공격 발생' : '군단 이동 완료'; panel(x, y, w, h, move.team === 'enemy' ? COLORS.danger : COLORS.gold, 3, UI_STYLE.panel); label(`${event} · ${campaign.movementPage + 1}/${pages}`, x + w / 2, y + 28, 21, move.team === 'enemy' ? '#ff9a7d' : COLORS.gold, 'center');
  label(move.text, x + w / 2, y + 60, 14, COLORS.silver, 'center', w - 20);
  const nb = mb(132, 250), nh = tb(30), more = campaign.movementPage < pages - 1; turnOptionButtons(x + (w - (mb(112, 280) * 2 + 8)) / 2, y + h - mb(72, 2 * TOUCH + 18), mb(8, 12)); if (more) button('campaign:movement:skip', x + w / 2 + 8, y + h - nh - mb(8, 8), nb, nh, '건너뛰기', false, 14); button('campaign:movement:close', x + (more ? w / 2 - nb - 8 : w / 2 - nb / 2), y + h - nh - mb(8, 8), nb, nh, campaign.movementPage < pages - 1 ? '다음 군단' : campaign.pendingEncounter ? '계속' : '확인', true, 14);
}
const respN = () => mobile ? 3 : 6;   // 대응 군단 선택 창 한 쪽에 보이는 군단 수 (모바일은 줄 높이 86px)
function forceLine(f) { const faction = forceFaction(f), lead = Sim.U[f.army.leader] ? Sim.U[f.army.leader].name : f.army.name; return faction + '군 ' + lead + ' · ' + (f.role === 'garrison' ? '도시수비' : '기동') + ' Lv' + forceLv(f) + ' · ' + f.army.units.length + '명 · ⚔' + forcePow(f); }
function responseForces(encounter) {   // 요격 때 보여 줄 정보: 도시를 공격하는 적 군단 / 동맹 도시라면 지원 가능한 동맹 군단
  if (!encounter.invasion) return { attackers: [], allies: [] };
  return { attackers: encounterForces(encounter), allies: guestInfo(encounter.stage).allies };
}
const soloAttack = en => !!en && !en.invasion && en.responders.length === 1;   // 명세 95 F7: 이미 고른 군단 하나로 하는 공격 — 군단을 다시 고르게 하지 않는다
function drawSoloAttack(en) {   // 도착 창: 적 도시면 공격 / 포위 / 물러나기 (명세 120), 들판이면 전투 시작 / 물러나기 (Enter = 첫 버튼)
  const i = en.responders[0], corps = roster[i], allies = guestInfo(en.stage).allies, help = reliefForces(en.stage, stageFaction(en.stage))[0], w = mb(620, 760), h = mb(250, 360) + (help ? mb(24, 34) : 0), x = (VW - w) / 2, y = (VH - h) / 2;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.danger, 3, UI_STYLE.panel);
  const field = isField(en.stage), foes = encounterForces(en), why = siegeWhy(en);
  label(en.stage.name + (field ? ' 야전 — 적 군단과 만났습니다' : ' 도착 — 공격할까요, 포위할까요?'), x + w / 2, y + mb(42, 40), 27, '#ffb06a', 'center', w - 40);
  label(`${corpsName(corps)} ${corps.units.filter(Boolean).length}/${Sim.ARMY_MAX}명 ⚔${corpsPow(corps)}  vs  ${field ? [...new Set(foes.map(forceFaction))].join('·') + `군 ${foes.length}개 군단` : cityOwner(en.stage)} ⚔${field ? foes.reduce((n, f) => n + forcePow(f), 0) : enemyPowerAt(en.stage)}`, x + w / 2, y + mb(88, 96), 17, COLORS.silver, 'center', w - 40);
  if (field) label('수비대·성벽 없는 싸움. 이기면 들판을 차지하고 하던 명령을 잇습니다.', x + w / 2, y + mb(122, 140), 15, COLORS.goldSel, 'center', w - 40);
  label(`공격하면 ${rationText(corps.units.filter(Boolean).length)} (보유 ${grainOf(playerFaction())})${field ? '' : ' · 적 ' + HOME_TEXT + (worksText(en.stage) && ' · ' + worksText(en.stage))}`, x + w / 2, y + mb(146, 180), 15, COLORS.silver2, 'center', w - 40);
  if (help) label(`적 원군: ${stageById(help.at).name}의 ${help.army.name} ⚔${forcePow(help)} · ${Sim.FORT.relief}초 뒤 우리 뒤로 (포위하면 막힘)`, x + w / 2, y + h - mb(90, TOUCH + 44), 15, '#ffb06a', 'center', w - 40);
  if (!field) label(why ? `포위 불가: ${why}` : `포위하면 앞 들판에서 굶깁니다: 식량 ${foodOf(en.stage)} · 군단당 턴마다 식량 −1, 군량 −${SIEGE.cost}${isDefenseCapital(en.stage) ? ` · 수도는 ${SIEGE.capital}개 군단` : ''}`, x + w / 2, y + mb(122, 140), 15, COLORS.silver2, 'center', w - 40);
  if (allies.length && !field) label('공격을 누르면 동맹군과 함께 싸울지 고릅니다.', x + w / 2, y + mb(170, 220), 15, COLORS.goldSel, 'center', w - 40);
  const acts = [[i, field ? '전투 시작' : '공격'], ...(field ? [] : [['siege', '포위']]), ['abandon', '물러나기']], bw = mb(160, 220), gap = mb(20, 16);
  acts.forEach(([k, text], n) => button('campaign:response:' + k, x + w / 2 - (acts.length * (bw + gap) - gap) / 2 + n * (bw + gap), y + h - mb(64, TOUCH + 20), bw, tb(40), text, n === 0, 17, { off: k === 'siege' && !!why }));
}
function drawResponseSelect() {
  if (soloAttack(campaign.pendingEncounter)) { drawSoloAttack(campaign.pendingEncounter); return; }
  const encounter = campaign.pendingEncounter, list = encounter.responders, field = isField(encounter.stage), shut = encounter.invasion && sealed(encounter.stage, playerFaction()), pageSize = respN(), pages = Math.max(1, Math.ceil(list.length / pageSize)), info = responseForces(encounter);
  campaign.responsePage = Math.max(0, Math.min(campaign.responsePage, pages - 1)); const shown = list.slice(campaign.responsePage * pageSize, campaign.responsePage * pageSize + pageSize);
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH);
  const x = mb(240, 100), y = mb(12, 6), w = mb(800, 1080), h = mb(696, 708), lh = mb(22, 28), mw = w - 60; panel(x, y, w, h, COLORS.danger, 3, UI_STYLE.panel);
  label(encounter.stage.name + ' ' + (field ? '야전' : encounter.invasion ? '요격' : '공격') + ' · 대응 군단 선택', x + w / 2, y + mb(38, 32), 26, '#ffb06a', 'center', w - 160);
  if (!mobile) label(encounter.invasion ? shut ? '포위당한 도시입니다. 안의 군단만 막을 수 있습니다.' : field ? '들판과 양 끝 도시의 군단이 맞설 수 있습니다.' : '고른 군단은 성에서 막고, 이웃 도시의 나머지 군단은 원군으로 부를 수 있습니다.' : '도착한 군단으로 공격을 시작합니다.', x + w / 2, y + 70, 16, COLORS.silver, 'center');
  label((encounter.invasion ? '침공 ⚔' + info.attackers.reduce((n, f) => n + forcePow(f), 0) + ' · ' : '') + '기동 대응 ⚔' + list.reduce((n, i) => n + corpsPow(roster[i]), 0) + (field ? ' · 수비대 없음' : ' · 도시수비 ⚔' + guardsAt(encounter.stage).reduce((n, f) => n + forcePow(f), 0) + ' · ' + HOME_TEXT), x + w / 2, y + mb(96, 66), 15, COLORS.goldSel, 'center', mw);
  let cy = y + mb(124, 92);
  const block = (title, list, col, maxRows) => {
    if (!list.length) return; label(title, x + 40, cy + 8, 15, col, 'left', mw); cy += lh + 2;
    list.slice(0, maxRows).forEach(f => { label(forceLine(f), x + 56, cy + 8, 14, COLORS.silver, 'left', mw - 16); cy += lh; });
    if (list.length > maxRows) { label('외 ' + (list.length - maxRows) + '개 군단', x + 56, cy + 8, 14, COLORS.silver2); cy += lh; }
    cy += 6;
  };
  block('▼ 공격 세력 (' + [...new Set(info.attackers.map(forceFaction))].join('·') + '군 ' + info.attackers.length + '개 군단 · ⚔' + info.attackers.reduce((n, f) => n + forcePow(f), 0) + ')', info.attackers, '#ff9a7d', mb(4, 1));
  block('▼ 지원 가능한 동맹 군단 (' + [...new Set(info.allies.map(forceFaction))].join('·') + '군 ' + info.allies.length + '개 군단 · ⚔' + info.allies.reduce((n, f) => n + forcePow(f), 0) + ')', info.allies, '#8fd6ff', mb(2, 1));
  if (info.allies.length) { label('※ 대응 군단을 고르면 동맹군과 함께 싸울지 선택합니다.', x + 40, cy + 8, 14, COLORS.goldSel, 'left', mw); cy += mb(26, 30); }
  shown.forEach((index, row) => { const corps = roster[index]; button('campaign:response:' + index, x + 40, cy + row * mb(42, 90), w - 80, tb(36), corpsName(corps) + ' · ' + stageById(corps.at).name + ' · ' + corps.units.filter(Boolean).length + '/' + Sim.ARMY_MAX + '명 · ⚔' + corpsPow(corps) + ' · ' + rationText(corps.units.filter(Boolean).length, ...(encounter.stage.owner === 'player' ? guardsAt(encounter.stage).map(f => f.army.units.length) : [])), false, 16); });
  const fy = y + h - mb(50, TOUCH + 8), bw = mb(90, 150);
  if (pages > 1) button('campaign:response:prev', x + 40, fy, bw, tb(36), '◀', false, 18);
  button('campaign:response:abandon', x + w / 2 - mb(90, 130), fy, mb(180, 260), tb(36), shut ? '포위됨 — 철수 불가' : encounter.invasion ? '기동군 철수' : '공격 포기', false, 16, { off: shut });
  if (pages > 1) { button('campaign:response:next', x + w - 40 - bw, fy, bw, tb(36), '▶', false, 18); label((campaign.responsePage + 1) + '/' + pages, x + w - 40, y + mb(38, 32), 15, COLORS.silver, 'right'); }
}
const dropHint = () => { if (/선택하세요|고르세요|외교 선택|정찰 보고|확인합니다|할 수 없습니다|없습니다./.test(campaign.notice || '')) campaign.notice = ''; };   // 명세 95 F10: 창을 닫은 뒤 그 창의 안내·오류 문구가 남지 않게
let moveFromCity = false;   // 도시 탭으로 바로 연 행동 선택: 뒤로 = 닫기 (목록을 거치지 않았으므로)
let moveStep = null;   // 명세 93·95: 이동 창 단계 — null(1. 군단 목록) | { ci, kind: 'act'(2. 행동 선택) }. 3. 도시 선택은 지도에서(moveMode 'city')
let moveAct = null;   // 'menu'(군사 창) | 'works'(군사 → 방어 시설) | 'sortie'(출정: 군단 목록 → 지도) | null(도시 두 번 탭: 군단 → 행동 선택)
const marchOn = () => moveMode !== 'corps' || moveSelectOpen && moveAct !== 'menu' && moveAct !== 'works';   // 출정 버튼이 켜지는 때
// 명세 119: 이동과 공격은 한 행동 — 고른 곳이 적이면 공격. 포위는 도착한 뒤 고른다 (명세 120)
const armyAct = () => moveAct === 'sortie';
const actWhy = c => !combatReadyCorps(c) ? noLeadText(c) : canMoveOn(c) || attackCands(c).length ? '' : '갈 수 있는 곳 없음';   // '' = 움직일 수 있다
const planText = c => c.target ? `${marching(c) ? '이동 →' : '공격 ⚔'} ${stageById(c.target).name}(${moveTurns(c)}턴)` : siegeInfo(c).slice(3) || '대기';   // 군단의 지금 계획
const cityOwner = s => s.faction === INDEP ? '독립 ' + (INDEP_LORD[s.id] || '') : s.faction + '군';
// Small lacquer plaques use the same palette as the banners on the map.
function commandSeal(cx,cy,type,scale) {
  const ink='#241e23', rim='#a87543', gold='#efcc86', glint='#ffe8ae';
  ctx.save();ctx.translate(Math.round(cx),Math.round(cy));ctx.scale(scale,scale);
  const box=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
  box(-10,-8,20,16,ink);box(-8,-10,16,20,ink);
  box(-9,-8,18,16,rim);box(-8,-9,16,18,rim);
  box(-8,-7,16,14,'#802f27');box(-7,-8,14,16,'#802f27');
  box(-7,-7,14,1,'#ae4d34');box(-7,6,14,1,'#57201d');
  if(type==='roster'){
    for(const i of [-4,0,4]){const y=i?-2:-5;box(i-1,y,3,3,glint);box(i-1,y+4,3,4,gold);}
  }else if(type==='train'){
    for(const d of [-1,1])for(let j=-4;j<=5;j++)box(j*d-1,j,2,2,j<2?glint:rim);
    box(-5,1,3,2,gold);box(3,1,3,2,gold);
  }else if(type==='grow'){
    for(const y of [-5,0])for(let i=-5;i<=5;i++)box(i,y+Math.floor(Math.abs(i)*.8),1,2,i<1?glint:gold);
  }else if(type==='wait'){
    box(-4,-4,3,9,gold);box(1,-4,3,9,gold);
  }else{
    box(-4,-5,1,11,glint);box(-3,-4,8,4,gold);box(2,0,3,2,gold);box(-2,-3,2,2,ink);
  }
  ctx.restore();
}
function menuTrim(x,y,w) {
  ctx.fillStyle='#a8865166';ctx.fillRect(x,y,w,1);
  for(const a of [x,x+w-5]){ctx.fillStyle=COLORS.goldTrim;ctx.fillRect(a,y-2,5,5);}
}
function moveFrame(rows,title,sub) {
  const x=mb(300,100),w=VW-2*x,pitch=mb(46,rows>4?98:112);
  const h=mb(174,208)+rows*pitch,y=Math.floor((VH-h)/2);
  panel(x,y,w,h,COLORS.gold,3,UI_STYLE.panel);
  ctx.fillStyle='#141f20aa';ctx.fillRect(x+12,y+11,w-24,mb(73,79));
  label(title,VW/2,y+mb(34,35),24,COLORS.goldSel,'center');
  label(sub,VW/2,y+mb(65,71),16,COLORS.silver,'center',w-52);
  menuTrim(x+24,y+mb(84,90),w-48);
  return {x,y,w,h,pitch,top:y+mb(105,102),fy:y+h-mb(50,TOUCH+10),bw:mb(100,170)};
}
function commandRow(F,i,id,title,sub,off,key,corps,active=false){
  const x=F.x+mb(40,24),y=F.top+i*F.pitch,w=F.w-mb(80,48),h=F.pitch-mb(8,10),mid=y+h/2;
  const hover=!off&&!mobile&&hoverId===id, press=!off&&pressId===id&&T-pressT<.12;
  const on=active&&!off;
  drawButtonFace(x,y,w,h,on,false,hover,press);
  const side=mb(54,108), tx=x+side, split=tx+mb(124,210);
  const caption=(text,x,y,size,width,color)=>{
    const [str,fs]=mobile?[text,size]:fitText(text,size,width,12);
    label(str,x,y,fs,color,'left',width);
  };
  ctx.fillStyle=on?'#32242188':'#12222388';ctx.fillRect(x+8,y+5,side-16,h-10);
  if(corps?.units[0]) drawUnitIcon(corps.units[0],x+9,y+4,side-18,h-8);
  else commandSeal(x+side/2,mid,id.split(':').pop(),mb(1.5,3));
  ctx.fillStyle='#c7ad744f';ctx.fillRect(split, y+10,1,h-20);
  const col=off?COLORS.dim:on?COLORS.goldSel:COLORS.gold;
  caption(title,tx+6,mid,mb(17,21),split-tx-12,col);
  const sx=split+mb(18,26),right=x+w-mb(38,54);
  const info=off?COLORS.dim:COLORS.silver;
  if(corps){
    caption(sub,sx,mid,mb(15,18),right-sx-mb(172,252),info);
    label(`${corps.units.filter(Boolean).length}/${Sim.ARMY_MAX}명`,right-mb(101,153),mid,15,info,'right');
    label(`전투력 ${corpsPow(corps)}`,right,mid,15,col,'right');
  }else caption(sub,sx,mid,mb(15,18),right-sx,info);
  if(key&&!mobile)label(String(key),x+w-16,mid,14,COLORS.silver2,'center');
  else if(!off)for(let j=-3;j<=3;j++){ctx.fillStyle=col;ctx.fillRect(x+w-mb(18,25)-Math.abs(j)*2,mid+j*3,3,3);}
  if(off)dimOver({x,y,w,h});
  btns.push({id,x,y,w,h,on,primary:false,off:!!off,hover,press});
}
function drawMoveSelect() {
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH);
  const pick = moveStep && roster[moveStep.ci]; if (pick) return drawMoveActs(pick);
  if (moveAct === 'menu') return drawArmyMenu(); if (moveAct === 'works') return drawWorks();
  const k = armyAct(), N = listN(), pages = Math.max(1, Math.ceil(roster.length / N)); movePage = Math.max(0, Math.min(movePage, pages - 1));
  const page = roster.slice(movePage * N, movePage * N + N), F = k ? moveFrame(Math.min(N, roster.length), '출정 · 군단 선택', '군단을 고르면 지도에서 갈 곳이나 칠 적을 고릅니다.') : moveFrame(Math.min(N, roster.length), '1. 군단 선택', '군단을 고르면 출정이나 대기를 정합니다.');
  page.forEach((corps,row)=>{
    const i=movePage*N+row,why=k?actWhy(corps):'';
    commandRow(F,row,'campaign:move:'+i,corpsName(corps),stageById(corps.at).name+' · '+(why||planText(corps)),why,0,corps,campaign.corps===i);
  });
  button('campaign:move:close', F.x + F.w - 40 - F.bw, F.fy, F.bw, tb(36), '닫기', false, 16); if (pages > 1) { button('campaign:move:prev', F.x + 40, F.fy, F.bw, tb(36), '◀', false, 18); button('campaign:move:next', F.x + F.w - 50 - F.bw * 2, F.fy, F.bw, tb(36), '▶', false, 18); label(`${movePage + 1}/${pages}`, F.x + F.w / 2 - 40, F.fy + mb(18, TOUCH / 2), 14, COLORS.silver2, 'center'); }
}
const workCities = () => STAGES.filter(s => stageFaction(s) === playerFaction()).sort((a, b) => (s => s(b) - s(a))(s => s.links.some(id => stageFaction(stageById(id)) !== playerFaction())));   // 적과 닿은 도시가 앞
function drawWorks() {   // 군사 → 방어 시설 (명세 143): 도시마다 성문·성벽 단계
  const P = playerFaction(), list = workCities(), N = listN(), pages = Math.max(1, Math.ceil(list.length / N)), W = Sim.FORT.works; movePage = Math.min(movePage, pages - 1);
  const page = list.slice(movePage * N, movePage * N + N), F = moveFrame(page.length, `방어 시설 · 군량 ${grainOf(P)}`, `한 단계마다 성문 내구 +${W.gate * 100}%, 성벽 너머로 맞는 피해 -${W.wall * 200}% · 한 도시는 한 턴에 한 단계`);
  page.forEach((s, i) => {
    const y = F.top + i * F.pitch, h = F.pitch - mb(8, 10), bw = mb(190, 300), x1 = F.x + F.w - mb(40, 24) - bw * 2 - 10, front = s.links.some(id => stageFaction(stageById(id)) !== P);
    label(s.name, F.x + mb(44, 30), y + h / 2, 18, front ? COLORS.goldSel : COLORS.silver); label(front ? '적과 닿음' : '후방', F.x + mb(150, 200), y + h / 2, 14, COLORS.silver2);
    Object.entries(WORK.name).forEach(([k, n], j) => { const lv = worksOf(s)[k] || 0, why = workWhy(P, s, k); button(`campaign:army:work:${k}:${s.id}`, x1 + j * (bw + 10), y, bw, h, `${n} ${lv}/${W.max} · ${why || '군량 ' + WORK.cost[lv]}`, false, 15, { off: !!why }); });
  });
  if (!page.length) label('내 도시가 없습니다.', VW / 2, F.top + 10, 16, COLORS.silver2, 'center');
  button('campaign:army:menu', F.x + F.w - 40 - F.bw, F.fy, F.bw, tb(36), '뒤로', false, 16); if (pages > 1) { button('campaign:army:page:' + (movePage + pages - 1) % pages, F.x + 40, F.fy, F.bw, tb(36), '◀', false, 18); button('campaign:army:page:' + (movePage + 1) % pages, F.x + F.w - 50 - F.bw * 2, F.fy, F.bw, tb(36), '▶', false, 18); label(`${movePage + 1}/${pages}`, F.x + F.w / 2 - 40, F.fy + mb(18, TOUCH / 2), 14, COLORS.silver2, 'center'); }
}
function drawArmyMenu() {   // 군사 창: 군단 편성, 훈련, 성장, 방어 시설 (명세 119·129·143)
  const F = moveFrame(4, '군사', '군단과 장수를 갖춥니다. 이동과 공격은 출정 버튼입니다.');
  [['roster','군단 편성',`장수와 병사를 배치하고 군단끼리 교환합니다 (보유 ${roster.length}군단)`,4],
   ['train',trainLabel(),`군량을 들여 장수의 경험치를 올립니다 (한 턴 최대 ${TRAIN.max}명)`,5],
   ['grow','성장','병종 성장과 능력치를 확인하고 장비를 바꿉니다',0],
   ['works','방어 시설','군량을 들여 도시의 성문과 성벽을 강화합니다',0]].forEach(([k,title,sub,key],i)=>{
    const id='campaign:army:'+k;
    commandRow(F,i,id,title,sub,sprOff(id),key);
  });
  button('campaign:move:close', F.x + F.w - 40 - F.bw, F.fy, F.bw, tb(36), '닫기', false, 16);
}
function drawMoveActs(corps) {   // 명세 93·119·120: 2. 행동 선택 — 출정 (지도에서 고른다) · 대기
  const F = moveFrame(2, '2. 행동 선택', `${corpsName(corps)} · ${stageById(corps.at).name} · 지금: ${planText(corps)}`), na = attackCands(corps).length, why = actWhy(corps);
  commandRow(F,0,'campaign:move:act:go','출정',why || (shutIn(corps) ? `포위당함 · 포위군 ${na}곳 중 골라 출격` : `지도에서 어디든 갈 곳이나 칠 적 선택 (맞닿은 적 ${na}곳)`),!!why);
  commandRow(F,1,'campaign:move:act:wait','대기','이동·공격·포위 계획 취소',false);
  button('campaign:move:back', F.x + F.w - 40 - F.bw, F.fy, F.bw, tb(36), moveFromCity ? '닫기' : '뒤로', false, 16);
}
const econNow = f => { const C = courtOf(f), income = Math.round(factionIncome(f, C).total), upkeep = upkeepOf(f, C), decay = Math.max(0, grainOf(f) + income - upkeep - storeCap(f)); return { income, upkeep, decay, net: income - upkeep - decay }; };   // decay: 창고가 차서 버려질 군량, net 은 그것을 뺀 값
function drawGrainChip(x, y, w, h) {   // 군량 칩: 순수입 음수면 주황, 기근이면 적색. 누르면 상세 창
  const f = playerFaction(), e = econNow(f), bal = e.income - e.upkeep, famine = campaign.famine[f] || 0, col = famine ? COLORS.danger : bal < 0 ? '#ffb06a' : COLORS.gold;
  const hover = !mobile && hoverId === 'campaign:econ', press = pressId === 'campaign:econ' && T - pressT < 0.12, off = sprOff('campaign:econ');   // 명세 80: 호버·눌림·실습 비활성 (켜짐 상태는 없다)
  panel(x, y, w, h, col, 2, UI_STYLE.glass); if (press || hover) { ctx.fillStyle = press ? 'rgba(223,190,128,.28)' : 'rgba(255,255,255,.10)'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2); }
  const text = `군량 ${grainOf(f)}/${storeCap(f)} (${bal >= 0 ? '+' : '−'}${Math.abs(bal)}/턴${e.decay ? ` · 넘침 −${e.decay}` : ''})${famine ? ' 기근' : ''}`, [t, size] = mobile ? [text, 18] : fitText(text, 15, w - 12);
  label(t, x + w / 2, y + h / 2, size, col, 'center', w - 12); if (off) dimOver({ x, y, w, h }); btns.push({ id: 'campaign:econ', x, y, w, h, on: false, primary: false, off, hover, press });
}
const TRAIN_PER = 10;
const trainShort = why => /최대 레벨/.test(why) ? '최대 레벨' : /기근/.test(why) ? '기근 중' : /최대 \d+명/.test(why) ? `인원 한도 ${TRAIN.max}명` : /군량 부족/.test(why) ? '군량 부족' : why;
function trainClick(a) {   // 훈련 팝업 입력 (a = 'campaign:train:' 뒤)
  const V = trainView, rows = trainRows(), pages = Math.max(1, Math.ceil(rows.length / TRAIN_PER)), held = new Set((campaign.training || []).map(t => t.k));
  if (a === 'close') { trainView = null; return; }   // 확정하지 않은 선택은 버린다 (군량은 확정 전에는 빠지지 않았다)
  V.msg = '';
  if (a === 'prev' || a === 'next') { V.page = (V.page + (a === 'next' ? 1 : -1) + pages) % pages; return; }
  if (a === 'none') { V.sel = new Set(); return; }
  if (a === 'all') {   // 목록 순서대로 군량·인원 한도까지 채운다 (이미 고른 것은 유지)
    let added = 0, stop = '';
    for (const r of rows) { if (V.sel.has(r.key) || r.locked) continue; const next = new Set(V.sel).add(r.key), why = trainCheck(next, rows).why; if (why) { stop = why; break; } V.sel = next; added++; }
    V.msg = added ? `한도까지 ${added}명 선택` : stop || '선택할 수 있는 장수가 없습니다'; return;
  }
  if (a === 'start') {
    const same = V.sel.size === held.size && [...V.sel].every(k => held.has(k));
    if (!V.sel.size && !held.size) { V.msg = '선택한 장수가 없습니다'; return; }
    if (same) { V.msg = '변경 사항이 없습니다'; return; }
    const why = trainConfirm(V.sel); if (why) V.msg = why; else trainView = null; return;
  }
  if (a.startsWith('pick:')) {
    const k = a.slice(5), r = rows.find(x => x.key === k); if (!r) return;
    if (V.sel.has(k)) { V.sel = new Set([...V.sel].filter(x => x !== k)); return; }
    const next = new Set(V.sel).add(k), why = trainCheck(next, rows).why; if (why) V.msg = why; else V.sel = next;
  }
}
const RECRUIT_PER = () => mobile ? 6 : 10;
const recruitRows = () => { const P = playerFaction(); return roninList().sort((a, b) => (stageFaction(b.stage) === P) - (stageFaction(a.stage) === P) || Sim.GRADE_MUL[Sim.GRADE[b.key]] - Sim.GRADE_MUL[Sim.GRADE[a.key]] || a.key.localeCompare(b.key)); };
const captives = () => (campaign.prisoners || []).filter(p => p.owner === playerFaction() && p.status !== 'pending');
const HR_TABS = [['office', '관직'], ['hire', '등용'], ['exile', '추방']], PLOT_TABS = Object.entries(PLOTS).map(([k, p]) => [k, p.name]), tabsOf = V => PLOTS[V.tab] ? PLOT_TABS : V.tab === 'grow' ? [] : HR_TABS;   // 창 안의 탭 (명세 124·129). 성장은 군사 창에서 여는 한 화면
const HR_COLS = { hire: [['장수', 270, 190], ['있는 곳', 470, 180], ['원래 소속', 660, 120], ['성공', 790, 50]], grow: [['장수', 270, 190], ['군단', 470, 150], ['레벨', 630, 120], ['장비', 760, 100]], exile: [['장수', 270, 190], ['군단', 470, 150], ['레벨', 630, 120], ['장비', 760, 100]], plot: [['대상', 270, 190], ['소속', 470, 180], ['상태', 660, 120], ['성공', 790, 50]], office: [['관직', 210, 150], ['장수', 370, 170], ['효과', 550, 230], ['녹봉', 790, 60]], hero: [['장수', 270, 200], ['계열', 480, 60], ['효과', 550, 230], ['녹봉', 790, 60]], city: [['도시', 270, 190], ['특성', 470, 420]] };
// 창의 줄: { icon, cells: 칸 글자(HR_COLS 순서), title·sub: 모바일 두 줄, why: 못 하는 이유, acts: [[버튼 id, 글자, 강조]] }
function hrRows(V) {
  const P = playerFaction(), who = key => `${Sim.U[key].name} / ${Sim.GRADE[key] || '-'}급`;
  if (PLOTS[V.tab]) { const why = plotBlock(V.tab); return plotTargets(V.tab).map(x => { const pct = Math.round(plotChance(V.tab, x) * 100) + '%'; return { icon: x.icon, cells: [x.name, x.side, x.state, pct], title: x.name, sub: `${x.side} · ${x.state} · 성공 ${pct}`, why, acts: why ? [] : [['plot:' + x.t, `실행 −${PLOTS[V.tab].cost}`, true]] }; }); }
  if (V.tab === 'grow' || V.tab === 'exile') return rosterHeroes().map(h => ({ ...h, g: roster[h.ci].growth[h.slot] || {} })).map(h => {
    const name = `${who(h.key)} · ${catName(h.key)}`, at = `${h.ci + 1}군단 · ${stageById(roster[h.ci].at).name}`, lv = `Lv${h.g.lv || 1}`, item = Sim.ITEMS[h.g.item]?.name || '장비 없음';
    return { icon: h.key, cells: [name, at, lv, item], title: name, sub: `${at} · ${lv} · ${item}`, ...(V.tab === 'exile' ? { why: exileCheck(h.key), acts: exileCheck(h.key) ? [] : [['exile:' + h.key, V.kill === h.key ? '추방 확정' : '추방', false]] } : { why: '', acts: [['detail:' + h.key, '장수 상세', false]] }) };
  });
  if (V.tab === 'hire') return captives().map(p => {
    const pct = Math.round(recruitmentChance(p) * 100) + '%', name = `${who(p.key)} · ${catName(p.key)}`, held = `포로 ${campaign.turn - p.turn}턴째 · Lv${p.growth.lv}`, tried = p.lastAttempt === campaign.turn;
    return { icon: p.key, cells: [name, held, p.origin + '군', pct], title: name, sub: `${held} · ${p.origin}군 · 투항 ${pct}`, why: tried ? '이번 턴 거절' : '', acts: [['kill:' + p.key, V.kill === p.key ? '처형 확정' : '처형', false], ...(tried ? [] : [['yield:' + p.key, '투항 권유', true]])] };
  }).concat(recruitRows().map(r => {
    const own = stageFaction(r.stage), where = `재야 · ${r.stage.name} · ${own === INDEP ? '독립' : own === P ? '아군' : own + '군'}`, hist = roninFaction(r.key) + '군', pct = Math.round(recruitChance(r.key, P) * 100) + '%', why = recruitCheck(r.key, P), name = `${who(r.key)} · ${catName(r.key)}`;
    return { icon: r.key, cells: [name, where, hist, pct], title: name, sub: `${where} · ${hist} 계열 · 성공 ${pct}`, why, acts: why ? [] : [['try:' + r.key, `등용 −${RECRUIT.cost}`, true]] };
  }));
  const book = officeBook(), rank = rankOf(P), need = n => `'${RANKS[n - 1][0]}'(도시 ${RANKS[n - 1][1]}곳)부터`;
  if (V.pick?.gov) return STAGES.filter(s => s.owner === 'player' && !book.gov[s.id]).sort((a, b) => cityYield(b) - cityYield(a)).map(s => ({ cells: [s.name, kindLine(s)], title: s.name, sub: kindLine(s), why: '', acts: [['city:' + s.id, '선택', true]] }));
  if (V.pick) {
    const o = COURT.find(o => o.id === V.pick.post), val = k => o ? officeFit(k, o.civil) : officeP(k);
    return book.free.sort((a, b) => val(b) - val(a) || officePay(a) - officePay(b)).map(k => { const eff = o ? o.text(val(k)) + (isCivil(k) === o.civil ? '' : ' (계열 안 맞음)') : govText(k), pay = `−${o ? officePay(k) : GOV_PAY}`, kind = isCivil(k) ? '문관' : '무관'; return { icon: k, cells: [who(k), kind, eff, pay], title: `${who(k)} · ${kind}`, sub: `${eff} · 녹봉 ${pay}`, why: '', acts: [['hero:' + k, '임명', true]] }; });
  }
  const seat = (name, e, eff, pay, put, fire) => { const wait = e && e.t >= campaign.turn ? ' (다음 턴부터)' : ''; return { cells: [name, e ? who(e.k) : '빈자리', eff + wait, e ? '−' + pay : ''], title: `${name} · ${e ? who(e.k) : '빈자리'}`, sub: eff + wait + (e ? ` · 녹봉 −${pay}` : ''), why: '', acts: [...(e ? [[fire, '해임', false]] : []), [put, e ? '교체' : '임명', !e]] }; };
  return [...COURT.map(o => { const e = book.post[o.id], name = `${o.name} (${o.civil ? '문' : '무'})`; return o.rank > rank ? { cells: [name, '', o.text(1).replace(/ [+−].*/, ''), ''], title: name, sub: o.text(1).replace(/ [+−].*/, ''), why: need(o.rank), acts: [], locked: true } : seat(name, e, e ? o.text(officeFit(e.k, o.civil)) : o.text(1).replace(/ [+−].*/, ''), e && officePay(e.k), 'post:' + o.id, 'fire:post:' + o.id); }),
    ...Object.entries(book.gov).map(([id, e]) => seat(`${stageById(id).name} 태수`, e, govText(e.k), GOV_PAY, 'city:' + id, 'fire:gov:' + id)),
    ...Array.from({ length: rank - Object.keys(book.gov).length }, () => seat('태수', null, '도시 하나의 산출 또는 수비', 0, 'gov', ''))];
}
const hrPages = V => Math.max(1, Math.ceil(hrRows(V).length / RECRUIT_PER()));
const openGrow = () => { if (mapFree()) recruitView = { tab: 'grow', page: 0, msg: '' }; };   // 군사 → 성장
function recruitClick(a) {   // 임면·성장·계략 창 입력 (a = 'campaign:recruit:' 뒤)
  const V = recruitView, [act, x, y] = a.split(':'), say = (msg, ok = true) => { V.msg = msg; V.ok = ok; }, kill = V.kill; V.kill = null;
  if (act === 'close') { recruitView = null; return; }
  if (act === 'detail') {   // 고른 장수를 바로 연다
    const h = rosterHeroes().find(h => h.key === x); recruitView = null; uiClickCore('campaign:roster'); uiClickCore('roster:detail');
    if (h) { rosterSource = h.ci; rosterDetailSlot = h.slot; } return;
  }
  if (act === 'plot') { const r = runPlot(V.tab, x); say(r.msg, r.ok); if (state !== 'map') recruitView = null; return; }
  if (act === 'prev' || act === 'next') { const n = hrPages(V); V.page = (V.page + (act === 'next' ? 1 : -1) + n) % n; V.msg = ''; return; }
  if (act === 'tab') { if (tabsOf(V).some(([t]) => t === x)) recruitView = { tab: x, page: 0, msg: '' }; return; }
  if (act === 'back') { V.pick = null; V.page = 0; V.msg = ''; return; }
  if (act === 'try') { const can = !recruitCheck(x), r = recruitRonin(x); if (can) speak(x, r.ok ? 'join' : 'no'); say(r.msg, r.ok); return; }
  if (act === 'exile') { if (kill !== x && !exileCheck(x)) { V.kill = x; say(`${Sim.U[x].name}을(를) 추방하려면 한 번 더 누르세요 — 재야가 되고 ${RECRUIT.cool}턴 동안 등용할 수 없습니다`, false); } else { const r = exileHero(x); if (r.ok) speak(x, 'out'); say(r.msg, r.ok); } return; }
  const p = captives().find(p => p.key === x);
  if (act === 'yield' && p) { const ok = custodyAction(x, 'recruit'); speak(x, ok ? 'join' : 'no'); say(ok ? `${Sim.U[x].name}이(가) 투항했습니다` : `${Sim.U[x].name}이(가) 거절했습니다 — 다음 턴에 다시`, ok); return; }
  if (act === 'kill' && p) { if (kill !== x) { V.kill = x; say(`${Sim.U[x].name}을(를) 처형하려면 한 번 더 누르세요 (되돌릴 수 없음)`, false); } else { custodyAction(x, 'execute'); speak(x, 'die'); say(`${Sim.U[x].name}을(를) 처형했습니다`); } return; }
  if (V.tab !== 'office') return;
  if (act === 'auto') { const book = officeBook(), n0 = Object.keys({ ...book.post, ...book.gov }).length; fillCourt(playerFaction(), book); campaign.office = { post: book.post, gov: book.gov }; saveCampaign(); const n = Object.keys({ ...book.post, ...book.gov }).length - n0; say(n ? `빈자리 ${n}곳에 임명했습니다 — 다음 턴부터 효과` : '맡길 장수나 빈자리가 없습니다', !!n); return; }
  if (act === 'fire') { setOffice(x, y, null); say('해임했습니다'); return; }
  if (act === 'post' || act === 'gov' || act === 'city') { V.pick = act === 'post' ? { post: x } : act === 'gov' ? { gov: true } : { city: x }; V.page = 0; V.msg = ''; if (!V.pick.gov && !officeBook().free.length) { V.pick = null; say('맡길 장수가 없습니다', false); } return; }
  if (act === 'hero' && V.pick && !V.pick.gov) { const ok = setOffice(V.pick.post ? 'post' : 'gov', V.pick.post || V.pick.city, x); V.pick = null; V.page = 0; say(ok ? `${Sim.U[x].name} 임명 — 다음 턴부터 효과` : '임명할 수 없습니다', ok); }
}
function drawRecruitView() {
  const V = recruitView, rows = hrRows(V), per = RECRUIT_PER(), pages = Math.max(1, Math.ceil(rows.length / per)), P = playerFaction(), rank = rankOf(P), n = hrCount(), plot = PLOTS[V.tab], man = plot && plotter(P);
  V.page = Math.max(0, Math.min(V.page, pages - 1));
  const { x, y, w, h } = trainRect(), pick = V.pick, cols = HR_COLS[pick ? pick.gov ? 'city' : 'hero' : plot ? 'plot' : V.tab];
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  const head = pick ? (pick.gov ? '태수를 보낼 도시' : pick.city ? `${stageById(pick.city).name} 태수 임명` : `${COURT.find(o => o.id === pick.post).name} 임명`) : V.tab === 'office' && rank ? `관직 · 작위 '${RANKS[rank - 1][0]}'` : plot ? '계략' : V.tab === 'grow' ? '성장' : '임면';
  ctx.fillStyle='#121e1e99';
  ctx.fillRect(x+10,y+7,w-20,mb(49,36));
  menuTrim(x+22,mb(132,48),w-44);
  menuTrim(x+22,mb(548,522),w-44);
  if(!mobile){ctx.fillStyle='#7d674c55';ctx.fillRect(194,135,892,20);}
  label(head, plot && !mobile ? 960 : mb(760, 640), mobile ? 28 : 81, mb(24, 26), COLORS.gold, 'center', mb(280, 900)); label(`${V.page + 1}/${pages}`, mobile ? 1236 : 1086, mobile ? 28 : 81, 15, COLORS.silver2, 'right');
  const note = plot ? `${plot.note} · 군량 −${plot.cost} · 들키면 호감도 −${PLOT.caught}` : { hire: `재야: 머무는 도시를 차지하면 등용 (군량 −${RECRUIT.cost}, 실패 시 ${RECRUIT.cool}턴 대기, 같은 세력 출신 +${Math.round(RECRUIT.kin * 100)}%) · 포로: 턴마다 한 번 투항 권유 (탈출 5%)`, grow: '장수를 골라 병종 성장·능력치를 보고, 그 안에서 장비를 바꿉니다', exile: '내보낸 장수는 그 도시의 재야가 됩니다 · 레벨은 남고 장비는 돌려받습니다 · 군주와 군단의 마지막 장수는 내보낼 수 없습니다', office: `도시 ${cityCount(P)}곳${RANKS[rank] ? ` · ${RANKS[rank][1]}곳이면 '${RANKS[rank][0]}'이(가) 되어 자리가 늘어납니다` : ''} · 문관은 (문), 무관은 (무) 자리에서 온전한 효과를 냅니다` }[V.tab];
  if (!mobile) { label(note, 640, 113, 15, COLORS.silver2, 'center', 900); cols.forEach(([t, tx]) => label(t, tx, 145, 13, COLORS.silver2, 'left')); }
  if (!rows.length) label(V.tab === 'hire' ? '재야 장수도 포로도 없습니다' : plot ? '지금 쓸 수 있는 대상이 없습니다' : '고를 수 있는 대상이 없습니다', 640, 330, 20, COLORS.silver2, 'center');
  rows.slice(V.page * per, V.page * per + per).forEach((r, i) => {
    const rx = mobile ? [34, 646][i % 2] : 194, ry = mobile ? 52 + 150 * Math.floor(i / 2) : 173 + 38 * i - 17, rw = mobile ? 600 : 892, rh = mobile ? 140 : 34, cy = ry + rh / 2;
    const strip=r.locked?UI_STYLE.border:V.tab==='exile'?'#bc6250':plot?'#82b9a9':COLORS.goldTrim;
    ctx.fillStyle = r.locked?'#182422':mobile || i%2===0?'#2b3e39':'#253630';
    ctx.fillRect(rx,ry,rw,rh);ctx.fillStyle=strip;ctx.fillRect(rx,ry,mb(3,5),rh);
    ctx.fillStyle=UI_STYLE.bevelDark;ctx.fillRect(rx,ry+rh-2,rw,2);
    const bw = mobile ? 180 : r.acts.length > 1 ? 104 : 150, gap = mb(6, 10), bh = mobile ? TOUCH : 28, by = mobile ? ry + rh - bh - 10 : cy - 14, bx = k => rx + rw - mb(6, 12) - bw - (r.acts.length - 1 - k) * (bw + gap), left = bx(0) - rx;
    if (mobile) {
      const portrait=r.icon&&r.acts.length<2, inset=portrait&&r.acts.length?104:16;
      const rightPad=portrait&&!r.acts.length?104:14;
      if(portrait){
        const px=r.acts.length?rx+12:rx+rw-94;
        ctx.fillStyle='#172b29';ctx.fillRect(px,ry+9,82,122);
        drawUnitIcon(r.icon,px+2,ry+14,78,110);
      }
      label(r.title,rx+inset,ry+23,20,r.locked?COLORS.dim:COLORS.goldSel,'left',rw-inset-rightPad);
      const avail=(r.acts.length?left-12:rw-rightPad)-inset;
      if(r.acts.length)wrapPx(r.sub,avail,18).slice(0,3).forEach((t,k)=>label(t.replace(/^· | ·$/g,''),rx+inset,ry+57+k*29,18,COLORS.silver,'left',avail));
      else label(r.sub,rx+inset,ry+55,18,COLORS.silver,'left',avail);
      if (r.why && !r.acts.length) label(r.why,rx+inset,ry+108,18,r.locked?COLORS.silver2:COLORS.danger,'left',avail);
    } else {
      if(r.icon)drawUnitIcon(r.icon,218,cy-16,40,32,'player');
      r.cells.forEach((t, k) => label(t, cols[k][1], cy, k ? 14 : 15, r.locked ? COLORS.dim : k ? COLORS.silver : COLORS.goldSel, 'left', cols[k][2]));
      if (r.why && !r.acts.length) label(r.why, 850, cy, 13, r.locked ? COLORS.silver2 : COLORS.danger, 'left', 226);
    }
    r.acts.forEach(([id, t, primary], k) => button('campaign:recruit:' + id, bx(k), by, bw, bh, t, false, mobile ? 18 : 15, { primary }));
  });
  const G = grainOf(P), e = econNow(P);
  label(V.tab === 'office' ? `군량 ${G} · 수지 ${signed(e.income - e.upkeep)}/턴 · 녹봉 합계 ${courtOf(P).pay}` : plot ? `군량 ${G} · 유지비 ${e.upkeep} · 담당 ${man ? `${Sim.U[man].name} (지모 ${wit(man)})` : '없음'} · 이번 턴 ${campaign.plot === campaign.turn ? '사용함' : '1회 가능'}` : `군량 ${G} · 유지비 ${e.upkeep} · 경고선 ${ECON.warn}`, 640, mobile ? 560 : 577, mobile ? 20 : 14, COLORS.silver2, 'center', 1180);
  if (mobile && plot && !V.msg) label(note, 640, 590, 20, COLORS.silver, 'center', 1180);   // PC 는 제목 아래에 나온다
  if (V.msg) label(V.msg, 640, mobile ? 590 : 599, mobile ? 22 : 15, V.ok ? COLORS.gold : COLORS.danger, 'center', 1180);
  const by = 620, bh = mobile ? TOUCH : 36, B = mobile ? { prev: [34, 90], next: [132, 90], auto: [946, 146], close: [1100, 136] } : { prev: [194, 80], next: [282, 80], auto: [560, 160], close: [996, 90] };
  button('campaign:recruit:prev', B.prev[0], by, B.prev[1], bh, '◀', false, 18); button('campaign:recruit:next', B.next[0], by, B.next[1], bh, '▶', false, 18);
  if (pick) button('campaign:recruit:back', B.auto[0], by, B.auto[1], bh, '뒤로', false, 16); else if (V.tab === 'office') button('campaign:recruit:auto', B.auto[0], by, B.auto[1], bh, '자동 임명', false, 16);
  const tabs = tabsOf(V), tw = plot ? mb(126, 164) : mb(126, 200), mark = { hire: n.talent + n.captive ? ` (${n.talent + n.captive})` : '' };
  tabs.forEach(([t, name], i) => button('campaign:recruit:tab:' + t, mb(194, 230) + i * (tw + 8), mb(62, by), tw, tb(34), name + (mark[t] || ''), V.tab === t, mb(15, 18)));
  button('campaign:recruit:close', B.close[0], by, B.close[1], bh, '닫기', true, 16);
}
const trainRect = () => ({ x: mb(170, 20), y: mb(45, 6), w: mb(940, 1240), h: mb(630, 708) });
function drawTrainView() {
  const V = trainView, rows = trainRows(), pages = Math.max(1, Math.ceil(rows.length / TRAIN_PER)), P = playerFaction(), held = new Map((campaign.training || []).map(t => [t.k, t.p]));
  V.page = Math.max(0, Math.min(V.page, pages - 1));
  const { x, y, w, h } = trainRect(), cur = trainCheck(V.sel, rows), grain = grainOf(P), up = campaign.econLog[P]?.upkeep || 0, avail = grain - up - ECON.warn;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  label('훈련', 640, mobile ? 28 : 81, 26, COLORS.gold, 'center'); label(`${V.page + 1}/${pages}`, mobile ? 1236 : 1086, mobile ? 28 : 81, 15, COLORS.silver2, 'right');
  if (!mobile) {
    label(`장수를 눌러 고른 뒤 [훈련 시작] — 진행하기를 누르면 경험치를 얻습니다 (한 턴 최대 ${TRAIN.max}명)`, 640, 113, 15, COLORS.silver2, 'center', 900);
    [['장수', 270, 'left'], ['군단', 450, 'left'], ['레벨', 612, 'left'], ['경험치', 672, 'left'], ['이번 훈련', 866, 'left'], ['군량', 1074, 'right']].forEach(([t, tx, al]) => label(t, tx, 145, 13, COLORS.silver2, al));
  }
  rows.slice(V.page * TRAIN_PER, V.page * TRAIN_PER + TRAIN_PER).forEach((r, i) => {
    const sel = V.sel.has(r.key), why = sel ? '' : trainCheck(new Set(V.sel).add(r.key), rows).why, lock = !!why, u = Sim.U[r.key], g = roster[r.ci].growth[r.slot], hold = held.has(r.key);
    const pv = Sim.trainGain(r.key, { ...(g || Sim.levelStats(r.key, 'player', 1)), xp: r.xp, lv: r.lv }, r.gain), up2 = pv.to > pv.from, city = stageById(roster[r.ci].at).name;   // 미리 계산은 복사본으로 (저장값을 바꾸지 않는다)
    const rx = mobile ? [34, 646][i % 2] : 194, ry = mobile ? 52 + 94 * Math.floor(i / 2) : 173 + 38 * i - 17, rw = mobile ? 600 : 892, rh = mobile ? 86 : 34, cy = ry + rh / 2;
    if (mobile || i % 2 === 0) { ctx.fillStyle = mobile ? UI_STYLE.row : UI_STYLE.row; ctx.fillRect(rx, ry, rw, rh); }
    if (sel) { ctx.fillStyle = 'rgba(223,190,128,.18)'; ctx.fillRect(rx, ry, rw, rh); }
    if (!mobile && mouse.in && mouse.x >= rx && mouse.x < rx + rw && mouse.y >= ry && mouse.y < ry + rh) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(rx, ry, rw, rh); }
    ctx.strokeStyle = sel ? COLORS.gold : 'rgba(255,255,255,.18)'; ctx.lineWidth = sel ? mb(2, 3) : 1; ctx.strokeRect(rx, ry, rw, rh);
    const bs = mobile ? 36 : 18, bx = rx + (mobile ? 12 : 10), by0 = mobile ? ry + 25 : cy - 9;   // 체크 상자 (✔ 는 글리프 대신 선 두 개)
    ctx.strokeStyle = sel ? COLORS.gold : COLORS.silver2; ctx.lineWidth = 2; ctx.strokeRect(bx, by0, bs, bs);
    if (sel) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = mobile ? 5 : 3; ctx.beginPath(); ctx.moveTo(bx + bs * 0.2, by0 + bs * 0.55); ctx.lineTo(bx + bs * 0.42, by0 + bs * 0.78); ctx.lineTo(bx + bs * 0.82, by0 + bs * 0.24); ctx.stroke(); }
    const nameCol = sel ? COLORS.goldSel : COLORS.silver, tag = hold ? ' 예약' : '';
    if (mobile) {
      label(`${u.name} ${Sim.GRADE[r.key] || '-'}급 · ${r.ci + 1}군단${tag}`, rx + 60, ry + 27, 22, hold ? COLORS.goldSel : nameCol, 'left', rw - 72);
      if (lock) label(trainShort(why), rx + 60, ry + 60, 22, COLORS.danger, 'left', rw - 72);
      else { label(`Lv${r.lv} ${r.xp}/${r.need} · +${r.gain}경험${up2 ? ' ▲Lv' + pv.to : ''}`, rx + 60, ry + 60, 22, up2 ? COLORS.gold : COLORS.silver2, 'left', 400); label(`−${r.cost}`, rx + 586, ry + 60, 22, sel ? COLORS.goldSel : COLORS.silver, 'right', 100); }
    } else {
      drawUnitIcon(r.key, 234, cy - 14, 26, 28, 'player');
      label(`${u.name} / ${Sim.GRADE[r.key] || '-'}급${tag}`, 270, cy, 15, hold ? COLORS.goldSel : nameCol, 'left', 170);
      label(`${r.ci + 1}군단 · ${city}`, 450, cy, 14, COLORS.silver, 'left', 150);
      label(`Lv${r.lv}`, 612, cy, 14, nameCol, 'left', 56);
      bar(672, cy - 4, 96, 8, r.xp / r.need, '#7cc4ff'); label(`${r.xp}/${r.need}`, 776, cy, 13, COLORS.silver2, 'left', 80);
      if (lock) label(trainShort(why), 866, cy, 13, COLORS.danger, 'left', 210);
      else { label(`+${r.gain} 경험${up2 ? ' ▲Lv' + pv.to : ''}`, 866, cy, 13, up2 ? COLORS.gold : COLORS.silver, 'left', 110); label(`군량 −${r.cost}`, 1074, cy, 14, sel ? COLORS.goldSel : COLORS.silver, 'right', 110); }
    }
    if (lock) dimOver({ x: rx, y: ry, w: rw, h: rh });
    btns.push({ id: 'campaign:train:pick:' + r.key, x: rx, y: ry, w: rw, h: rh, on: sel, off: lock });
  });
  const ay = mobile ? [534, 560, 586] : [552, 577, 599], same = V.sel.size === held.size && [...V.sel].every(k => held.has(k));
  label(`선택 ${cur.n}명 · 군량 −${cur.total} ${same && cur.n ? '(예약 포함, 이미 지불)' : `(보유 ${grain} → ${grain - cur.net})`}`, 640, ay[0], mobile ? 22 : 18, COLORS.goldSel, 'center', 1180);
  label(`가용 ${avail} = 보유 ${grain} − 유지비 ${up} − 경고선 ${ECON.warn}`, 640, ay[1], mobile ? 22 : 14, avail < 0 ? COLORS.danger : COLORS.silver2, 'center', 1180);
  if (V.msg) label(V.msg, 640, ay[2], mobile ? 22 : 14, /^한도까지/.test(V.msg) ? COLORS.gold : COLORS.danger, 'center', 1180);
  const by = 620, bh = mobile ? TOUCH : 36, B = mobile ? { prev: [34, 100], next: [142, 100], all: [258, 150], none: [416, 150], start: [604, 400], close: [1020, 216] } : { prev: [194, 80], next: [282, 80], all: [380, 120], none: [508, 120], start: [760, 220], close: [996, 90] };
  const canStart = !same, startText = !V.sel.size && held.size ? `예약 모두 취소 (환불 +${[...held.values()].reduce((a, b) => a + b, 0)})` : '훈련 시작';
  button('campaign:train:prev', B.prev[0], by, B.prev[1], bh, '◀', false, 18); button('campaign:train:next', B.next[0], by, B.next[1], bh, '▶', false, 18);
  button('campaign:train:all', B.all[0], by, B.all[1], bh, '전체 선택', false, 16); button('campaign:train:none', B.none[0], by, B.none[1], bh, '전체 해제', false, 16);
  button('campaign:train:start', B.start[0], by, B.start[1], bh, startText, false, 17, { primary: true, off: !canStart }); button('campaign:train:close', B.close[0], by, B.close[1], bh, '닫기', true, 16);
}
function drawEconView() {
  const f = playerFaction(), inc = factionIncome(f), e = econNow(f), l = campaign.econLog[f] || {}, famine = campaign.famine[f] || 0, rest = STAGES.filter(s => stageFaction(s) === f && (campaign.unrest[s.id] || 0) > campaign.turn).length, sieged = STAGES.filter(s => stageFaction(s) === f && besieged(s)).length, touch = mobile ? 88 : 44, w = mobile ? 960 : 700, x = (VW - w) / 2;
  const rows = [
    `수입 +${e.income} — 도시 ${inc.n}개${inc.over ? ` (${ECON.limit}개 초과 ${inc.over}개는 ×${ECON.over})` : ''}${rest ? ` · 혼란 ${rest}개는 산출 0` : ''}${sieged ? ` · 포위 ${sieged}개는 산출 0` : ''} · 기본 보급 +${ECON.base}`,
    `유지비 −${e.upkeep} — 기동 군단 병력 ${factionUnits(f)}명 × ${ECON.unit}${courtOf(f).pay ? ` · 녹봉 ${courtOf(f).pay}` : ''}${l.upkeep > e.upkeep ? ` · 지난 턴 이동 +${l.upkeep - e.upkeep}` : ''}`,
    `창고 ${storeCap(f)} — 도시당 +${ECON.roomCity}, 곡창 +${ECON.roomGranary} 더 (최대 ${ECON.cap})${e.decay ? ` · 다음 턴 ${e.decay} 넘쳐 버려짐` : ''}`,
    `순수입 ${e.net >= 0 ? '+' : '−'}${Math.abs(e.net)}/턴${l.spent ? ` · 지난 턴 보충 −${l.spent}(병사 ${l.refill || 0}명)` : ''}${l.battle ? ` · 전투 −${l.battle}` : ''} · 전투마다 병사 1명당 ${RATION.unit}, 모자라면 피로 최대 +${RATION.ft}`,
    famine ? `기근 ${famine}턴째 — 보충 중단${famine >= ECON.desertFrom ? ', 2턴마다 군단마다 병사 1명 탈영' : ''}` : `기근 없음 — 정지한 군단은 아군 도시에서 병사를 채웁니다`,
  ];
  const L = rows.map(t => (mobile ? wrapPx(t, w - 80, MIN_FONT) : wrapText(t, 46)).slice(0, 2)), lh = mobile ? 30 : 15, rowY = i => mobile ? 86 + L.slice(0, i).reduce((n, q) => n + q.length * lh + 8, 0) : 86 + i * 34;   // 모바일: 22px 글자는 폭 기준으로 줄바꿈하고 줄 간격 30 (명세 78 — 두 줄이 겹치고 오른쪽으로 넘치던 것)
  const h = mobile ? rowY(rows.length) + 8 + touch + 24 : 264 + touch, y = mobile ? Math.max(6, Math.round((VH - h) / 2)) : 150;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label(`군량 ${grainOf(f)} / ${storeCap(f)}`, x + w / 2, y + 40, 26, COLORS.gold, 'center');
  L.forEach((q, i) => q.forEach((u, j) => label(u, x + 40, y + rowY(i) + j * lh, 15, i === 4 && famine ? COLORS.danger : COLORS.silver, 'left', w - 80)));
  button('campaign:econ:close', x + w / 2 - 80, y + h - touch - 16, 160, touch, '닫기', true, mobile ? 20 : 17);
}
let aiRelationsOpen = false;
function drawAiRelations() {
  btns.length = 0;
  const x = 40, y = 16, w = 1200, h = 688;
  panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label('다른 세력 간 관계 · 15쌍', 640, y + 38, 26, COLORS.gold, 'center');
  label(mobile ? `내 세력 ${playerFaction()}의 관계는 세력 현황에서 확인` : `내 세력 ${playerFaction()}의 관계는 지도 아래에서 확인`, 640, y + 76, 16, COLORS.silver2, 'center');
  aiRelationPairs().forEach(([a, b], i) => {
    const rx = x + 24 + (i % 2) * 586, ry = y + 128 + Math.floor(i / 2) * 56, st = aiRel(a, b), dead = factionDead(a) || factionDead(b);
    swatch(a, rx, ry - 12, 14); swatch(b, rx + 18, ry - 12, 14);
    label(`${a} ↔ ${b}`, rx + 42, ry, 18, COLORS.silver, 'left', 270);
    const status = dead ? '멸망' : st.status === 'truce' ? `휴전 ${Math.max(0, st.truceUntil - campaign.turn)}턴` : RELATION_NAME[st.status];
    label(`${status} · ${affinityStage(affinityOf(a, b)).name}`, rx + 548, ry, 16, dead ? COLORS.dim : REL_COL[st.status], 'right', 220);
  });
  button('campaign:relations:close', 520, y + h - tb(40) - 16, 240, tb(40), '돌아가기', true, 18);
}
function drawScoutView() {   // 정찰 보고: 도시 상세(소속·규모·특성·수비·병종·연결) + 머무는 기동 군단
  if (aiRelationsOpen) { drawAiRelations(); return; }
  const stage = stageById(scoutView), forces = enemyForces.filter(f => f.active && f.at === stage.id).sort((a, b) => forcePow(b) - forcePow(a)), guards = guardsAt(stage), ci = capitalInfo(stage);
  const units = forces.concat(guards).flatMap(f => f.army.units).filter(u => Sim.U[u]), heroes = [...new Set(guards.map(g => g.army.leader).filter(u => Sim.U[u] && !Sim.U[u].generic))].map(u => Sim.U[u].name);
  const mix = Object.entries(units.filter(u => Sim.U[u].generic).reduce((m, u) => (m[Sim.U[u].name] = (m[Sim.U[u].name] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]), rel = dipOf(stage) === INDEP ? '' : ' · ' + relationText(dipOf(stage));
  const rows = [['소속', cityOwner(stage) + rel], ['규모', `${isCapital(stage) ? '★수도 · ' : ''}${stage.kind === 'gate' ? '관문' : CITY_SIZES[citySize(stage)].name} · ${stage.grade} · ${fieldName(stage)}`], ['특성', kindLine(stage)],
    ['수비', (ci ? ci.line1.replace('★ ', '') : `도시수비 ${guardCount(stage)}/${guardCap(stage)}명 · Lv${CITY_SIZES[citySize(stage)].level + cityKind(stage).lv}`) + (worksText(stage) && ' · ' + worksText(stage))], ['식량', `${foodOf(stage)}/${foodMax(stage)}${besieged(stage) ? ' · 포위당함' : ''} — 포위 군단마다 턴당 −1, 0 이면 굶주림${isDefenseCapital(stage) ? ` · 수도는 ${SIEGE.capital}개 군단 이상 포위, 항복 안 함` : ''}`], ['수비 장수', heroes.join(' · ') || '없음'],
    ['병종', mix.length ? mix.slice(0, 6).map(([n, c]) => `${n} ${c}`).join(' · ') : '없음'], ['연결', stage.links.map(id => { const t = stageById(id); return t ? `${t.name}(${t.owner === 'player' ? '아군' : t.faction === INDEP ? '독립' : t.faction})` : ''; }).filter(Boolean).join(' · ')]];
  const rp = mb(26, 38), fp = mb(30, 40), x = mb(240, 100), w = mb(800, 1080), maxH = mobile ? 708 : 680, base = mb(100, 96) + rows.length * rp + mb(30, 40), bottom = mb(64, TOUCH + 20);
  const nF = Math.min(forces.length, Math.max(1, Math.floor((maxH - base - bottom) / fp))), h = Math.min(maxH, base + Math.max(1, nF) * fp + bottom), y = (VH - h) / 2;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label(`${stage.name} 정찰 보고`, x + w / 2, y + mb(36, 32), 24, COLORS.gold, 'center', w - 40);
  label(`적 ⚔${enemyPowerAt(stage)} · 내 군단 ⚔${corpsNear(stage).reduce((n, { c }) => n + corpsPow(c), 0)} (지역·연결 지역)`, x + w / 2, y + mb(66, 66), 16, COLORS.silver, 'center', w - 40);
  const kx = x + 30, vx = x + mb(130, 190), top = y + mb(100, 96);
  rows.forEach(([k, v], i) => { label(k, kx, top + i * rp, mb(14, 17), COLORS.dim); label(v, vx, top + i * rp, mb(15, 18), k === '수비' && ci && ci.low ? ci.col : COLORS.silver, 'left', x + w - 30 - vx); });
  const fy = top + rows.length * rp + mb(14, 18); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(kx, fy - mb(12, 16), w - 60, 1);
  label(`기동 군단 ${forces.length}`, kx, fy + 4, mb(14, 17), COLORS.dim);
  forces.slice(0, nF).forEach((f, i) => label(`${f.army.name} · Lv${forceLv(f)} · ${f.army.units.length}명 · ⚔${forcePow(f)} · ${Sim.U[f.army.leader].name}`, vx, fy + 4 + i * fp, mb(15, 18), i === 0 ? COLORS.goldSel : COLORS.silver, 'left', x + w - 30 - vx));
  if (forces.length > nF) label(`외 ${forces.length - nF}군단`, x + w - 30, fy + 4 + (nF - 1) * fp, mb(13, 16), COLORS.silver2, 'right');
  if (!forces.length) label('없음 (도시수비만 있음)', vx, fy + 4, mb(15, 18), COLORS.dim);
  button('campaign:relations', x + 30, y + h - mb(50, TOUCH + 10), mb(220, 320), tb(36), '다른 세력 관계', false, 16);
  button('campaign:scout:close', x + w - 170, y + h - mb(50, TOUCH + 10), 140, tb(36), '닫기', true, 16);
}
function heroInfo(faction, key) {
  const captive = campaign.prisoners.find(p => p.key === key);
  if (captive) return { lv: captive.growth.lv, status: captive.owner + '군 포로 · 출전 불가' };
  if (campaign.fallen.includes(key)) return { lv: 1, status: '전사·처형' };
  const own = roster.find(c => c.units.includes(key));
  if (own) { const slot = own.units.indexOf(key), lv = own.growth[slot]?.lv || 1, ft = (isHurt(key) ? ' · ' + hurtText(key) : '') + (own.growth[slot]?.ft >= 1 ? ` · 피로 ${own.growth[slot].ft}` : ''); return { lv, status: (faction === playerFaction() ? `${stageById(own.at).name} · ${roster.indexOf(own) + 1}군단 ${corpsName(own)}` : `${playerFaction()}군 투항 · ${corpsName(own)}`) + ft }; }   // 명세 97 §2 피로 표시
  const force = enemyForces.find(f => f.army.units.includes(key));
  if (!force) return { lv: 1, status: '전사·이탈' };
  const g = force.army.growth[force.army.units.indexOf(key)], lv = g?.lv || 1;
  return { lv, status: force.active ? `${stageById(force.at).name} · ${force.corpsNo ? force.corpsNo + '군단 ' : ''}${force.role === 'garrison' ? '도시수비' : '기동'}${isHurt(key) ? ' · ' + hurtText(key) : ''}` : '후퇴·비활성' };
}
const heroN = () => mobile ? 8 : 12;
function drawFactionHeroes() {
  const faction = heroView.faction, list = FACTION_HEROES[faction], per = heroN(), pages = Math.max(1, Math.ceil(list.length / per)), page = Math.min(heroView.page, pages - 1), x = mb(170, 20), y = mb(45, 6), w = mb(940, 1240), h = mb(630, 708);
  heroView.page = page; ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, FACTION_STYLE[faction].main, 4, UI_STYLE.panel);
  if (!mobile) label('세력 장수 정보', x + w / 2, y + 36, 26, COLORS.gold, 'center');
  const tw = mb(124, 282), tg = mb(130, 298), ty = mb(55, 8), hy = mb(122, 218), ry0 = mb(151, 252), rp = mb(34, 40), cx = mobile ? [30, 255, 560, 880] : [35, 220, 465, 690];
  FACTIONS.forEach((name, i) => button(`campaign:heroes:faction:${name}`, x + mb(25, 24) + (mobile ? i % 4 : i) * tg, y + ty + (mobile ? Math.floor(i / 4) * 94 : 0), tw, tb(38), `${name} ${FACTION_HEROES[name].length}명`, name === faction, 16));
  label('이름 / 등급', x + cx[0], y + hy, 14, COLORS.silver2); label('병종', x + cx[1], y + hy, 14, COLORS.silver2); label('기본 능력치', x + cx[2], y + hy, 14, COLORS.silver2); label('현재 상태', x + cx[3], y + hy, 14, COLORS.silver2);
  list.slice(page * per, page * per + per).forEach((key, i) => {
    const u = Sim.U[key], info = heroInfo(faction, key), st = Sim.levelStats(key, faction === playerFaction() ? 'player' : 'enemy', info.lv), ry = y + ry0 + i * rp, ruler = rulerKey(faction) === key ? ' ★군주' : '';
    if (i % 2 === 0) { ctx.fillStyle = UI_STYLE.row; ctx.fillRect(x + 24, ry - rp / 2 + 2, w - 48, rp - 4); }
    drawUnitIcon(key,x+cx[0],ry-14,26,28,faction===playerFaction()?'player':'enemy');
    label(`${u.name}${ruler} / ${Sim.GRADE[key]}급`, x + cx[0]+32, ry, 15, ruler ? COLORS.goldSel : FACTION_STYLE[faction].light, 'left', cx[1] - cx[0] - 40);
    label([CATEGORY_NAME[Sim.unitCategory(key)], ...Sim.growNodes(key, info.lv).slice(-1).map(f => f.name)].join(' › '), x + cx[1], ry, 14, COLORS.silver, 'left', cx[2] - cx[1] - 8);
    label(`Lv${info.lv} 체력${st.maxHp} 공격${st.atk} 방어${st.df}`, x + cx[2], ry, 13, COLORS.silver2, 'left', cx[3] - cx[2] - 8);
    label(info.status, x + cx[3], ry, 13, /전사/.test(info.status) ? COLORS.danger : COLORS.silver, 'left', w - cx[3] - 24);
  });
  const fy = y + h - mb(55, TOUCH + 10);
  if (pages > 1) { label(`${page + 1}/${pages}`, x + w / 2, mobile ? fy - 16 : y + h - 34, 15, COLORS.silver2, 'center'); button('campaign:heroes:prev', x + 30, fy, mb(100, 190), tb(36), '◀', false, 18); } button('campaign:heroes:close', x + w / 2 - mb(70, 100), fy, mb(140, 200), tb(36), '닫기', true, 16); if (pages > 1) button('campaign:heroes:next', x + w - mb(130, 220), fy, mb(100, 190), tb(36), '▶', false, 18);
}
function drawAllyChoice() {
  const c = allyChoice, fs2 = enemyForces.filter(f => c.ids.includes(f.id)), pow = fs2.reduce((n, f) => n + forcePow(f), 0), fac = [...new Set(fs2.map(forceFaction))].join('·'), corps = roster[campaign.corps], back = alliedBack(corps, c.stage);
  const w = 680, h = mb(340, 400), x = (VW - w) / 2, y = (VH - h) / 2; ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.gold, 4, UI_STYLE.panel);
  label('동맹 세력과 같은 도시', x + w / 2, y + 40, 18, COLORS.silver2, 'center'); label(`${c.stage.name} · ${fac}군 동맹 군단 ${fs2.length}개 (⚔${pow})`, x + w / 2, y + 86, 25, COLORS.gold, 'center', w - 30);
  label(`동맹을 도와 함께 싸울지, 이전 도시(${back ? back.name : '없음'})로 퇴각할지 선택하세요.`, x + w / 2, y + 140, 17, COLORS.silver, 'center', w - 30);
  label(`내 군단 ${corps ? corpsName(corps) : ''} ⚔${corps ? corpsPow(corps) : 0}`, x + w / 2, y + 176, 16, COLORS.goldSel, 'center');
  button('campaign:ally:help', x + mb(60, 40), y + h - mb(100, TOUCH + 22), mb(270, 290), tb(54), '동맹군과 함께 싸운다', true, 19); button('campaign:ally:retreat', x + w - mb(330, 330), y + h - mb(100, TOUCH + 22), mb(270, 290), tb(54), '이전 도시로 퇴각', false, 19);
}
const alliedBack = (corps, stage) => stageById(refuge(playerFaction(), stage.id, corps && corps.prevAt !== stage.id && corps.prevAt || campaign.from)) || null;
function drawWarMoveWarn() {   // 이동 경로에 중립 도시가 있을 때의 전쟁 경고 팝업
  const w = mb(620, 760), h = mb(270, 380), x = (VW - w) / 2, y = (VH - h) / 2, s = warnMove.stage, f = dipOf(s);
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, COLORS.danger, 4, UI_STYLE.panel);
  label('전쟁 경고', x + w / 2, y + 40, 18, COLORS.silver2, 'center'); label(f + '군 ' + peaceName(f) + ' 도시 진입', x + w / 2, y + 84, 27, COLORS.danger, 'center');
  label('이동 경로에 ' + (peaceName(f) === '휴전' ? '휴전 중인 ' : '중립 세력 ') + f + '군의 ' + s.name + '이(가) 있습니다.', x + w / 2, y + 128, 17, COLORS.silver, 'center', w - 30);
  label('군단이 그 도시에 들어서면 즉시 전쟁이 시작됩니다.' + (warnMove.more?.length ? ` 그 뒤에는 ${warnMove.more.join('·')}군 도시도 지납니다.` : ''), x + w / 2, y + 162, 17, COLORS.silver, 'center', w - 30);
  button('campaign:warn:ok', x + w / 2 - mb(170, 250), y + h - mb(60, TOUCH + 20), mb(160, 240), tb(38), '전쟁을 감수하고 이동', true, 16); button('campaign:warn:cancel', x + w / 2 + 10, y + h - mb(60, TOUCH + 20), mb(160, 240), tb(38), '이동 취소', false, 16);
}
function wrapText(text, n) {   // 공백에서 줄바꿈 (공백이 없으면 글자 수로)
  const out = []; let cur = '';
  for (const word of String(text).split(' ')) {
    if (!cur) cur = word; else if ((cur + ' ' + word).length <= n) cur += ' ' + word; else { out.push(cur); cur = word; }
    while (cur.length > n) { out.push(cur.slice(0, n)); cur = cur.slice(n); }
  }
  return out.concat(cur ? [cur] : out.length ? [] : ['']);
}
function drawDiplomacyResult() {
  const r = diplomacyResult, lines = (r.lines || []).flatMap(t => wrapText(t, 42)), w = lines.some(t => t.length > 28) ? 780 : 600, bh = mobile ? 88 : 38, h = 152 + bh + lines.length * 34, x = (VW - w) / 2, y = (VH - h) / 2, col = r.ok ? COLORS.gold : COLORS.danger;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, col, 4, UI_STYLE.panel);
  label(r.kind || (r.ok ? '외교 결과' : '외교 실패'), x + w / 2, y + 40, 18, COLORS.silver2, 'center'); label(r.title, x + w / 2, y + 84, 27, col, 'center');
  lines.forEach((t, i) => label(t, x + w / 2, y + 128 + i * 34, 17, COLORS.silver, 'center'));
  const more = diplomacyQueue.length;   // 명세 88 F3: 소식이 더 쌓여 있으면 남은 수를 보이고 [모두 확인]으로 한 번에 닫는다
  if (!more) button('campaign:diplomacy:ok', x + w / 2 - 80, y + h - bh - 18, 160, bh, '확인', true, 18);
  else { label(`남은 소식 ${more}건`, x + w - 24, y + 40, 15, COLORS.silver2, 'right'); button('campaign:diplomacy:ok', x + w / 2 - 168, y + h - bh - 18, 160, bh, '다음', true, 18); button('campaign:diplomacy:all', x + w / 2 + 8, y + h - bh - 18, 160, bh, '모두 확인', false, 18); }
}
const signed = n => (n < 0 ? '−' : '+') + Math.abs(Math.round(n));
function dipButtonText(P, faction, action) {   // 버튼 글자: 성공률 / 불가("—") / 전쟁은 파기 대가
  const o = diplomacyOption(P, faction, action), st = relationOf(faction).status;
  if (action === 'war') return { o, text: o.ok ? `전쟁  호감도 ${signed(-o.cost)}` : '전쟁' };
  const name = action === 'truce' ? (st === 'truce' ? '휴전 갱신' : '20턴 휴전') : '동맹';
  return { o, text: `${name}  ${o.ok ? Math.round(o.p) + '%' : '—'}` };
}
function diplomacyTabs(x, y, w) {   // 외교 창 위쪽 [교섭] [호감도 올리기] 탭 — 아래 y 좌표를 돌려준다
  const bh = tb(40), bw = (w - 60 - 8) / 2;
  [['talk', '교섭'], ['raise', '호감도 올리기']].forEach(([id, name], i) => button('campaign:diplomacy:tab:' + id, x + 30 + i * (bw + 8), y, bw, bh, name, diplomacyTab === id, mb(16, 22)));
  return y + bh + 6;
}
function drawRaiseView() {   // [호감도 올리기] 탭: 선택지 6개(PC 3×2 / 모바일 2×2 두 쪽) → 선택하면 아래에 상세 → [실행]. 장수·포로가 필요한 것은 [실행] 뒤 목록에서 고른다
  const P = playerFaction(), t = diplomacyView, A = affinityOf(P, t), stage = affinityStage(A), opts = upliftOptions(t), w = mb(640, 760), h = mb(600, 712), x = (VW - w) / 2, y = mb(60, 4), cx = x + w / 2;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, FACTION_STYLE[t].main, 4, UI_STYLE.panel);
  label(`${t}군 외교 · 호감도 올리기`, cx, y + mb(36, 28), mb(26, 24), FACTION_STYLE[t].light, 'center', w - 20);
  label(`관계 ${relationText(t)} · 호감도 ${stage.name} (${signed(A)})${mobile ? '' : ` · 내 군량 ${grainOf(P)} · ${t}군 ${wealthName(grainOf(t))}`}`, cx, y + mb(72, 62), mb(17, 20), stage.col, 'center', w - 20);
  const ty = diplomacyTabs(x, y + mb(96, 84), w), fy = y + h - mb(56, TOUCH + 4), fh = tb(40);
  if (upliftPick) { drawUpliftPick(x, ty + 4, w, fy - 8, t); return; }
  const per = mb(6, 4), pages = Math.max(1, Math.ceil(opts.length / per)), cols = mb(3, 2), bw = mb(180, 340), bh = mb(54, TOUCH), gap = (w - cols * bw) / (cols + 1);
  upliftPage = Math.max(0, Math.min(upliftPage, pages - 1));
  opts.slice(upliftPage * per, upliftPage * per + per).forEach((o, i) => {
    const bx = x + gap + (i % cols) * (bw + gap), by = ty + 6 + Math.floor(i / cols) * (bh + 8);
    button2('campaign:diplomacy:opt:' + o.id, bx, by, bw, bh, `${o.name}  ${o.gainText}`, o.cost, upliftSel === o.id, o.ok ? COLORS.silver : COLORS.dim, o.ok ? COLORS.silver2 : COLORS.dim);
    if (!o.ok) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(bx, by, bw, bh); }   // 불가: 어둡게 (눌러서 사유는 볼 수 있다, 실행만 막힘)
  });
  const rows = Math.ceil(Math.min(per, opts.length - upliftPage * per) / cols); let dy = ty + 6 + rows * (bh + 8) + 6;
  if (mobile && pages > 1) { button('campaign:diplomacy:page:prev', x + 30, dy, 160, TOUCH, '◀ 이전', false, 22); button('campaign:diplomacy:page:next', x + w - 190, dy, 160, TOUCH, '다음 ▶', false, 22); label(`${upliftPage + 1}/${pages}`, cx, dy + TOUCH / 2, 22, COLORS.silver2, 'center'); dy += TOUCH + 6; }
  const sel = opts.find(o => o.id === upliftSel), lines = sel ? (sel.ok ? sel.lines : [`불가: ${sel.why}`]).flatMap(s => wrapText(s, mb(46, 30))).slice(0, mb(4, 5)) : ['선택지를 고른 뒤 [실행] 을 누르면 비용이 나갑니다.'];
  lines.forEach((s, i) => label(s, x + 24, dy + mb(10, 24) + i * mb(24, 28), mb(14, 22), sel && !sel.ok ? '#ffb06a' : COLORS.silver, 'left', w - 48));
  button('campaign:diplomacy:do', x + 24, fy, mb(200, 340), fh, sel && sel.ok ? `실행: ${sel.name}` : '실행', !!(sel && sel.ok), mb(16, 22)); if (!(sel && sel.ok)) { btns.pop(); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x + 24, fy, mb(200, 340), fh); }
  button('campaign:diplomacy:close', x + w - mb(184, 184), fy, 160, fh, '닫기', false, mb(16, 22));
  if (!mobile && pages > 1) { button('campaign:diplomacy:page:next', cx - 40, fy, 80, fh, `${upliftPage + 1}/${pages} ▶`, false, 14); }
}
function upliftPickItems(t) {   // 실행 뒤 고르는 목록: 사절·인질은 군단장 아닌 장수, 송환은 그 세력 출신 포로
  if (upliftSel === 'return') return upliftPrisoners(t).map(p => ({ key: p.key, text: `${Sim.U[p.key].name} · 억류 ${campaign.turn - p.turn}턴 · 투항 ${Math.round(recruitmentChance(p) * 100)}% 포기` }));
  return upliftHeroes().map(x => ({ key: x.key, text: `${x.name} · ${x.grade} · ${x.corps}` }));
}
function drawUpliftPick(x, y, w, bottom, t) {
  const items = upliftPickItems(t), per = mb(6, 3), pitch = mb(44, TOUCH + 6), pages = Math.max(1, Math.ceil(items.length / per)), fh = tb(40);
  upliftPickPage = Math.max(0, Math.min(upliftPickPage, pages - 1));
  label(upliftSel === 'return' ? '돌려보낼 포로를 고르세요' : upliftSel === 'envoy' ? '사절로 보낼 장수를 고르세요' : '인질로 보낼 장수를 고르세요', x + w / 2, y + mb(16, 24), mb(17, 22), COLORS.gold, 'center', w - 30);
  items.slice(upliftPickPage * per, upliftPickPage * per + per).forEach((it, i) => button('campaign:diplomacy:pick:' + it.key, x + 24, y + mb(40, 52) + i * pitch, w - 48, tb(38), it.text, false, mb(15, 22)));
  button('campaign:diplomacy:pickpage:prev', x + 24, bottom - fh, mb(120, 160), fh, '◀', false, mb(16, 22)); button('campaign:diplomacy:pickpage:next', x + 24 + mb(130, 170), bottom - fh, mb(120, 160), fh, `${upliftPickPage + 1}/${pages} ▶`, false, mb(16, 22)); button('campaign:diplomacy:pickback', x + w - mb(164, 184), bottom - fh, mb(140, 160), fh, '뒤로', false, mb(16, 22));
}
function drawDiplomacyView() {   // 외교 창 (명세 62 A7): 호감도 단계·역사 사유·최근 변화·버튼별 성공률·쿨다운. 모바일은 버튼을 세로 3줄(각 86px)로 쌓는다
  if (aiRelationsOpen) { drawAiRelations(); return; }
  if (diplomacyTab === 'raise') { drawRaiseView(); return; }
  const P = playerFaction(), faction = diplomacyView, relation = relationOf(faction), capital = stageById(campaignCapital(faction)), A = affinityOf(P, faction), stage = affinityStage(A), key = pairKey(P, faction), last = (campaign.affLast || {})[key];
  const w = mb(640, 760), h = mb(486, 712), x = (VW - w) / 2, y = (VH - h) / 2, cx = x + w / 2;
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0,0,VW,VH); panel(x, y, w, h, FACTION_STYLE[faction].main, 4, UI_STYLE.panel);
  const gd = guardsAt(capital).reduce((n, g) => n + g.army.units.length, 0);
  label(`${faction}군 외교 · ${capital.name}`, cx, y + mb(36, 28), mb(26, 24), FACTION_STYLE[faction].light, 'center', w - 20);
  label(`현재 관계: ${relationText(faction)} · 군주 ${rulerName(faction)}`, cx, y + mb(72, 62), 17, COLORS.goldSel, 'center', w - 20);
  label(`호감도: ${stage.name} (${signed(A)})`, cx, y + mb(100, 92), 20, stage.col, 'center', w - 20);
  const why = wrapText(AFFINITY_WHY[key] || (isLord(faction) ? '동맹하면 그 도시를 지나고 머뭅니다. 휴전·동맹이면 지역회유가 쉬워집니다' : ''), mobile ? 26 : 38).slice(0, 2); why.forEach((t, i) => label(t, cx, y + mb(126, 120) + i * mb(18, 26), 14, COLORS.silver, 'center', w - 20));
  let ly = y + mb(126, 120) + why.length * mb(18, 26) + mb(6, 4);
  if (last && !mobile) { label(`${last.turn}턴 ${last.why} ${signed(last.delta)}`, cx, ly + 6, 13, COLORS.silver2, 'center', w - 20); ly += mb(20, 26); }
  if (!mobile) { label(`${capital.name} 수비 ${gd}/${guardCap(capital)}명`, cx, ly + 6, 13, gd < guardCap(capital) * 0.7 ? '#ffb06a' : COLORS.silver2, 'center', w - 20); ly += 22; }   // 모바일은 탭 줄(86)이 들어가 이 두 줄을 숨긴다 — 수비 인원은 PC·도시 정보에서
  ly = diplomacyTabs(x, ly + 4, w);
  const acts = ['truce', 'ally', 'war'], info = acts.map(a => dipButtonText(P, faction, a)), bh = tb(54), dw = mb(180, 0), gap = (w - 3 * dw) / 4, by = ly + 8;
  acts.forEach((a, i) => {
    const bx = mobile ? x + 30 : x + gap + i * (dw + gap), bw = mobile ? w - 60 : dw, byy = mobile ? by + i * (bh + 6) : by;
    button('campaign:diplomacy:' + a, bx, byy, bw, bh, info[i].text, relation !== INDEP_REL && relation.status === a, mobile ? 19 : 17);
    if (!info[i].o.ok) { btns.pop(); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(bx, byy, bw, bh); }   // 비활성: 어둡게 하고 눌러도 반응 없음
  });
  const notes = info.slice(0, 2).map((d, i) => d.o.ok || /^다음 외교/.test(d.o.why) ? '' : `${i ? '동맹' : '휴전'}: ${d.o.why}`).filter(Boolean), cool = (campaign.dipCool || {})[faction] || 0;
  if (cool > campaign.turn) notes.unshift(`다음 외교 가능: ${cool - campaign.turn}턴 후`);
  const ny = mobile ? by + 3 * (bh + 6) + 10 : by + bh + 22;
  [...new Set(notes)].slice(0, mobile ? 2 : 3).forEach((t, i) => label(t, cx, ny + i * mb(20, 26), 13, '#ffb06a', 'center', w - 20));
  if (!mobile) label(relation.status === 'neutral' ? '고르지 않으면 중립 유지 · 곧 긴장이 고조돼 전쟁이 시작될 수 있고, 군단이 도시에 진입하면 즉시 전쟁' : relation.status === 'war' ? '휴전하면 20턴 동안 서로 침공하지 않습니다.' : '전쟁을 선택하면 즉시 상호 공격이 가능해지고 호감도가 크게 떨어집니다.', cx, y + h - 92, 13, COLORS.silver2, 'center', w - 30);
  button('campaign:relations', x + 24, y + h - mb(55, TOUCH + 4), mb(220, 320), tb(36), '다른 세력 관계', false, 16);
  button('campaign:diplomacy:close', x + w - 184, y + h - mb(55, TOUCH + 4), 160, tb(36), '닫기', false, 16);
}
const rosterHeroes = () => roster.flatMap((c, ci) => c.units.map((key, slot) => ({ key, slot, ci }))).filter(x => x.key && !Sim.U[x.key].generic);   // 세력 내 모든 군단의 이름 있는 장수
function autoDisbandEmpty() {   // 장수·병사가 하나도 없는 군단은 자동으로 해제한다 (마지막 한 군단은 남긴다)
  let removedCount = 0; if (rosterNew !== null && roster[rosterNew]?.units.some(Boolean)) rosterNew = null;   // 사람이 들어간 새 군단은 보통 군단이다 (표시가 남으면 나중에 비었을 때 정리되지 않아 화면이 멈췄다)
  for (let i = roster.length - 1; i >= 0 && roster.length > 1; i--) {
    if (roster[i].units.some(Boolean) || i === rosterNew) continue;   // 편성 중인 새 군단은 나갈 때(roster:back) 정리한다
    roster.splice(i, 1); removedCount++;
    if (campaign.corps === i) campaign.corps = 0; else if (campaign.corps > i) campaign.corps--;
    if (rosterTarget !== null) { if (rosterTarget === i) rosterTarget = null; else if (rosterTarget > i) rosterTarget--; }
    if (rosterSource === i) rosterSource = rosterTarget ?? 0; else if (rosterSource > i) rosterSource--;
    if (rosterNew !== null) { if (rosterNew === i) rosterNew = null; else if (rosterNew > i) rosterNew--; }
  }
  if (removedCount) { rosterPage = 0; if (rosterMode === 'exchange' && (rosterTarget === null || rosterTarget === rosterSource)) { rosterMode = 'select'; rosterTarget = null; } const active = roster[campaign.corps]; if (active) { campaign.at = active.at; campaign.destination = active.target; } campaign.notice = (state === 'roster' && campaign.notice ? campaign.notice + ' ' : '') + `빈 군단 ${removedCount}개는 해제했습니다.`; }
  return removedCount;
}
function shownStats(key, growth) {   // 화면에 보이는 능력치: 저장값 + 병종 성장의 상시 효과
  const st = Sim.unitStats(key, 'player', growth); if (!Sim.U[key].generic) for (const f of Sim.growNodes(key, (growth || {}).lv)) for (const [k, pct] of Object.entries(f.passive || {})) st[k] *= 1 + pct / 100; return st;
}
function growthGain(key, g) {   // Lv1 대비 늘어난 능력치 (아이템 보정은 뺀다)
  const base = Sim.levelStats(key, 'player', 1), cur = Sim.unitStats(key, 'player', { ...g, item: undefined });
  return 'Lv1 대비 ' + ([['체력', 'maxHp'], ['공격', 'atk'], ['방어', 'df'], ['궁방', 'ad'], ['술방', 'md'], ['공효', 'ar'], ['방효', 'dr'], ['회복', 'hr'], ['회피', 'aa']].map(([n, k]) => [n, Math.round((cur[k] - base[k]) * 10) / 10]).filter(([, v]) => v).map(([n, v]) => `${n}+${v}`).join(' ') || '증가 없음');
}
function drawHeroInfo() {   // 장수 상세의 오른쪽 칸: 왼쪽에서 고른 장수·병사 한 명
  const corps = roster[rosterSource], key = corps.units[rosterDetailSlot], px = mb(622, 626), y = mb(94, 108), pw = mb(630, 648), bottom = mb(630, 660);
  panel(px, y, pw, bottom - y, COLORS.gold, 2, UI_STYLE.panel);
  if (!key) { label('이 군단은 비어 있습니다.', px + pw / 2, (y + bottom) / 2, 17, COLORS.dim, 'center'); return; }
  const unit = Sim.U[key], hero = !unit.generic, g = corps.growth[rosterDetailSlot] || {}, stats = shownStats(key, g), item = Sim.ITEMS[g.item], lv = g.lv || 1, xp = g.xp || 0, grade = hero ? Sim.GRADE[key] || '일반' : gradeTag(Sim.validGrade(g.sg));
  const x = px + mb(22, 14), w = pw - mb(44, 28), hx = x + mb(126, 116), hw = x + w - hx, top = y + mb(150, 148);
  panel(x,y+12,mb(114,106),mb(126,122),COLORS.goldTrim,1,'#13211f');
  ctx.fillStyle='#553728';ctx.fillRect(x+5,y+17,mb(104,96),mb(116,112));
  drawUnitIcon(key,x+4,y+16,mb(106,98),mb(118,114));
  menuTrim(x,top-4,w);
  label(unit.name, hx, y + 26, 26, COLORS.goldSel); label(`레벨 ${lv}${lv >= Sim.MAX_LEVEL ? ' 최고' : `${hero ? ` / ${Sim.MAX_LEVEL}` : ''} · 경험 ${xp}/${Sim.XP_NEED(lv)}`} · 등급 ${grade}${hero ? ` (성장 ×${Sim.GRADE_GROWTH[grade] ?? 1})` : ''}`, hx, y + 55, 16, COLORS.silver, 'left', hw);
  label(hero ? `병종 ${className(key, lv)}` : `병종 ${CATEGORY_NAME[Sim.unitCategory(key)]}`, hx, y + 81, 17, COLORS.gold, 'left', hw);
  label(`전투력 ⚔${Sim.statPower(stats)} · 장비 ${item ? item.name : '없음'}`, hx, y + 107, 15, COLORS.silver2, 'left', hw); label('상성 ' + matchupLine(Sim.unitCategory(key)).replace('상성 ', ''), hx, y + 131, 14, COLORS.silver2, 'left', hw);
  const line = (t, col = COLORS.silver) => { for (const s of wrapPx(t, w, mb(15, MIN_FONT))) { label(s, x, yy, 15, col, 'left', w); yy += mb(21, 25); } }; let yy = top;
  const values = [['체력', stats.maxHp], ['기력', g.maxMp ?? unit.mp ?? 0], ['피로', Math.round(g.ft || 0)], ['공격', stats.atk], ['방어', stats.df], ['궁방', stats.ad], ['술방', stats.md], ['회피', stats.aa], ['회복', stats.hr], ['기동', stats.sp], ['공효', stats.ar], ['방효', stats.dr]], cw = (w - 24) / 4;
  values.forEach(([name, value], i) => { const cx = x + (i % 4) * (cw + 8), cy = yy + Math.floor(i / 4) * 42, ly = cy + mb(12, 19); ctx.fillStyle=i<4?'#354c43':'#273934';ctx.fillRect(cx,cy,cw,38);ctx.fillStyle=i<4?COLORS.goldTrim:UI_STYLE.border;ctx.fillRect(cx,cy,3,38); label(name, cx + 10, ly, 15, COLORS.gold); label(String(Math.round(value * 10) / 10), cx + cw - 8, ly, 16, COLORS.silver, 'right'); if (!mobile) label(STAT_DESC[name], cx + 10, cy + 28, 11, COLORS.silver2); });
  yy += 3 * 42;
  if (hero && !mobile) for (const t of wrapPx(growthGain(key, g), w, 14)) { label(t, x, yy + 10, 14, COLORS.silver2, 'left', w); yy += 20; }   // 휴대폰은 자리가 없어 뺀다
  menuTrim(x+mb(114,140),yy+15,w-mb(114,140));
  label(hero ? '병종 성장' : '특수기·주문', x, yy + 15, 18, COLORS.gold); yy += 40;
  if (hero) Sim.growTree(key).forEach((f, i) => { const m = Sim.MILESTONES[i], on = lv >= Sim.GROW_LV[i]; line(`${on ? '✔' : '·'} ${i + 1}차 ${f.name} (Lv${Sim.GROW_LV[i]}): ${Sim.growDesc(key, i).join(' · ')} · ${m.text(key)}`, on ? COLORS.silver : COLORS.silver2); });   // 레벨 보너스(명세 82)와 병종 성장은 같은 레벨에 오르므로 한 줄에 적는다
  if (unit.movingShot) line('기마궁술: 이동 중에도 원거리 공격 가능.');
  yy += 4; const art = Sim.ARTS[key]; line(art ? `고유 기술: ${art.name} (${art.cd}초) — ${Sim.artDesc(key)}` : `특수기: ${unit.special ? `${SPECIAL[unit.special]?.name} — ${SPECIAL_EFFECT[unit.special] || '고유 행동'}` : '없음'}`, COLORS.goldSel);
  if (!art || unit.spells?.length) line(`주문: ${unit.spells?.length ? unit.spells.map(s => SPELL[s]?.name).filter(Boolean).join(' · ') : '없음'}`, COLORS.goldSel);
  if (!mobile) label(STAT_NOTE, x, bottom - 12, 11, COLORS.silver2);
}
// ── 군단 편성 (명세 107·109): 첫 화면·교환·장수 상세·장비가 모두 왼쪽에 같은 군단 칸(corpsPanel)을 쓴다 ──
const corpsMix = corps => { const n = {}; for (const k of corps.units) if (k) { const c = namedRosterUnit(k) ? '장수' : CATEGORY_NAME[Sim.unitCategory(k)]; n[c] = (n[c] || 0) + 1; } return ['장수', '검병', '창병', '궁병', '군사', '기병'].filter(c => n[c]).map(c => `${c} ${n[c]}`).join(' · '); };
const corpsFt = corps => { const live = corps.growth.filter((g, i) => corps.units[i]); return live.length ? Math.round(live.reduce((n, g) => n + (g?.ft || 0), 0) / live.length) : 0; };   // 군단 평균 피로
const corpsPlan = corps => (combatReadyCorps(corps) ? [planText(corps), refillNote(corps)] : [noLeadText(corps) + '(이동 불가)', refillNote(corps)]).filter(Boolean).join(' · ');
const oneUnit = () => rosterMode === 'equip' || rosterMode === 'detail';   // 옮길 칸이 아니라 볼 사람 한 명(rosterDetailSlot)을 고르는 화면
const sameCity = (a, b) => a.at === b.at;   // 명세 109: 장수·병사는 같은 도시에 있는 군단끼리만 오간다
const apartNote = (a, b) => `${corpsName(a)}(${stageById(a.at).name}) ↔ ${corpsName(b)}(${stageById(b.at).name}): 같은 도시에 있는 군단끼리만 바꿀 수 있습니다. 먼저 [출정]으로 모으세요.`;
const pairNote = () => sameCity(roster[rosterSource], roster[rosterTarget]) ? '옮길 장수나 병사를 고른 뒤 바꿀 칸을 고르세요.' : apartNote(roster[rosterSource], roster[rosterTarget]);
const firstSlot = c => [c.units.findIndex(namedRosterUnit), c.units.findIndex(Boolean), 0].find(i => i >= 0);   // 장비·상세 화면에서 처음 고를 칸
const rosterRows = () => rosterMode === 'equip' ? itemOptions(rosterDetailSlot) : roster.map((c, index) => ({ c, index })).filter(t => t.index !== rosterSource).sort((a, b) => sameCity(b.c, roster[rosterSource]) - sameCity(a.c, roster[rosterSource]));   // 오른쪽 목록: 장비 / 다른 군단(같은 도시 먼저)
const rosterPer = () => rosterMode === 'equip' ? mb(16, rosterRows().length > 10 ? 8 : 10) : mb(8, 4), rosterPages = () => Math.max(1, Math.ceil(rosterRows().length / rosterPer()));
function corpsGrid(corps, side, x, y, cw, ch, gap, sel) {   // 군단원 12칸(4열×3줄)
  const shut = rosterMode === 'exchange' && rosterPick && rosterPick.side !== side && !sameCity(roster[rosterSource], roster[rosterTarget]);
  for (let slot = 0; slot < Sim.ARMY_MAX; slot++) {
    const key = corps.units[slot], g = corps.growth[slot] || {}, hero = namedRosterUnit(key), item = rosterMode === 'equip' && Sim.ITEMS[g.item], cx = x + (slot % 4) * (cw + gap), cy = y + Math.floor(slot / 4) * (ch + gap), id = `roster:unit:${side}:${slot}`, on = !!key && slot === sel;
    drawButtonFace(cx, cy, cw, ch, on, false, !mobile && hoverId === id, pressId === id && T - pressT < .12); btns.push({ id, x: cx, y: cy, w: cw, h: ch });
    if (key) { drawUnitIcon(key, cx + 8, cy + mb(16, 6), cw - 16, ch - mb(38, 32)); label(Sim.U[key].name, cx + cw / 2, cy + ch - 13, 13, on ? COLORS.goldSel : hero ? COLORS.gold : COLORS.silver, 'center', cw - 8); }
    else label('—', cx + cw / 2, cy + ch / 2, 14, COLORS.dim, 'center');
    if (isHurt(key)) label(hurtText(key), cx + mb(7, cw - 7), cy + mb(28, 40), mb(12, 13), COLORS.danger, mb('left', 'right'));
    if (slot === 0) label('군단장', cx + 7, cy + mb(12, 16), 11, COLORS.goldSel);
    if (mobile) { if (item) label('◆', cx + cw - 7, cy + 44, 13, COLORS.goldSel, 'right'); }
    else if (key) {
      if (hero) label('Lv' + (g.lv || 1), cx + cw - 7, cy + 12, 11, COLORS.silver2, 'right'); else { const sg = Sim.validGrade(g.sg); label(sg, cx + cw - 7, cy + 12, 11, Sim.SOLDIER_GRADE_COLOR[sg], 'right'); }
      if (item) label(item.name, cx + cw - 7, cy + 26, 11, COLORS.goldSel, 'right'); else if (g.ft >= 1) label(`피로 ${Math.round(g.ft)}`, cx + cw - 7, cy + 26, 11, '#ffb04d', 'right');
    }
    if (shut || rosterMode === 'equip' && !hero) dimOver({ x: cx, y: cy, w: cw, h: ch });   // 다른 도시라 못 바꾸는 칸 · 장비를 쓰지 않는 병사
  }
}
function corpsPanel(ci, side) {   // 군단 하나: 이름·전투력·도시·계획·병종 수·◀▶·12칸·자동 정렬·고른 사람의 능력치. side 'right' 는 교환 화면의 오른쪽
  const corps = roster[ci], x = side === 'left' ? mb(28, 6) : mb(682, 664), ft = corpsFt(corps), sel = oneUnit() ? rosterDetailSlot : rosterPick && rosterPick.side === side ? rosterPick.slot : -1, turn = d => `roster:cycle:${side}:${d}`, sort = side === 'left' ? 'roster:sort' : 'roster:sort:right';
  const title = `${ci + 1}군단 · ${corpsName(corps)}`, full = `${corps.units.filter(Boolean).length} / ${Sim.ARMY_MAX}명 · 전투력 ⚔${corpsPow(corps)}`, state1 = `${stageById(corps.at).name} · ${corpsPlan(corps)}`, state2 = corpsMix(corps) + (ft ? ` · 피로 ${ft}` : '');
  panel(x, mb(94, 108), mb(570, 610), mb(536, 552), COLORS.gold, 3, UI_STYLE.panel);
  if (mobile) {
    button(turn(-1), x + 8, 116, 86, TOUCH, '◀', false, 18); button(turn(1), x + 516, 116, 86, TOUCH, '▶', false, 18);
    label(title, x + 305, 140, 21, COLORS.gold, 'center', 400); label(full, x + 305, 178, 15, COLORS.silver, 'center', 400);
    label(state1, x + 14, 222, 14, COLORS.silver, 'left', 584); label(state2, x + 14, 252, 14, COLORS.silver2, 'left', 584);
    corpsGrid(corps, side, x + 10, 272, 144, 92, 4, sel); button(sort, x + 10, 566, 288, TOUCH, '자동 정렬', false, 17);
  } else {
    label(title, x + 24, 124, 24, COLORS.gold); label(full, x + 548, 125, 16, COLORS.silver, 'right');
    label(state1, x + 24, 154, 15, COLORS.silver); label(state2, x + 24, 178, 14, COLORS.silver2);
    button(turn(-1), x + 24, 196, 258, 36, '◀ 이전 군단', false, 16); button(turn(1), x + 290, 196, 258, 36, '다음 군단 ▶', false, 16);
    corpsGrid(corps, side, x + 24, 244, 128, 100, 4, sel); button(sort, x + 24, 572, 245, 42, '자동 정렬', false, 16);   // 명세 90
  }
  const at = !mobile && hoverId.startsWith(`roster:unit:${side}:`) ? +hoverId.split(':')[3] : sel, key = corps.units[at]; if (!key) return;   // 카드에 없는 능력치는 고른 사람(PC 는 가리킨 사람) 것만 정렬 버튼 옆에
  const g = corps.growth[at] || {}, st = shownStats(key, g), n = k => Math.round(st[k]), cls = namedRosterUnit(key) && Sim.growNodes(key, g.lv).pop(), body = `체력${n('maxHp')} 공격${n('atk')} 방어${n('df')}`, ward = `궁방${n('ad')} 술방${n('md')}`;
  [`${Sim.U[key].name} · ${cls ? cls.name : CATEGORY_NAME[Sim.unitCategory(key)]}${namedRosterUnit(key) ? '' : ' ' + gradeTag(Sim.validGrade(g.sg))}`, ...(mobile ? [body, ward] : [body + ' ' + ward])].forEach((t, i) => label(t, x + mb(281, 306), mb(583, 580) + i * mb(21, 29), i ? 13 : 14, i ? COLORS.silver : COLORS.gold, 'left', 296));
}
function rosterPager(x) {   // 오른쪽 목록이 한 쪽을 넘칠 때만
  const n = rosterPages(), y = mb(564, 566), h = mb(42, TOUCH); if (n < 2) return;
  button('roster:page:prev', mb(944, 930), y, mb(132, 160), h, '◀', false, 18); button('roster:page:next', mb(1096, 1102), y, mb(132, 160), h, '▶', false, 18); label(`${rosterPage + 1}/${n}쪽`, x + mb(606, 636), mb(126, 130), 15, COLORS.silver2, 'right');
}
function drawCorpsList() {   // 첫 화면 오른쪽: 다른 군단. 장수·병사를 골랐으면 보낼 곳이 된다 — 다른 도시 군단은 흐리게
  const here = roster[rosterSource], key = pickedKey(), x = mb(622, 626), N = rosterPer(), w = mb(582, 624);
  panel(x, mb(94, 108), mb(630, 648), mb(536, 552), key ? COLORS.gold : COLORS.silver2, 2, UI_STYLE.panel); label(key ? `${eulReul(Sim.U[key].name)} 보낼 군단 · ${stageById(here.at).name}에 있는 군단만` : '다른 군단', x + mb(24, 14), mb(126, 130), 20, COLORS.gold, 'left', 530);
  rosterRows().slice(rosterPage * N, rosterPage * N + N).forEach(({ c, index }, row) => {
    const bx = x + mb(24, 12), y = mb(146 + row * 51, 152 + row * 90), h = mb(47, TOUCH);
    button2(`roster:target:${index}`, bx, y, w, h, `${index + 1}군단  ${corpsName(c)} · ${stageById(c.at).name}`, `${c.units.filter(Boolean).length}/${Sim.ARMY_MAX}명 · ⚔${corpsPow(c)} · ${corpsPlan(c)}`, false, undefined, undefined, 80);
    drawUnitIcon(c.units[0], x + mb(556, 570), y + mb(3, 6), mb(42, 54), h - mb(6, 12)); if (key && !sameCity(c, here)) dimOver({ x: bx, y, w, h });
  });
  if (roster.length < 2) label('다른 군단이 없습니다.', x + mb(315, 324), 300, 17, COLORS.dim, 'center');
  button('roster:new', x + mb(24, 12), mb(564, 566), 280, mb(42, TOUCH), roster.length >= ROSTER_MAX ? '군단 보유 한도 100' : namedRosterUnit(key) ? `${Sim.U[key].name}의 새 군단` : '새 군단 생성', false, 16); rosterPager(x);
}
function drawItemList() {   // 장수 상세 → 장비 바꾸기의 오른쪽: 왼쪽에서 고른 장수의 장비. 누르면 바로 바뀐다 (명세 90 의 고르기 창을 대신한다)
  const corps = roster[rosterSource], slot = rosterDetailSlot, key = corps.units[slot], x = mb(622, 626), N = rosterPer(), bw = mb(287, 308);
  panel(x, mb(94, 108), mb(630, 648), mb(536, 552), COLORS.gold, 2, UI_STYLE.panel);
  if (!namedRosterUnit(key)) { label('이 군단에는 장비할 수 있는 장수가 없습니다.', x + mb(315, 324), 360, 18, COLORS.dim, 'center', 620); return; }
  const cur = (corps.growth[slot] || {}).item || null;
  commandSeal(x+mb(44,40),mb(136,149),'train',mb(2,3));
  label(`${Sim.U[key].name}의 장비`, x + 82, mb(126, 130), 20, COLORS.gold, 'left', 530); label(cur ? `${Sim.ITEMS[cur].name} — ${Sim.itemText(cur)}` : '장비 없음', x + 82, mb(156, 166), 15, cur ? COLORS.silver : COLORS.dim, 'left', 530);
  rosterRows().slice(rosterPage * N, rosterPage * N + N).forEach((k, i) => {
    const it = Sim.ITEMS[k], bx = x + mb(24, 12) + (i % 2) * (bw + 8), y = mb(178, 190) + Math.floor(i / 2) * mb(50, 90), h = mb(46, TOUCH), other = it && it.owner && it.owner !== key;
    button2(`roster:itemset:${slot}:${k || 'none'}`, bx, y, bw, h, it ? `${it.unique ? '★ ' : ''}${it.name} · ${other ? Sim.U[it.owner].name + ' 전용' : k === cur ? '장착 중' : `보유 ${campaign.items[k]}`}` : '장비 해제', it ? Sim.itemText(k) : '보유로 돌려놓기', k === cur);
    if(it){ctx.fillStyle=k===cur?COLORS.goldSel:it.unique?'#ac6c49':'#7f9e8b';ctx.fillRect(bx+bw-8,y+6,4,h-12);}
    if (other) dimOver({ x: bx, y, w: bw, h });
  });
  rosterPager(x);
}
function button2(id, x, y, w, h, line1, line2, on, col1 = COLORS.silver, col2 = COLORS.silver2, icon = 0) {   // 두 줄 버튼 (목록 칸). icon: 오른쪽 그림이 차지하는 폭
  drawButtonFace(x,y,w,h,on,false,!mobile && hoverId===id,pressId===id && T-pressT<.12);
  label(line1, x + 12, y + h * 0.32, 16, on ? COLORS.goldSel : col1, 'left', w - 24 - icon); if (line2) label(line2, x + 12, y + h * 0.7, 14, col2, 'left', w - 24 - icon);
  btns.push({ id, x, y, w, h });
}
function drawRoster() {
  const at = [mb(545, 490), mb(700, 668), mb(900, 866), mb(1095, 1074)], bw = [mb(145, 170), 190, mb(180, 200), mb(145, 190)], head = (id, i, text, on = false) => button(id, at[i], mb(25, 10), bw[i], tb(36), text, on, 16), units = roster[rosterSource].units;
  if (oneUnit() && !(rosterMode === 'equip' ? namedRosterUnit(units[rosterDetailSlot]) : units[rosterDetailSlot])) rosterDetailSlot = firstSlot(roster[rosterSource]);
  rosterPage = Math.max(0, Math.min(rosterPage, rosterPages() - 1));
  drawArtBackdrop(); panel(mb(18, 6), mb(16, 4), mb(1244, 1268), mb(54, 98), COLORS.gold, 3, UI_STYLE.panel);
  label({ equip: '장수 상세 · 장비', detail: '성장 · 장수 상세', exchange: '군단 편성 · 군단 간 교환' }[rosterMode] || '군단 편성', mb(42, 20), mb(43, 34), mb(27, 19), COLORS.gold, 'left', 460); label(`보유 ${roster.length} / ${ROSTER_MAX}군단`, mb(375, 20), mb(43, 76), mb(17, 12), COLORS.silver, 'left', 460);
  head('roster:back', 3, rosterMode === 'select' ? '전략으로' : rosterMode === 'equip' ? '장수 상세로' : rosterMode === 'detail' ? '성장으로' : '군단 선택');
  if (rosterMode === 'detail' && namedRosterUnit(units[rosterDetailSlot])) head('roster:equip', 2, '장비 바꾸기');   // 명세 130: 장수 상세 안의 한 단계
  corpsPanel(rosterSource, 'left');
  if (rosterMode === 'exchange') {
    corpsPanel(rosterTarget, 'right'); const ok = sameCity(roster[rosterSource], roster[rosterTarget]), col = ok ? COLORS.gold : '#ffb06a';
    label(ok ? '↔' : '×', 640, 340, 28, col, 'center'); if (!ok) ['다른', '도시'].forEach((t, i) => label(t, 640, 372 + i * 24, 14, col, 'center'));
  } else ({ equip: drawItemList, detail: drawHeroInfo }[rosterMode] || drawCorpsList)();
  panel(mb(18, 6), 666, mb(1244, 1268), mb(38, 50), UI_STYLE.border, 1, 'rgba(0,0,0,.35)'); label(campaign.notice || ROSTER_HINT, VW / 2, mb(685, 691), 16, COLORS.silver, 'center', 1240);
}
// 미니맵 (우측 상단): 지형 축소도 + 아군(파랑)·적군(빨강) 점 + 현재 화면 사각형. 누르거나 끌면 그 위치를 4초 둘러본다 (look).
function drawMinimap() {
  const mh = mobile ? 190 : 150, mw = Math.round(mh * Sim.MW / Sim.MH), mx = VW - mw - 6, my = mobile ? 6 : TB_H + 6, k = mw / WW; mini = { x: mx, y: my, w: mw, h: mh, k };
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 0.92; ctx.drawImage(terrain.mini || terrain, mx, my, mw, mh); ctx.globalAlpha = 1; ctx.strokeStyle = COLORS.goldTrim; ctx.lineWidth = 2; ctx.strokeRect(mx,my,mw,mh);
  for (const g of S.map.gateList || []) if (gateWorn(g) !== 4) { const pad = g.hp > 0 ? 0 : Sim.GATE.fall; ctx.fillStyle = g.hp > 0 ? '#c07a35' : '#8f8263'; ctx.fillRect(mx + (g.x0 - pad) * TILE * k, my + g.y0 * TILE * k, (g.x1 - g.x0 + 1 + pad * 2) * TILE * k, TILE * 2 * k); }   // 닫힌 성문 / 무너진 자리
  for (const e of S.units) if (alive(e)) { ctx.fillStyle = e.team === 'player' ? '#4fb0ff' : '#ff5a4a'; const s = e.isLeader ? 4 : 2.5; ctx.fillRect(mx + e.x * k - s / 2, my + e.y * k - s / 2, s, s); }
  const c = ctrlOf(); if (c && alive(c)) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 1.5; ctx.strokeRect(mx + c.x * k - 3.5, my + c.y * k - 3.5, 7, 7); }
  ctx.beginPath(); ctx.rect(mx, my, mw, mh); ctx.clip(); ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 1.5; ctx.strokeRect(mx + cam.x * k, my + cam.y * k, VPW / Z() * k, vh / Z() * k); ctx.restore();
}
function draw() { drawScene(); if (heroLine && state !== 'play') drawHeroLine(); if (soundOpen) drawSoundPanel(); }
function drawScene() {
  btns = []; mini = null;
  if ((state === 'title' || state === 'map' || state === 'roster') && custodyOpen()) { drawCustody(); drawStratPractice(); return; }
  if (state === 'title') { drawTitle(); return; }
  if (state === 'map') { drawStageMap(); drawStratPractice(); return; }
  if (state === 'roster') { drawRoster(); drawStratPractice(); return; }
  if(!battleArtOk()){ctx.fillStyle=COLORS.ink;ctx.fillRect(0,0,VW,VH);label(BATTLE_ART.error?'전투 이미지를 불러오지 못했습니다':'전투 이미지를 불러오는 중',VW/2,300,30,COLORS.gold,'center');label(BATTLE_ART.error?'연결을 확인한 뒤 화면을 누르거나 Enter로 다시 시도하세요.':'잠시만 기다려 주세요.',VW/2,360,22,COLORS.silver,'center');return;}
  layout(); clampCam(); const mobileSelect = mobile && selectMode && !menuOpen && !S.over;
  ctx.fillStyle = COLORS.ink; ctx.fillRect(0, 0, VW, VH);
  drawWorld();
  if (mobile) {
    if (!mobileSelect) { drawToolbarMobile(); drawMobileStatus(); drawMobileSide(); drawStick(); drawActionsMobile(); if (unitListOpen) drawUnitList(); }
  } else { drawToolbar(); drawLeftPanel(); drawSpellPanel(); drawPad(); drawTable(); }
  if (!mobileSelect) drawMinimap();
  if (S.auto && !mobileSelect) label('자동 전투', VW - 10, (mini ? mini.y + mini.h : TB_H) + 20, 18, COLORS.gold, 'right');
  if (tutorialBattle && !S.over && tutorialStep < 0) drawTutorialBanner();
  if (S.t < 14 && !S.over && !mobileSelect && !tutorialBattle) {
    if (mobile) {
      // 등장 대형 위를 덮지 않도록 시스템 버튼과 미니맵 사이에 둔다.
      const x=632, w=(mini?.x ?? VW)-x-8;
      panel(x,4,w,TOUCH,UI_STYLE.border,1,UI_STYLE.glass);
      label('왼쪽을 끌어 이동 · 적과 맞닿으면 공격',x+w/2,30,17,COLORS.silver,'center',w-16);
      label('오른쪽 버튼으로 특수기·술법 사용',x+w/2,64,17,COLORS.goldSel,'center',w-16);
    } else label('숫자패드(또는 WASD+QEZC)로 조작 캐릭터 이동 · 적에게 부딪치면 공격 · Space 특수기/술법', LEFT_W + VPW / 2, TB_H + vh - 16, 16, COLORS.silver2, 'center');
  }
  if (tutorialStep >= 0) { drawTutorial(); return; }
  if (S.events.length) { drawEvent(S.events[0]); return; }
  if (selectMode && !menuOpen && !S.over) drawSelectUI();
  if (menuOpen) drawMenu();
  if (supportOpen) drawSupport();
  if (formOpen) drawFormation();
  if (tutorialBattle && S.over) { const sec = Math.round(S.t); drawOverlay(S.over === 'win' ? '훈 련 완 료' : '패 배', [S.over === 'win' ? '연습 전투입니다. 기록·경험치·전리품은 반영되지 않습니다.' : '같은 편성으로 다시 도전할 수 있습니다. (연습이라 기록은 반영되지 않습니다)', `${sec}초`, S.over === 'win' ? '아래 [전략 화면으로] 버튼 (R 키)' : '아래 [다시 도전] 버튼 (R 키)'], S.over === 'win' ? COLORS.gold : COLORS.danger); }
  else if (S.over === 'win') drawOverlay('승 리', [`${!campaign.battle ? '적 군단을 모두 물리쳤다!' : isField(campaign.battle) ? campaign.battle.name + '에서 이겼다!' : campaign.invasion || isAllyCity(campaign.battle) ? campaign.battle.name + ' 방어에 성공했다!' : eulReul(campaign.battle.name) + ' 점령했다!'}`, `${Math.round(S.t)}초 · 레벨업 ${S.stats.levelups}`, '아래 [전략 화면으로] 버튼 (R 키)'], COLORS.gold);
  else if (S.over === 'lose') drawOverlay('패 배', [S.overWhy === 'retreat' ? '전군이 후퇴하여 전투에서 패배했다…' : S.overWhy === 'timeout' ? '시간이 다 되어 군을 물렸다…' : '출전 병력이 전투를 계속할 수 없다…', `${Math.round(S.t)}초 · 진 전투라 경험치는 절반`, '아래 [전략 화면으로] 버튼 (R 키)'], COLORS.danger);
  else if (paused && !menuOpen) drawOverlay('일시정지', [mobile ? '화면을 탭하면 계속' : 'P 로 계속'], COLORS.silver);
}

// 진형 (명세 139): 마주 선 적 군단과의 유불리 (1 유리 · 0 보통 · -1 불리). 돌격 명령 중에는 쐐기만 효과가 있다
const formVs = (A, f = A.formation) => { const foe = Sim.facing(S, A); return foe && (A.order !== 'charge' || f === 'wedge') ? Sim.formEdge(f, foe.formation) : 0; };
const formMark = v => v > 0 ? ' ▲' : v < 0 ? ' ▼' : '';
const FORM_TIP = { block: '유리한 상대도 불리한 상대도 없습니다.', line: '화살과 측면 공격이 강합니다. 호위에 강합니다.', wedge: '맞붙은 뒤 ' + Sim.FORM.rush.time + '초 동안 강하게 밀어붙입니다. 횡대에 강합니다.', guard: '피해를 덜 받고 밀리지 않습니다. 쐐기에 강합니다.' };
function drawFormation() {
  const A = army(), foe = Sim.facing(S, A), w = mb(620, 940), rh = mb(56, TOUCH), h = mb(142, 176) + 4 * (rh + 8), x = (VW - w) / 2, y = (VH - h) / 2, fs = mb(16, 21);
  ctx.fillStyle = UI_STYLE.scrim; ctx.fillRect(0, 0, VW, VH); panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label(mobile ? '진형 고르기' : '진형 고르기 (G)', x + 20, y + mb(28, 34), mb(20, 24), COLORS.gold); label(foe ? `상대: ${foe.name} · ${FORMATION_NAME[foe.formation]}` : '마주 선 적이 없습니다.', x + 20, y + mb(56, 72), fs, COLORS.silver, 'left', w - mb(130, 200));
  button('form:close', x + w - mb(96, 160), y + 10, mb(84, 150), mb(34, TOUCH - 10), '닫기', false, fs);
  Object.keys(FORMATION_NAME).forEach((f, i) => {
    const v = formVs(A, f), ry = y + mb(76, 100) + i * (rh + 8), id = 'form:' + A.id + ':' + f;
    drawButtonFace(x + 16, ry, w - 32, rh, f === A.formation, false, !mobile && hoverId === id); btns.push({ id, x: x + 16, y: ry, w: w - 32, h: rh });
    label(FORMATION_NAME[f], x + 34, ry + rh / 2, fs + 4, f === A.formation ? COLORS.goldSel : COLORS.silver); label(FORM_TIP[f], x + mb(110, 150), ry + rh / 2, fs, COLORS.silver2, 'left', w - mb(230, 310));
    label(v > 0 ? '유리 ▲' : v < 0 ? '불리 ▼' : '보통', x + w - 34, ry + rh / 2, fs, v > 0 ? COLORS.heal : v < 0 ? COLORS.danger : COLORS.dim, 'right');
  });
  label(`바꾸는 ${Sim.FORM.set}초 동안은 효과가 없고 피해를 더 받습니다. 돌격 명령 중에는 쐐기만 효과가 있습니다.`, x + w / 2, y + h - mb(30, 32), mb(14, 18), COLORS.silver2, 'center', w - 40);
}

const DROP_NAME = { rock: '낙석', oil: '기름' }, canDrop = () => S.attacker === 'enemy' && !!S.map.gateList;   // 명세 143
function dropText(k) { const why = Sim.dropGate(S, k).why; return [why === '준비 중' ? Math.ceil(S.dropAt - S.t) + '초' : why && why !== '적 없음' ? why : S.drops[k] + '회', !!why]; }
function drawDrop(f) {   // 낙석·끓는 기름: 성벽 위에서 성문 앞으로 떨어진다
  const t = f.max - f.t, n = 11, rand = i => (Math.sin(i * 91.7 + f.x) * 43758.5 % 1 + 1) % 1; ctx.save();
  for (let i = 0; i < n; i++) {
    const x = f.x - f.w / 2 + (i + .5) / n * f.w + (rand(i) - .5) * 14, y = f.y + (rand(i + 20) - .5) * TILE * 1.6;
    if (f.kind === 'rock') {
      const d = t - rand(i + 40) * .15, fall = Math.min(1, Math.max(0, d) / .3), r = 6 + rand(i + 60) * 6, up = (1 - fall * fall) * 90 + (fall === 1 ? Math.max(0, Math.sin((d - .3) * 9)) * 7 : 0); if (d < 0) continue;
      ctx.globalAlpha = Math.min(1, f.t * 5); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - r, y + r * .5, r * 2, 4);
      ctx.fillStyle = '#2c2a30'; ctx.beginPath(); for (let k = 0; k < 7; k++) ctx.lineTo(x + Math.cos(k * .9 + i) * r, y - up + Math.sin(k * .9 + i) * r * .85); ctx.fill();
      ctx.fillStyle = '#8d8478'; ctx.beginPath(); for (let k = 0; k < 7; k++) ctx.lineTo(x - 1 + Math.cos(k * .9 + i) * r * .75, y - up - 2 + Math.sin(k * .9 + i) * r * .6); ctx.fill();
    } else {
      const fall = Math.min(1, t / .35), a = Math.min(1, f.t * 1.5); ctx.globalAlpha = a;
      if (t < .5) { ctx.fillStyle = '#c98a2e'; ctx.fillRect(x - 2, y - 95 + fall * 55, 5, 40); }
      if (fall < 1) continue; const h = 11 + Math.sin(t * 11 + i * 2.1) * 5 + rand(i) * 6;
      ctx.fillStyle = 'rgba(40,20,12,.6)'; ctx.beginPath(); ctx.ellipse(x, y + 4, 15, 6, 0, 0, TAU); ctx.fill();
      for (const [c, k] of [['#e2572b', 1], ['#ffb23e', .62], ['#fff0a8', .3]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 7 * k, y + 4); ctx.quadraticCurveTo(x - 7 * k, y - h * k * .5, x + Math.sin(t * 9 + i) * 3, y - h * k * 1.6); ctx.quadraticCurveTo(x + 7 * k, y - h * k * .5, x + 7 * k, y + 4); ctx.fill(); }
    }
  }
  ctx.restore();
}
function drawSupport() {
  const list = [...supportArmies(), ...redeployArmies().map(A => ({ re: A }))], cols = mobile ? 2 : 1, rows = Math.max(1, Math.ceil(list.length / cols)), pitch = mobile ? 96 : 58, w = mobile ? 1100 : list.some(A => A.relief) ? 560 : 430, x = mobile ? (VW - w) / 2 : VW - w - 12, y = mobile ? 6 : TB_H + 10, h = (mobile ? 104 : 90) + rows * pitch - (mobile ? 0 : 0);
  panel(x, y, w, h, COLORS.gold, 3, UI_STYLE.panel);
  label('지원 요청', x + 18, y + (mobile ? TOUCH / 2 : 25), mobile ? 24 : 20, COLORS.gold);
  button('support:close', x + w - (mobile ? 170 : 82), y + (mobile ? 6 : 8), mobile ? 150 : 68, tb(34), '닫기', false, 15);
  if (!list.length) label('연결된 도시에서 참전 가능한 군단이 없습니다.', x + w / 2, y + (mobile ? 120 : 78), 17, COLORS.silver2, 'center', w - 40);
  const cw = mobile ? (w - 36) / 2 : w;
  list.forEach((A, i) => {
    const cx = mobile ? x + 12 + (i % 2) * (cw + 12) : x, yy = y + (mobile ? 100 : 52) + Math.floor(i / cols) * pitch;
    if (A.re) {   // 명세 97 §1: 철수한 유닛 재출진 (철수 15초 뒤)
      const R = A.re, n = R.units.filter(u => !u.dead && u.out && u.retreated).length, wait = redeployWaitOf(R);
      const accent=wait>0?COLORS.gold:COLORS.heal;
      panel(cx+4,yy+1,cw-8,mobile?TOUCH-2:54,accent,1,UI_STYLE.button);
      ctx.fillStyle=accent;ctx.fillRect(cx+5,yy+2,4,mobile?TOUCH-4:52);
      label('철수 병력 · '+n+'명',cx+18,yy+mb(16,24),14,accent);
      label(R.name,cx+18,yy+mb(37,58),mb(16,19),COLORS.silver,'left',cw-196);
      button('redeploy:' + R.id, cx + cw - (mobile ? 166 : 150), yy + (mobile ? 0 : 7), mobile ? 156 : 132, tb(42), wait > 0 ? `대기 ${Math.ceil(wait)}초` : '재출진', false, 17, { off: wait > 0 });
      return;
    }
    const wait = Sim.reliefWait(S, A), groups = S.armies.filter(B => B.team === 'player' && B.support && B.corps === A.corps), corps = roster.find(c => c.id === A.corps);
    if (mobile) panel(cx, yy, cw, TOUCH, UI_STYLE.border, 1, UI_STYLE.button);
    label(`${corps ? corpsName(corps) : A.name} · ${groups.reduce((n, B) => n + B.units.filter(u => !u.dead).length, 0)}명`, cx + (mobile ? 12 : 18), yy + (mobile ? TOUCH / 2 : 24), mobile ? 19 : 16, COLORS.silver, 'left', mobile ? cw - (A.relief ? 350 : 190) : undefined);
    if (A.relief) button('support:in:' + A.id, cx + cw - (mobile ? 330 : 290), yy + (mobile ? 0 : 7), mobile ? 156 : 132, tb(42), '입성', false, 17);   // 바로 성 안으로 / 기다렸다가 적의 뒤로
    button('support:' + A.id, cx + cw - (mobile ? 166 : 150), yy + (mobile ? 0 : 7), mobile ? 156 : 132, tb(42), !A.relief ? '참전' : wait > 0 ? `후방 ${Math.ceil(wait)}초` : '후방', false, 17, { off: wait > 0 });
  });
}

// ---------- 명령 ----------
function mark(x, y, col) { marks.push({ x, y, col, t: 0.7 }); }
function floatText(u, s, col) { S.texts.push({ x: u.x, y: u.y - 60, s, col, t: 1 }); }
function confirmSelect() {   // 확정: 보던 적이 있으면 군단이 그 적을 집중 공격, 전투 재개
  if (selTarget && alive(selTarget)) { Sim.focus(S, army(), selTarget); mark(selTarget.x, selTarget.y, COLORS.danger); if (tutorialBattle) tutorialBattle.flags.focus = true; }
  selTarget = null; selectMode = false;
}
function cancelSelect() { selTarget = null; selectMode = false; }   // 취소(Esc): 지시 없이 재개
function beginSelect() { if (SHOW.pauseSel && !S.over && !menuOpen) selectMode = true; }
function pick(u) { if (!u || !alive(u) || u.team !== 'player' || u.army.ally) return;   // 동맹 군단은 조작할 수 없다
  look = null; armyIdx = u.army.id; Sim.setCtrl(S, u.army, u); selTarget = null; beginSelect(); }
function cycleUnit(dir) {
  const list = army().units.filter(alive); if (!list.length) return;
  const i = list.indexOf(ctrlOf()); pick(list[i < 0 ? 0 : (i + dir + list.length) % list.length]);
}
function act() { const u = ctrlOf(); if (u && Sim.action(S, u)) { if (tutorialBattle) tutorialBattle.flags.act = true; } else if (u) floatText(u, u.spells.length ? (S.lock.player > 0 ? '술법 잠금' : '사용 불가') : '준비중', '#cfd3e6'); }
function useCommand(id, A = army()) {
  if (id === 'left' || id === 'right') { const u = A === army() ? ctrlOf() : null; if (Sim.flankOrder(S, A, id === 'left' ? -1 : 1, u)) { if (tutorialBattle) tutorialBattle.flags.order = true; } else if (u) floatText(u, '우회할 수 없음', '#cfd3e6'); return; }
  if (['charge', 'stop', 'retreat', 'idle'].includes(id)) { const before = A.order; Sim.armyOrder(S, A, id, A === army() ? ctrlOf() : null); if (tutorialBattle && A.order !== before) tutorialBattle.flags.order = true; return; }
  if (id === 'switch') { if (!Sim.switchClass(S, A)) { const u = ctrlOf(); if (u) floatText(u, '전환할 병종 없음', '#cfd3e6'); } return; }   // 명세 97 §8 병종 전환
  if (id === 'act') act(); else if (id === 'auto') { if (!tutorialBattle) Sim.setAuto(S, !S.auto); }   else if (id === 'support') supportOpen = !supportOpen; else if (id === 'menu') menuOpen = true;   // 연습 전투는 직접 조작을 배우는 곳이라 자동 전투를 막는다
}
function pickFormation(A, f) { A.formSet = true; formOpen = false; if (f !== A.formation) Sim.setFormation(A, f); }
const ROSTER_HINT = '장수나 병사를 고른 뒤 옮길 칸이나 같은 도시의 군단을 누르세요. 군단만 누르면 두 군단을 나란히 봅니다.';
const VIEW_HINT = { equip: '왼쪽에서 장수를, 오른쪽에서 장비를 누르면 바로 바뀝니다. ◀ ▶ 로 다른 군단의 장비도 바꿉니다.', detail: '왼쪽에서 장수를 선택하면 상세 정보와 병종 성장이 나옵니다. 장비는 위의 장비 바꾸기, 다른 군단은 ◀ ▶ 입니다.' };
const pickedCorps = () => roster[rosterPick.side === 'left' ? rosterSource : rosterTarget], pickedKey = () => rosterPick && pickedCorps().units[rosterPick.slot];
function pickRosterUnit(side, slot) {
  const to = roster[side === 'left' ? rosterSource : rosterTarget], key = to.units[slot];
  if (!rosterPick) {
    if (!key) { campaign.notice = '빈 칸입니다. 옮길 장수나 병사를 먼저 고르세요.'; return; }
    rosterPick = { side, slot }; campaign.notice = `${Sim.U[key].name} 선택 — ${rosterMode === 'select' ? '같은 군단의 칸(자리 바꾸기), 같은 도시의 군단(보내기)' + (namedRosterUnit(key) ? ', 새 군단(군단장)' : '') : sameCity(roster[rosterSource], roster[rosterTarget]) ? '바꿀 칸' : '두 군단이 다른 도시에 있어 같은 군단 안에서 바꿀 칸'}을 고르세요.`; return;
  }
  if (rosterPick.side === side && rosterPick.slot === slot) { rosterPick = null; campaign.notice = '선택을 취소했습니다.'; return; }
  moveRosterUnit(to, slot);
}
function moveRosterUnit(to, b) {   // 명세 107: 고른 칸을 to 의 b 칸과 맞바꾸고 군단장 자리를 챙긴다. 옮기지 못하면 그대로 두고 이유를 알린다 → 옮겼으면 true
  const from = pickedCorps(), a = rosterPick.slot, key = from.units[a], other = to.units[b], op = to.id + ':' + b, sides = [from, to], names = sides.map(corpsName), led = sides.map(c => c.units.some(namedRosterUnit));
  if (!sameCity(from, to)) { campaign.notice = apartNote(from, to); return false; }   // 명세 109
  const swap = () => { [from.units[a], to.units[b]] = [to.units[b], from.units[a]]; [from.growth[a], to.growth[b]] = [to.growth[b], from.growth[a]]; };
  if (from === to && (a === 0 && !namedRosterUnit(other) || b === 0 && !namedRosterUnit(key))) { campaign.notice = '군단장 칸에는 장수를 두어야 합니다. 다른 장수와 자리를 바꾸세요.'; return false; }
  swap(); let gone = '';
  const i = sides.findIndex((c, k) => led[k] && c !== roster[rosterNew] && c.units.some(Boolean) && !c.units.some(namedRosterUnit));
  if (i >= 0) {   // 마지막 장수가 떠나면 남은 병사는 흩어진다 — 같은 곳을 한 번 더 눌러야 실행
    const n = sides[i].units.filter(Boolean).length;
    if (rosterPick.sure !== op) { swap(); rosterPick.sure = op; campaign.notice = `${names[i]}에 장수가 남지 않습니다 — 한 번 더 누르면 병사 ${n}명이 흩어지고 군단이 해산됩니다.`; return false; }
    sides[i].units.fill(null); sides[i].growth.fill(null); gone = ` · ${names[i]} 해산`;
  }
  const up = [...new Set(sides)].map(fixCorpsLeader).filter(Boolean).map(n => ` · 새 군단장 ${n}`).join(''); rosterPick = null;
  campaign.notice = (from === to ? `${Sim.U[key].name} 자리를 바꿨습니다` : `${Sim.U[key].name} → ${names[1]}${other ? `, ${Sim.U[other].name} → ${names[0]}` : ''}`) + gone + up + '.'; return true;
}
function cycleRosterCorps(side, d) {   // 군단 칸의 ◀ ▶. 교환 화면에서는 반대쪽 군단을 건너뛴다
  if (rosterNew !== null) { campaign.notice = '새 군단은 장수를 배치하거나 [군단 선택]으로 돌아가 정리한 뒤 바꿀 수 있습니다.'; return; }
  const n = roster.length, pair = rosterMode === 'exchange', other = !pair ? null : side === 'left' ? rosterTarget : rosterSource; let cur = side === 'left' ? rosterSource : rosterTarget;
  if (cur === null || n < 2) return;
  for (let k = 0; k < n; k++) { cur = (cur + d + n) % n; if (cur !== other) break; }
  if (side === 'left') rosterSource = cur; else rosterTarget = cur;
  rosterPick = null; rosterPage = 0; rosterDetailSlot = firstSlot(roster[rosterSource]); if (pair) campaign.notice = pairNote();
}
function viewRosterUnit(slot) {   // 장비·상세 화면에서 볼 사람 고르기
  const key = roster[rosterSource].units[slot];
  if (!key) campaign.notice = '빈 칸입니다.'; else if (rosterMode === 'equip' && !namedRosterUnit(key)) campaign.notice = '병사는 장비를 쓰지 않습니다. 장수를 고르세요.';
  else { rosterDetailSlot = slot; rosterPage = 0; campaign.notice = VIEW_HINT[rosterMode]; }
}
function itemOptions(slot) {   // 이 장수의 장비 목록: 해제(null) · 지금 장비 · 보유 중인 것 (남의 전용 장비도 보이되 setItem 이 막는다)
  const corps = roster[rosterSource], cur = (corps.growth[slot] || {}).item || null; if (!namedRosterUnit(corps.units[slot])) return [];
  return [null, ...Object.keys(Sim.ITEMS)].filter(k => k === null || k === cur || (campaign.items[k] || 0) > 0);
}
function setItem(slot, next) {   // 장비를 바꾼다. 떼면 보유로 돌아간다
  const corps = roster[rosterSource], key = corps.units[slot], it = Sim.ITEMS[next]; if (!itemOptions(slot).includes(next)) return;
  if (it && it.owner && it.owner !== key) { campaign.notice = `${it.name}: ${Sim.U[it.owner].name} 전용입니다.`; return; }
  const g = corps.growth[slot] || (corps.growth[slot] = {}), cur = g.item || null; if (cur === next) return;
  if (cur) campaign.items[cur] = (campaign.items[cur] || 0) + 1; if (next) campaign.items[next]--; g.item = next;
  campaign.notice = next ? `${Sim.U[key].name} — ${it.name} 장착` : `${Sim.U[key].name}의 장비를 해제했습니다.`;
}
// 명세 90 B: 자동 정렬 — 군단장(1번 칸)은 그대로, 장수 → 병사(전열 검·창 → 궁 → 군사 → 기병, 같은 병종은 높은 등급부터) → 빈 칸
const SORT_CAT = { sword: 0, spear: 1, archer: 2, military: 3, cavalry: 4 }, SORT_SG = { B: 0, C: 1, D: 2, F: 3 };
function sortCorps(corps) {
  const items = corps.units.map((key, i) => ({ key, g: corps.growth[i] })).slice(1);
  const rank = ({ key, g }) => !key ? [3, 0, 0] : !Sim.U[key].generic ? [0, 0, 0] : [1, SORT_CAT[Sim.unitCategory(key)] ?? 5, SORT_SG[Sim.validGrade(g && g.sg)] ?? 9];
  const sorted = items.map((x, i) => ({ ...x, i, r: rank(x) })).sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.r[2] - b.r[2] || a.i - b.i);
  sorted.forEach((x, i) => { corps.units[i + 1] = x.key; corps.growth[i + 1] = x.g; });
}
function uiClick(id) {   // 군단 편성 조작 뒤에는 비어 버린 군단을 자동 해제한다
  if (id.startsWith('snd:')) { const [, k, d] = id.split(':'); if (k === 'close') soundOpen = false; else if (k === 'mode') SND.cycle(); else SND.volume(k, d === '+' ? 0.2 : -0.2); SND.play('ui'); return; }
  if (id === 'sound' || id === 'm:sound') { soundOpen = true; SND.play('ui'); return; }   // 명세 96: 로비·지도·전투 메뉴의 소리 버튼 (실습·팝업과 무관하게 언제나)
  if (state !== 'play' || id.startsWith('m:')) SND.play(id === 'campaign:end' ? 'turn' : /(^|:)(close|back|cancel|abandon|skip|pickback|report-close)$/.test(id) ? 'uiBack' : 'ui');
  const P = stratPractice; if (mobile && state === 'map' && T >= noticeUntil) { campaign.notice = ''; noticeSeen = ''; }   // 지난 토스트 글을 비워 같은 안내가 다시 나와도 띄운다 (QA 명세78 경미2)
  uiClickCore(id); if (state === 'roster' || id.startsWith('roster:')) autoDisbandEmpty();
  if (P && stratPractice === P) practiceAfter(id);
}
function uiClickCore(id) {
  if (id.startsWith('roster:itemset:')) { const [, , slot, k] = id.split(':'); setItem(+slot, k === 'none' ? null : k); return; }
  if (id === 'roster:sort' || id === 'roster:sort:right') {
    const ci = id === 'roster:sort' ? rosterSource : rosterTarget, c = roster[ci], seen = c.growth[rosterDetailSlot]; rosterPick = null; sortCorps(c); if (oneUnit()) rosterDetailSlot = Math.max(0, c.growth.indexOf(seen));   // 보고 있던 사람을 따라간다
    campaign.notice = `${ci + 1}군단을 정렬했습니다 — 군단장 · 장수 · 검 · 창 · 궁 · 군사 · 기병 순 (같은 병종은 높은 등급부터)`; return;
  }
  if (aiRelationsOpen) { if (id === 'campaign:relations:close') aiRelationsOpen = false; return; }
  if (id === 'campaign:relations') { if (T - heroCloseT < 0.4) return; if (scoutView || diplomacyView || factionStatusOpen) aiRelationsOpen = true; return; }
  if (id === 'campaign:opt:news') id = 'campaign:news'; else if (id === 'campaign:opt:move') id = 'campaign:movemode';   // 턴 진행 중 팝업의 토글 버튼은 지도 패널 토글과 같다
  if (id === 'spr:next') { practiceNext(); return; }
  if (stratPractice && state !== 'title' && !practiceAllows(id)) { stratPractice.denyT = T; return; }   // 허용 목록 밖 버튼은 배너만 깜박인다 (명세 76)
  if ((state === 'map' || state === 'roster') && custodyOpen() && !id.startsWith('custody:') && id !== 'campaign:movemode' && id !== 'campaign:news') return;
  if (id === 'campaign:help') { if (mapFree()) { stratTutStep = 0; stratTutToc = true; } return; }
  if (id === 'campaign:factions') { if (mapFree()) factionStatusOpen = true; return; }
  if (id === 'campaign:factions:close') { factionStatusOpen = false; return; }
  if (id.startsWith('stut:')) { if (stratTutStep >= 0) stratTutNav(id.slice(5)); return; }
  if (id.startsWith('custody:')) {
    if (id === 'custody:report-close') { if (turnSummary) { turnSummary = null; inTurnFlow = false; } else campaign.custodyNews = []; custodyPage = 0; }
    else if (id === 'custody:prev') custodyPage = Math.max(0, custodyPage - 1);
    else if (id === 'custody:next') custodyPage++;
    else { const [, action, key] = id.split(':'); const p = campaign.prisoners.find(p => p.key === key); if (p && p.owner === playerFaction()) { const ok = custodyAction(key, action); speak(key, action === 'execute' ? 'die' : action === 'hold' ? 'hold' : ok ? 'join' : 'no'); } }
    return;
  }
  if (id === 'start-faction:back') { startFactionSelect = false; return; }
  if (id === 'title:new') { startNewFromTitle(); return; }
  if (id === 'title:load') { if (titleSaveStatus()!=='empty') saveSlotMode = 'load'; return; }
  if (/^start-faction:/.test(id)) { const faction = id.slice(14); if (PLAYABLE_FACTIONS.includes(faction)) { if (TUTORIAL_BATTLE.on) { resetCampaignData(faction); resetTransientUi(); titleNotice = ''; startTutorialBattle(); } else { startNewGame(faction); beginStratIntro(); } } return; }   // 새 게임 첫 진입에만 전략 튜토리얼 (불러오기는 제외)
  if (id === 'campaign:save') { saveSlotMode = 'save'; return; }
  if (id === 'campaign:load') { saveSlotMode = 'load'; return; }
  if (id === 'save-slot:close') { saveSlotMode = null; return; }
  if (/^save-slot:[1-3]$/.test(id)) {
    const slot = +id.slice(10), mode = saveSlotMode;
    if(mode==='load' && slotPreview(slot).status==='empty') return;
    saveSlotMode = null;
    if (mode === 'new') { activeSaveSlot = slot; startFactionSelect = true; }
    else if (mode === 'save') { if (!canManualSave()) campaign.notice = '저장은 전략 화면에서 이동·교전 처리가 끝난 뒤에만 할 수 있습니다.'; else { campaign.notice = `${slot}번 슬롯에 ${campaign.turn}턴 원정을 저장했습니다.`; if (!saveCampaign(slot, true)) campaign.notice = '저장하지 못했습니다. (브라우저 저장 공간을 확인하세요)'; } }
    else if (mode === 'load' && loadGame(slot) && state === 'map') campaign.notice = `${slot}번 슬롯의 ${campaign.turn}턴 원정을 불러왔습니다.`;
    return;
  }
  if (id === 'campaign:roster') { moveMode = 'corps'; mapTool = null; state = 'roster'; rosterMode = 'select'; rosterPick = null; rosterSource = Math.max(0, Math.min(campaign.corps, roster.length - 1)); rosterPage = 0; campaign.notice = ROSTER_HINT; return; }   // 명세 89 R4: 지도에서 고른 군단부터 연다
  if (id === 'campaign:heroes') { mapTool = null; moveSelectOpen = false; heroView = { faction: playerFaction(), page: 0 }; campaign.notice = '세력별 전체 장수 정보를 확인합니다.'; return; }
  if (id === 'campaign:heroes:close') { heroView = null; heroCloseT = T; dropHint(); return; }
  if (/^campaign:heroes:faction:/.test(id)) { heroView = { faction: id.split(':').pop(), page: 0 }; return; }
  if (id === 'campaign:heroes:prev' || id === 'campaign:heroes:next') { const pages = Math.max(1, Math.ceil(FACTION_HEROES[heroView.faction].length / heroN())), d = id.endsWith('next') ? 1 : -1; heroView.page = (heroView.page + d + pages) % pages; return; }
  if (id === 'campaign:intel:continue') { const encounter = campaign.pendingEncounter; if (!encounter) return; if (encounter.guardDefense) { resolveGuardDefense(encounter); return; } if (encounter.unopposed) { enemyTakesCity(encounter.stage); if (encounter.stage.id === playerCapital()) { defeatCampaign(`${encounter.stage.name}이 함락되어 원정에 패배했습니다.`); return; } campaign.notice = `${encounter.stage.name}이 무방비로 함락되었습니다.`; finishMovementStep(); return; } encounter.intelSeen = true; campaign.notice = `${encounter.stage.name} 방어에 나설 군단을 선택하세요.`; saveCampaign(); return; }
  if (id === 'campaign:movement:skip') {   // 남은 적 군단 이동 안내를 건너뛴다 — 아군 이동·교전·팝업·아군 도시로 오는 이동은 남겨 반드시 알린다
    const keepFrom = campaign.movementPage + 1; campaign.movement = campaign.movement.filter((m, i) => i < keepFrom || moveConcerns(m));
    campaign.notice = '아군과 상호작용하지 않는 적 군단 이동 안내를 건너뛰었습니다.'; id = 'campaign:movement:close';
  }
  if (id === 'campaign:movement:close') { const encounter = movementEncounter(campaign.movement[campaign.movementPage]); if (state !== 'map') return; if (encounter && encounter.capture) { encounter.stage.owner = 'player'; resetCityGuards(encounter.stage, captureRatio(encounter.stage)); relocateCapitals(); const prize = captureReward(encounter.stage); campaign.notice = `${encounter.stage.name}을 무혈 점령했습니다.${captureNote(encounter.stage)}${prize ? ' 점령 보상: ' + prize + '.' : ''}`; if (!completeCampaignIfWon()) finishMovementStep(); return; } if (encounter) { campaign.pendingEncounter = encounter; campaign.responsePage = 0; campaign.notice = encounter.invasion ? (needsIntel(encounter) ? `${encounter.stage.name} 침공군 정보를 확인하세요.` : `${encounter.stage.name}에서 싸울 군단을 선택하세요.`) : soloAttack(encounter) ? `${encounter.stage.name} ${isField(encounter.stage) ? '야전' : '공격'} — ${isField(encounter.stage) ? '전투를 시작하거나 물러나세요' : '공격할지 포위할지 고르세요'}.` : `${encounter.stage.name}에서 공격할 군단을 선택하세요.`; saveCampaign(); return; } finishMovementStep(); return; }
  if (id === 'campaign:response:prev' || id === 'campaign:response:next') { const pages = Math.ceil(campaign.pendingEncounter.responders.length / respN()), d = id.endsWith('next') ? 1 : -1; campaign.responsePage = Math.max(0, Math.min(pages - 1, campaign.responsePage + d)); return; }
  if (id === 'campaign:response:abandon') { const encounter = campaign.pendingEncounter; if (encounter.invasion && sealed(encounter.stage, playerFaction())) { campaign.notice = `${encounter.stage.name}은(는) 포위되어 철수할 수 없습니다.`; return; } if (encounter.invasion) { if (encounter.stage.owner === 'player' && guardsAt(encounter.stage).length) { retreatAll(encounter.stage); resolveGuardDefense(encounter); return; } enemyTakesCity(encounter.stage); if (encounter.stage.id === playerCapital()) { defeatCampaign(`${encounter.stage.name} 방어를 포기하여 원정에 패배했습니다.`); return; } const moved = retreatAll(encounter.stage); campaign.notice = `${encounter.stage.name}${isField(encounter.stage) ? '에서 물러났다.' : ' 방어를 포기했다.'}${moved.length ? ' ' + moved.map(m => `${corpsName(m.c)} → ${m.back.name}`).join(', ') + ' 퇴각.' : ''}`; } else { const mover = roster[encounter.moverIndex]; if (mover) { backTo(mover, encounter.from); mover.target = null; } campaign.notice = isField(encounter.stage) ? `${encounter.stage.name}에서 싸우지 않고 물러났다.` : `${encounter.stage.name} 공격을 포기하고 철수했다.`; } finishMovementStep(); return; }
  if (id === 'campaign:response:siege') { if (campaign.pendingEncounter && chooseSiege(campaign.pendingEncounter)) finishMovementStep(); return; }
  if (/^campaign:response:\d+$/.test(id)) {
    const encounter = campaign.pendingEncounter, index = +id.slice(18), corps = roster[index]; if (!encounter || !encounter.responders.includes(index) || !corps) return;
    const from = encounter.invasion || index !== encounter.moverIndex ? corps.at : encounter.from; corps.at = encounter.stage.id; campaign.corps = index; campaign.at = encounter.stage.id; campaign.from = from; campaign.destination = corps.target; campaign.invasion = encounter.invasion; campaign.responsePage = 0; campaign.notice = `${corpsName(corps)}이 ${encounter.stage.name} ${isField(encounter.stage) ? '야전' : encounter.invasion ? '요격' : '공격'}에 나선다.`; startBattle(encounter.stage); return;
  }
  if (id === 'campaign:scout' || id === 'campaign:diplomacy') { const tool = id.slice(9); mapTool = mapTool === tool ? null : tool; moveSelectOpen = false; diplomacyView = null; moveMode = 'corps'; campaign.notice = mapTool ? (tool === 'scout' ? '정찰할 적 도시를 지도에서 고르세요 (빛나는 곳: 내 군단과 같거나 이어진 도시)' : '외교할 세력의 도시를 지도에서 고르세요 (빛나는 곳)') : ''; if (mapTool && !STAGES.some(st => mapPick(st))) { mapTool = null; campaign.notice = tool === 'scout' ? '정찰할 수 있는 적 도시가 없습니다 (내 군단과 같거나 이어진 적 도시가 없음).' : '외교할 수 있는 세력이 없습니다.'; } return; }
  if (id === 'campaign:scout:close') { scoutView = null; campaign.notice = ''; return; }
  if (id === 'campaign:train') { if (mapFree()) { mapTool = null; moveSelectOpen = false; moveMode = 'corps'; trainView = { page: 0, sel: new Set((campaign.training || []).map(t => t.k)), msg: '' }; } return; }
  if (id.startsWith('campaign:train:')) { if (trainView) trainClick(id.slice(15)); return; }
  if (id === 'campaign:recruit' || id === 'campaign:scheme') { if (mapFree()) { mapTool = null; moveSelectOpen = false; moveMode = 'corps'; recruitView = { tab: id === 'campaign:recruit' ? 'hire' : 'poison', page: 0, msg: '' }; } return; }
  if (id.startsWith('campaign:recruit:')) { if (recruitView) recruitClick(id.slice(17)); return; }
  if (id === 'campaign:econ') { econView = true; moveSelectOpen = false; return; }
  if (id === 'campaign:econ:close') { econView = false; dropHint(); return; }
  if (id === 'campaign:ally:help' && allyChoice) { const c = allyChoice; allyChoice = null; allyHelpIds = c.ids; startBattle(c.stage); return; }
  if (id === 'campaign:ally:retreat' && allyChoice) {
    const c = allyChoice; allyChoice = null; const corps = roster[campaign.corps], back = alliedBack(corps, c.stage); if (corps && back) corps.at = back.id;
    campaign.battle = null; campaign.invasion = false; campaign.at = corps ? corps.at : campaign.at; campaign.notice = `동맹 도시 ${c.stage.name}에서 ${back ? back.name : '이전 도시'}(으)로 퇴각했다.`;
    showDiplomacyResult('동맹군을 두고 퇴각', [`${corps ? corpsName(corps) : '군단'}이(가) ${c.stage.name}을 떠나 ${back ? back.name : '이전 도시'}(으)로 퇴각했습니다.`, '동맹군은 그 도시에 남아 싸웁니다.'], false); finishMovementStep(); return;
  }
  if (id === 'campaign:warn:ok' && warnMove) { const w = warnMove; warnMove = null; moveCampaign(w.id, true); moveMode = 'corps'; moveSelectOpen = true; return; }
  if (id === 'campaign:warn:cancel') { warnMove = null; moveMode = 'corps'; moveSelectOpen = true; campaign.notice = '이동 계획을 취소했습니다.'; return; }
  if (id === 'campaign:movemode') { campaign.moveMode = MOVE_MODES[(MOVE_MODES.indexOf(campaign.moveMode || 'skip') + 1) % MOVE_MODES.length]; campaign.notice = `턴 진행 중 적 군단 이동 안내: ${MOVE_NAME[campaign.moveMode]}${campaign.moveMode === 'skip' ? ' (아군과 상호작용하는 이동은 팝업으로 알린다)' : ''}`; saveCampaign(); return; }
  if (id === 'campaign:news') { campaign.newsMode = NEWS_MODES[(NEWS_MODES.indexOf(campaign.newsMode || 'important') + 1) % NEWS_MODES.length]; campaign.notice = `타 세력 소식: ${NEWS_NAME[campaign.newsMode]}`; saveCampaign(); return; }
  if (id === 'campaign:diplomacy:ok') { diplomacyResult = diplomacyQueue.shift() || null; return; }
  if (id === 'campaign:diplomacy:all') { diplomacyResult = null; diplomacyQueue = []; return; }
  if (id === 'campaign:diplomacy:close') { diplomacyView = null; dropHint(); return; }
  if (id.startsWith('campaign:diplomacy:tab:')) { diplomacyTab = id.slice(23) === 'raise' ? 'raise' : 'talk'; upliftSel = null; upliftPick = false; upliftPage = 0; return; }
  if (id.startsWith('campaign:diplomacy:opt:')) { upliftSel = id.slice(23); upliftPick = false; return; }
  if (id === 'campaign:diplomacy:page:prev' || id === 'campaign:diplomacy:page:next') { const pages = Math.ceil(upliftOptions(diplomacyView).length / mb(6, 4)); upliftPage = (upliftPage + (id.endsWith('next') ? 1 : pages - 1)) % pages; return; }
  if (id === 'campaign:diplomacy:do') { const f = diplomacyView, o = upliftOptions(f).find(x => x.id === upliftSel); if (!o || !o.ok) return; if (['envoy', 'hostage', 'return'].includes(o.id)) { upliftPick = true; upliftPickPage = 0; return; } if (runUplift(f, o.id)) upliftSel = null; return; }   // 비용이 나가는 행동은 선택 → [실행] 두 단계
  if (id === 'campaign:diplomacy:pickback') { upliftPick = false; return; }
  if (id === 'campaign:diplomacy:pickpage:prev' || id === 'campaign:diplomacy:pickpage:next') { const pages = Math.max(1, Math.ceil(upliftPickItems(diplomacyView).length / mb(6, 3))); upliftPickPage = (upliftPickPage + (id.endsWith('next') ? 1 : pages - 1)) % pages; return; }
  if (id.startsWith('campaign:diplomacy:pick:')) { if (runUplift(diplomacyView, upliftSel, id.slice(24))) { upliftPick = false; upliftSel = null; } return; }
  if (/^campaign:diplomacy:(ally|truce|war)$/.test(id)) { const f = diplomacyView, r = proposeDiplomacy(f, id.split(':')[2]); if (r.blocked) { diplomacyView = null; showDiplomacyResult('외교 실패', [`${f}군과 지금은 그 선택을 할 수 없습니다.`, r.blocked], false); } return; }   // 성립·거절 팝업은 proposeDiplomacy 가 띄운다
  if (id === 'campaign:move:pickback') { const ci = campaign.corps; mapTool = null; moveMode = 'corps'; moveSelectOpen = true; moveStep = !armyAct() && roster[ci] ? { ci, kind: 'act' } : null; campaign.notice = ''; return; }   // 명세 95: 지도에서 도시 고르기 → 행동 선택(출정은 군단 목록)으로
  if (id === 'campaign:sortie') {   // 군단 목록 → 지도. 지도에서 고르는 중이면 뒤로, 갈 수 있는 군단이 없으면 창을 열지 않고 알림만
    if (moveMode !== 'corps' && !moveSelectOpen) { uiClickCore('campaign:move:pickback'); return; }
    const ok = roster.map((c, i) => i).filter(i => !actWhy(roster[i])); if (!ok.length) { campaign.notice = '출정할 수 있는 군단이 없습니다.'; return; }
    moveFromCity = false; moveStep = null; moveAct = 'sortie'; mapTool = null; moveSelectOpen = true; moveMode = 'corps'; movePage = Math.floor((ok.includes(campaign.corps) ? campaign.corps : ok[0]) / listN()); campaign.notice = '출정할 군단을 고르세요.'; return;
  }
  if (id === 'campaign:move') { moveFromCity = false; moveStep = null; moveAct = 'menu'; mapTool = null; moveSelectOpen = true; moveMode = 'corps'; movePage = Math.floor(campaign.corps / listN()); campaign.notice = ''; return; }
  if (id.startsWith('campaign:army:')) { const k = id.slice(14); if (!moveSelectOpen) return; if (k === 'works' || k === 'menu') { moveAct = k; movePage = 0; return; } if (k.startsWith('page:')) { movePage = +k.slice(5); return; } if (k.startsWith('work:')) { const [, kind, city] = k.split(':'), s = stageById(city); if (s && buildWork(playerFaction(), s, kind)) saveCampaign(); return; } if (k === 'train' || k === 'roster') { uiClickCore('campaign:move:close'); uiClickCore('campaign:' + k); return; } if (k === 'grow') { uiClickCore('campaign:move:close'); openGrow(); } return; }
  if (id === 'campaign:move:close') { moveStep = null; moveSelectOpen = false; moveMode = 'corps'; moveAct = null; moveFromCity = false; dropHint(); return; }
  if (id === 'campaign:move:prev' || id === 'campaign:move:next') { const pages = Math.max(1, Math.ceil(roster.length / listN())), d = id.endsWith('next') ? 1 : -1; movePage = (movePage + d + pages) % pages; return; }
  if (/^campaign:move:\d+$/.test(id)) { const index = +id.slice(14), corps = roster[index]; if (!corps) return; moveFromCity = false; if (!combatReadyCorps(corps)) { campaign.notice = namedRosterUnit(corps.units[0]) ? '장수가 모두 부상을 입은 군단은 나을 때까지 움직일 수 없습니다.' : '군단장이 없는 군단은 편성 전까지 움직일 수 없습니다.'; return; } campaign.corps = index; campaign.at = corps.at; campaign.destination = corps.target; moveStep = { ci: index, kind: 'act' }; campaign.notice = `${corpsName(corps)}: 출정이나 대기를 고르세요.`; if (armyAct()) { uiClickCore('campaign:move:act:go'); if (moveStep && moveStep.kind === 'act') moveStep = null; } return; }   // 출정: 고른 군단을 바로 (못 하면 목록에 남는다)
  if (id === 'campaign:move:back') { if (moveFromCity || armyAct()) { uiClickCore('campaign:move:close'); return; } moveStep = null; return; }   // 명세 93·95: 행동 선택 → 군단 목록 (도시 선택 → 행동 선택은 campaign:move:pickback)
  if (id.startsWith('campaign:move:act:')) {
    const corps = moveStep && roster[moveStep.ci], k = id.slice(18); if (!corps) return;
    if (k === 'go') { if (actWhy(corps)) { campaign.notice = `${corpsName(corps)}: ${actWhy(corps)}`; return; } moveStep = null; moveMode = 'city'; moveSelectOpen = false; centerMap(); campaign.notice = `${corpsName(corps)}이 갈 곳을 지도에서 고르세요 (${shutIn(corps) ? '포위당함: 포위군만 칠 수 있음' : '어디든 가능, 붉은 곳은 공격'}).`; return; }
    if (k === 'wait') { corps.target = null; corps.siege = null; campaign.destination = null; moveStep = null; campaign.notice = `${corpsName(corps)}: 대기합니다.`; saveCampaign(); return; }
    return;
  }
  if (id === 'campaign:end') { if (stratPractice) { practiceEndTurn(); return; } mapTool = null; moveSelectOpen = false; moveMode = 'corps'; endCampaignTurn(); return; }
  if (id === 'roster:detail') { rosterMode = 'detail'; rosterPick = null; rosterDetailSlot = firstSlot(roster[rosterSource]); campaign.notice = VIEW_HINT.detail; return; }
  if (id === 'roster:equip') { if (rosterMode !== 'detail') return; rosterMode = 'equip'; rosterPage = 0; campaign.notice = VIEW_HINT.equip; return; }
  if (id.startsWith('roster:cycle:')) { cycleRosterCorps(id.split(':')[2], +id.split(':')[3]); return; }
  if (id === 'roster:back') {
    if (rosterMode === 'equip') { saveCampaign(); rosterMode = 'detail'; campaign.notice = VIEW_HINT.detail; return; }
    if (rosterMode === 'detail') { rosterMode = 'select'; state = 'map'; campaign.notice = ''; openGrow(); return; }   // 장수 상세는 군사 → 성장에서 들어온다 (명세 129)
    if (rosterMode === 'exchange') {
      if (rosterNew !== null && roster[rosterNew] && !roster[rosterNew].units.some(Boolean)) { roster.splice(rosterNew, 1); campaign.notice = '배치가 없어 새 군단 생성을 취소했습니다.'; }
      else campaign.notice = ROSTER_HINT;
      rosterNew = null; rosterTarget = null; rosterMode = 'select'; rosterPick = null; return;
    }
    const idle = roster.filter(c => !combatReadyCorps(c)).length;   // 장수를 모두 잃은 군단이 있어도 나갈 수 있다 (예전에는 이 화면에 갇혔다)
    state = 'map'; rosterPick = null; campaign.notice = '편성이 저장되었습니다.' + (idle ? ` 군단장이 없는 군단 ${idle}개는 움직일 수 없습니다.` : ''); saveCampaign(); return;
  }
  if (id.startsWith('roster:target:')) {   // 고른 장수가 있으면 그 군단의 빈 칸으로 보낸다. 빈 칸이 없으면 고른 채로 교환 화면을 연다
    const to = roster[+id.slice(14)], key = rosterMode === 'select' ? pickedKey() : null; if (key && !sameCity(to, pickedCorps())) { campaign.notice = apartNote(pickedCorps(), to); return; }
    const b = key ? to.units.findIndex((k, i) => !k && (i || namedRosterUnit(key))) : -1;
    if (b >= 0) { moveRosterUnit(to, b); return; }
    rosterTarget = +id.slice(14); rosterMode = 'exchange'; if (!key) rosterPick = null;
    campaign.notice = key ? `${corpsName(to)}은 가득 찼습니다. ${Sim.U[key].name} 자리와 바꿀 칸을 고르세요.` : pairNote(); return;
  }
  if (id === 'roster:new') {
    if (roster.length >= ROSTER_MAX) { campaign.notice = '군단은 최대 100개까지 보유할 수 있습니다.'; return; }
    const key = rosterMode === 'select' ? pickedKey() : null, home = roster[rosterSource].at, newId = Math.max(...roster.map(c => c.id)) + 1, c = { id: newId, name: `신규 군단 ${newId}`, at: home, target: null, units: Array(Sim.ARMY_MAX).fill(null), growth: Array(Sim.ARMY_MAX).fill(null) };
    if (key && !namedRosterUnit(key)) { campaign.notice = '병사는 군단장이 될 수 없습니다. 새 군단을 이끌 장수를 고르세요.'; return; }
    roster.push(c);
    if (key) { if (moveRosterUnit(c, 0)) { rosterPage = Math.floor(rosterRows().findIndex(t => t.c === c) / rosterPer()); campaign.notice = `${stageById(home).name}에 ${corpsName(c)}을 만들었습니다. 아군 도시에 머무는 동안 병사가 채워집니다.`; } else roster.pop(); return; }
    rosterTarget = roster.length - 1; rosterNew = rosterTarget; rosterMode = 'exchange'; rosterPick = null; campaign.notice = '새 군단을 편성 중입니다. 배치 없이 나가면 생성되지 않습니다.'; return;
  }
  if (id === 'roster:page:prev' || id === 'roster:page:next') { const pages = rosterPages(), d = id.endsWith('next') ? 1 : -1; rosterPage = (rosterPage + d + pages) % pages; return; }
  if (id.startsWith('roster:unit:')) { const [, , side, slot] = id.split(':'); if (oneUnit()) viewRosterUnit(+slot); else pickRosterUnit(side, +slot); return; }
  const tapAgain = id.startsWith('stage:') && (mapSel || (roster[campaign.corps] && roster[campaign.corps].at)) === id.slice(6);   // 이미 선택된(화면에 선택 표시된) 도시를 또 누름
  if (id.startsWith('stage:')) mapSel = id.slice(6);
  if (id.startsWith('stage:') && mapTool) { useMapTool(stageById(id.slice(6))); return; }
  if (id.startsWith('stage:') && moveMode === 'corps' && !stratPractice && stratTutStep < 0) {   // 명세 95 S2: 내 군단이 있는 도시를 누르면 그 군단의 명령 창 (한 군단이면 행동 선택부터)
    const here = roster.map((c, i) => i).filter(i => roster[i].at === id.slice(6) && combatReadyCorps(roster[i])), hint = '한 번 더 누르면 이곳 군단에 명령합니다.';   // QA 2026-12-07 O1: 첫 탭은 선택(도시 정보), 두 번째 탭이 명령 창
    if (!here.length) { if (campaign.notice === hint) campaign.notice = ''; }
    else if (!tapAgain) campaign.notice = hint;
    else { const ci = here.includes(campaign.corps) ? campaign.corps : here[0]; campaign.corps = ci; campaign.at = roster[ci].at; moveSelectOpen = true; moveAct = null; movePage = Math.floor(ci / listN()); moveStep = here.length === 1 ? { ci, kind: 'act' } : null; moveFromCity = here.length === 1; campaign.notice = here.length === 1 ? '' : `${stageById(id.slice(6)).name}에 군단 ${here.length}개 — 명령할 군단을 고르세요.`; }
    return;
  }
  if (id.startsWith('stage:')) { if (moveMode === 'city') { moveCampaign(id.slice(6), !!stratPractice); /* 도시를 고르면 군단 선택으로 돌아가 다음 군단을 이어서 지정 */ if (!warnMove) { moveMode = 'corps'; moveSelectOpen = true; movePage = Math.floor(campaign.corps / listN()); } } return; }   // 명세 95 F6: 도시 정보만 볼 때는 안내 문구를 띄우지 않는다
  if (id === 'tut:prev') { tutorialStep = Math.max(0, tutorialStep - 1); return; }
  if (id === 'tut:next') { if (tutorialStep >= TUT_LAST) finishTutorial(); else tutorialStep++;   return; }
  if (id === 'tut:skip') { if (!tutorialBattle) finishTutorial(); return; }
  if (id.startsWith('order:')) { const [, index, command] = id.split(':'); useCommand(command, S.armies[+index]); return; }
  if (id === 'support:close') { supportOpen = false; return; }
  if (id.startsWith('redeploy:')) { const A = S.armies[+id.slice(9)]; if (!A || redeployWaitOf(A) > 0) return; if (Sim.deployArmy(S, A, A.ctrl, true, true)) supportOpen = false; else S.events.push({ type: 'notice', team: 'player', text: '출진 구역이 가득 차 재출진할 수 없습니다. 아군이 자리를 비우면 다시 시도하세요.' }); return; }   // 명세 97 §1 와리가리
  if (id.startsWith('drop:')) { const k = id.slice(5), d = canDrop() && Sim.dropGate(S, k); if (d && !d.why) Sim.drop(S, d.g, k); return; }
  if (id.startsWith('support:')) { const inside = id.startsWith('support:in:'), A = S.armies[+id.slice(inside ? 11 : 8)]; if (!A || !inside && Sim.reliefWait(S, A) > 0) return; const groups = S.armies.filter(B => B.team === 'player' && B.support && B.corps === A.corps); let count = 0; for (const B of groups) count += (inside ? Sim.enterCity : Sim.deployArmy)(S, B, B.ctrl, true); if (count) { const corps = roster.find(c => c.id === A.corps); S.events.push({ type: 'notice', team: 'player', text: `아군 ${corps ? corpsName(corps) : A.name}이 참전했습니다.` }); supportOpen = false; } else S.events.push({ type: 'notice', team: 'player', text: '출진 구역이 가득 차 참전할 수 없습니다. 아군이 자리를 비우면 다시 시도하세요.' }); return; }
  if (id === 'form:close') { formOpen = false; return; }
  if (id.startsWith('form:')) { const [, i, f] = id.split(':'); if (f) pickFormation(S.armies[+i], f); else formOpen = !formOpen; return; }
  if (id === 'm:prevUnit' || id === 'm:nextUnit') { if (!menuOpen) cycleUnit(id === 'm:prevUnit' ? -1 : 1); return; }
  if (id === 'm:unitlist') { if (!menuOpen) unitListOpen = !unitListOpen; return; }
  if (id.startsWith('slot') || id.startsWith('col')) {
    const u = S.units.find(x => x.id === +id.replace(/\D/g, '')); if (!u || u.dead) return;
    const dbl = lastPortrait.id === u.id && T - lastPortrait.t < 0.4; lastPortrait = { id: u.id, t: T };
    if (alive(u)) { pick(u); if (dbl) snapCam(); unitListOpen = false; } return;
  }
  if (id.startsWith('cmd:')) { useCommand(id.slice(4)); return; }
  if (id.startsWith('spell:')) { const u = ctrlOf(); if (u) Sim.selectSpell(u, +id.slice(6)); return; }
  if (id === 'prev') cycleUnit(-1); else if (id === 'next') cycleUnit(1); else if (id === 'armyT') { armyIdx = nextCorps(); cancelSelect(); snapCam(); }
  else if (id === 'm:act') act();
  else if (id.startsWith('m:skill:')) { const u = ctrlOf(); if (u) { Sim.selectSpell(u, +id.slice(8)); act(); } }   // 스킬 버튼 = 선택 + 즉시 시전
  else if (id === 'm:speed') speedIdx = (speedIdx + 1) % SPEEDS.length; else if (id === 'm:pad') padVisible = !padVisible;
  else if (id === 'm:startorder') { const ks = Object.keys(START_ORDER_NAME); startOrder = ks[(ks.indexOf(startOrder) + 1) % ks.length]; try { localStorage.setItem('sgsp-start-order', startOrder); } catch (e) { /* 무시 */ } }
  else if (id === 'm:zoom') setZoom((zoomIdx + 1) % ZOOMS.length);   // 누를 때마다 한 단계 가까이, 끝에서 처음으로 ([ ] 키는 단계별 증감)
  else if (id === 'm:info') { selTarget = null; selectMode = true; }
  else if (id === 'm:pausesel') { SHOW.pauseSel = !SHOW.pauseSel; saveShow(); if (!SHOW.pauseSel) cancelSelect(); }
  else if (id === 'm:dmg') { SHOW.dmg = !SHOW.dmg; saveShow(); }
  else if (id === 'm:tutorial') { menuOpen = false; selectMode = false; tutorialStep = 0; }
  else if (id === 'm:mode') setMobile(!mobile);
  else if (id === 'm:status') { SHOW.status = !SHOW.status; saveShow(); }
  else if (id === 'm:compact') { tblCompact = !tblCompact; layout(); snapCam(); }
  else if (id === 'm:abil') { tblAbility = !tblAbility; layout(); snapCam(); }
  else if (id === 'm:auto') { if (!tutorialBattle) Sim.setAuto(S, !S.auto); } else if (id === 'm:restart') { if (tutorialBattle) { startTutorialBattle(true); return; } allyHelpIds = lastHelpIds.length ? lastHelpIds : null; startBattle(campaign.battle); } else if (id === 'm:close') menuOpen = false;
}
function mapClick(sx, sy, right) {   // 적을 클릭 = 군단이 그 적을 집중 공격, 아군을 클릭 = 그 캐릭터를 조작, 우클릭 = 집중 공격 해제
  const [wx, wy] = toWorld(sx, sy);
  if (right) { for (const u of army().units) if (u.order.type === 'attack') u.order = { type: army().order }; return true; }
  const hit = Sim.unitAt(S, wx, wy);
  if (hit && hit.team === 'enemy') { if (SHOW.pauseSel && !S.over && !menuOpen) { selTarget = hit; selectMode = true; } else { Sim.focus(S, army(), hit); mark(hit.x, hit.y, COLORS.danger); if (tutorialBattle) tutorialBattle.flags.focus = true; } } else if (hit) pick(hit);
  return !!hit;
}

// ---------- 입력 (포인터 이벤트: 마우스·터치 공용, 터치는 멀티터치 — 패드를 누른 채 다른 손가락으로 행동) ----------
function pos(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * VW / r.width, y: (e.clientY - r.top) * VH / r.height }; }
const inBtn = (b, x, y) => b.r ? Math.hypot(x - b.cx, y - b.cy) <= b.r + 6 : x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
function hitBtn(x, y) {
  const hit = [...btns].reverse().find(b => inBtn(b, x, y));
  if (!hit || !mobile || !hit.id.startsWith('stage:')) return hit;
  let best = hit, bd = Infinity;   // 모바일 도시 판정 영역(86×86)이 이웃과 겹치면 중심이 가까운 도시를 고른다
  for (const b of btns) if (b.id.startsWith('stage:') && inBtn(b, x, y)) { const d = Math.hypot(x - (b.x + b.w / 2), y - (b.y + b.h / 2)); if (d < bd) { bd = d; best = b; } }
  return best;
}
const padOf = id => { const [dx, dy] = id.slice(4).split(',').map(Number); return [dx, dy]; };
const STICK_R = 70, D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const inStickZone = (x, y) => mobile && x >= LEFT_W && x < VW * 0.5 && y > TB_H;   // 맹장전 방식: 상태창을 제외한 왼쪽 전장에 플로팅 조이스틱
function stickMove(x, y) {   // 손가락 위치 → 노브 위치(반지름 제한) + 8방향
  const dx = x - stick.ox, dy = y - stick.oy, d = Math.hypot(dx, dy), k = d > STICK_R ? STICK_R / d : 1; stick.kx = dx * k; stick.ky = dy * k;
  if (d > 10) stick.moved = true;
  stick.dir = d > 10 ? D8[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8] : null;
}
const refreshPad = () => { const v = [...padPtrs.values()]; padDir = stick && stick.dir ? stick.dir : v.length ? v[v.length - 1] : null; };
function goFullscreen() { try { const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (f && !document.fullscreenElement && !document.webkitFullscreenElement) { const p = f.call(d); if (p && p.catch) p.catch(() => {}); } const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) { /* 지원하지 않는 브라우저(iOS 사파리 등)는 무시 */ } }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  SND.unlock();   // 명세 96: 브라우저는 첫 입력 전에는 소리를 막는다
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  const p = pos(e), b = hitBtn(p.x, p.y); mouse.x = p.x; mouse.y = p.y; mouse.in = true;
  if (soundOpen) { const r = soundRect(); if (b && b.id.startsWith('snd:')) uiClick(b.id); else if (p.x < r.x || p.x >= r.x + r.w || p.y < r.y || p.y >= r.y + r.h) soundOpen = false; return; }
  if (heroLine && state !== 'play') { heroLine = null; return; }
  if (state === 'map' && b && b.id.startsWith('campaign:')) { pressId = b.id; pressT = T; }   // 명세 80 R5: 눌림 0.12초 (PC·모바일)
  if (mapTap && mapTap.pid !== e.pointerId) mapTap = null;   // 다른 손가락이 닿으면 도시 터치 취소
  if (e.pointerType === 'touch' && !mobile) setMobile(true);   // 터치가 감지되면 모바일 화면으로 전환
  if(state==='play'&&!battleArtOk()){if(BATTLE_ART.error)loadBattleArt(true);return;}
  if ((state === 'title' || state === 'map' || state === 'roster') && custodyOpen()) { if (b && (b.id.startsWith('custody:') || isTurnOpt(b.id))) uiClick(b.id); return; }
  if (state === 'title') { if (mobile) goFullscreen(); if (startFactionSelect) { if (b && (b.id.startsWith('start-faction:'))) uiClick(b.id); } else if (saveSlotMode) { if (b && b.id.startsWith('save-slot:')) uiClick(b.id); } else if (b && (b.id === 'title:new' || b.id === 'title:load' || b.id === 'sound')) uiClick(b.id); return; }
  if ((state === 'map' || state === 'roster') && custodyOpen()) { if (b && (b.id.startsWith('custody:') || isTurnOpt(b.id))) uiClick(b.id); return; }
  if (state === 'map' && stratTutStep >= 0) { if (b && b.id.startsWith('stut:')) uiClick(b.id); return; }   // 전략 튜토리얼 중에는 튜토리얼 버튼만
  if (state === 'map' && recruitView && !diplomacyResult) { const r = trainRect(); if (p.x < r.x || p.x >= r.x + r.w || p.y < r.y || p.y >= r.y + r.h) recruitView = null; else if (b && b.id.startsWith('campaign:recruit:')) uiClick(b.id); return; }
  if (state === 'map' && trainView && !diplomacyResult) { const r = trainRect(); if (p.x < r.x || p.x >= r.x + r.w || p.y < r.y || p.y >= r.y + r.h) trainView = null; else if (b && b.id.startsWith('campaign:train:')) uiClick(b.id); return; }   // 명세 83 R8: 팝업 밖(어두운 배경)을 누르면 닫힘, 안 빈 곳은 무시. 뒤의 도시·지도는 반응하지 않는다
  if (state === 'map' && mapFree()) { if (inMapMini(p)) { mapDrag = { id: e.pointerId, mini: true }; miniJump(p); return; } if (!b && p.x < MAP_VW) { mapDrag = { id: e.pointerId, x: p.x, y: p.y, cx: mcam.x, cy: mcam.y }; return; } }   // 지도: 미니맵을 누르면 그 위치로, 빈 곳을 끌면 지도가 움직인다 (도시 버튼은 pointerdown 한 번에 동작)
  if (state === 'map' && b && isTurnOpt(b.id) && (diplomacyResult || campaign.movement.length || turnSummary)) { uiClick(b.id); return; }   // 턴 진행 중 팝업의 이동·소식 토글
  if (state === 'map' || state === 'roster') { if (saveSlotMode) { if (b && b.id.startsWith('save-slot:')) uiClick(b.id); return; } const response = campaign.pendingEncounter; if (state !== 'map' || (warnMove ? b && b.id.startsWith('campaign:warn:') : allyChoice ? b && b.id.startsWith('campaign:ally:') : diplomacyResult ? b && (b.id === 'campaign:diplomacy:ok' || b.id === 'campaign:diplomacy:all') : response ? b && (b.id.startsWith('campaign:response:') || b.id.startsWith('campaign:intel:')) : campaign.movement.length ? b && b.id.startsWith('campaign:movement:') : diplomacyView ? b && (b.id.startsWith('campaign:diplomacy:') || b.id.startsWith('campaign:relations')) : heroView ? b && b.id.startsWith('campaign:heroes:') : econView ? b && b.id === 'campaign:econ:close' : scoutView ? b && (b.id.startsWith('campaign:scout:') || b.id.startsWith('campaign:relations')) : factionStatusOpen ? b && (b.id.startsWith('campaign:factions') || b.id.startsWith('campaign:relations') || b.id === 'campaign:heroes') : !moveSelectOpen || b && (b.id.startsWith('campaign:move:') || b.id.startsWith('campaign:army:')))) { if (b) { if (mobile && b.id.startsWith('stage:')) { if (!mapDrag && p.x < MAP_VW) mapTap = { id: b.id, pid: e.pointerId, x: p.x, y: p.y, cx: mcam.x, cy: mcam.y }; } else uiClick(b.id); } } return; }   // 모바일 도시는 손을 뗄 때 선택(끌면 지도 이동) — 명세 78 M3
  if (tutorialStep >= 0) { if (b && b.id.startsWith('tut:')) uiClick(b.id); return; }
  if (S.events.length) { advanceBattleEvent(); return; }
  if (S.over) { if (b && b.id.startsWith('rep:')) { if (b.id === 'rep:log') { repLog = !repLog; repPage = 0; } else if (b.id === 'rep:side') repToggle(); else if (b.id === 'rep:done') { if (T - overAt > 0.5) finishBattle(); } else repTurn(b.id === 'rep:next' ? 1 : -1); } return; }   // 빈 곳 탭은 아무 일도 없다
  if (paused && !menuOpen) { paused = false; return; }   // 일시정지(앱 전환 등)는 화면을 탭하면 계속
  if (menuOpen) { if (b && /^m:(?!act$|skill:)/.test(b.id)) uiClick(b.id); return; }
  if (formOpen) { if (b && /^form:(close$|\d+:)/.test(b.id)) uiClick(b.id); return; }
  if (supportOpen) { if (b && (b.id.startsWith('support:') || b.id.startsWith('redeploy:'))) uiClick(b.id); return; }
  if (unitListOpen) {   // 부대원 팝업: 팝업 안 초상·열기 버튼은 그대로, 팝업 안 빈 곳은 무시, 밖은 닫고 평소 입력(조이스틱 등)을 이어서 처리
    if (b && (b.id.startsWith('slot') || b.id === 'm:unitlist')) { uiClick(b.id); return; }
    if (!b && p.x >= 1 && p.x <= 537 && p.y >= unitListOf().y - 3 && p.y <= 617) return;
    unitListOpen = false;
  }
  if (!b && inMini(p)) { miniPtr = e.pointerId; lookAt(p); return; }   // 미니맵: 누르거나 끌면 그 위치를 잠시 본다
  if (b && b.id.startsWith('order:')) { cancelSelect(); uiClick(b.id); return; }
  if (selectMode && mobile && !b && inStickZone(p.x, p.y)) confirmSelect();   // 모바일: 조이스틱을 잡으면 확정하고 바로 이동
  if (selectMode) {
    if (b && b.id === 'sel:ok') { confirmSelect(); return; }
    if (b && b.id === 'sel:solo') { const u = ctrlOf(); if (u) Sim.unitRetreat(S, u); confirmSelect(); return; }   // 개인 후퇴 후 전투 재개
    if (b && /^(slot|col|army|prev|next)/.test(b.id)) { uiClick(b.id); return; }   // 다른 캐릭터·군단 고르기 (계속 선택 단계)
    if (!b && inView(p.x, p.y)) { const [wx, wy] = toWorld(p.x, p.y), hit = Sim.unitAt(S, wx, wy); if (hit && hit.team === 'player') pick(hit); else if (hit && hit.team === 'enemy') selTarget = hit; else confirmSelect(); return; }   // 아군을 누르면 그 캐릭터로, 빈 곳·적이면 확정
    confirmSelect();   // 보조키·명령 버튼은 확정하고 그대로 입력
  }
  if (!b && !stick && inStickZone(p.x, p.y)) { stick = { id: e.pointerId, ox: p.x, oy: p.y, kx: 0, ky: 0, dir: null, t0: T, moved: false }; stickMove(p.x, p.y); refreshPad(); return; }
  if (b && b.id.startsWith('pad:')) { const [dx, dy] = padOf(b.id); if (dx || dy) { padPtrs.set(e.pointerId, [dx, dy]); refreshPad(); } else if (!mobile) act(); return; }
  if (b) { uiClick(b.id); return; }
  if (inView(p.x, p.y)) { if (mobile && !mapClick(p.x, p.y, false)) act(); else if (!mobile) mapClick(p.x, p.y, e.button === 2); }
});
const clearHover = () => { hoverId = ''; if (cv.style) cv.style.cursor = ''; };
cv.addEventListener('pointerleave', clearHover);
cv.addEventListener('pointermove', e => {
  const p = pos(e); mouse.x = p.x; mouse.y = p.y; mouse.in = true;
  if (!mobile) { const h = soundOpen || state === 'roster' || state === 'map' && mapFree() ? hitBtn(p.x, p.y) : null; hoverId = h ? h.id : ''; if (cv.style) cv.style.cursor = h ? 'pointer' : ''; }   // 명세 80 R5: PC 호버·손가락 커서 (팝업 중에는 없음)
  if (mapTap && mapTap.pid === e.pointerId && Math.hypot(p.x - mapTap.x, p.y - mapTap.y) > MAP_TAP_SLOP) { if (mapFree()) mapDrag = { id: e.pointerId, x: mapTap.x, y: mapTap.y, cx: mapTap.cx, cy: mapTap.cy }; mapTap = null; }   // 도시 위에서 시작한 끌기도 지도를 움직인다
  if (mapDrag && mapDrag.id === e.pointerId) { if (mapDrag.mini) miniJump(p); else { mcam.x = mapDrag.cx - (p.x - mapDrag.x); mcam.y = mapDrag.cy - (p.y - mapDrag.y); clampMcam(); } return; }
  if (miniPtr === e.pointerId) { if (mini) lookAt({ x: Math.max(mini.x, Math.min(mini.x + mini.w, p.x)), y: Math.max(mini.y, Math.min(mini.y + mini.h, p.y)) }); return; }
  if (stick && stick.id === e.pointerId) { stickMove(p.x, p.y); refreshPad(); return; }
  if (padPtrs.has(e.pointerId)) { const b = hitBtn(p.x, p.y); if (b && b.id.startsWith('pad:')) { const [dx, dy] = padOf(b.id); if (dx || dy) padPtrs.set(e.pointerId, [dx, dy]); else padPtrs.delete(e.pointerId); } else padPtrs.delete(e.pointerId); refreshPad(); }   // 패드 위에서 손가락을 미끄러뜨리면 방향 전환
});
function tapInfo(x, y) {   // 가상패드 영역을 끌지 않고 짧게 터치만 하면 그 자리의 정보를 보여준다 (아군=조작 전환, 적=적 정보, 빈 곳=조작 장수 정보)
  const hit = inView(x, y) ? Sim.unitAt(S, ...toWorld(x, y)) : null;
  if (hit && hit.team === 'player') pick(hit); else selTarget = hit && hit.team === 'enemy' ? hit : null;
  selectMode = true;
}
const endPtr = (e, cancel) => {
  if (!cancel) SND.unlock();   // 모바일 터치는 손을 뗄 때(pointerup)만 브라우저가 소리를 허락한다
  if (mapTap && mapTap.pid === e.pointerId) { const t = mapTap, p = pos(e); mapTap = null; if (!cancel && state === 'map' && !(Math.hypot(p.x - t.x, p.y - t.y) > MAP_TAP_SLOP)) uiClick(t.id); }   // 손을 뗄 때 도시 선택
  if (mapDrag && mapDrag.id === e.pointerId) mapDrag = null;
  if (miniPtr === e.pointerId) miniPtr = -1;
  padPtrs.delete(e.pointerId);
  if (stick && stick.id === e.pointerId) { const t = stick; stick = null; if (!cancel && !t.moved && T - t.t0 < 0.4 && state === 'play' && !menuOpen && !S.over && !S.events.length && tutorialStep < 0) tapInfo(t.ox, t.oy); }
  refreshPad();
};
addEventListener('pointerup', e => endPtr(e, false)); addEventListener('pointercancel', e => endPtr(e, true));
addEventListener('keydown', e => {
  SND.unlock(); if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { SND.cycle(); sndShowT = T; return; }
  if (soundOpen) { if (['Escape', 'Enter'].includes(e.key)) { soundOpen = false; e.preventDefault(); } return; }   // 명세 96: M = 소리 모두 → 효과음만 → 끔
  if(state==='play'&&!battleArtOk()){if(BATTLE_ART.error&&e.key==='Enter')loadBattleArt(true);return;}
  if (e.repeat) return;
  if ([' ', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F10'].includes(e.key)) e.preventDefault();
  if (heroLine && state !== 'play') { if (['Enter', ' ', 'Escape'].includes(e.key)) heroLine = null; return; }
  if ((state === 'map' || state === 'roster') && turnSummary && custodyOpen() && !pendingPrisoners().length) { if (['Enter', ' ', 'Escape'].includes(e.key)) uiClick('custody:report-close'); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') uiClick(e.key === 'ArrowLeft' ? 'custody:prev' : 'custody:next'); return; }   // 명세 95: N턴 요약은 Enter·Space·Esc 로 닫고 ←→ 로 넘긴다 (포로 처우 결정은 키로 넘기지 않는다)
  if ((state === 'title' || state === 'map' || state === 'roster') && custodyOpen()) return;
  if (state === 'title') { if (startFactionSelect) { if (e.key === 'Escape') uiClick('start-faction:back'); else if (/^[1-9]$/.test(e.key)) uiClick('start-faction:' + PLAYABLE_FACTIONS[+e.key - 1]); } else if (saveSlotMode) { if (e.key === 'Escape') saveSlotMode = null; else if (/^[1-3]$/.test(e.key)) uiClick('save-slot:' + e.key); } else if (e.key === 'Enter') uiClick(titleSaveStatus()==='saved' ? 'title:load' : 'title:new'); else if (e.key.toLowerCase() === 'n') uiClick('title:new'); else if (e.key.toLowerCase() === 'l') uiClick('title:load'); return; }
  if ((state === 'map' || state === 'roster') && custodyOpen()) return;
  if (state === 'map' && stratPractice && (stratPractice.step === 0 || stratPractice.step === 7)) { if (e.key === 'Enter' || e.key === ' ') uiClick('spr:next'); return; }   // 실습 카드: 건너뛰기·Esc 없음
  if (state === 'map' && stratTutStep >= 0) { if (/^[1-9]$/.test(e.key) && +e.key <= STRAT_TUT.length) stratTutNav('go:' + (+e.key - 1)); else if (e.key === 'Escape') finishStratTut(); else if (e.key === 'ArrowLeft') stratTutNav('prev'); else if (['Enter', ' ', 'ArrowRight'].includes(e.key)) stratTutNav('next'); return; }
  if (state === 'map') { if (e.key.startsWith('Arrow')) mapKeys.add(e.key); else if (e.key === 'Home' && mapFree()) centerMap(); }
  if (state === 'map') {   // 명세 95: 맨 위 창부터 — Enter·Space = 확인(되돌릴 수 없는 선택은 제외), Esc = 닫기·한 단계 뒤로
    const esc = e.key === 'Escape', ok = e.key === 'Enter' || e.key === ' ', en = campaign.pendingEncounter;
    if (saveSlotMode) { if (esc) saveSlotMode = null; else if (/^[1-3]$/.test(e.key)) uiClick('save-slot:' + e.key); }
    else if (warnMove) { if (esc) uiClick('campaign:warn:cancel'); }   // 전쟁 선포는 키로 확정하지 않는다
    else if (allyChoice) { }
    else if (diplomacyResult) { if (esc || ok) uiClick('campaign:diplomacy:ok'); }
    else if (en) { if (ok && needsIntel(en)) uiClick('campaign:intel:continue'); else if (ok && soloAttack(en)) uiClick('campaign:response:' + en.responders[0]); }
    else if (campaign.movement.length) { if (esc || ok) uiClick('campaign:movement:close'); }
    else if (esc) { if (recruitView) { if (recruitView.pick) recruitClick('back'); else recruitView = null; } else if (trainView) trainView = null; else if (heroView) { heroView = null; heroCloseT = T; dropHint(); } else if (aiRelationsOpen) aiRelationsOpen = false; else if (factionStatusOpen) factionStatusOpen = false; else if (diplomacyView) uiClick('campaign:diplomacy:close'); else if (scoutView) uiClick('campaign:scout:close'); else if (econView) uiClick('campaign:econ:close'); else if (moveSelectOpen) uiClick(moveAct === 'works' ? 'campaign:army:menu' : moveStep || armyAct() ? 'campaign:move:back' : 'campaign:move:close'); else if (mapFree() && mapTool) { mapTool = null; campaign.notice = ''; } else if (mapFree() && moveMode !== 'corps') uiClick('campaign:move:pickback'); }
    else { const m = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !/^(Arrow|Home|End|Page|Insert|Delete|Clear)/.test(e.key || '') && /^(?:Digit|Numpad)([1-9])$/.exec(e.code || ''); /* NumLock 꺼진 숫자패드(key=Arrow*)는 방향키로 취급 */ if (m && moveSelectOpen && moveAct === 'menu' && '45'.includes(m[1])) uiClick('campaign:army:' + STRAT_KEYS[+m[1] - 1].slice(9)); else if (m && mapFree()) uiClick(STRAT_KEYS[+m[1] - 1]); }
    return; }   // 숫자 1~9: 전략 화면 버튼 (e.code 라 한글 IME·NumLock 무관, 팝업 중에는 꺼짐, 진행하기 키 없음)
  if (state === 'roster') { if (e.code === 'Escape') { if (rosterPick) { rosterPick = null; campaign.notice = '선택을 취소했습니다.'; } else uiClick('roster:back'); } return; }
  if (tutorialStep >= 0) { if (e.key === 'Escape') { if (!tutorialBattle) finishTutorial(); } else if (e.key === 'ArrowLeft') tutorialStep = Math.max(0, tutorialStep - 1); else if (['Enter', ' ', 'ArrowRight'].includes(e.key)) tutorialStep >= TUT_LAST ? finishTutorial() : tutorialStep++; return; }
  if (S.events.length) { if (['Enter', ' ', 'Escape'].includes(e.key)) advanceBattleEvent(); return; }
  if (S.over) { if (e.key === 'ArrowRight') repTurn(1); else if (e.key === 'ArrowLeft') repTurn(-1); else if (e.key === 'Tab') { e.preventDefault(); if (repLog) repToggle(); else { repLog = true; repPage = 0; } } else if (e.key === 'Escape') { repLog = false; repPage = 0; } else if (e.key.toLowerCase() === 'r' && T - overAt > 1) finishBattle(); return; }
  if (e.code in DIRS) { if (selectMode) confirmSelect(); dirStack = dirStack.filter(c => c !== e.code); dirStack.push(e.code); e.preventDefault(); return; }   // 방향 입력 (NumLock 상태와 무관하게 code 로 판별)
  keys[e.key] = true;
  const kc = e.shiftKey ? ({ BracketLeft: '[', BracketRight: ']' }[e.code] || (/^Digit[1-6]$/.test(e.code) ? e.code.slice(5) : null)) : null;   // Shift 가속 중에도 [ ] 거리·1~6 술법·계책 선택
  const k = kc || (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (selectMode && k === 'Enter') { confirmSelect(); return; }   // 선택 확정 → 전투 재개
  if (selectMode && k === ' ') { const cast = !selTarget; confirmSelect(); if (cast) act(); return; }   // 아군 선택 중 Space 는 확정과 행동을 함께 실행
  if (selectMode && k === 'Escape') { if (selTarget) cancelSelect(); else confirmSelect(); return; }   // 적 정보는 Esc 로 지시 없이 닫는다   // 선택 확정 → 전투 재개
  if (formOpen) { const f = Object.keys(FORMATION_NAME)[k - 1]; if (f) pickFormation(army(), f); else if (k === 'Escape' || k === 'g') formOpen = false; return; }
  if (supportOpen && k === 'Escape') { supportOpen = false; return; }
  if (unitListOpen && k === 'Escape') { unitListOpen = false; return; }
  if (k === 'Escape' || k === 'F10') { menuOpen = !menuOpen; return; }
  if (menuOpen) return;
  if (k === 'ArrowLeft') cycleUnit(-1); else if (k === 'ArrowRight') cycleUnit(1);
  else if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'Tab') { armyIdx = nextCorps(); cancelSelect(); snapCam(); }
  else if (k === ' ') act();
  else if (k === '[') setZoom(zoomIdx - 1); else if (k === ']') setZoom(zoomIdx + 1);
  else if (k === 'f') useCommand('charge'); else if (k === 'v') useCommand('stop'); else if (k === 'r') useCommand('retreat'); else if (k === 'b') useCommand('idle');
  else if (k === 't') useCommand('auto'); else if (k === 'p') paused = !paused; else if (k === 'g') formOpen = true;
  else if (k === 'x') useCommand('switch'); else if (k === 'l') { const L = army().leader; if (L && alive(L) && L !== ctrlOf()) pick(L); }   // 명세 97 §8·§9: X 병종 전환 · L 군단장 조작 복귀 (원작 R, 우리 R 은 후퇴)
  else if (k >= '1' && k <= '6') { const u = ctrlOf(); if (u) Sim.selectSpell(u, +k - 1); }
});
cv.addEventListener('wheel', e => { if (!mapFree()) return; e.preventDefault(); if (e.shiftKey) mcam.x += e.deltaY || e.deltaX; else { mcam.y += e.deltaY; mcam.x += e.deltaX; } clampMcam(); }, { passive: false });   // 지도 휠: 세로 이동, Shift+휠: 가로 이동
addEventListener('keyup', e => { mapKeys.delete(e.key); dirStack = dirStack.filter(c => c !== e.code); keys[e.key] = false; });
addEventListener('blur', () => { mapKeys.clear(); mapDrag = null; mapTap = null; keys = {}; dirStack = []; padPtrs.clear(); stick = null; padDir = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !S.over) { paused = true; keys = {}; padPtrs.clear(); stick = null; padDir = null; } });   // 앱 전환·화면 꺼짐 시 자동 일시정지
if (/[?&]m=1\b/.test(location.search) || (window.matchMedia && matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900)) setMobile(true);

// ---------- 루프 ----------
let last = performance.now();
// 명세 96: 전투 효과 기록(S.fx·S.proj)을 읽어 소리를 낸다 — sim 은 건드리지 않는다. 화면 중심에서 멀수록 작게(900 밖은 무음)
let sndShowT = -9, sndBattle = null, sndOver = null; const sndHeard = new WeakSet();
function battleSounds() {
  if (sndBattle !== S) { sndBattle = S; sndOver = null; SND.play('start'); }
  if (S.over && sndOver !== S.over) { sndOver = S.over; SND.play(S.over === 'win' ? 'win' : 'lose'); }
  const z = wz || 1, cx = cam.x + VW / (2 * z), cy = cam.y + VH / (2 * z), near = o => Math.max(0, 1 - Math.hypot(o.x - cx, o.y - cy) / 900);
  for (const f of S.fx) { if (sndHeard.has(f)) continue; sndHeard.add(f); SND.play(sndOfFx(f), near(f) * (f.kind === 'fall' ? 0.7 : 0.8)); }
  for (const p of S.proj) { if (sndHeard.has(p)) continue; sndHeard.add(p); SND.play(p.kind === 'arrow' ? 'arrow' : 'magic', near(p)); }
}
function bgmName() {   // 명세 99: 장면 → 배경음 (전투 결과 화면은 승리·패배 곡)
  if (state === 'play' && S) return S.over ? (S.over === 'win' ? 'victory' : 'defeat') : S.attacker === 'enemy' ? 'defense' : 'battle';
  return state === 'title' ? 'title' : state === 'map' || state === 'roster' ? 'map' : null;
}
let sndFightT = -99;
function bgmLevel() {   // 명세 99: 전투 열기 — 0 대치 / 1 교전(4초 안에 타격) / 2 격전(타격 6개 이상 동시, 또는 교전 중 아군 위기)
  const sparks = S.fx.reduce((n, f) => n + (f.kind === 'spark'), 0); if (sparks) sndFightT = S.t;
  if (S.t - sndFightT > 4) return 0;
  const crisis = S.armies.some(A => A.team === 'player' && !A.ally && A.leader && !A.leader.dead && A.leader.hp < A.leader.maxHp * 0.35);
  return sparks >= 6 || crisis ? 2 : 1;
}
function sndOfFx(f) {   // 효과 종류 → 소리 이름 (없으면 무음)
  if (f.kind === 'spark') return f.count > 6 ? 'hitHeavy' : 'hit';
  if (f.kind === 'guard') return 'guard'; if (f.kind === 'rock' || f.kind === 'oil') return 'boom';
  if (f.kind === 'fall') { const u = S.units.find(x => x.id === f.unitId); return u && u.named ? 'heroFall' : 'fall'; }
  if (f.kind === 'buff') return f.glyph === 'down' ? '' : 'heal';
  if (f.kind === 'ring') return f.r < 20 ? '' : f.col === '#ffd34d' ? 'levelup' : f.col === '#7fd0ff' ? 'dash' : 'boom';   // 기술 표적 표시(작은 고리)는 무음, 금색 = 레벨업, 하늘색 = 돌진
  return '';
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; T += dt;
  if (state === 'map' && !tutorialBattle) checkProvinceWins();
  if (state === 'map' && mapKeys.size && mapFree()) { const v = 650 * dt; if (mapKeys.has('ArrowLeft')) mcam.x -= v; if (mapKeys.has('ArrowRight')) mcam.x += v; if (mapKeys.has('ArrowUp')) mcam.y -= v; if (mapKeys.has('ArrowDown')) mcam.y += v; clampMcam(); }   // 방향키를 누르고 있는 동안 지도 이동
  if (state === 'play') {
    for (const m of marks) m.t -= dt; marks = marks.filter(m => m.t > 0);
    if (battleArtOk() && !paused && !menuOpen && !supportOpen && !formOpen && tutorialStep < 0 && !S.over && !selectMode && !S.events.length) {
      const d = padDir || (dirStack.length ? DIRS[dirStack[dirStack.length - 1]] : null), u = ctrlOf();
      let r = dt * BATTLE_SPEED * SPEEDS[keys.Shift ? Math.min(SPEEDS.length - 1, speedIdx + 3) : speedIdx]   // Shift 가속: Ctrl+W/Q 같은 브라우저 예약 단축키가 이동 키(WASD·QEZC)와 겹쳐 탭이 닫히던 문제로 Ctrl 에서 변경;
      let steps = 0;
      while (r > 0 && steps++ < MAX_SIM_STEPS && !S.over && !S.events.length) { const s = Math.min(r, 1 / 60); if (d && u && alive(u)) Sim.control(S, u, d[0], d[1]); Sim.step(S, s); r -= s; }
    }
    tutorialTick();
    if (S.over && !overAt) { overAt = T; if (S.over === 'win' && campaign.battle && !isField(campaign.battle) && !isAllyCity(campaign.battle)) { capturedOnWin = campaign.battle.owner !== 'player'; campaign.battle.owner = 'player'; } }
    if (!ctrlOf() || !alive(ctrlOf())) { const next = activePlayerArmies().find(A => corpsKey(A) === corpsKey(army())) || activePlayerArmies()[0]; if (next) armyIdx = next.id; }
    snapCam();   // 조작 캐릭터를 전장 표시 영역의 정확한 중앙에 고정
  }
  stratPracticeTick();
  SND.music(bgmName(), state === 'play' && S ? (S.over ? 2 : 1.4) : 0.15); if (state === 'play' && S) { battleSounds(); SND.level(bgmLevel()); } SND.tick();   // 명세 96
  draw();
  if (T - sndShowT < 1.4 && !soundOpen) {
    const top=state==='play' ? (mobile?98:TB_H+8) : 8;
    panel(VW/2-124,top,248,42,COLORS.gold,1,UI_STYLE.panel);
    label(SND.label+(mobile?'':' (M)'),VW/2,top+21,16,COLORS.gold,'center',228);
  }
  requestAnimationFrame(frame);
}
addEventListener('beforeunload', e => { if ((state === 'play' && S && !S.over) || ((state === 'map' || state === 'roster') && !tutorialBattle && !stratPractice && campaign.turn !== savedTurn)) { e.preventDefault(); e.returnValue = ''; } });   // 전투 중 실수로 탭을 닫거나 새로고침하면 확인을 묻는다 (Ctrl+W 등)
let fatalShown = false;   // 명세 98 B6: 처리되지 않은 오류로 그리기가 멈추면(frame 끝에서만 다음 프레임을 잡는다) 화면에 알리고, 마지막 오류를 제보용으로 남긴다
addEventListener('error', e => {
  try { localStorage.setItem('sgsp-last-error', JSON.stringify({ at: new Date().toISOString(), msg: String(e.message), where: String(e.filename || '').split('/').pop() + ':' + e.lineno })); } catch (x) { /* 저장소를 못 쓰면 표시만 */ }
  if (fatalShown || !document.body) return; fatalShown = true;
  const box = document.createElement('div');
  box.className='game-error'; box.setAttribute('role','alert');
  box.textContent = '오류가 나서 게임이 멈췄습니다. 새로고침(F5)하면 마지막 저장부터 다시 할 수 있습니다. — ' + e.message;
  document.body.appendChild(box);
});
requestAnimationFrame(frame);

