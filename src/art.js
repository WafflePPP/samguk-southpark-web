'use strict';
// 그래픽 출처: 삼국 맹장전(TKC) 아트방향.md 팔레트 + 91-render-world.js drawBody/drawHorse 도형 규칙을 이 프로젝트용으로 축약 이식.
// 캐릭터는 전투 PNG를 모든 화면에서 공유하고, 표시·효과는 캔버스로 그린다.
const TAU = Math.PI * 2;
const COLORS = {
  ink: '#171e20', ink2: '#151a1a', gold: '#dfbe80', goldTrim: '#a38458', goldSel: '#fae2ac',
  silver: '#e0dfd0', silver2: '#babfb1', dim: '#9aab9e', danger: '#ff5a4a', ally: '#4fb0ff', heal: '#7dff9a',
  dusk1: '#1a1228', dusk2: '#8c3a48', dusk3: '#e58a4a', moon: '#f6edcf', field: '#7a6a47',
};

// 로비 풍경의 먹색·청동·상아색을 모든 화면의 UI 재질로 사용한다.
const UI_STYLE = {
  panel: 'rgba(31,44,41,.97)', glass: 'rgba(27,39,37,.84)', scrim: 'rgba(14,20,20,.72)',
  button: '#31443e', selected: '#53513a', hover: '#40544a', pressed: '#262f2c',
  border: '#768375', bevelLight: 'rgba(250,226,172,.26)', bevelDark: 'rgba(12,20,20,.56)',
  disabled: 'rgba(21,29,28,.55)', track: '#222c29', row: 'rgba(223,225,194,.055)',
  font: '"Samguk KR", "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Segoe UI Symbol", sans-serif'
};

// 영웅 6명(TKC HEROES.style 그대로) + 적 병종(TKC ENEMY 스타일) + 이 프로젝트용 병종
const STYLES = {
  guan: { body: '#2f8f5b', trim: '#d4a73a', skin: '#c9553f', cape: '#1f6a42', beard: true, hat: true, weapon: 'glaive' },
  lubu: { body: '#5c5962', trim: '#9f343b', skin: '#e0b08a', helm: false, feathers: false, pauldrons: false, weapon: 'spear', horse: '#4a3029' },
  zhao: { body: '#2b6a6e', trim: '#c9cfd8', skin: '#e0b08a', cape: '#1f4a50', hair: true, band: true, pauldrons: true, weapon: 'lance', horse: '#f0ece0' },
  diao: { body: '#c86aa8', trim: '#ffd34d', skin: '#f4d9bd', sleeves: '#f7b3d3', hairCap: true, longHair: true, crown: true, flower: true, weapon: 'fan', weaponScale: 0.5 },
  dian: { body: '#8a3a22', trim: '#d4a73a', skin: '#c98a6a', beard: true, wrap: true, pauldrons: true, cape: '#5a2418', weapon: 'twin' },
  huang: { body: '#5c5a3c', trim: '#d4a73a', skin: '#d9a98a', helm: true, helmColor: '#c9a24a', plume: 1, beard: true, beardColor: '#e8e4da', pauldrons: true, cape: '#a8321f', weapon: 'bow' },
  kong: { body: '#2a3f7a', trim: '#ffd34d', skin: '#e8c9a8', hairCap: true, beard: true, beardColor: '#e8e4da', sleeves: '#6a86d8', weapon: 'fan', weaponScale: 0.5 },
  // 아군 병졸: 영웅과 구분되게 청색 계열 몸통 (밝으면 영웅, 어두우면 적 — 아트방향 4)
  ally_sword: { body: '#35506e', trim: '#9aa7b8', skin: '#e0b08a', helm: true, helmColor: '#2c3340', plume: 0.5, weapon: 'spear' },
  ally_archer: { body: '#3d5a6a', trim: '#9aa7b8', skin: '#e0b08a', helm: true, helmColor: '#4a5a66', plume: 0.4, weapon: 'bow' },
  ally_shield: { body: '#35506e', trim: '#9aa7b8', skin: '#e0b08a', helm: true, helmColor: '#2c3340', plume: 0.5, pauldrons: true, weapon: 'axe', shield: true },
  ally_cav: { body: '#2f5f8a', trim: '#c9cfd8', skin: '#e0b08a', helm: true, helmColor: '#2c3340', plume: 1.2, pauldrons: true, weapon: 'spear', horse: '#d8d2c0' },
  mage: { body: '#3a5a8a', trim: '#ffd34d', skin: '#e8c9a8', hairCap: true, sleeves: '#8fb0e8', weapon: 'fan', weaponScale: 0.5 },
  soldier: { body: '#4a2b33', trim: '#a02b2b', skin: '#d9a77e', helm: true, helmColor: '#34303a', plume: 1, pauldrons: true, weapon: 'spear' },
  archer: { body: '#3d3a46', trim: '#8a2a2a', skin: '#d9a77e', helm: true, helmColor: '#5a4332', plume: 0.7, weapon: 'bow' },
  shield: { body: '#4a2b33', trim: '#b8433a', skin: '#d9a77e', helm: true, helmColor: '#2c3340', plume: 0.5, pauldrons: true, weapon: 'axe', shield: true },
  cav: { body: '#3b3f4b', trim: '#c9302c', skin: '#d9a77e', helm: true, helmColor: '#2b2d36', plume: 1.2, pauldrons: true, weapon: 'spear', horse: '#4a3a30' },
  captain: { body: '#5a1c24', trim: '#e0b13a', skin: '#c9946a', helm: true, helmColor: '#24222c', plume: 1.6, pauldrons: true, weapon: 'sword' },
  hua: { body: '#7a1c24', trim: '#ffd34d', skin: '#c9946a', cape: '#3a0e14', helm: true, helmColor: '#1c1c26', plume: 1.8, pauldrons: true, beard: true, weapon: 'axe' },
  jang: { body: '#29263d', trim: '#c99a52', skin: '#c98f6a', cape: '#513285', helm: true, helmColor: '#c8d1dc', plume: 1.9, plumeColor: '#4655b8', pauldrons: true, beard: true, weapon: 'lance', tassel: '#b53632', horse: '#24212b' },
  gong: { body: '#e3e7e4', trim: '#4f83a8', skin: '#d8a17b', cape: '#d7e1df', helm: true, helmColor: '#d8dde0', plume: 1.5, plumeColor: '#eef4f2', pauldrons: true, beard: true, weapon: 'bow', horse: '#f1eee4' },
  lulingqi: { body: '#e3e4e8', trim: '#7650a5', skin: '#f1d0b3', sleeves: '#d8d9e2', hairCap: true, longHair: true, crown: true, pauldrons: true, weapon: 'lance', tassel: '#c9302c', horse: '#343039' },
  gao: { body: '#302722', trim: '#755a3f', skin: '#c68f6d', cape: '#17171c', helm: true, helmColor: '#29272d', plume: 2, plumeColor: '#c42e2e', pauldrons: true, beard: true, weapon: 'sword' },
  cao: { body: '#242334', trim: '#c79b3b', skin: '#c98f6a', cape: '#30294e', hairCap: true, crown: true, beard: true, pauldrons: true, armorPlate: '#54515a', weapon: 'sword' },
  xia: { body: '#353248', trim: '#8d6bb0', skin: '#bd805e', cape: '#465878', helm: true, helmColor: '#b08a3e', plume: 1.1, plumeColor: '#b89a58', eyePatch: true, beard: true, pauldrons: true, weapon: 'sword' },
  xiahouyuan: { body: '#385565', trim: '#b7c8d3', skin: '#c98f6a', cape: '#58798a', helm: true, helmColor: '#566779', plume: 1.5, plumeColor: '#294d75', beard: true, pauldrons: true, weapon: 'bow', horse: '#49372e' },
  liubei: { body: '#542b2f', trim: '#d5a945', skin: '#d4a27f', sleeves: '#b45f35', cape: '#7f3829', hairCap: true, crown: true, beard: true, weapon: 'sword' },
  zhangfei: { body: '#6f4a22', trim: '#d5a33b', skin: '#b9784f', wrap: true, wrapColor: '#b72c28', beard: true, pauldrons: true, armorPlate: '#86652f', bulk: 1.14, weapon: 'spear', tassel: '#b72c28' },
  machao: { body: '#223c48', trim: '#d6aa4b', skin: '#ddb18c', cape: '#e7e2d4', helm: true, helmColor: '#d6d9da', plume: 1.5, plumeColor: '#e2c56c', horns: true, fur: true, pauldrons: true, weapon: 'lance', horse: '#dedbd1' },
  xuhuang: { body: '#4d4140', trim: '#b68b54', skin: '#bd805e', cape: '#67363d', helm: true, helmColor: '#76533c', plume: 1.7, plumeColor: '#bf3330', beard: true, pauldrons: true, weapon: 'axe', fixedWeapon: true, horse: '#382d2a' },
  yuan: { body: '#48372e', trim: '#e0b13a', skin: '#c98f6a', cape: '#5a3b87', helm: true, helmColor: '#d1a537', plume: 1.5, plumeColor: '#d8ad39', beard: true, pauldrons: true, armorPlate: '#b98b28', weapon: 'sword' },
  yan: { body: '#4f5a58', trim: '#c9cfd8', skin: '#bc7c58', cape: '#9b3d34', helm: true, helmColor: '#b8aa82', plume: 1.8, plumeColor: '#32934a', beard: true, pauldrons: true, weapon: 'spear', horse: '#58392c' },
  wen: { body: '#3a3034', trim: '#c39a52', skin: '#b97b59', cape: '#4a2528', helm: true, helmColor: '#3a3438', plume: 1.7, plumeColor: '#b32f2d', beard: true, pauldrons: true, weapon: 'spear', horse: '#332825' },
  sima: { body: '#302b43', trim: '#b89c68', skin: '#c58e6c', cape: '#d9dce0', sleeves: '#6c667d', courtHat: true, beard: true, weapon: 'fan', weaponScale: 0.45 },
  xuchu: { body: '#444746', trim: '#a98853', skin: '#b97750', cape: '#35613d', wrap: true, wrapColor: '#3d8a50', beard: true, pauldrons: true, armorPlate: '#a9a9a0', bulk: 1.18, weapon: 'sword' },
  dong: { body: '#282634', trim: '#b78b3e', skin: '#b77b58', sleeves: '#4d3448', courtHat: true, crown: true, beard: true, armorPlate: '#493642', bulk: 1.22, weapon: 'sword' },
  guo: { body: '#30446b', trim: '#c2a35d', skin: '#d0a180', sleeves: '#5e83b7', hairCap: true, weapon: 'fan', weaponScale: 0.45 },
  xun: { body: '#4a2a5a', trim: '#ffd34d', skin: '#d9a77e', hairCap: true, crown: true, beard: true, beardColor: '#cfd3e6', sleeves: '#7a4a8a', weapon: 'fan', weaponScale: 0.5 },
  emage: { body: '#4a2a5a', trim: '#c9302c', skin: '#d9a77e', hairCap: true, sleeves: '#7a4a8a', weapon: 'fan', weaponScale: 0.5 },
};
// 세력 고유 병종(명세 53 §3.5): 몸통·장식 위주로 구별한다. 아군/적 팀색(body·trim·horse)은 game.js styleOf 가 base 로 바꿔 끼운다.
const FACTION_UNIT_STYLES = {
  f_xian: { base: 'shield', armorPlate: '#54515a', helmColor: '#202126', enemyHelm: '#202126', plumeColor: '#e5e7eb', bulk: 1.1, towerShield: true },   // 여포 검정 투구 + 밝은 회색 깃털(검정만으론 어두워 보조색 병행), 몸통은 팀색(아군 청/적 암) — v0.1.279 세력 색 정렬
  f_bing: { base: 'cav', feathers: true, featherColor: '#202126', plumeColor: '#202126', helmColor: '#e5e7eb', weapon: 'lance', fixedWeapon: true },
  f_nu: { base: 'archer', helmColor: '#4a5a66', plumeColor: '#d2a82e', weapon: 'crossbow', weaponScale: 1.15 },
  f_ji: { base: 'sword', weapon: 'halberd', fixedWeapon: true, pauldrons: true, plumeColor: '#d2a82e' },
  f_qing: { base: 'sword', wrap: true, wrapColor: '#2e77c7', armorPlate: '#cce8ff', helm: false },
  f_hubao: { base: 'cav', plume: 1.8, plumeColor: '#2e77c7', armorPlate: '#54515a', fur: true, tigerEars: true, stripes: '#e8892a', bulk: 1.18, weapon: 'lance', fixedWeapon: true },
  f_bai: { base: 'sword', helmColor: '#f0ece0', plume: 1.4, plumeColor: '#329653', cape: '#329653', weapon: 'spear' },
  f_dan: { base: 'sword', helm: false, hairCap: true, band: true, bandGem: '#329653', sleeves: '#329653', strawHat: true },
};
const ENEMY_BASE_STYLE = { sword: 'soldier', shield: 'shield', archer: 'archer', cav: 'cav' };
const ALLY_BASE_STYLE = { sword: 'ally_sword', shield: 'ally_shield', archer: 'ally_archer', cav: 'ally_cav' };
for (const [k, v] of Object.entries(FACTION_UNIT_STYLES)) { STYLES[k] = { ...STYLES[ALLY_BASE_STYLE[v.base]], ...v }; delete STYLES[k].base; STYLES[k].teamBase = v.base; }

function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }

function drawWeapon(g, kind, x, y, ang, len, r, scale = 1, tassel, bowPull = 0) {
  g.save(); g.translate(x, y); g.scale(scale, scale); g.translate(-x, -y);
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  g.lineCap = 'round';
  if (kind === 'sword') {   // 짧은 손잡이·가드와 곧은 양날 검신으로 창과 구분한다.
    const guard = len * 0.14, width = len * 0.1;
    g.strokeStyle = '#5a3020'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - dx * len * 0.22, y - dy * len * 0.22); g.lineTo(x, y); g.stroke();
    g.fillStyle = '#dce8f2'; g.beginPath(); g.moveTo(x + nx * width, y + ny * width); g.lineTo(x + dx * len * 0.78 + nx * width * 0.7, y + dy * len * 0.78 + ny * width * 0.7); g.lineTo(x + dx * len, y + dy * len); g.lineTo(x + dx * len * 0.78 - nx * width * 0.7, y + dy * len * 0.78 - ny * width * 0.7); g.lineTo(x - nx * width, y - ny * width); g.closePath(); g.fill();
    g.strokeStyle = '#7c9ab5'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * len * 0.9, y + dy * len * 0.9); g.stroke();
    g.strokeStyle = COLORS.goldTrim; g.lineWidth = 3; g.beginPath(); g.moveTo(x - nx * guard, y - ny * guard); g.lineTo(x + nx * guard, y + ny * guard); g.stroke();
    g.restore(); return;
  }
  if (kind === 'fan') {
    const hx = x + dx * len * 0.42, hy = y + dy * len * 0.42, R = 22;
    g.strokeStyle = '#8a5a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = '#ff9ac8'; g.beginPath(); g.moveTo(hx, hy); g.arc(hx, hy, R, ang - 0.95, ang + 0.95); g.closePath(); g.fill();
    g.strokeStyle = COLORS.gold; g.lineWidth = 1.5; g.beginPath(); g.arc(hx, hy, R, ang - 0.95, ang + 0.95); g.stroke();
    g.restore(); return;
  }
  if (kind === 'crossbow') {
    g.strokeStyle = '#35281d'; g.lineWidth = 6; g.beginPath(); g.moveTo(x - dx * r, y - dy * r); g.lineTo(x + dx * r * 1.8, y + dy * r * 1.8); g.stroke();
    g.strokeStyle = '#cfd3e6'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + nx * r * 1.2, y + ny * r * 1.2); g.lineTo(x + dx * r * 0.7, y + dy * r * 0.7); g.lineTo(x - nx * r * 1.2, y - ny * r * 1.2); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.moveTo(x + nx * r * 1.2, y + ny * r * 1.2); g.lineTo(x - dx * r * 0.5, y - dy * r * 0.5); g.lineTo(x - nx * r * 1.2, y - ny * r * 1.2); g.stroke();
    g.restore(); return;
  }
  if (kind === 'bow') {
    const cx = x + dx * 14, cy = y + dy * 14, R = r * 1.1;
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, R, ang - 1.2, ang + 1.2); g.stroke();
    g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + Math.cos(ang - 1.2) * R, cy + Math.sin(ang - 1.2) * R); if (bowPull > 0) g.lineTo(cx - dx * R * bowPull, cy - dy * R * bowPull); g.lineTo(cx + Math.cos(ang + 1.2) * R, cy + Math.sin(ang + 1.2) * R); g.stroke();
    g.restore(); return;
  }
  if (kind === 'twin') {
    for (const sd of [-1, 1]) {
      const a2 = ang + sd * 0.42, c2 = Math.cos(a2), s2 = Math.sin(a2), L2 = len * 0.62;
      const bx = x + Math.cos(ang + Math.PI / 2) * sd * 7, by = y + Math.sin(ang + Math.PI / 2) * sd * 7, tx = bx + c2 * L2, ty = by + s2 * L2;
      g.strokeStyle = '#3a2a1e'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(bx - c2 * 8, by - s2 * 8); g.lineTo(tx, ty); g.stroke();
      g.fillStyle = '#d6dbe3'; g.beginPath(); g.moveTo(tx - c2 * 10, ty - s2 * 10); g.lineTo(tx + c2 * 22, ty + s2 * 22); g.lineTo(tx - s2 * 14, ty + c2 * 14); g.closePath(); g.fill();
    }
    g.restore(); return;
  }
  const bx = x - dx * len * 0.22, by = y - dy * len * 0.22, tx = x + dx * len, ty = y + dy * len;
  g.strokeStyle = '#5a3a1a'; g.lineWidth = kind === 'glaive' || kind === 'halberd' ? 6 : 5; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke();
  g.fillStyle = kind === 'glaive' ? '#cfe8ff' : '#d8d8d8';
  const bl = kind === 'glaive' ? len * 0.32 : kind === 'halberd' ? len * 0.26 : len * 0.2;
  g.beginPath();
  if (kind === 'glaive') {   // 청룡언월도: 넓은 초승달 날
    g.moveTo(tx - dx * bl, ty - dy * bl); g.quadraticCurveTo(tx + nx * bl * 1.1 - dx * bl * 0.2, ty + ny * bl * 1.1 - dy * bl * 0.2, tx + dx * bl * 0.7, ty + dy * bl * 0.7);
    g.quadraticCurveTo(tx + nx * bl * 0.3, ty + ny * bl * 0.3, tx - dx * bl, ty - dy * bl);
  } else if (kind === 'halberd') {   // 방천화극: 양날
    g.moveTo(tx - dx * bl, ty - dy * bl); g.lineTo(tx + dx * bl * 0.9, ty + dy * bl * 0.9); g.lineTo(tx - dx * bl * 0.3 + nx * bl * 0.7, ty - dy * bl * 0.3 + ny * bl * 0.7);
    g.moveTo(tx - dx * bl, ty - dy * bl); g.lineTo(tx - dx * bl * 0.3 - nx * bl * 0.7, ty - dy * bl * 0.3 - ny * bl * 0.7); g.lineTo(tx + dx * bl * 0.9, ty + dy * bl * 0.9);
  } else if (kind === 'axe') {
    g.moveTo(tx - dx * bl * 0.6, ty - dy * bl * 0.6); g.lineTo(tx + nx * bl * 1.1, ty + ny * bl * 1.1); g.lineTo(tx + dx * bl * 0.6, ty + dy * bl * 0.6);
  } else {   // lance / spear: 곧은 창날
    g.moveTo(tx - dx * bl * 0.2 + nx * bl * 0.3, ty - dy * bl * 0.2 + ny * bl * 0.3); g.lineTo(tx + dx * bl * 1.2, ty + dy * bl * 1.2); g.lineTo(tx - dx * bl * 0.2 - nx * bl * 0.3, ty - dy * bl * 0.2 - ny * bl * 0.3);
  }
  g.closePath(); g.fill();
  if (tassel && (kind === 'lance' || kind === 'spear')) {
    const jx = tx - dx * bl * 0.7, jy = ty - dy * bl * 0.7;
    g.strokeStyle = tassel; g.lineWidth = 3; g.beginPath(); g.moveTo(jx, jy); g.lineTo(jx - dx * bl * 0.45 + nx * bl * 0.45, jy - dy * bl * 0.45 + ny * bl * 0.45); g.stroke();
  }
  if (kind === 'glaive') {   // 금색 용 장식과 붉은 수술로 일반 장병기와 구분한다.
    const jx = tx - dx * bl * 0.85, jy = ty - dy * bl * 0.85;
    g.strokeStyle = COLORS.goldTrim; g.lineWidth = 3; g.beginPath(); g.arc(jx, jy, bl * 0.22, 0, TAU); g.stroke();
    g.strokeStyle = '#b52b2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(jx, jy); g.lineTo(jx - dx * bl * 0.35 + nx * bl * 0.35, jy - dy * bl * 0.35 + ny * bl * 0.35); g.stroke();
  }
  g.restore();
}

// TKC drawHorse 축약: 몸통·네 다리(보행/질주)·목과 머리·꼬리
function drawHorse(g, x, y, r, f, coat, t, moving) {
  const c = Math.cos(f), sn = Math.sin(f), gal = moving ? t * 16 : 0;
  g.save(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + r * 0.45, r * 1.6, r * 0.65, 0, 0, TAU); g.fill();
  g.strokeStyle = '#1d1614'; g.lineWidth = r * 0.17; g.lineCap = 'round';
  for (const [a, l, ph] of [[0.75, 0.35, 0], [0.75, -0.35, 2.4], [-0.75, 0.35, 3.1], [-0.75, -0.35, 5.5]]) {
    const bx = x + (a * c - l * sn) * r, by = y + (a * sn + l * c) * r * 0.9 - r * 0.2, sw = Math.sin(gal + ph) * r * 0.38;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + c * sw, by + r * 0.8 + sn * sw * 0.5); g.stroke();
  }
  g.translate(x, y - r * 0.35); g.rotate(f); g.fillStyle = coat;
  g.beginPath(); g.ellipse(0, 0, r * 1.35, r * 0.62, 0, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(r * 0.9, -r * 0.25); g.quadraticCurveTo(r * 1.5, -r * 0.55, r * 1.75, -r * 0.2); g.lineTo(r * 1.7, r * 0.25); g.quadraticCurveTo(r * 1.4, r * 0.3, r * 0.9, r * 0.3); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(r * 1.95, 0, r * 0.5, r * 0.27, 0.15, 0, TAU); g.fill();
  g.strokeStyle = '#1d1614'; g.lineWidth = r * 0.14; g.beginPath(); g.moveTo(-r * 1.3, 0); g.quadraticCurveTo(-r * 1.9, Math.sin(t * 8) * r * 0.3, -r * 2.1, r * 0.2); g.stroke();
  g.restore();
}

const HERO_TRANSITIONS=new WeakMap();
function connectHeroPose(u,pose,t,face,walkRate) {
  const key=pose.state,old=HERO_TRANSITIONS.get(u),reset=!old||t<old.t||t-old.t>.5,sample={...pose};
  // Sample tile travel, not screen coordinates (camera shake and wall lift move those).
  const mv=u.mv,step=mv?.dur>0 ? Math.min(1,mv.t/mv.dur) : 0;
  const gx=step ? u.tx+(mv.nx-u.tx)*step : u.tx, gy=step ? u.ty+(mv.ny-u.ty)*step : u.ty;
  const moving=key==='move',riding=pose.mounted;
  let walkPhase=0;
  if(moving) {
    if(!reset && old.state==='move'){
      const dt=t-old.t;
      const travel=Number.isFinite(gx+gy+old.gx+old.gy) && (mv?.dur>0||old.inStep)
        ? Math.hypot(gx-old.gx,gy-old.gy)*(riding ? 1.5 : 2.25) : dt*old.walkRate;
      walkPhase=(old.walkPhase+Math.min(dt*20,travel))%4;
    }
    sample.walkFrame=Math.floor(walkPhase+1e-9)%4;
    sample.stride=Math.sin(walkPhase*Math.PI/2);
    sample.bob=(1-Math.cos(walkPhase*Math.PI))*(riding?1.25:.82);
    pose.walkFrame=sample.walkFrame;pose.stride=sample.stride;pose.bob=sample.bob;
  }
  let layers;
  if(reset || (old.layers.length===1 && old.state===key && old.layers[0].key===key))
    layers=[{key,pose:sample,face,weight:1}];
  else {
    const blend=(key==='guard'||key==='hurt') ? .022 : moving ? .055 : .09;
    const mix=1-Math.exp(-Math.max(0,t-old.t)/blend);
    layers=old.layers.map(l=>({...l,weight:l.weight*(1-mix)}));
    const same=layers.find(l=>l.key===key);
    if(same){same.pose=sample;same.face=u.face;same.weight+=mix;}
    else if(mix>0)layers.push({key,pose:sample,face:u.face,weight:mix});
    layers=layers.filter(l=>l.weight>.001).sort((a,b)=>b.weight-a.weight).slice(0,4);
    const total=layers.reduce((n,l)=>n+l.weight,0);for(const l of layers)l.weight/=total;
  }
  for(const l of layers)l.face=face;   // 자세만 이어 붙이고, 이동 방향은 이전 이미지가 남지 않게 즉시 맞춘다.
  HERO_TRANSITIONS.set(u,{t,layers,state:key,walkPhase,walkRate,gx,gy,inStep:mv?.dur>0});
  pose.layers=layers;return pose;
}
// 같은 병종은 장수·병사와 세력에 관계없이 같은 동작을 선택한다.
const CLASS_ANIMATIONS = {
  sword:    { attack:'slash', thrust:'thrust', pike:'thrust' },
  spear:    { attack:'thrust', sweep:'slash', spin:'slash', heavy:'slash' },
  cavalry:  { attack:'thrust', sweep:'slash', spin:'slash', heavy:'slash' },
  archer:   { attack:'shoot', melee:'slash' },
  military: { attack:'cast', heal:'heal', bless:'heal' },
};
function heroPose(u, style, t) {
  const category=style?.unitPose==='melee'?'sword':u.category;
  const profile = CLASS_ANIMATIONS[category] || CLASS_ANIMATIONS.sword;
  const action = u.anim > 0 ? u.actionKind || 'attack' : '';
  const duration = action === 'attack' || action === 'melee' ? .28 : .4;
  const progress = Math.max(0, Math.min(1, 1 - u.anim / duration));
  const kick = action ? (1 - progress) ** 2 : 0;
  const moving = u.moving || u.dashQ?.length > 0 || u.mv?.dur>0;
  let state = action ? profile[action] || profile.attack : moving ? 'move' : 'idle';
  if (u.stun > 0 || u.knockQ?.length || u.hitT > 0 && !(action && progress < .7)) state = u.hitState > 0 ? 'guard' : 'hurt';
  const walkRate = u.dashQ?.length || ['retreat','flee'].includes(u.order?.type) ? 10 : 8;
  const pose = {
    state, progress, smooth:true, mounted:category==='cavalry', trail:kick, power:1, walkFrame:0,
    stride:0, bob:0, breath:Math.sin(t*2.2+(u.id||0))*.007,
    angle:u.face, pull:state==='shoot' ? .7*kick : 0, reach:state==='thrust' ? 12*kick : 0,
    impact:Math.max(0,Math.min(1,(u.hitT||0)/(u.hitDuration||.35))),
  };
  if(action && state!=='hurt' && state!=='guard')pose.beat=actionBeat(state,progress);
  const face = state==='move' && u.mv && (u.mv.nx!==u.tx || u.mv.ny!==u.ty)
    ? Math.atan2(u.mv.ny-u.ty,u.mv.nx-u.tx) : u.face;
  return connectHeroPose(u,pose,t,face,walkRate);
}

// 로비·전략·상세도 전투와 같은 캐릭터 이미지를 사용한다.
function drawBody(g,x,y,r,face,s,o={}){drawBattleBody(g,x,y,r,face,s,o);}

// UI에서도 병과별 몸체 높이를 유지하며, 무기·말 전체가 칸 안에 들어가게 한다.
function drawBattlePortrait(g,x,y,w,h,s,o={}){
  if(!BATTLE_ART.models.size)return;
  const key=battleModelKey(s,o.team),model=BATTLE_ART.models.get(key),image=model?.idle?.[1]||model?.frames?.[0];
  if(!image){if(BATTLE_ART.deferred)BATTLE_ART.want([key]);return;}
  const ref=model.idleHeight||battleFrameHeight(image),foot=image.footX??image.width/2;
  // 무기가 칸 경계에 닿아도 병사 배율이 사라지지 않게, 칸에 맞춘 다음 한 번만 적용한다.
  const scale=battleUnitScale(s)*Math.min(battleBaseHeight(Math.min(w/6,h/5.4),s)/ref, (w-4)/image.width, (h-4)/image.height);
  if(scale<=0)return;
  const pivotX=Math.max(2+foot*scale,Math.min(w/2,w-2-(image.width-foot)*scale));
  const belowFoot=image.height-(image.footY??image.height);
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
  drawBattleBody(g,x+pivotX,y+h-2-belowFoot*scale,scale*ref/battleSpriteHeight(1,s),Math.PI/4,s,{...o,pose:{state:'idle'}});
  g.restore();
}

// 효과 선은 정수 픽셀만 칠한다.
function pixelLine(g, x, y, xx, yy, col, width = 1) {
  x = Math.round(x); y = Math.round(y); xx = Math.round(xx); yy = Math.round(yy);
  const dx = Math.abs(xx - x), dy = -Math.abs(yy - y), sx = x < xx ? 1 : -1, sy = y < yy ? 1 : -1; let err = dx + dy;
  g.fillStyle = col;
  for (;;) { g.fillRect(x, y, width, width); if (x === xx && y === yy) break; const e = err * 2; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; } }
}
function pixelPoly(g, pts, col) {
  g.fillStyle = col;
  const lo = Math.floor(Math.min(...pts.map(p => p[1]))), hi = Math.ceil(Math.max(...pts.map(p => p[1])));
  for (let y = lo; y < hi; y++) {
    const edges = [];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) edges.push(a[0] + (y + 0.5 - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
    edges.sort((a, b) => a - b);
    for (let i = 0; i + 1 < edges.length; i += 2) { const x = Math.ceil(edges[i]); g.fillRect(x, y, Math.max(0, Math.ceil(edges[i + 1]) - x), 1); }
  }
}

const BATTLE_ATLASES = [{"file":"units-0.png","view":"front","keys":["guan","lubu","zhao","diao","dian","huang","kong","ally_sword","ally_archer","ally_shield","ally_cav","mage"],"frames":[{"x":38,"y":97,"w":170,"h":190,"sx":64,"sy":97},{"x":271,"y":97,"w":180,"h":190,"sx":295,"sy":97},{"x":507,"y":42,"w":257,"h":248,"sx":609,"sy":42},{"x":773,"y":39,"w":253,"h":251,"sx":882,"sy":39},{"x":1058,"y":77,"w":185,"h":213,"sx":1141,"sy":77},{"x":1285,"y":77,"w":232,"h":213,"sx":1375,"sy":77},{"x":68,"y":343,"w":162,"h":180,"sx":139,"sy":343},{"x":288,"y":342,"w":173,"h":181,"sx":371,"sy":342},{"x":524,"y":349,"w":235,"h":173,"sx":626,"sy":349},{"x":772,"y":346,"w":243,"h":180,"sx":868,"sy":346},{"x":1071,"y":347,"w":173,"h":176,"sx":1141,"sy":347},{"x":1301,"y":352,"w":180,"h":171,"sx":1384,"sy":352},{"x":78,"y":579,"w":144,"h":161,"sx":131,"sy":579},{"x":300,"y":577,"w":166,"h":164,"sx":367,"sy":577},{"x":580,"y":590,"w":147,"h":146,"sx":633,"sy":590},{"x":818,"y":590,"w":152,"h":146,"sx":874,"sy":590},{"x":1099,"y":597,"w":152,"h":146,"sx":1150,"sy":597},{"x":1339,"y":599,"w":141,"h":144,"sx":1389,"sy":599},{"x":78,"y":815,"w":137,"h":174,"sx":84,"sy":815},{"x":302,"y":826,"w":154,"h":163,"sx":304,"sy":826},{"x":528,"y":791,"w":238,"h":200,"sx":631,"sy":791},{"x":780,"y":789,"w":245,"h":204,"sx":885,"sy":789},{"x":1103,"y":829,"w":136,"h":161,"sx":1150,"sy":829},{"x":1324,"y":825,"w":161,"h":165,"sx":1384,"sy":825}]},{"file":"units-1.png","view":"front","keys":["soldier","archer","shield","cav","captain","hua","jang","gong","lulingqi","gao","cao","xia"],"frames":[{"x":72,"y":66,"w":136,"h":150,"sx":125,"sy":66},{"x":314,"y":66,"w":131,"h":150,"sx":367,"sy":66},{"x":571,"y":66,"w":148,"h":150,"sx":633,"sy":66},{"x":820,"y":66,"w":145,"h":155,"sx":883,"sy":66},{"x":1057,"y":34,"w":176,"h":188,"sx":1062,"sy":34},{"x":1311,"y":34,"w":177,"h":193,"sx":1315,"sy":34},{"x":16,"y":276,"w":266,"h":206,"sx":117,"sy":276},{"x":286,"y":277,"w":259,"h":205,"sx":374,"sy":277},{"x":561,"y":261,"w":193,"h":217,"sx":644,"sy":261},{"x":811,"y":261,"w":192,"h":221,"sx":890,"sy":261},{"x":1038,"y":293,"w":240,"h":189,"sx":1136,"sy":293},{"x":1290,"y":288,"w":239,"h":194,"sx":1384,"sy":288},{"x":16,"y":523,"w":269,"h":221,"sx":116,"sy":523},{"x":286,"y":523,"w":267,"h":222,"sx":381,"sy":523},{"x":545,"y":516,"w":218,"h":234,"sx":644,"sy":516},{"x":790,"y":516,"w":203,"h":235,"sx":884,"sy":516},{"x":1041,"y":530,"w":251,"h":220,"sx":1127,"sy":530},{"x":1296,"y":530,"w":226,"h":220,"sx":1369,"sy":530},{"x":16,"y":775,"w":222,"h":215,"sx":113,"sy":775},{"x":272,"y":779,"w":227,"h":208,"sx":375,"sy":779},{"x":546,"y":804,"w":201,"h":183,"sx":649,"sy":804},{"x":793,"y":803,"w":210,"h":183,"sx":900,"sy":803},{"x":1058,"y":811,"w":195,"h":176,"sx":1136,"sy":811},{"x":1304,"y":811,"w":212,"h":181,"sx":1395,"sy":811}]},{"file":"units-2.png","view":"front","keys":["xiahouyuan","liubei","zhangfei","machao","xuhuang","yuan","yan","wen","sima","xuchu","dong","guo"],"frames":[{"x":42,"y":29,"w":191,"h":213,"sx":115,"sy":29},{"x":311,"y":34,"w":187,"h":208,"sx":384,"sy":34},{"x":579,"y":84,"w":168,"h":157,"sx":659,"sy":84},{"x":806,"y":84,"w":184,"h":157,"sx":897,"sy":84},{"x":1057,"y":91,"w":215,"h":150,"sx":1126,"sy":91},{"x":1316,"y":91,"w":196,"h":150,"sx":1381,"sy":91},{"x":32,"y":277,"w":243,"h":218,"sx":123,"sy":277},{"x":297,"y":272,"w":246,"h":223,"sx":395,"sy":272},{"x":568,"y":280,"w":210,"h":215,"sx":636,"sy":280},{"x":806,"y":277,"w":220,"h":218,"sx":881,"sy":277},{"x":1053,"y":316,"w":184,"h":179,"sx":1160,"sy":316},{"x":1294,"y":312,"w":188,"h":183,"sx":1388,"sy":312},{"x":32,"y":525,"w":245,"h":226,"sx":122,"sy":525},{"x":304,"y":527,"w":239,"h":224,"sx":401,"sy":527},{"x":556,"y":527,"w":234,"h":224,"sx":635,"sy":527},{"x":799,"y":524,"w":240,"h":227,"sx":881,"sy":524},{"x":1073,"y":570,"w":158,"h":181,"sx":1149,"sy":570},{"x":1306,"y":570,"w":170,"h":181,"sx":1384,"sy":570},{"x":32,"y":821,"w":215,"h":156,"sx":120,"sy":821},{"x":296,"y":818,"w":209,"h":159,"sx":383,"sy":818},{"x":569,"y":787,"w":183,"h":190,"sx":657,"sy":787},{"x":794,"y":786,"w":208,"h":191,"sx":899,"sy":786},{"x":1082,"y":817,"w":149,"h":160,"sx":1141,"sy":817},{"x":1322,"y":816,"w":139,"h":161,"sx":1373,"sy":816}]},{"file":"units-3.png","view":"front","keys":["xun","emage","f_xian","f_bing","f_nu","f_ji","f_qing","f_hubao","f_bai","f_dan","ally_spear","enemy_spear"],"frames":[{"x":83,"y":79,"w":126,"h":170,"sx":133,"sy":79},{"x":299,"y":79,"w":142,"h":170,"sx":363,"sy":79},{"x":592,"y":79,"w":126,"h":170,"sx":645,"sy":79},{"x":808,"y":81,"w":139,"h":168,"sx":879,"sy":81},{"x":1093,"y":55,"w":136,"h":194,"sx":1112,"sy":55},{"x":1319,"y":55,"w":133,"h":194,"sx":1340,"sy":55},{"x":64,"y":277,"w":234,"h":227,"sx":159,"sy":277},{"x":300,"y":279,"w":254,"h":227,"sx":390,"sy":279},{"x":602,"y":356,"w":142,"h":143,"sx":644,"sy":356},{"x":824,"y":356,"w":144,"h":143,"sx":869,"sy":356},{"x":1072,"y":311,"w":208,"h":193,"sx":1138,"sy":311},{"x":1298,"y":314,"w":206,"h":190,"sx":1373,"sy":314},{"x":86,"y":599,"w":159,"h":144,"sx":135,"sy":599},{"x":312,"y":599,"w":160,"h":144,"sx":364,"sy":599},{"x":526,"y":526,"w":254,"h":219,"sx":609,"sy":526},{"x":752,"y":525,"w":265,"h":221,"sx":882,"sy":525},{"x":1064,"y":580,"w":177,"h":165,"sx":1150,"sy":580},{"x":1285,"y":580,"w":198,"h":165,"sx":1380,"sy":580},{"x":81,"y":812,"w":152,"h":149,"sx":134,"sy":812},{"x":307,"y":812,"w":154,"h":149,"sx":362,"sy":812},{"x":535,"y":816,"w":182,"h":145,"sx":644,"sy":816},{"x":772,"y":816,"w":176,"h":145,"sx":874,"sy":816},{"x":1063,"y":816,"w":171,"h":145,"sx":1163,"sy":816},{"x":1286,"y":816,"w":174,"h":145,"sx":1389,"sy":816}]},{"file":"back-0.png","view":"back","keys":["guan","lubu","zhao","diao","dian","huang","kong","ally_sword","ally_archer","ally_shield","ally_cav","mage"],"frames":[{"x":44,"y":96,"w":204,"h":189,"sx":130,"sy":96},{"x":282,"y":96,"w":207,"h":190,"sx":372,"sy":96},{"x":508,"y":14,"w":260,"h":276,"sx":608,"sy":14},{"x":779,"y":16,"w":247,"h":275,"sx":870,"sy":16},{"x":1053,"y":71,"w":224,"h":219,"sx":1143,"sy":71},{"x":1301,"y":73,"w":223,"h":217,"sx":1393,"sy":73},{"x":63,"y":344,"w":178,"h":183,"sx":117,"sy":344},{"x":288,"y":339,"w":185,"h":185,"sx":353,"sy":339},{"x":508,"y":344,"w":237,"h":183,"sx":622,"sy":344},{"x":766,"y":344,"w":247,"h":183,"sx":881,"sy":344},{"x":1055,"y":346,"w":190,"h":181,"sx":1135,"sy":346},{"x":1301,"y":350,"w":202,"h":183,"sx":1387,"sy":350},{"x":66,"y":573,"w":165,"h":175,"sx":129,"sy":573},{"x":300,"y":573,"w":175,"h":171,"sx":374,"sy":573},{"x":569,"y":589,"w":168,"h":155,"sx":625,"sy":589},{"x":815,"y":589,"w":163,"h":153,"sx":871,"sy":589},{"x":1094,"y":592,"w":150,"h":156,"sx":1149,"sy":592},{"x":1322,"y":590,"w":156,"h":158,"sx":1383,"sy":590},{"x":57,"y":786,"w":156,"h":199,"sx":199,"sy":786},{"x":299,"y":789,"w":161,"h":198,"sx":449,"sy":789},{"x":517,"y":773,"w":239,"h":225,"sx":623,"sy":773},{"x":772,"y":766,"w":235,"h":232,"sx":881,"sy":766},{"x":1082,"y":815,"w":166,"h":169,"sx":1167,"sy":815},{"x":1323,"y":815,"w":171,"h":175,"sx":1402,"sy":815}]},{"file":"back-1.png","view":"back","keys":["soldier","archer","shield","cav","captain","hua","jang","gong","lulingqi","gao","cao","xia"],"frames":[{"x":80,"y":65,"w":133,"h":149,"sx":124,"sy":65},{"x":317,"y":65,"w":135,"h":152,"sx":364,"sy":65},{"x":568,"y":65,"w":147,"h":152,"sx":634,"sy":65},{"x":824,"y":64,"w":142,"h":157,"sx":896,"sy":64},{"x":1072,"y":37,"w":163,"h":181,"sx":1228,"sy":37},{"x":1328,"y":37,"w":163,"h":184,"sx":1484,"sy":37},{"x":16,"y":268,"w":257,"h":215,"sx":144,"sy":268},{"x":272,"y":269,"w":247,"h":216,"sx":390,"sy":269},{"x":544,"y":258,"w":191,"h":219,"sx":623,"sy":258},{"x":792,"y":262,"w":197,"h":215,"sx":846,"sy":262},{"x":1046,"y":285,"w":229,"h":194,"sx":1142,"sy":285},{"x":1297,"y":285,"w":234,"h":198,"sx":1403,"sy":285},{"x":15,"y":521,"w":259,"h":229,"sx":141,"sy":521},{"x":272,"y":523,"w":246,"h":230,"sx":391,"sy":523},{"x":559,"y":512,"w":194,"h":239,"sx":661,"sy":512},{"x":799,"y":513,"w":197,"h":239,"sx":898,"sy":513},{"x":1050,"y":531,"w":231,"h":225,"sx":1154,"sy":531},{"x":1305,"y":531,"w":225,"h":226,"sx":1410,"sy":531},{"x":18,"y":771,"w":219,"h":211,"sx":120,"sy":771},{"x":266,"y":772,"w":219,"h":206,"sx":364,"sy":772},{"x":544,"y":799,"w":197,"h":183,"sx":645,"sy":799},{"x":791,"y":799,"w":206,"h":183,"sx":891,"sy":799},{"x":1043,"y":799,"w":220,"h":183,"sx":1137,"sy":799},{"x":1298,"y":803,"w":215,"h":179,"sx":1390,"sy":803}]},{"file":"back-2.png","view":"back","keys":["xiahouyuan","liubei","zhangfei","machao","xuhuang","yuan","yan","wen","sima","xuchu","dong","guo"],"frames":[{"x":34,"y":23,"w":210,"h":223,"sx":123,"sy":23},{"x":301,"y":24,"w":206,"h":222,"sx":390,"sy":24},{"x":574,"y":75,"w":188,"h":167,"sx":659,"sy":75},{"x":804,"y":74,"w":193,"h":168,"sx":897,"sy":74},{"x":1063,"y":81,"w":208,"h":165,"sx":1133,"sy":81},{"x":1301,"y":81,"w":207,"h":163,"sx":1373,"sy":81},{"x":29,"y":268,"w":262,"h":231,"sx":135,"sy":268},{"x":300,"y":268,"w":241,"h":231,"sx":394,"sy":268},{"x":569,"y":268,"w":227,"h":231,"sx":649,"sy":268},{"x":806,"y":268,"w":226,"h":230,"sx":886,"sy":268},{"x":1056,"y":313,"w":209,"h":183,"sx":1155,"sy":313},{"x":1293,"y":310,"w":206,"h":186,"sx":1390,"sy":310},{"x":34,"y":518,"w":248,"h":234,"sx":129,"sy":518},{"x":300,"y":518,"w":238,"h":234,"sx":397,"sy":518},{"x":559,"y":517,"w":238,"h":235,"sx":651,"sy":517},{"x":796,"y":517,"w":247,"h":235,"sx":891,"sy":517},{"x":1070,"y":561,"w":185,"h":191,"sx":1158,"sy":561},{"x":1302,"y":561,"w":187,"h":191,"sx":1393,"sy":561},{"x":33,"y":814,"w":220,"h":167,"sx":132,"sy":814},{"x":295,"y":814,"w":219,"h":167,"sx":393,"sy":814},{"x":564,"y":777,"w":201,"h":204,"sx":662,"sy":777},{"x":795,"y":777,"w":213,"h":204,"sx":906,"sy":777},{"x":1075,"y":810,"w":178,"h":171,"sx":1152,"sy":810},{"x":1310,"y":810,"w":175,"h":171,"sx":1386,"sy":810}]},{"file":"back-3.png","view":"back","keys":["xun","emage","f_xian","f_bing","f_nu","f_ji","f_qing","f_hubao","f_bai","f_dan","ally_spear","enemy_spear"],"frames":[{"x":68,"y":71,"w":164,"h":179,"sx":134,"sy":71},{"x":304,"y":71,"w":159,"h":177,"sx":369,"sy":71},{"x":573,"y":71,"w":163,"h":181,"sx":644,"sy":71},{"x":810,"y":71,"w":160,"h":181,"sx":881,"sy":71},{"x":1089,"y":34,"w":166,"h":212,"sx":1245,"sy":34},{"x":1327,"y":34,"w":160,"h":218,"sx":1476,"sy":34},{"x":66,"y":268,"w":235,"h":249,"sx":157,"sy":268},{"x":320,"y":267,"w":245,"h":250,"sx":411,"sy":267},{"x":604,"y":352,"w":146,"h":150,"sx":651,"sy":352},{"x":827,"y":352,"w":149,"h":153,"sx":877,"sy":352},{"x":1076,"y":307,"w":211,"h":201,"sx":1156,"sy":307},{"x":1309,"y":312,"w":204,"h":196,"sx":1395,"sy":312},{"x":79,"y":590,"w":150,"h":155,"sx":138,"sy":590},{"x":312,"y":591,"w":149,"h":156,"sx":366,"sy":591},{"x":549,"y":522,"w":251,"h":229,"sx":633,"sy":522},{"x":780,"y":525,"w":258,"h":226,"sx":862,"sy":525},{"x":1069,"y":578,"w":199,"h":169,"sx":1154,"sy":578},{"x":1302,"y":576,"w":191,"h":171,"sx":1388,"sy":576},{"x":74,"y":802,"w":159,"h":161,"sx":133,"sy":802},{"x":306,"y":803,"w":166,"h":163,"sx":369,"sy":803},{"x":579,"y":800,"w":189,"h":163,"sx":645,"sy":800},{"x":819,"y":800,"w":190,"h":166,"sx":885,"sy":800},{"x":1096,"y":803,"w":190,"h":160,"sx":1161,"sy":803},{"x":1324,"y":802,"w":187,"h":164,"sx":1393,"sy":802}]}];
STYLES.zhangliao={...STYLES.jang};
STYLES.lubu_sword={...STYLES.ally_sword};STYLES.lubu_spear={...STYLES.ally_spear};STYLES.lubu_archer={...STYLES.ally_archer};STYLES.lubu_mage={...STYLES.mage};
for(const [key,style] of Object.entries(STYLES)) style.battleStyle=key;
const BATTLE_ART={ready:typeof Image==='undefined',loading:false,error:'',models:new Map(),installedBy:new Map(),job:null,want(){},groundTiles:null,terrainObjects:null,titleWeapons:[],attempt:0};
const HERO_REWORK_KEYS=['gao','yuan','cao','xia','dian','yan','wen','xiahouyuan','xuchu','guo','sima','liubei','guan','kong','zhao','diao','huang','captain','jang','gong','zhangfei','machao','xuhuang','dong','xun','hua'];
const SHU_STYLE_KEYS=['liubei','guan','zhangfei'];
const LUBU_STYLE_KEYS=['gao','yuan','cao','xia','dian','yan'];
const LULINGQI_STYLE_KEYS=['lubu','gao'];
const STRONG_LUBU_KEYS=['lubu'];
const STRONG_GAO_KEYS=['gao'];
const TROOP_REWORK_BINDINGS={troop_sword:['ally_sword','soldier'],troop_spear:['ally_spear','enemy_spear'],troop_sword_shield:['ally_shield','shield_sword'],troop_spear_shield:['ally_shield_spear','shield'],f_xian:['f_xian','f_xian_enemy'],f_bing:['f_bing','f_bing_enemy']};
const LUBU_FACE_REWORK_KEYS=['f_bing'];
const LUBU_COMMON_REWORK_BINDINGS={troop_sword:['lubu_sword'],troop_spear:['lubu_spear'],troop_archer:['lubu_archer'],troop_mage:['lubu_mage']};
const LUBU_FACTION_HERO_BINDINGS={
  warrior:['haomeng','weixu','houcheng','songxian','zhangchao','xuelan','lifeng_lu','lijue'],archer:['caoxing','zhangmiao'],
  cavalry:['chenglian'],strategist:['chengong','xusi','wangkai'],female_strategist:[],heavy:[],female_cavalry:[]
};
const LUBU_POLISHED_HERO_BINDINGS={
  warrior:['haomeng','weixu','houcheng','songxian','zhangchao','xuelan','lifeng_lu','lijue'],archer:['caoxing','zhangmiao'],
  cavalry:['chenglian'],strategist:['xusi','wangkai'],chengong:['chengong']
};
// 고유 이미지가 없던 A등급 이상 장수(전풍·장합·조인·가후·방통·법정·위연): 여포 세력 v387 역할 시트의 강조색(빨강·보라)을 장수별 색으로 다시 칠해 쓴다. [시트, 색상°, 채도, 명도+, 명도×]
// 통합 시트 목록이 없는 구버전 설치본에서만 이 재채색 표를 사용한다.
const LEGACY_A_HERO_ART={tianfeng:['strategist',130,.45,0,1],zhanghe:['warrior',190,.6,0,1],caoren:['heavy',210,.6,0,1],jiaxu:['strategist',165,.4,0,.8],pangtong:['strategist',40,.35,0,.9],fazheng:['strategist',155,.5,0,1],weiyan:['warrior',25,.75,0,1]};
const A_UNIQUE_HERO_KEYS=['yuan','yan','wen','cao','xia','dian','xiahouyuan','guo','xun','sima','xuchu','xuhuang','liubei','guan','zhangfei','zhao','kong','huang','machao'];
const A_HERO_MODEL_KEYS=new Set([...Object.keys(LEGACY_A_HERO_ART),...A_UNIQUE_HERO_KEYS]);   // 그림 키 'a_'+장수키 를 쓰는 A등급 장수 전체 (styleOf·시험은 이 집합만 본다)
function recolorHeroPixels(d,[,h,s,la,lm]){   // RGBA 배열을 제자리에서 바꾼다. 피부·갈색(색상 15~30°)·무채색은 그대로 둔다
  for(let i=0;i<d.length;i+=4){
    if(d[i+3]<8)continue;const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,dd=mx-mn;if(dd<.06)continue;
    const sat=dd/(1-Math.abs(2*l-1)),hue=(mx===r?((g-b)/dd+6)%6:mx===g?(b-r)/dd+2:(r-g)/dd+4)*60;
    if(l>=.8||!((hue>=340||hue<=12)&&sat>.4||hue>=235&&hue<=325&&sat>.05))continue;   // 보라 관복은 채도가 낮아 .05 까지 받는다. 흰 소매·깃털의 옅은 분홍·보라 그림자(밝기 .8 이상)는 제외
    const L=Math.min(1,la+lm*l),S=s*Math.min(1,sat/.6),q=L<.5?L*(1+S):L+S-L*S,p=2*L-q,f=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};
    d[i]=f(h/360+1/3)*255;d[i+1]=f(h/360)*255;d[i+2]=f(h/360-1/3)*255;
  }
}
const REMAINING_REWORK_BINDINGS={"huang":["huang"],"captain":["captain"],"hua":["hua"],"jang":["jang"],"gong":["gong"],"lulingqi":["lulingqi"],"zhangfei":["zhangfei"],"machao":["machao"],"xuhuang":["xuhuang"],"dong":["dong"],"xun":["xun"],"troop_archer":["ally_archer","archer"],"troop_cav":["ally_cav","cav"],"troop_mage":["mage","emage"],"f_nu":["f_nu","f_nu_enemy"],"f_ji":["f_ji","f_ji_enemy"],"f_qing":["f_qing","f_qing_enemy"],"f_hubao":["f_hubao","f_hubao_enemy"],"f_bai":["f_bai","f_bai_enemy"],"f_dan":["f_dan","f_dan_enemy"]};
const FINAL_HERO_REWORK_KEYS=['wen','xiahouyuan','xuchu','guo','sima','kong','zhao','diao','huang','captain','jang','gong','machao','xuhuang','dong','xun','hua','zhangliao'];
const FINAL_REWORK_BINDINGS={troop_sword:['ally_sword','soldier'],troop_spear:['ally_spear','enemy_spear'],troop_sword_shield:['ally_shield','shield_sword'],troop_spear_shield:['ally_shield_spear','shield'],f_xian:['f_xian','f_xian_enemy'],troop_archer:['ally_archer','archer'],troop_cav:['ally_cav','cav'],troop_mage:['mage','emage'],f_nu:['f_nu','f_nu_enemy'],f_ji:['f_ji','f_ji_enemy'],f_qing:['f_qing','f_qing_enemy'],f_hubao:['f_hubao','f_hubao_enemy'],f_bai:['f_bai','f_bai_enemy'],f_dan:['f_dan','f_dan_enemy']};
// 먹선·천·피부·금속에 공통으로 쓰는 색 단계.
const UNIT_COLORS=(
  '201d23 302b30 443c40 5a5051 74696a 928686 b3a6a2 d3c6bd f2e8da '+
  '252c36 354250 495c6a 657c88 8199a2 a5bdc2 cbd9d6 e8eee6 '+
  '382624 55342c 754735 985d42 b87954 d39469 e5b184 f3cda6 f8dfbf '+
  '422f24 62452a 856034 aa7c3d ca9950 e1b665 f0cf86 f6e3ae '+
  '42232b 632b32 84353a a64342 c6564c df7260 ed927a f4b7a1 '+
  '382b42 513553 704467 915881 ad729a ca93af dfb5c7 '+
  '292c46 39395a 504b78 6a6394 8980ac a89fc1 ccc4d5 '+
  '243244 2e465f 3d5c80 4b75a2 6593bb 85afcf aacddd d6e5e6 '+
  '233b3c 2b514a 36685a 448270 679c83 90b69b bbd1ae '+
  '30372a 444c32 5b6640 74834d 93a365 b1bc82 d2d9ac '+
  '452a21 663921 894c28 ae6432 d28142 e69e59 f3bd80'
).split(' ').map(hex=>parseInt(hex,16));
let unitColorTable;
const unitShadeBins=Uint8Array.from({length:768},(_,i)=>{
  const shift=i<256?0:i<512?13:-16;
  return Math.max(0,Math.min(255,(i&255)+shift))>>3;
});
function unitColorLookup(){
  if(unitColorTable)return unitColorTable;
  const table=new Uint32Array(32768);
  const colors=UNIT_COLORS.map(c=>[c,c>>16,(c>>8)&255,c&255]);
  for(let i=0;i<table.length;i++){
    const r=(i>>10)*8+4,g=((i>>5)&31)*8+4,b=(i&31)*8+4;
    let best=Infinity;
    for(const [color,cr,cg,cb] of colors){
      const dr=r-cr,dg=g-cg,db=b-cb;
      const distance=3*dr*dr+5*dg*dg+2*db*db;
      if(distance<best){best=distance;table[i]=color;}
    }
  }
  unitColorTable=table;return table;
}
function polishUnitPixels(data,width){
  const lookup=unitColorLookup(),light=new Uint8Array(data.length/4);
  for(let i=0,p=0;i<data.length;i+=4,p++){
    if(data[i+3]>=128)light[p]=(54*data[i]+183*data[i+1]+19*data[i+2])>>8;
  }
  for(let i=0,p=0;i<data.length;i+=4,p++){
    if(!data[i+3])continue;
    const l=light[p],above=p>=width?light[p-width]:0,below=p+width<light.length?light[p+width]:0;
    // Shade broad flat surfaces at horizontal edges; isolated highlights and thin weapon tips keep their value.
    let shade=0;
    if(l>50 && l<226){
      if(l-above>45 && l-below<12 && below-l<12)shade=256;
      else if(l-below>45 && l-above<12 && above-l<12)shade=512;
    }
    const r=unitShadeBins[shade+data[i]],g=unitShadeBins[shade+data[i+1]],b=unitShadeBins[shade+data[i+2]];
    const color=lookup[(r<<10)|(g<<5)|b];
    data[i]=color>>16;data[i+1]=(color>>8)&255;data[i+2]=color&255;
  }
}
// 전투 기본 배율로 면적을 먼저 샘플링한 뒤 도트 경계와 명암을 확정한다.
function finishUnitGrid(data,width){
  const lights=new Uint8Array(data.length/4);
  for(let i=0,p=0;i<data.length;i+=4,p++){
    if(data[i+3]>=72)lights[p]=(54*data[i]+183*data[i+1]+19*data[i+2])>>8;
  }
  for(let i=0,p=0;i<data.length;i+=4,p++){
    const a=data[i+3];
    if(a<72){
      // 끊긴 테두리만 메운다. 두꺼운 먹선과 가느다란 장식에는 선을 덧대지 않는다.
      const above=lights[p-width],left=lights[p-1];
      const lowerEdge=above>60 && lights[p-2*width]>0;
      const rightEdge=left>60 && lights[p-2]>0;
      if(lowerEdge || rightEdge){
        data[i]=32;data[i+1]=29;data[i+2]=35;data[i+3]=255;
      }else data[i+3]=0;
      continue;
    }
    data[i+3]=255;
    const l=lights[p];
    if(a<165 && l<95){
      data[i]=32;data[i+1]=29;data[i+2]=35;
      continue;
    }
    const top=lights[p-width],bottom=lights[p+width],left=lights[p-1],right=lights[p+1];
    const local=((top||l)+(bottom||l)+(left||l)+(right||l))/4;
    const contrast=Math.max(-26,Math.min(34,(l-local)*.8));
    const lift=l<42?0:l<145?12:16;
    const rim=l>42 && (top<35||left<35) && bottom && right ? 24 : 0;
    for(let channel=i;channel<i+3;channel++){
      data[channel]+=lift+contrast+rim+(data[channel]-l)*.35;
    }
  }
  polishUnitPixels(data,width);
}
function prepareUnitGrid(model,style){
  // 대기·이동·공격이 같은 프레임을 재사용할 때는 한 칸만 만든다.
  const refs=new Map();
  for(const f of model.idle)refs.set(f,model.idleHeight);
  for(const row of model.directions)for(const f of row)refs.set(f,model.directionHeight);
  for(const rows of Object.values(model.attacks))for(const row of rows)for(const f of row)refs.set(f,model.attackHeight);
  const atlas=document.createElement('canvas'),target=battleSpriteHeight(BATTLE_UNIT_RADIUS,style);
  const cells=new Map();
  const sheetWidth=512;
  let x=1,y=1,rowHeight=0;
  for(const [f,height] of refs){
    const scale=target/height,w=Math.round(f.width*scale),h=Math.round(f.height*scale);
    if(x+w>=sheetWidth){x=1;y+=rowHeight+2;rowHeight=0;}
    cells.set(f,{
      atlas,x,y,gridWidth:w,gridHeight:h,
      width:f.width,height:f.height,footX:f.footX,footY:f.footY,bodyHeight:f.bodyHeight
    });
    rowHeight=Math.max(rowHeight,h);x+=w+2;
  }
  atlas.width=sheetWidth;atlas.height=y+rowHeight+1;
  const g=atlas.getContext('2d');
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  for(const [f,cell] of cells)drawBattleFrame(g,f,cell.x,cell.y,cell.gridWidth,cell.gridHeight);
  const pixels=g.getImageData(0,0,atlas.width,atlas.height);
  finishUnitGrid(pixels.data,atlas.width);
  g.putImageData(pixels,0,0);
  // 몸체·접지 좌표는 원화 단위로 보존하고 새 시트만 참조해 원본 메모리를 놓는다.
  const packed=frame=>cells.get(frame);
  model.idle=model.idle.map(packed);
  model.directions=model.directions.map(row=>row.map(packed));
  for(const action of Object.keys(model.attacks)){
    model.attacks[action]=model.attacks[action].map(row=>row.map(packed));
  }
}
function extractBattleSprite(image,b,tint=false,cutoff=128) {   // tint: true 면 적군 색, LEGACY_A_HERO_ART 항목이면 그 장수 색으로 다시 칠한다
  // 이미 정리된 몸체는 원본 시트의 영역을 바로 그린다. 지형 타일·색상 변환은 실제 캔버스가 필요하다.
  if(b.clean && !tint && b.bodyHeight>0){
    return {atlas:image,x:b.x,y:b.y,width:b.w,height:b.h,footX:b.footX,footY:b.footY,bodyHeight:b.bodyHeight};
  }
  const c=document.createElement('canvas');c.width=b.w;c.height=b.h;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;g.drawImage(image,b.x,b.y,b.w,b.h,0,0,b.w,b.h);
  if(b.clean&&tint!==true){if(Array.isArray(tint)){const pixels=g.getImageData(0,0,b.w,b.h);recolorHeroPixels(pixels.data,tint);g.putImageData(pixels,0,0);}c.footX=b.footX;c.footY=b.footY;c.bodyHeight=b.bodyHeight;return c;}
  const pixels=g.getImageData(0,0,b.w,b.h),d=pixels.data,seen=new Uint8Array(b.w*b.h),queue=new Int32Array(b.w*b.h);let head=0,tail=1;const seed=(b.sy-b.y)*b.w+b.sx-b.x;queue[0]=seed;seen[seed]=1;
  if(seed<0||seed>=seen.length||d[seed*4+3]<cutoff)throw new Error('스프라이트 투명 경계 오류');
  // 같은 사각형에 걸친 이웃의 무기를 제거하고 이 스프라이트의 연결된 알파만 사용한다.
  while(head<tail){const i=queue[head++],x=i%b.w,y=Math.floor(i/b.w);for(const n of [x?i-1:-1,x+1<b.w?i+1:-1,y?i-b.w:-1,y+1<b.h?i+b.w:-1])if(n>=0&&!seen[n]&&d[n*4+3]>=cutoff){seen[n]=1;queue[tail++]=n;}}
  if(tail<Math.min(500,Math.max(120,b.w*b.h*.02)))throw new Error('빈 스프라이트 이미지');
  for(let i=0;i<seen.length;i++){const j=i*4;if(!seen[i]){d[j+3]=0;continue;}d[j+3]=255;if(tint===true&&d[j+2]>d[j]*1.18&&d[j+2]>d[j+1]*1.05){const r=d[j],g=d[j+1],blue=d[j+2];d[j]=Math.min(255,blue*.9+25);d[j+1]=g*.7+8;d[j+2]=r*.8+8;}}
  const rows=new Uint32Array(b.h);let widest=0;for(let y=0;y<b.h;y++){for(let x=0;x<b.w;x++)rows[y]+=seen[y*b.w+x];widest=Math.max(widest,rows[y]);}
  let footY=b.h-1;while(footY>0&&rows[footY]<widest*.18)footY--;
  const feet=new Uint32Array(b.w);let total=0;for(let y=Math.max(0,footY-Math.ceil(b.h*.08));y<=footY;y++)for(let x=0;x<b.w;x++)if(seen[y*b.w+x]){feet[x]++;total++;}
  let weight=0;c.footX=b.w/2;for(let x=0;x<b.w;x++){weight+=feet[x];if(weight>=total/2){c.footX=x;break;}}
  let mass=0,top=0;while(top<b.h&&mass<tail*.15){for(let x=0;x<b.w;x++)mass+=seen[top*b.w+x];top++;}c.footY=footY;c.bodyHeight=footY-top+1;
  if(Array.isArray(tint))recolorHeroPixels(d,tint);

  g.putImageData(pixels,0,0);return c;
}
function loadBattleArt(defer=false) {
  if(typeof Image==='undefined')return Promise.resolve();if(BATTLE_ART.loading)return BATTLE_ART.promise;
  BATTLE_ART.deferred=false;BATTLE_ART.roster=null;BATTLE_ART.ready=false;BATTLE_ART.loading=true;BATTLE_ART.error='';BATTLE_ART.models.clear();BATTLE_ART.installedBy.clear();BATTLE_ART.terrainObjects=null;BATTLE_ART.titleWeapons=[];const attempt=++BATTLE_ART.attempt;
  const fetchImage=(path,version)=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error(path));image.src=path+'?v='+version+'&try='+attempt;});
  // 작업 목록(v0.1.406): 시트 한 장 = 작업 하나. 이번 전투에 필요한 모델(BATTLE_ART.want)을 만드는 작업을 먼저, 나머지는 기본 순서로 처리한다.
  // 미리 받기: 처리할 순서대로 앞의 AHEAD 장을 동시에 받아 둔다. 창을 두는 것은 해독된 시트(장당 약 6MB)가 한꺼번에 메모리에 쌓이지 않게 하려는 것.
  const AHEAD=6,jobs=[],wanted=new Set();let wantSeq=0;
  const queued=()=>[...jobs.filter(j=>j.want&&!j.done).sort((a,b)=>a.want-b.want),...jobs.filter(j=>!j.want&&!j.done)];
  const fetchJob=j=>{if(!j.image){j.image=Promise.all([fetchImage(j.path,j.version),j.enemyPath?fetchImage(j.enemyPath,j.version):Promise.resolve(null),...(j.extraPaths||[]).map(path=>fetchImage(path,j.version))]);j.image.catch(()=>{});}return j.image;};
  const finalJobs=new Map();
  const mark=()=>{for(const key of wanted){const last=finalJobs.get(key);if(last&&!last.done&&!last.want)last.want=++wantSeq;}for(const j of queued().slice(0,AHEAD+1))fetchJob(j);};   // 같은 모델을 여러 작업이 만들면 기본 순서상 마지막 작업이 최종 그림이다
  BATTLE_ART.want=keys=>{let added=false;for(const k of keys)if(!wanted.has(k)){wanted.add(k);added=true;}if(added&&jobs.length)mark();};
  const add=(folder,version,list,keysOf,run)=>{for(const h of list)jobs.push({name:h.key||h.file,path:'src/assets/'+folder+'/'+h.file,enemyPath:h.enemyFile?'src/assets/'+folder+'/'+h.enemyFile:null,version,extraPaths:(h.extraFiles||[]).map(file=>'src/assets/'+folder+'/'+file),keys:keysOf(h),run:images=>run(h,images[0],images[1],images.slice(2)),index:jobs.length});};
  const manifest=(folder,version)=>fetch('src/assets/'+folder+'/layout.json?v='+version+'&try='+attempt).then(r=>{if(!r.ok)throw new Error(folder+' 아트 목록 로드 실패');return r.json();});
  Promise.all(['fangtian-halberd.png','green-dragon-blade.png','serpent-spear.png'].map(name=>fetchImage('src/assets/interface-v428/'+name,428))).then(images=>{if(attempt===BATTLE_ART.attempt)BATTLE_ART.titleWeapons=images;},()=>{});   // 로비 배경 실패가 전투 아트 로드를 막지 않는다.
  const base=fetchImage('src/assets/landscape-v450/terrain.png',450);
  const rampart=fetchImage('src/assets/landscape-v450/rampart.png',2).catch(()=>null);
  const gate=fetchImage('src/assets/landscape-v450/breach.png',2)
    .catch(()=>fetchImage('src/assets/landscape-v450/han-gate.png',1)).catch(()=>null);
  // 예전 파일 구성만 있는 설치본에서는 해당 버전의 시트 세트를 통째로 사용한다.
  async function legacyJobs(){
    const FOLDERS=[['heroes-v335',335],['heroes-v314',314],['lubu-v401',401],['heroes-v318',318],['lulingqi-v362',362],['troops-v323',323],['troops-v325',325],['heroes-v339',342],['troops-v339',342],['lubu-faction-v387',387],['lubu-faction-v405',405],['a-heroes-v396',396],['a-heroes-v398',398],['a-heroes-v400',400],['zhangliao-v287',287],['lubu-v426',436],['hero-equipment-v437',437]];
    const manifests=()=>Promise.all(FOLDERS.map(([folder,version])=>manifest(folder,version)));
    const [shuStyle,lubuStyle,strongLubu,strongGao,lulingqiStyle,lubuFaceTroops,lubuCommonTroops,finalHeroes,finalTroops,lubuFactionHeroes,lubuPolishedHeroes,aUniqueHeroes,aCaoHeroes,aLiuHeroes,zhangliaoSheets,newLubuSheets,equippedHeroes]=await manifests();
    const complete=(list,bindings)=>list.length===Object.keys(bindings).length&&new Set(list.map(h=>h.key)).size===list.length&&Object.keys(bindings).every(k=>list.some(h=>h.key===k));
    if(shuStyle.length!==SHU_STYLE_KEYS.length||SHU_STYLE_KEYS.some(k=>!shuStyle.some(h=>h.key===k)))throw new Error('유비·관우·장비 외형 누락');
    if(lubuStyle.length!==LUBU_STYLE_KEYS.length||LUBU_STYLE_KEYS.some(k=>!lubuStyle.some(h=>h.key===k)))throw new Error('여포 기준 장수 외형 누락');
    if(strongLubu.length!==1||strongLubu[0].key!=='lubu'||strongLubu[0].frames.length!==56)throw new Error('여포 대기·이동·공격 외형 누락');
    if(strongGao.length!==STRONG_GAO_KEYS.length||STRONG_GAO_KEYS.some(k=>!strongGao.some(h=>h.key===k)))throw new Error('여포 체격 고순 외형 누락');
    if(lulingqiStyle.length!==1||lulingqiStyle[0].key!=='lulingqi')throw new Error('여령기 수채화 외형 누락');
    if(lubuFaceTroops.length!==LUBU_FACE_REWORK_KEYS.length||LUBU_FACE_REWORK_KEYS.some(k=>!lubuFaceTroops.some(h=>h.key===k)))throw new Error('여포 얼굴 기준 병종 누락');
    const uniqueHeroes=[...aUniqueHeroes,...aCaoHeroes,...aLiuHeroes];
    if(uniqueHeroes.length!==A_UNIQUE_HERO_KEYS.length||A_UNIQUE_HERO_KEYS.some(k=>!uniqueHeroes.some(h=>h.key===k)))throw new Error('A등급 고유 장수 외형 누락');
    if(!complete(lubuCommonTroops,LUBU_COMMON_REWORK_BINDINGS)||!complete(finalHeroes,Object.fromEntries(FINAL_HERO_REWORK_KEYS.map(k=>[k,[k]])))||!complete(finalTroops,FINAL_REWORK_BINDINGS)||!complete(lubuFactionHeroes,LUBU_FACTION_HERO_BINDINGS)||!complete(lubuPolishedHeroes,LUBU_POLISHED_HERO_BINDINGS))throw new Error('전체 리워크 외형 누락');
    for(const key of new Set([...Object.keys(STYLES),...Object.values(TROOP_REWORK_BINDINGS).flat(),...Object.values(REMAINING_REWORK_BINDINGS).flat(),...Object.values(LUBU_COMMON_REWORK_BINDINGS).flat(),...Object.values(LUBU_FACTION_HERO_BINDINGS).flat(),...Object.values(LUBU_POLISHED_HERO_BINDINGS).flat()]))BATTLE_ART.models.set(key,{frames:[],back:[]});
    const heroFrames=(h,image)=>h.frames.map(b=>extractBattleSprite(image,b,false,200)),need=(ok,msg)=>{if(!ok)throw new Error(msg);};
    // 아래 add 순서가 기본 처리 순서다. 같은 모델을 여러 작업이 만들면 이 순서상 나중 작업의 그림이 남는다(installAtlasRework 의 installedBy 확인).
    // 이 키들의 최종 전투·편성 모델은 병종에 맞춘 전용 무기 시트에서 설치한다.
    const equipmentKeys={lubu:'lu426_lubu',gao:'lu426_gao',hua:'lu426_hua',caoren:'a_caoren',gong:'gong',xiahouyuan:'a_xiahouyuan',huang:'a_huang'};
    add('heroes-v335',335,shuStyle,h=>[h.key],(h,image)=>{need(h.frames.length===56&&h.actions?.join(',')==='thrust,slash','유비·관우·장비 동작 누락: '+h.key);const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,[h.key]);});
    add('heroes-v314',314,lubuStyle.filter(h=>!LULINGQI_STYLE_KEYS.includes(h.key)),h=>[h.key],(h,image)=>{need(h.frames.length===56&&h.actions?.length===2,'여포 기준 장수 동작 누락: '+h.key);const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,[h.key]);});
    add('lubu-v401',401,strongLubu,()=>['lubu'],(h,image)=>{const frames=mirrorDirectionRows(heroFrames(h,image));installAtlasRework(h,frames,frames,['lubu']);});
    add('heroes-v318',318,strongGao,h=>[h.key],(h,image)=>{need(h.frames.length===64&&h.actions?.join(',')==='thrust,slash','여포 체격 고순 동작 누락');const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,[h.key]);});
    add('troops-v323',323,lubuFaceTroops,h=>TROOP_REWORK_BINDINGS[h.key],(h,image,enemyImage)=>{
      need(h.frames.length===64&&h.actions?.join(',')==='thrust,slash','여포 얼굴 기준 병종 동작 누락: '+h.key);
      const scale=troopAtlasScale(h.frames),frames=h.frames.map(b=>extractTroopSprite(image,b,false,scale)),enemy=h.frames.map(b=>extractTroopSprite(enemyImage||image,b,!enemyImage,scale));installAtlasRework(h,frames,enemy,TROOP_REWORK_BINDINGS[h.key]);
    });
    add('troops-v325',325,lubuCommonTroops,h=>LUBU_COMMON_REWORK_BINDINGS[h.key],(h,image)=>{
      need([56,64].includes(h.frames.length)&&h.actions?.length===2,'여포군 공통 병사 동작 누락: '+h.key);
      const scale=troopAtlasScale(h.frames),frames=h.frames.map(b=>extractTroopSprite(image,b,false,scale));installAtlasRework(h,frames,frames,LUBU_COMMON_REWORK_BINDINGS[h.key]);
    });
    add('lulingqi-v362',362,lulingqiStyle,()=>['lulingqi'],(h,image)=>{
      need(h.frames.length===64&&h.actions?.join(',')==='thrust,slash','여령기 동작 누락');
      const scale=troopAtlasScale(h.frames),frames=h.frames.map(b=>extractTroopSprite(image,b,false,scale));installAtlasRework(h,frames,frames,['lulingqi']);
    });
    add('heroes-v339',342,finalHeroes.filter(h=>h.key!=='zhangliao' && h.key!=='gong'),h=>[h.key],(h,image)=>{need(h.frames.length===56&&h.actions?.length===2,'최종 장수 동작 누락: '+h.key);const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,[h.key]);});
    add('troops-v339',342,finalTroops,h=>FINAL_REWORK_BINDINGS[h.key],(h,image,enemyImage)=>{
      need(h.frames.length===56&&h.actions?.length===2,'최종 병사 동작 누락: '+h.key);
      const keys=FINAL_REWORK_BINDINGS[h.key],scale=troopAtlasScale(h.frames),frames=h.frames.map(b=>extractTroopSprite(image,b,false,scale));
      const enemy=keys.length===2?h.frames.map(b=>extractTroopSprite(enemyImage||image,b,!enemyImage,scale)):frames;
      installAtlasRework(h,frames,enemy,keys);
    });
    const recolored=h=>Object.entries(LEGACY_A_HERO_ART).filter(([key,spec])=>key!=='caoren' && spec[0]===h.key);
    add('lubu-faction-v387',387,lubuFactionHeroes,h=>[...LUBU_FACTION_HERO_BINDINGS[h.key],...recolored(h).map(([key])=>'a_'+key)],(h,image)=>{
      need(h.frames.length===56&&h.actions?.length===2,'여포 세력 장수 동작 누락: '+h.key);
      const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,LUBU_FACTION_HERO_BINDINGS[h.key]);
      for(const [key,spec]of recolored(h)){const own=h.frames.map(b=>extractBattleSprite(image,b,spec,200));installAtlasRework(h,own,own,['a_'+key]);}
    });
    add('lubu-faction-v405',405,lubuPolishedHeroes,h=>LUBU_POLISHED_HERO_BINDINGS[h.key],(h,image)=>{need(h.frames.length===56&&h.actions?.length===2,'여포 세력 폴리싱 장수 동작 누락: '+h.key);const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,LUBU_POLISHED_HERO_BINDINGS[h.key]);});
    for(const [folder,version,list]of [['a-heroes-v396',396,aUniqueHeroes],['a-heroes-v398',398,aCaoHeroes],['a-heroes-v400',400,aLiuHeroes]])add(folder,version,list.filter(h=>equipmentKeys[h.key]!=='a_'+h.key),h=>['a_'+h.key],(h,image)=>{
      need(h.frames.length===56&&h.actions?.length===2,'A등급 고유 장수 동작 누락: '+h.key);
      const frames=heroFrames(h,image);installAtlasRework(h,frames,frames,['a_'+h.key]);
    });
    // 장료 전용 원화의 복식과 실제 후면 대각선 자세를 보존한다. 공용 jang 시트와 분리한다.
    need(zhangliaoSheets.length===3&&zhangliaoSheets.map(s=>s.kind).join(',')==='idle,walk,attack','장료 전용 시트 누락');
    add('zhangliao-v287',287,[{key:'zhangliao',file:zhangliaoSheets[0].file,extraFiles:zhangliaoSheets.slice(1).map(s=>s.file)}],()=>['zhangliao'],(h,image,enemyImage,extra)=>{
      const images=[image,...extra],frames=zhangliaoSheets.flatMap((sheet,i)=>heroFrames(sheet,images[i]));
      installAtlasRework({...h,actions:['thrust','slash'],separateActionSheets:true},frames,frames,['zhangliao']);
    });
    for(const h of newLubuSheets) BATTLE_ART.models.set('lu426_'+h.key,{frames:[],back:[]});
    for(const key of A_HERO_MODEL_KEYS) BATTLE_ART.models.set('a_'+key,{frames:[],back:[]});
    add('lubu-v426',426,newLubuSheets.filter(h=>equipmentKeys[h.key]!=='lu426_'+h.key),h=>['lu426_'+h.key],(h,image)=>{
      need(h.frames.length===56&&h.actions?.length===2,'여포군 8방향 동작 누락: '+h.key);
      const frames=heroFrames(h,image);
      installAtlasRework(h,frames,frames,['lu426_'+h.key]);
    });
    need(complete(equippedHeroes,equipmentKeys),'상위 장수 무기 시트 누락');
    add('hero-equipment-v437',437,equippedHeroes,h=>[equipmentKeys[h.key]],(h,image)=>{
      const expected=h.key==='huang'?'shoot,slash':'thrust,slash';
      need(h.frames.length===56 && h.actions.join(',')===expected,'무기 동작 누락: '+h.key);
      const frames=heroFrames(h,image);
      installAtlasRework(h,frames,frames,[equipmentKeys[h.key]]);
    });
  }
  function rosterJobs(list){
    const roster=new Set(list.map(entry=>entry.key));
    if(roster.size!==list.length || !roster.has('sword') || !roster.has('esword'))throw Error('통합 도트 목록 오류');
    if(typeof Sim!=='undefined'){
      for(const [key,u] of Object.entries(Sim.U)){
        if(!roster.has(key) || (u.generic&&!roster.has(key+'_alt')))throw Error('도트 누락: '+key);
      }
    }
    for(const entry of list){
      if(entry.rects.length!==72 || entry.actions.length!==2)throw Error('방향·동작 누락: '+entry.key);
      entry.file=entry.key+'.png';
      BATTLE_ART.models.set(entry.key,{});
    }
    BATTLE_ART.roster=roster;
    add('units-v444',469,list,h=>[h.key],(spec,image)=>{
      // 발을 원점으로 제작한 도트다. 투구·무기 크기가 체격에 영향을 주지 않는다.
      const bodyHeight=battleBaseHeight(BATTLE_UNIT_RADIUS,{horse:spec.mounted})*.8;
      const frames=spec.rects.map(([x,y,w,h,footX,footY,flip])=>{
        if(w<=0||h<=0||x<0||y<0||x+w>image.width||y+h>image.height)throw Error('도트 경계 오류');
        const density=spec.density||1;
        return {atlas:image,x,y,gridWidth:w,gridHeight:h,width:w/density,height:h/density,
          footX:footX/density,footY:footY/density,bodyHeight,density,flip:!!flip};
      });
      installAtlasRework(spec,frames,frames,[spec.key]);
    });
  }
  const roster=fetch('src/assets/units-v444/layout.json?v=469&try='+attempt).then(async response=>{
    if(response.status===404)return legacyJobs();
    if(!response.ok)throw Error('통합 도트 목록 로드 실패');
    rosterJobs(await response.json());
  });
  BATTLE_ART.promise=Promise.all([base,roster,gate,rampart]).then(async ([atlas,,gateAtlas,fort])=>{
    if(fort){
      const cut=(x,y,w,h)=>extractBattleSprite(fort,{x,y,w,h,clean:true});
      BATTLE_ART.rampart={wall:Array.from({length:5},(_,i)=>cut(i*64,0,64,180)),
        edges:fort.width===752?Array.from({length:3},(_,i)=>cut(512+i*80,0,80,448)):null,
        tower:cut(320,0,144,240),paving:cut(2,242,252,252),crag:cut(256,240,256,120),bare:cut(256,368,176,120)};
    }
    BATTLE_ART.gateAtlas=gateAtlas;
    BATTLE_ART.breachAtlas=gateAtlas?.width===400 && [1168,1468].includes(gateAtlas.height) ? gateAtlas : null;
    if(BATTLE_ART.rampart && galleryRise(160)) BATTLE_ART.rampart.tower=raisedWatchtower(BATTLE_ART.rampart.tower);
    const size=256;
    const row=y=>Array.from({length:4},(_,i)=>extractBattleSprite(atlas,{x:i*size,y,w:size,h:size,clean:true}));
    BATTLE_ART.groundTiles=row(0);BATTLE_ART.terrainObjects=row(size);
    for(const job of jobs)for(const key of job.keys)finalJobs.set(key,job);
    // 모든 모델이 뒤의 시트로 대체된 작업은 다운로드와 픽셀 변환을 건너뛴다.
    for(const job of jobs)job.done=job.keys.every(key=>finalJobs.get(key)!==job);
    if(defer&&BATTLE_ART.roster){
      // Download full-resolution animation sheets only for visible portraits and fielded units.
      BATTLE_ART.deferred=true;
      const pending=[];
      let active=0;
      function pump(){
        while(attempt===BATTLE_ART.attempt&&pending.length&&active<AHEAD){
          const {job,finish}=pending.shift();active++;
          fetchJob(job).then(images=>{
            if(attempt!==BATTLE_ART.attempt)return;
            job.run(images);job.done=true;
          }).catch(e=>{if(attempt===BATTLE_ART.attempt)BATTLE_ART.error=job.name+' '+e.message;})
            .finally(()=>{job.image=null;active--;finish();pump();});
        }
      }
      BATTLE_ART.want=keys=>{
        const tasks=[];
        for(const k of keys){
          const job=finalJobs.get(k);
          if(!job||job.done)continue;
          if(!job.task)job.task=new Promise(finish=>pending.push({job,finish}));
          tasks.push(job.task);
        }
        if(!tasks.length)return;
        pump();return Promise.all(tasks);
      };
      await BATTLE_ART.want(['sword','esword',...wanted]);
      if(attempt===BATTLE_ART.attempt&&!BATTLE_ART.error)BATTLE_ART.ready=true;
      return;
    }
    mark();
    for(let j;(j=queued()[0]);){
      for(const next of queued().slice(0,AHEAD+1))fetchJob(next);
      const images=await fetchJob(j);if(attempt!==BATTLE_ART.attempt)return;
      BATTLE_ART.job=j.index;try{j.run(images);}catch(e){throw new Error(j.name+': '+e.message);}finally{BATTLE_ART.job=null;}
      j.done=true;j.image=null;   // 처리한 시트는 놓아 메모리를 돌려준다
    }
    for(const [key,model]of BATTLE_ART.models)if(model.idle?.length!==8||model.directions?.length!==8)throw new Error('캐릭터 리워크 연결 누락: '+key);
    BATTLE_ART.want=()=>{};
    BATTLE_ART.ready=true;
  }).catch(e=>{BATTLE_ART.error=e.message;}).finally(()=>{BATTLE_ART.loading=false;});return BATTLE_ART.promise;
}
// 시뮬레이션의 판정 반경과 독립된 공통 외형 크기. 기병은 말까지 포함한다.
const BATTLE_UNIT_RADIUS=8.5;
// 시트 기준 높이는 보행과 승마가 3:4다. 장비·진영·승하마와 무관하게
// 병사는 같은 병종 장수의 90%로 그린다. 원본 시트 좌표와 전투 판정은 유지한다.
function battleBaseHeight(r,s){return r*1.2*.95*(s.horse?4.8:3.6);}
function battleUnitScale(s){
  const key=s.unitKey||ROSTER_STYLE_KEYS[s.battleStyle]||s.battleStyle;
  return typeof Sim!=='undefined'&&Sim.U?.[key]?.generic ? .9 : 1;
}
function battleSpriteHeight(r,s){return battleBaseHeight(r,s)*battleUnitScale(s);}
function battleFrameHeight(image){return image.bodyHeight>0?image.bodyHeight/.8:image.height;}
function animationFrameHeight(frames){const heights=frames.map(battleFrameHeight).sort((a,b)=>a-b);return heights[Math.floor(heights.length/2)];}
function installDiaoRework(sheets){
  const idle=sheets.find(s=>s.kind==='idle')?.frames,walk=sheets.find(s=>s.kind==='walk')?.frames,model=BATTLE_ART.models.get('diao');
  if(sheets.length!==2||idle?.length!==8||walk?.length!==32||!model)throw new Error('초선 방향/동작 이미지 누락');
  model.idle=idle;model.directions=Array.from({length:8},(_,d)=>Array.from({length:4},(_,f)=>walk[f*8+d]));
  model.directionHeight=animationFrameHeight(walk);model.idleHeight=animationFrameHeight(idle);
  const body=walk.map(c=>c.bodyHeight).sort((a,b)=>a-b);model.bodyRatio=body[Math.floor(body.length/2)]/model.directionHeight;model.reworked=true;
}
function battleDirection(face){return ((Math.round(face/(Math.PI/4))%8)+8)%8;}
function mirrorDirectionRows(frames){const order=[4,3,2,1,0,7,6,5];return frames.map((_,i)=>frames[Math.floor(i/8)*8+order[i%8]]);}
function installLubuRework(sheets,key='lubu',actions=['thrust','slash']) {
  const idle=sheets.find(s=>s.kind==='idle')?.frames,walk=sheets.find(s=>s.kind==='walk')?.frames,attack=sheets.find(s=>s.kind==='attack')?.frames;
  if(sheets.length!==3||idle?.length!==8||walk?.length!==32||attack?.length!==32)throw new Error(key+' 방향/동작 이미지 누락');
  const model=BATTLE_ART.models.get(key);if(!model)throw new Error(key+' 기본 모델 누락');
  model.idle=idle;model.directions=Array.from({length:8},(_,d)=>Array.from({length:4},(_,f)=>walk[f*8+d]));
  model.attacks=Object.fromEntries(actions.map((kind,i)=>[kind,Array.from({length:8},(_,d)=>[attack[i*16+d],attack[i*16+8+d]])]));
  model.directionHeight=animationFrameHeight(walk);model.idleHeight=animationFrameHeight(idle);model.attackHeight=animationFrameHeight(attack);model.reworked=true;
}
function troopAtlasScale(frames){return Math.min(1,128/Math.max(...frames.map(b=>b.h)));}
function extractTroopSprite(image,b,enemy,scale) {
  const source=extractBattleSprite(image,b,enemy,200);
  if(scale===1)return source;
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
  const g=canvas.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=false;drawBattleFrame(g,source,0,0,canvas.width,canvas.height);
  canvas.footX=source.footX*canvas.width/source.width;canvas.footY=source.footY*canvas.height/source.height;canvas.bodyHeight=source.bodyHeight*canvas.height/source.height;return canvas;
}
function installAtlasRework(spec,frames,enemyFrames,keys=TROOP_REWORK_BINDINGS[spec.key]) {
  if(!keys||![56,64,72].includes(frames.length)||enemyFrames.length!==frames.length)throw new Error('병사 방향/동작 누락: '+spec.key);
  keys.forEach((key,i)=>{
    if(BATTLE_ART.job!=null){if(BATTLE_ART.installedBy.get(key)>BATTLE_ART.job)return;BATTLE_ART.installedBy.set(key,BATTLE_ART.job);}   // 우선 처리로 순서가 바뀌어도 기본 순서상 나중 작업의 그림을 덮어쓰지 않는다
    const all=i?enemyFrames:frames;BATTLE_ART.models.set(key,{frames:[],back:[]});
    const attackStart=all.length-32,walk=all.slice(8,attackStart);
    // 3자세 보행은 접지→통과→반대 접지→통과의 왕복 주기로 연결한다.
    if(walk.length===24)walk.push(...walk.slice(8,16));
    if(walk.length===16)walk.push(...walk);
    installLubuRework([{kind:'idle',frames:all.slice(0,8)},{kind:'walk',frames:walk},{kind:'attack',frames:all.slice(attackStart)}],key,spec.actions);
    const model=BATTLE_ART.models.get(key);
    // 단일 시트는 자세가 바뀌어도 같은 배율을 쓴다. 해상도가 다른 개별 시트는 동작별 측정값을 쓴다.
    if(!spec.separateActionSheets)model.directionHeight=model.attackHeight=model.idleHeight;
    model.bodyRatio=model.directions.flat().map(c=>c.bodyHeight).sort((a,b)=>a-b)[16]/model.directionHeight;
    model.troop=keys.length===2;
    model.needsGrid=!spec.rects && !!(all[0].atlas || all[0].getContext);
  });
}
function battleActionWeight(p){p=Math.max(0,Math.min(1,p||0));const k=p<.2?p/.2:(1-p)/.8;return k*k*(3-2*k);}
// Frame 0 is preparation. Frame 1 is the extended weapon or spell release.
// The envelope settles before the idle frame returns; neither event changes sim time.
function easeBeat(t,start,end){
  const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
  return u*u*(3-2*u);
}
function actionBeat(state,t){
  const bow=state==='shoot',magic=state==='cast'||state==='heal';
  const load=easeBeat(t,0,.30)*(1-easeBeat(t,.30,.52));
  const strike=easeBeat(t,magic ? .16 : bow ? .43 : .32,magic ? .5 : .55);
  const follow=easeBeat(t,.55,.90);
  const drive=strike*(1-follow);
  const light=easeBeat(t,magic ? .12 : .32,.52)*(1-easeBeat(t,.57,.84));
  return {load,drive,light,sweep:easeBeat(t,.32,.76)};
}
// 기존 타이머를 읽어 대기 자세에서 동작을 거쳐 같은 기준점으로 복귀한다.
function battleHeroMotion(pose,face,r) {
  const p=Math.max(0,Math.min(1,pose.progress||0)),power=Math.max(1,pose.power||1), melee=['thrust','slash'].includes(pose.state),wind=melee&&power>1&&p<.2?Math.sin(Math.PI*p/.2)*(power-1):0;
  const m={x:0,y:0,turn:0,face,frame:0,stretch:pose.state==='idle'?1+(pose.breath||0):1}, k=pose.beat?.drive??(pose.trail>0?battleActionWeight(p):0), hit=pose.impact||0, size=r/15, side=Math.cos(face)<0?-1:1;
  const load=pose.beat?.load||0, lean=pose.beat?Math.cos(face):side;
  let reach=0;
  switch(pose.state){
    case 'move': {
      const stride=pose.stride||0;
      m.y=-(pose.bob??Math.abs(stride)*2);
      m.turn=stride*(pose.mounted ? .014 : .026);
      m.frame=stride>0?1:0;break;
    }
    case 'thrust': reach=(pose.mounted?14:18)*k*power-16*wind-5*load; m.turn=lean*((pose.beat ? .105 : .2)*k*power-.12*wind-.075*load); m.y-=2*k*(power-1);m.stretch+=.05*k*(power-1);m.frame=k>.12?1:0; break;
    case 'slash': reach=10*k*power-10*wind-4*load; m.turn=pose.beat?side*(.12*load-.16*k):side*(-.48*k*power+.38*Math.sin(Math.PI*p)+.25*wind);m.y-=2*k*(power-1);m.stretch+=.04*k*(power-1);m.frame=k>.12?1:0; break;
    case 'shoot': reach=2*load-7*k*(.5+.5*power); m.turn=lean*(.05*load-.12*k*power); m.frame=k>.35?1:0; break;
    case 'cast': case 'heal': case 'bless': m.y=-5*k*(.6+.4*power)+2*load; m.turn=lean*(.06*k*power-.05*load); m.frame=k>.25?1:0; break;
    case 'spin': m.face=face+Math.PI*2*(pose.progress||0); m.turn=side*.18*power*Math.sin(Math.PI*2*(pose.progress||0));m.stretch+=.03*k*(power-1);m.frame=k>.2?1:0; break;
    case 'dash': reach=8*power; m.y=-(pose.bob||0); m.turn=side*.2*power; m.frame=pose.bob>1.5?1:0; break;
    case 'guard': reach=-3*hit; m.turn=-side*.08*hit; break;
    case 'hurt': reach=-7*hit; m.turn=-side*.24*hit; break;
  }
  m.x=Math.round(Math.cos(face)*reach*size);m.y=Math.round((m.y+Math.sin(face)*reach)*size);
  return m;
}
// 장수 키는 이펙트에서만 참조한다. 몸체의 동작과 프레임에는 관여하지 않는다.
const DEFAULT_HERO_EFFECT = {power:1.45,color:'#e8cd90'};
const HERO_ANIMATION_EFFECTS = {
  lubu:{power:1.45,color:'#ed866c'}, guan:{power:1.45,color:'#89d4ac'},
  jang:{power:1.45,color:'#91bddf'},
};
function heroAnimationEffect(u) {
  return u.named ? HERO_ANIMATION_EFFECTS[u.key] || DEFAULT_HERO_EFFECT : null;
}
function drawAnimationEffect(g,x,y,r,face,pose,horse,effect,front) {
  drawBattleMeleeTrail(g,x,y,r,face,pose,horse,effect,front);
  if(!effect || !pose?.trail || !['shoot','cast','heal'].includes(pose.state)) return;
  const k=pose.beat?.light??battleActionWeight(pose.progress);
  if(k<=0) return;
  const cs=Math.cos(face),sn=Math.sin(face),bow=pose.state==='shoot',heal=pose.state==='heal';
  const dist=front??r*(bow?2:1.6);
  const cx=Math.round(x+cs*dist),cy=Math.round(y-r*(heal?4.65:bow?3.15:2.8)+sn*r*.9);
  const size=Math.round(1+4*k);
  g.save();g.globalAlpha*=k;
  if(bow){
    // At release a small glint and two fletching streaks follow the aim.
    for(const side of [-1,1]){
      const dx=sn*side*3,dy=-cs*side*3;
      pixelLine(g,cx+dx,cy+dy,cx+dx+cs*size*2,cy+dy+sn*size*2,effect.color);
    }
  }else{
    const phase=pose.beat?.sweep??pose.progress;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+phase*1.6,radius=heal?9-5*phase:4+7*phase;
      const sx=Math.round(cx+Math.cos(a)*radius),sy=Math.round(cy+Math.sin(a)*radius-(heal?7*phase:0));
      pixelLine(g,sx,sy,sx,sy+(heal?2:1),heal?'#97edbe':effect.color,2);
    }
  }
  pixelLine(g,cx-size,cy,cx+size,cy,effect.color,heal?2:1);
  pixelLine(g,cx,cy-size,cx,cy+size,'#fff3cf',heal?2:1);
  g.restore();
}
function drawBattleMeleeTrail(g,x,y,r,face,pose,horse=false,effect,front) {
  if(!pose||!['thrust','slash'].includes(pose.state)||!(pose.trail>0))return;
  const p=pose.progress||0,power=effect?.power??1,accent=effect?.color??'#b0d9d4',fade=pose.beat?.light??battleActionWeight(p),cs=Math.cos(face),sn=Math.sin(face),side=cs<0?-1:1;
  if(!fade)return;
  const thrust=pose.state==='thrust',hand=r*(horse?3.05:thrust?1.94:1.8);
  const point=(along,across)=>[x+cs*along-sn*across*side,y-hand+sn*along*.63+cs*across*.65*side];
  const line=(a,b,col,w=1)=>{const aa=point(...a),bb=point(...b);pixelLine(g,...aa,...bb,col,w);};
  g.save();g.globalAlpha*=Math.min(.9,fade*1.6);
  if(thrust){
    const tip=(front??r*(horse?3.9:3)) + 2*power*fade;
    const start=Math.max(r*.6,tip-r*1.75*fade);
    line([start,0],[tip,0],'#fff3cf');
    line([start,-3],[tip-3,-1],accent);line([start,3],[tip-3,1],accent);
    if(power>1.2){line([tip-4,-3],[tip,0],'#fff3cf');line([tip,0],[tip-4,3],'#fff3cf');}
  }else{
    const end=-.8+(pose.beat?.sweep??p)*2.6,start=end-1.65*fade;
    const radius=front??r*(horse?3.25:2.7);
    const arcs=power>1.2?[[radius+3,'#6c9da5',1],[radius,accent,1],[radius-2,'#fff3cf',2]]:[[radius,accent,1],[radius-2,'#fff3cf',1]];
    for(let i=0;i<12;i++){
      const a=start+(end-start)*i/12,b=start+(end-start)*(i+1)/12;
      for(const [radius,col,width] of arcs)
        line([Math.cos(a)*radius,Math.sin(a)*radius],[Math.cos(b)*radius,Math.sin(b)*radius],col,width);
    }
  }
  g.restore();
}
function battleArtReady(keys){   // 전부 받았거나, 지형과 keys 모델이 준비되면 true. 아직이면 keys 를 먼저 받도록 올린다
  if(BATTLE_ART.ready&&!BATTLE_ART.deferred)return true;if(!BATTLE_ART.terrainObjects)return false;
  BATTLE_ART.want(keys);return keys.every(k=>BATTLE_ART.models.get(k)?.idle);
}
const BATTLE_FALLBACK_KEYS={player:'ally_sword',enemy:'soldier'};
const ROSTER_STYLE_KEYS={
  ally_sword:'sword',ally_shield:'shield',ally_archer:'archer',ally_cav:'cav',
  soldier:'esword',captain:'ecap',zhangliao:'jang',lubu_sword:'sword',
  lubu_spear:'spear',lubu_archer:'archer',lubu_mage:'mage'
};
function battleModelKey(s,team){
  if(BATTLE_ART.roster){
    const style=s.battleStyle;
    let key=s.unitKey||ROSTER_STYLE_KEYS[style]||style;
    if(!s.unitKey && style==='ally_sword' && s.weapon==='spear')key='spear';
    if(!s.unitKey && style==='shield' && s.weapon==='spear')key='eshield';
    const alternate=key+'_alt';
    if(team && BATTLE_ART.roster.has(alternate) && (team==='enemy')!==key.startsWith('e'))key=alternate;
    if(s.unitPose && BATTLE_ART.roster.has(key+'_'+s.unitPose))return key+'_'+s.unitPose;
    return key;
  }
  if(s.lubuSprite)return 'lu426_'+s.lubuSprite;
  let key=s.battleStyle;if(key==='ally_sword'&&s.weapon==='spear')key='ally_spear';if(key==='soldier'&&s.weapon==='spear')key='enemy_spear';
  if(key==='ally_shield'&&s.weapon==='spear')key='ally_shield_spear';if(key==='shield'&&s.weapon==='sword')key='shield_sword';
  if(team==='player')key=({soldier:'ally_sword',enemy_spear:'ally_spear',shield:'ally_shield_spear',shield_sword:'ally_shield'})[key]||key;
  const enemy=team==='enemy'||s.teamBase&&s.body===STYLES[ENEMY_BASE_STYLE[s.teamBase]].body;
  if(enemy)key=({ally_sword:'soldier',ally_spear:'enemy_spear',ally_archer:'archer',ally_shield:'shield_sword',ally_shield_spear:'shield',ally_cav:'cav',mage:'emage',f_xian:'f_xian_enemy',f_bing:'f_bing_enemy',f_nu:'f_nu_enemy',f_ji:'f_ji_enemy',f_qing:'f_qing_enemy',f_hubao:'f_hubao_enemy',f_bai:'f_bai_enemy',f_dan:'f_dan_enemy'})[key]||key;
  return key;
}
function drawBattleFrame(g,frame,x,y,w,h){
  if(frame.flip){
    g.save();g.translate(x+w,y);g.scale(-1,1);
    g.drawImage(frame.atlas,frame.x,frame.y,frame.gridWidth,frame.gridHeight,0,0,w,h);
    g.restore();return;
  }
  if(frame.atlas)g.drawImage(frame.atlas,frame.x,frame.y,frame.gridWidth??frame.width,frame.gridHeight??frame.height,x,y,w,h);
  else g.drawImage(frame,x,y,w,h);
}
function flashBattleFrame(frame){
  if(frame.flash)return frame.flash;
  const c=document.createElement('canvas');c.width=frame.gridWidth??frame.width;c.height=frame.gridHeight??frame.height;
  c.footX=frame.footX;c.footY=frame.footY;c.bodyHeight=frame.bodyHeight;
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;drawBattleFrame(g,frame,0,0,c.width,c.height);
  g.globalCompositeOperation='source-in';g.fillStyle='#fff4db';g.fillRect(0,0,c.width,c.height);
  frame.flash=frame.gridWidth?{...frame,atlas:c,x:0,y:0,flip:false}:c;
  return frame.flash;
}
function drawBattleBody(g,x,y,r,face,s,o={}) {
  if(!BATTLE_ART.models.size)return;
  const key=battleModelKey(s,o.team),enemy=o.team==='enemy'||s.teamBase&&s.body===STYLES[ENEMY_BASE_STYLE[s.teamBase]].body;
  let model=BATTLE_ART.models.get(key);if(!model)throw new Error('전투 이미지 누락: '+key);
  if((!BATTLE_ART.ready||BATTLE_ART.deferred)&&!model.idle){BATTLE_ART.want([key]);model=BATTLE_ART.models.get(BATTLE_ART.roster?(enemy?'esword':'sword'):BATTLE_FALLBACK_KEYS[enemy?'enemy':'player']);if(!model?.idle)return;}   // 아직 못 받은 모델(투항으로 편이 바뀐 장수 등)은 같은 편 일반 병사로 잠깐 대신 그린다
  if(model.directions&&model.idle){
    if(model.needsGrid){
      prepareUnitGrid(model,model===BATTLE_ART.models.get(key)?s:STYLES.ally_sword);
      model.needsGrid=false;
    }
    drawConnectedHero(g,x,y,r,face,s,o,model);return;
  }
  const pose=o.pose,phase=pose?.trail||0,motion=pose?battleHeroMotion(pose,pose.face??face,r):null,view=motion?motion.face:face,back=Math.sin(view)<-.25;
  const directional=!!model.directions,frame=directional?(pose&&['move','dash'].includes(pose.state)||!pose&&o.moving?pose?.walkFrame??Math.floor((o.t||0)*8)%4:phase>0?Math.min(3,Math.floor((pose.progress||0)*4)):0):motion?motion.frame:o.moving?Math.floor((o.t||0)*7)%2:phase>.4?1:0;
  const frames=directional?model.directions[battleDirection(view)]:back?(enemy&&model.enemyBack?model.enemyBack:model.back):(enemy&&model.enemy?model.enemy:model.frames);let image=frames[frame];
  if(o.flash)image=flashBattleFrame(image);
  const scale=battleSpriteHeight(r,s)/battleFrameHeight(image),h=image.height*scale,w=image.width*scale;g.save();g.imageSmoothingEnabled=false;if(o.alpha!=null)g.globalAlpha*=o.alpha;
  g.translate(Math.round(x+(motion?.x||0)),Math.round(y+(motion?motion.y:o.moving&&frame?-1:0)));if(motion?.turn)g.rotate(motion.turn);const sourceLeft=!back&&['ally_spear','enemy_spear','f_bai'].includes(key);if(!directional&&(Math.cos(view)<-.25)!==sourceLeft)g.scale(-1,1);
  drawBattleFrame(g,image,Math.round(-(image.footX??image.width/2)*h/image.height),-Math.round((image.footY??image.height)*h/image.height),Math.round(w),Math.round(h));g.restore();
  drawAnimationEffect(g,x,y,r,face,pose,!!s.horse,o.effectStyle);
}
function drawConnectedHero(g,x,y,r,face,s,o,model) {
  const layers=o.pose?.layers||[{pose:o.pose||{state:o.moving?'move':'idle'},face:o.pose?.face??face,weight:1}];
  // Blend only transforms. Keep a single opaque body and never replay an
  // interrupted attack frame just because it still has some transition weight.
  const motion={x:0,y:0,turn:0,stretch:0};
  let chosen=layers[0],view;
  const interrupted=chosen.pose.beat && chosen.pose.state!==o.pose?.state;
  for(const layer of layers){
    const p=layer.pose,m=battleHeroMotion(p,layer.face,r),weight=layer.weight;
    motion.x+=m.x*weight;motion.y+=m.y*weight;
    motion.turn+=m.turn*weight;motion.stretch+=m.stretch*weight;
    if(layer===chosen || (p.state===o.pose?.state && (interrupted || p.beat || p.state==='hurt' || p.state==='guard'))){
      chosen=layer;view=m.face;
    }
  }
  const p=chosen.pose,d=battleDirection(view),walking=p.state==='move'||p.state==='dash';
  const rest=p.state==='idle'||p.state==='guard'||p.state==='hurt'||model.reworked&&['cast','heal','bless'].includes(p.state);
  const f=walking?p.walkFrame??Math.floor((o.t||0)*8)%4:p.trail>0?Math.min(3,Math.floor((p.progress||0)*4)):0;
  let image=rest?model.idle[d]:model.directions[d][f],height=rest?model.idleHeight:model.directionHeight;
  let kind=({dash:'thrust',spin:'slash',bless:'heal'})[p.state]||p.state;
  // 궁기병 시트에 찌르기가 없으면 본인의 근접 프레임에 공통 전진 동작을 적용한다.
  if(!model.attacks?.[kind]){
    if(kind==='thrust')kind='slash';
    else if(kind==='slash')kind='thrust';
  }
  if(model.attacks?.[kind]){
    const progress=p.state==='dash' ? .25 : p.progress||0;
    const ready=progress>=(p.smooth ? .2 : .12)&&progress<=(p.smooth ? .84 : .88);
    image=ready?model.attacks[kind][d][progress<.5?0:1]:model.idle[d];
    height=ready?model.attackHeight:model.idleHeight;
  }
  const scale=battleSpriteHeight(r,s)/(height||battleFrameHeight(image))*motion.stretch,h=image.height*scale,w=image.width*scale;
  g.save();g.imageSmoothingEnabled=false;if(o.alpha!=null)g.globalAlpha*=o.alpha;
  if(image.density>1){
    // 축소할 때만 면적 필터링을 적용해 작은 얼굴과 옷의 색이 튀지 않게 한다.
    const matrix=g.getTransform?.();
    if(scale*(matrix?Math.hypot(matrix.a,matrix.b):1)<image.density-.01){
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';
    }
  }
  g.translate(Math.round(x+motion.x),Math.round(y+motion.y));g.rotate(motion.turn);
  const box=[Math.round(-(image.footX??image.width/2)*scale),-Math.round((image.footY??image.height)*scale),Math.round(w),Math.round(h)];
  drawBattleFrame(g,image,...box);
  if(o.flash){g.globalAlpha*=.45;drawBattleFrame(g,flashBattleFrame(image),...box);}   // 얼굴·갑옷이 비쳐 보여야 배경에서 오려낸 느낌이 나지 않는다
  g.restore();
  if(o.pose?.trail){
    // Use the facing edge of the current frame, not the actor centre, for side views.
    const cs=Math.cos(face);
    const front=Math.abs(cs)>.92?Math.max(r,(cs>0?box[0]+box[2]:-box[0])):undefined;
    drawAnimationEffect(g,x+motion.x,y+motion.y,r,face,o.pose,!!s.horse,o.effectStyle,front);
  }
}
if(typeof Image==='function')loadBattleArt(true);

function drawBattleEffect(g, f, t, unitStyle, team) {
  const p=Math.max(0,Math.min(1,1-f.t/f.max));
  g.save(); g.globalAlpha*=1-p;
  if(f.kind==='fall') {
    const e=1-(1-p)**2;g.translate(Math.round(f.x+Math.cos(f.ang)*14*e),Math.round(f.y+Math.sin(f.ang)*8*e));g.rotate(p>0.25?(Math.cos(f.ang)>=0?1:-1)*Math.PI/2:0);
    drawBattleBody(g,0,0,BATTLE_UNIT_RADIUS,f.face,unitStyle||STYLES[f.style],{flash:p<0.15,t,team});g.restore();return;
  }
  g.translate(Math.round(f.x/2)*2,Math.round(f.y/2)*2);g.scale(2,2);
  const line=(x,y,xx,yy,col=f.col||'#ffe8a0',w=1)=>pixelLine(g,x,y,xx,yy,col,w), rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),w,h);};
  const ring=(rx,ry,col)=>{for(let i=0;i<16;i++){const a=i*TAU/16,b=(i+1)*TAU/16;line(Math.cos(a)*rx,Math.sin(a)*ry,Math.cos(b)*rx,Math.sin(b)*ry,col);}};
  if(f.kind==='spark') {for(let i=0;i<(f.count||6);i++){const a=f.ang+(i-((f.count||6)-1)/2)*0.55;line(Math.cos(a)*(3+p*4),Math.sin(a)*(3+p*4),Math.cos(a)*(6+p*13),Math.sin(a)*(6+p*13));}rect(-1,-1,2,2,'#fff4da');}
  else if(f.kind==='guard') {pixelPoly(g,[[0,-7],[7,-4],[5,4],[0,8],[-5,4],[-7,-4]],'#18201e');pixelPoly(g,[[0,-5],[5,-3],[3,3],[0,6],[-3,3],[-5,-3]],f.col||'#b4e8ff');}
  else if(f.kind==='ring')ring(f.r/2*(0.4+0.6*p),f.r/2*(0.4+0.6*p)*0.6,f.col);
  else if(f.kind==='buff') {
    ring(f.r/2*(1.2+p*1.6),f.r/4*(1.2+p*1.6),f.col);const y=-f.r-p*12;
    if(f.glyph==='atk'||f.glyph==='down'){const d=f.glyph==='atk'?-1:1;for(let i=0;i<3;i++){line(-4,y+i*4,0,y+i*4+d*3);line(0,y+i*4+d*3,4,y+i*4);}}
    else if(f.glyph==='guard')pixelPoly(g,[[0,y-5],[5,y-2],[3,y+4],[0,y+6],[-3,y+4],[-5,y-2]],f.col);
    else if(f.glyph==='all')for(let i=-1;i<=1;i++){const x=i*6,yy=y+(i?2:-3);pixelPoly(g,[[x,yy-4],[x+1,yy-1],[x+4,yy],[x+1,yy+1],[x,yy+4],[x-1,yy+1],[x-4,yy],[x-1,yy-1]],f.col);}
    else for(let i=-1;i<=1;i++){const x=i*6,yy=y+(i?2:-3);line(x-2,yy,x+2,yy);line(x,yy-2,x,yy+2);}
  } else for(let i=0;i<6;i++)rect(Math.cos(i*2.4)*(3+p*6),Math.sin(i*2.4)*(2+p*3),2,1,'#6e7842');
  g.restore();
}
function drawBattleProjectile(g,p) {
  g.save();g.translate(Math.round(p.x/2)*2,Math.round(p.y/2)*2);g.scale(2,2);
  const dx=Math.cos(p.a),dy=Math.sin(p.a),col=p.col||'#9fe8ff';
  if(p.kind==='arrow'){pixelLine(g,0,0,-dx*8,-dy*8,'#493627',2);pixelLine(g,0,0,-dx*7,-dy*7,p.team==='player'?'#e8f4ff':'#ffc9b8');pixelLine(g,-dx*2-dy*2,-dy*2+dx*2,dx,dy,'#fff4d6');}
  else {const y=p.kind==='roll'?5:0,R=p.kind==='pierce'?5:4;pixelLine(g,-dx*(p.kind==='pierce'?18:10),y-dy*(p.kind==='pierce'?18:10),0,y,col,2);pixelPoly(g,[[-R+1,y-R],[R-1,y-R],[R+1,y-1],[R,y+R-1],[0,y+R],[-R,y+R-1],[-R-1,y]],'#18201e');pixelPoly(g,[[-R+2,y-R+1],[R-2,y-R+1],[R,y],[R-1,y+R-2],[-R+1,y+R-2],[-R,y]],col);g.fillStyle=p.kind==='ball'||p.kind==='roll'?'#ffe59a':'#e3fff2';g.fillRect(-1,y-2,2,2);}
  g.restore();
}
function drawBattleRing(g,x,y,rx,ry,col,dashed=false) {
  g.save();g.translate(Math.round(x/2)*2,Math.round(y/2)*2);g.scale(2,2);
  for(let i=0;i<32;i++){if(dashed&&i%2)continue;const a=i*TAU/32,b=(i+1)*TAU/32;pixelLine(g,Math.cos(a)*rx/2,Math.sin(a)*ry/2,Math.cos(b)*rx/2,Math.sin(b)*ry/2,col);}
  g.restore();
}

// ---------- 전장 일체감 (명세 101) ----------
// ground: 땅에 곱하는 빛, haze: 나무·바위와 화면 전체에 옅게 덮는 공기색. 배경과 병사가 같은 빛을 받게 한다.
const BATTLE_LIGHT={
  plains:{ground:'#fff3dc',haze:'92,84,38'},
  mountain:{ground:'#dde4ec',haze:'62,80,104'},
  riverside:{ground:'#dcefe6',haze:'38,88,86'},
  fortress:{ground:'#eadfd0',haze:'92,78,66'}
};
const GROUND_SCALE=.625;
const SCENE_DENSITY=2;   // 땅·나무·그림자 캔버스의 월드 1px 당 픽셀 수
const SHADOW='rgba(18,22,14,';   // 빛은 왼쪽 위 → 그림자는 오른쪽 아래
function groundShadow(g,x,y,rx,ry,alpha){   // 가장자리가 한 단 옅은 도트 타원
  for(const [k,a] of [[1,.45],[.74,.55]]){
    g.fillStyle=SHADOW+(alpha*a).toFixed(3)+')';
    const h=Math.round(ry*k);
    for(let j=-h;j<h;j++){const w=Math.round(rx*k*Math.sqrt(1-((j+.5)/h)**2));g.fillRect(Math.round(x)-w,Math.round(y)+j,w*2,1);}
  }
}
const unitGrounds=new Map();
function drawUnitGround(g,x,y,r,horse,col,dashed,zoom,strong){   // 발밑 그림자와 그 위의 팀 링. 모양이 몇 가지뿐이라 한 번 그려 재사용한다
  const D=SCENE_DENSITY,thick=strong||zoom<1.5?3:2,key=[r,!!horse,col,dashed,thick,strong].join();
  let c=unitGrounds.get(key);
  if(!c){
    const w=Math.ceil(r*2.7*2*D),h=Math.ceil(r*1.5*2*D),cx=w>>1,cy=h>>1,ring=document.createElement('canvas');
    c=document.createElement('canvas');c.width=ring.width=w;c.height=ring.height=h;
    const q=ring.getContext('2d'),t=c.getContext('2d');
    for(let i=0;i<32;i++){
      if(dashed&&i%4>1)continue;
      const a=i*TAU/32,b=(i+1)*TAU/32,X=r*1.3*D,Y=r*.7*D,oy=cy+r*.35*D;
      pixelLine(q,cx+Math.cos(a)*X,oy+Math.sin(a)*Y,cx+Math.cos(b)*X,oy+Math.sin(b)*Y,col,thick);
    }
    groundShadow(t,cx+r*(horse?.45:.4)*D,cy+r*.12*D,r*(horse?2.1:1.35)*D,r*(horse?.8:.62)*D,.62);
    t.globalAlpha=strong?1:.68;t.drawImage(ring,0,0);
    unitGrounds.set(key,c);
  }
  g.drawImage(c,Math.round(x)-c.width/2/D,Math.round(y)-c.height/2/D,c.width/D,c.height/D);
}
const battleGlazes=new Map();
function battleGlaze(theme,w,h){   // 전장 위에 덮는 옅은 공기색 + 가장자리 어둠. 작은 캔버스를 늘려 쓴다
  const W=48,H=Math.max(1,Math.round(W*h/w)),key=theme+H;
  if(!battleGlazes.has(key)){
    const c=document.createElement('canvas');c.width=W;c.height=H;
    const g=c.getContext('2d'),haze=(BATTLE_LIGHT[theme]||BATTLE_LIGHT.plains).haze.split(',').map(Number);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const d=Math.hypot((x+.5)/W*2-1,(y+.5)/H*2-1),k=Math.max(0,Math.min(1,(d-.6)/.8)),dark=.2*k*k*(3-2*k),a=.06+dark;
      g.fillStyle=`rgba(${haze.map(v=>Math.round(v*(.06+dark*.25)/a)).join()},${a.toFixed(3)})`;g.fillRect(x,y,1,1);
    }
    battleGlazes.set(key,c);
  }
  return battleGlazes.get(key);
}

// Matching the four-row walk: a timber gallery over the door and an extra
// lookout level on each flank. Keep the old silhouette for the fallback atlas.
function galleryRise(w) {
  return BATTLE_ART.breachAtlas?.height === 1468 ? Math.min(64, 32 + Math.round(w / 8)) : 0;
}
function paintGallery(g, atlas, frame, w, rise) {
  const y = 1168 + (frame < 2 ? 0 : frame === 2 ? 100 : 200);
  const inset = Math.round(w * .045), center = Math.round(rise * .31);
  const flank = w / 2 - inset - center;
  g.imageSmoothingEnabled = false;
  const slice = (sx, sw, x, width) => g.drawImage(atlas,sx,y,sw,100,x,0,width,rise+8);
  // The projecting side bays are supported even on the wider passes.
  for (const side of [0,1]) {
    g.save();
    if (side) { g.translate(w,0); g.scale(-1,1); }
    const top = Math.round(rise*.42);
    g.fillStyle='#331f23'; g.fillRect(0,top,inset+18,rise-top+14);
    for (let i=0;i<3;i++){
      const row=top+i*Math.round((rise-top)/3);
      g.fillStyle='#623329'; g.fillRect(0,row+1,inset+15,4);
      g.fillStyle='#9c5536'; g.fillRect(0,row+1,inset+15,1);
    }
    g.fillStyle='#27181a'; g.fillRect(inset-3,top,7,rise-top+10);
    g.fillStyle='#722b20'; g.fillRect(inset-2,top,4,rise-top+9);
    g.fillStyle='#a65734'; g.fillRect(inset-2,top,1,rise-top+9);
    g.restore();
  }
  slice(0,174,inset,flank);
  slice(174,52,w/2-center,center*2);
  slice(226,174,w/2+center,flank);
}

function raisedWatchtower(tower) {
  const c = document.createElement('canvas');
  c.width = 144; c.height = 352;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  // Lower storey sits on the existing battered stone footing.
  g.drawImage(tower,0,112);
  g.drawImage(tower,20,58,104,66,24,54,96,88);
  g.drawImage(tower,0,0,144,120,6,0,132,114);
  return c;
}

// Preserve the last walkable column. The broken mortar and its shadow
// project over the existing rubble, never into the central road.
function brokenWallEnd(wall, side, edges, tile) {
  const D=SCENE_DENSITY, h=wall.h, c=document.createElement('canvas');
  c.width=tile*2*D; c.height=h*D;
  const g=c.getContext('2d');
  g.scale(D,D); g.imageSmoothingEnabled=false;
  const left=side<0;
  g.drawImage(wall.image,left?0:tile,0,tile,h);
  if(!left){g.translate(tile*2,0);g.scale(-1,1);}
  const face=edges[left?0:1];
  // Take bites out of the rear parapet and front courses at different joints.
  const cuts=left?[8,15,11,9,10,17,14,11,5,3,10,15,20,16,7,4]:[16,19,15,9,5,11,15,9,8,13,18,11,8,6,12,9];
  const profile=i=>Math.min(15,Math.max(0,i));
  // Cut away the actual parapet, then run the exposed core down towards
  // the road. No vertical magenta-keyed sprite border remains on the paving.
  for(let y=0;y<h;y+=2){
    const row=profile(Math.floor(y/10));
    const cut=cuts[row], step=cuts[profile(row+1)];
    const x=tile-cut+Math.round((cut-step)*(y%10)/10);
    g.clearRect(x,y,2*tile-x,2);
    if(y<8)continue;
    const offset=Math.floor((y-8)*442/(h-8));
    const shadow=8+Math.round(8*Math.sin(y*.11));
    g.fillStyle='#291a216a';g.fillRect(x,y,23+shadow,2);
    g.fillStyle='#25191c55';g.fillRect(x,y,21+Math.floor(shadow/2),2);
    g.drawImage(face,36,offset,44,6,x+3,y,27,2);
    g.globalCompositeOperation='source-atop';
    g.fillStyle='#321e2699';g.fillRect(x+3,y,27,2);
    g.globalCompositeOperation='source-over';
    const lip=y>h-51?34:16+row%3*4;
    const overlap=y>h-51?2:6;
    g.drawImage(face,lip,offset,80-lip,6,x-overlap,y,Math.round((80-lip)*.51),2);
  }
  // Fallen bosses and roof fragments rest at different levels on the two banks.
  for(let i=0;i<4;i++){
    g.save();
    g.translate(tile+6+(i%2)*9,28+32*i+(left?5:-5));
    g.rotate((i%2?.34:-.22)*(left?1:-1));
    g.drawImage(face,38,58+i*65,42,53,-8,-9,17,21);
    g.restore();
  }
  return {...wall, image:c, x:wall.x-(left?0:tile), w:tile*2, brokenEnd:side};
}

// Scatter dislodged coping and tile fragments along the full depth of
// the newly opened shoulders. The old threshold remains on the gate row.
function paintBreachReturns(g, atlas, w, depth, above) {
  const span = Math.min(94, Math.round(w * .26));
  let seed = w + 43;
  const rnd = n => (seed = seed * 16807 % 2147483647) % n;
  for (let side=0; side<2; side++) {
    g.save();
    if (side) { g.translate(w,0); g.scale(-1,1); }
    for (let y=0; y<depth; y+=2) {
      const u = above ? depth-y : y;
      const edge = Math.round(span * (1-.58*u/depth));
      g.fillStyle='#3b241e49';g.fillRect(0,y,edge+rnd(13),2);
      g.fillStyle='#26182155';g.fillRect(0,y,Math.round(edge*.6)+rnd(8),2);
      for (let j=0;j<2;j++) {
        const x=rnd(edge+18), size=3+rnd(10);
        g.fillStyle='#312129aa';g.fillRect(x,y,size,4);
        g.fillStyle=rnd(3)?'#796452':'#514949';g.fillRect(x,y,size-1,3);
        g.fillStyle='#b39773';g.fillRect(x,y,size-2,1);
      }
    }
    g.translate(21,above ? depth-24 : 19);
    g.rotate((side ? .25 : -.32) * (above ? 1 : -1));
    g.drawImage(atlas,8,1100,77,61,-24,-15,46,34);
    g.drawImage(atlas,108,1369,86,53,9,-10,44,27);
    g.drawImage(atlas,15,1119,55,44,0,2,30,23);
    g.restore();
  }
}

// One continuous facade per span. Keep the knockers and the split between
// the doors centred even on the ten-tile passes.
function paintBreach(g, atlas, stage, w, h) {
  g.imageSmoothingEnabled = false;
  if (stage === 5) {
    const pile = Math.min(106, Math.round(w * .32));
    let seed = w * 47;
    const rand = n => (seed = seed * 16807 % 2147483647) % n;
    // Scorch and scatter taper into a clean lane. The heaps never stretch across it.
    for (const side of [0, 1]) {
      g.save();
      if (side) { g.translate(w, 0); g.scale(-1, 1); }
      for (let i = 0; i < 150; i++) {
        const x = rand(pile + 24), y = 30 + rand(31);
        g.fillStyle = i % 2 ? '#28172026' : '#4d292421';
        g.fillRect(x, y, 5 + rand(18), 2 + rand(4));
      }
      // Broken clay courses, ridge tiles and their contact shadows.
      for (let i = 0; i < 26; i++) {
        const x = 5 + rand(pile + 19), y = Math.round(15 + x * .26) + rand(16);
        const len = 6 + rand(10), depth = 3 + rand(5);
        g.save(); g.translate(x, y); g.rotate((rand(15) - 7) / 15);
        g.fillStyle = '#25172088'; g.fillRect(-2, 1, len + 3, depth + 3);
        g.fillStyle = '#47342d'; g.fillRect(-1, -1, len + 2, depth + 2);
        g.fillStyle = '#95745d'; g.fillRect(0, 0, len, depth);
        g.fillStyle = '#d1ab81'; g.fillRect(0, 0, len - 1, 2);
        g.fillStyle = '#715343'; g.fillRect(len - 3, 1, 3, depth - 1);
        g.restore();
      }
      g.save(); g.translate(pile * .73, 32); g.rotate(side ? -.22 : .29);
      g.drawImage(atlas, 105, 17, 74, 43, -22, -6, 44, 22);
      g.restore();
      for (let i = 0; i < 34; i++) {
        const x = rand(Math.floor(w * .4)), y = 12 + rand(45);
        const wood = i % 4 === 0, size = wood ? 8 + rand(12) : 2 + rand(6);
        g.save(); g.translate(x, y); g.rotate((rand(17) - 8) / 11);
        g.fillStyle = '#291b20a0'; g.fillRect(-1, 0, size + 2, 4);
        g.fillStyle = wood ? '#763829' : i % 2 ? '#5b5550' : '#84715b';
        g.fillRect(0, 0, size, 3);
        g.fillStyle = wood ? '#d69357' : '#b5a183'; g.fillRect(0, 0, size - 1, 1);
        g.restore();
      }
      g.restore();
      g.drawImage(atlas, side * 200, 1040, 200, 128, side ? w - pile : 0, 0, pile, h);
    }
    return;
  }
  // Insert plain four-board bays on the wide spans. Keep the damage unique
  // and the hardware round instead of scaling the entire door horizontally.
  const extra = stage === 4 ? 0 : Math.max(0, Math.round((w - 200) / 56));
  const core = w - extra * 56;
  const edge = Math.min(48, Math.round(core * .24));
  const strip = (sx, sw, x, dw, row = stage) => g.drawImage(atlas, sx, row * 208, sw, 208, x, 0, dw, h);
  strip(0, 96, 0, edge);
  strip(304, 96, w - edge, edge);
  for (let i = 0; i < extra; i++) {
    strip(96, 56, edge + i * 28, 28, 0);
    strip(248, 56, w - edge - (i + 1) * 28, 28, 0);
  }
  strip(96, 208, edge + extra * 28, core - edge * 2);
}

// 성문 원화의 양끝과 문고리를 고정하고, 좌우 널판만 반복해 칸 단위로 자른다.
function paintGateTile(g,atlas,n,col,worn,tile,rise){
  const width=n*tile,h=tile*2+rise;
  g.imageSmoothingEnabled=false;
  if(worn===3){
    g.drawImage(atlas,0,312,320,48,-col*tile,8,width,48);
    return;
  }
  const extra=(width-160)/2;
  // 처마 아래의 옆 벽은 문짝 뒤로 들어간다.
  if(col!==0&&col!==n-1){
    g.fillStyle='#281c25';g.fillRect(0,36,tile,h-40);
  }else for(let y=36;y<h-4;y+=8){
    g.fillStyle=y%16===4?'#62584e':'#796b58';g.fillRect(0,y,tile,8);
    g.fillStyle='#4b403b';g.fillRect(0,y+7,tile,1);
    for(let x=y%16===4?0:8;x<tile;x+=16)g.fillRect(x,y,1,7);
  }
  const piece=(sx,x,w)=>g.drawImage(atlas,sx,worn*104,w,104,x-col*tile,0,w,h);
  piece(0,0,48);
  for(let j=0;j<extra;j+=16){
    piece(44,48+j,16);
    piece(100,width-64-j,16);
  }
  piece(48,48+extra,64);
  piece(112,width-48,48);
}

// 지도에서 색을 구분하기 어려워도 밭고랑·배·쌍봉·굽은 산길을 읽을 수 있게 한다.
const FIELD_GLYPHS={
  들판:['...........','.......h...','..hh..hg...','.hhgggghh..','hgggggggggh','ggdddddddgg','..hhhhhgg..','.hhgghgggd.','hhggdhggggd','gggd.hdgggg','...........'],
  나루:['.....d.....','....hd.....','...hhd.....','..hhhd.....','.hhhhdhh...','.....d.....','dhddddddhdd','.ddddddddd.','..bbbbbbb..','bb..bbb..bb','..bb...bb..'],
  고개:['...........','..h.....h..','..hh...hh..','.hhd...dhh.','.hgd...dgh.','hhgd.h.dghh','hggd.h.dggg','ggd.hhh.dgg','gd.hhhhh.dg','..hh...hh..','...........'],
  산길:['.....h.....','....hhd....','...hhgdd...','...ggghd...','..ggghddd..','.ggghhggdd.','.gghhgggdd.','gggghhhggdd','gggggghhhdd','gggghhhggdd','..hhhh.....']
};
const fieldIcons=new Map();
function fieldIcon(kind){
  if(fieldIcons.has(kind))return fieldIcons.get(kind);
  const c=document.createElement('canvas');c.width=c.height=15;
  const g=c.getContext('2d'),colors={h:COLORS.goldSel,d:'#ae6741',b:'#8fd8db',g:kind==='들판'?'#9daf65':'#839686'};
  for(let y=0;y<15;y++){
    const edge=Math.max(0,4-Math.min(y,14-y));
    g.fillStyle='#161c20';g.fillRect(edge,y,15-2*edge,1);
    if(y>0&&y<14){g.fillStyle=y<8?'#d6b276':'#876644';g.fillRect(edge+1,y,13-2*edge,1);}
    if(y>1&&y<13){g.fillStyle='#273b39';g.fillRect(edge+2,y,11-2*edge,1);}
  }
  (FIELD_GLYPHS[kind]||FIELD_GLYPHS.들판).forEach((line,y)=>{
    for(let x=0;x<line.length;x++)if(colors[line[x]]){g.fillStyle=colors[line[x]];g.fillRect(x+2,y+2,1,1);}
  });
  fieldIcons.set(kind,c);return c;
}
function paintBlockade(g,s,camps,path){
  g.save();g.lineCap='round';
  for(const camp of camps){
    path(camp,s);
    for(const [width,color,dash] of [[9,'#381f24',[]],[5,'#b04332',[]],[2,'#ffd198',[5,7]]]){
      g.lineWidth=width;g.strokeStyle=color;g.setLineDash(dash);g.stroke();
    }
  }
  g.setLineDash([]);
  g.translate(s.x,s.y);
  for(const [width,color] of [[9,'#381f24'],[6,'#be4430'],[2,'#f69c5b']]){
    g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.arc(0,0,34,0,TAU);g.stroke();
  }
  // 위아래의 도시 이름과 군기를 피한다.
  for(let i=0;i<4;i++){
    g.save();g.rotate((i+.5)*TAU/4);
    g.fillStyle='#381f24';g.fillRect(29,-5,11,11);
    g.fillStyle=COLORS.gold;g.fillRect(31,-3,7,7);
    g.fillStyle='#9a3026';g.fillRect(33,-1,3,3);g.restore();
  }
  g.restore();
}

// 성벽 한 칸(명세 106): 윗면(성가퀴) + 앞면(벽돌). tall 은 성문 옆 탑, open 은 [위, 아래]에 벽이 없는지
const wallSprites=new Map();
function wallSprite(tall,open,haze,TILE){
  const key=[tall,open,haze].join();if(wallSprites.has(key))return wallSprites.get(key);
  const D=SCENE_DENSITY,rise=tall?46:26,c=document.createElement('canvas');c.width=TILE*D;c.height=(TILE+rise)*D;c.rise=rise;
  const g=c.getContext('2d');g.scale(D,D);const box=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h);};
  box(0,0,TILE,TILE,'#a29883');for(let y=0;y<TILE;y+=8)for(let x=(y/8%2)*8;x<TILE;x+=16){box(x,y,1,8,'#857b68');box(x,y,16,1,'#b9af98');}   // 윗면 바닥돌
  box(0,TILE,TILE,rise,'#7d7362');for(let y=0;y<rise;y+=6)for(let x=(y/6%2)*6-6;x<TILE;x+=12){box(Math.max(0,x),TILE+y,1,6,'#574e42');box(Math.max(0,x),TILE+y,x<0?6:11,1,'#978c77');box(Math.max(0,x),TILE+y+5,x<0?6:11,1,'#5f5648');}
  box(0,TILE+rise-3,TILE,3,'#4a4238');
  for(const [side,y] of [[0,0],[1,TILE-7]])if(open[side])for(let x=2;x<TILE;x+=11){box(x,y-(side?4:0),7,11,'#4f473b');box(x+1,y-(side?4:0)+1,5,8,'#c4b99f');box(x+1,y-(side?4:0)+6,5,3,'#93886f');}   // 성가퀴
  if(tall){box(0,0,2,TILE+rise,'#4f473b');box(TILE-2,0,2,TILE+rise,'#4f473b');if(open[1]){box(11,TILE+4,10,26,'#5c1f1c');box(12,TILE+5,8,23,'#a8352c');box(12,TILE+5,8,3,'#d9b45c');}}   // 탑과 깃발
  g.globalCompositeOperation='source-atop';g.fillStyle=`rgba(${haze},.14)`;g.fillRect(0,0,TILE,TILE+rise);
  wallSprites.set(key,c);return c;
}
// 명세 141: 한 칸 너비의 성벽 띠. 원화의 뒤·앞 성가퀴 사이를 넓은 윗길로 채우고, 계단이 닿는 쪽(open)은 성가퀴를 비운다.
// Compose once per stone variant. A breach then removes the strips with the wall.
const WALL_ART_H=154, STAIR_ART={up:46,down:106};   // up: 성벽 뒤(위쪽)로 난 계단 · down: 앞(아래쪽)으로 난 계단
function deepWall(fort,column,open,insideAbove,T,cache,pier,shoulder){
  const key='wall:'+[column,open,insideAbove,pier,shoulder];
  if(cache.has(key))return cache.get(key);
  const c=document.createElement('canvas'),D=SCENE_DENSITY,H=WALL_ART_H,image=fort.wall[column];
  c.width=T*D;c.height=H*D;
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.scale(D,D);
  const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  // Coping, inset drains and larger flagstones distinguish the raised walk
  // from the smaller, warmer courtyard pavers.
  g.drawImage(fort.paving,2+column*32,4,64,192,0,4,T,H-46);
  box(0,4,T,H-46,'#87634938');
  for(const y of [24,H-70]){
    box(0,y,T,5,'#3e313353'); box(0,y+1,T,1,'#f9d99c90');
    box(0,y+3,T,1,'#4d3a32aa');
    for(const x of [2,16,28])box(x,y+1,1,3,'#554038a0');
  }
  for(let i=0;i<7;i++)box(0,20+i*3,T,3,'rgba(53,35,34,'+(.22-.03*i)+')');
  for(const x of [0,T-1])if((column+(x?1:0))%2===0)box(x,28,1,H-98,'#59403c55');
  if(open&&insideAbove){
    box(0,4,T,4,'#6b5041');box(0,4,T,2,'#e5c592');
  }else{
    g.drawImage(image,0,0,64,42,0,0,T,21);
    box(0,21,T,3,'#3b2a2a55');
  }
  g.drawImage(image,0,60,64,120,0,H-60,T,60);
  if(open&&!insideAbove){
    g.drawImage(fort.paving,2+column*32,100,64,40,0,H-62,T,20);
    box(0,H-62,T,20,'#85523833');
  }
  if(shoulder && fort.edges){
    g.save();
    if(shoulder>0){g.translate(T,0);g.scale(-1,1);}
    // Return from the parapet into the lookout. Stone coping overhangs
    // the masonry, with a narrow contact shadow below the timber gallery.
    for(let k=0;k<6;k++)box(T-22+3*k,17,3,H-64,'rgba(40,24,25,'+(.06+.065*k)+')');
    g.drawImage(fort.edges[2],T-27,12,25,H-58);
    box(T-16,H-46,16,46,'#29182044');
    g.drawImage(image,10,96,38,84,T-19,H-45,19,45);
    for(let j=0;j<6;j++){
      const row=H-44+j*7, x=T-16-Math.floor(j/2);
      box(x,row,5,7,'#573d37');box(x+1,row+1,4,5,'#ab8666');
      box(x+1,row+1,4,1,'#ccaa80');
    }
    g.restore();
  }
  if(pier){
    // A quoin at each corner continues below the rear-facing gatehouse.
    const y=H-66;
    g.drawImage(image,0,100,64,80,0,y,T,66);
    for(const x of [0,T-6])for(let j=0;j<7;j++){
      const row=y+2+9*j;
      box(x,row,6,9,'#443333');box(x+1,row+1,5,7,'#ab8b69');
      box(x+1,row+1,5,1,'#d3b585');box(x+1,row+6,5,2,'#765344');
    }
    for(const row of [y+4,H-8]){
      box(0,row,T,7,'#39272a');box(0,row+1,T,4,'#95735b');box(0,row+1,T,1,'#d3af7e');
    }
  }
  if(!open && (pier || column===2)){
    // A narrow swallowtail standard, with a bronze boss at the centre.
    const y=pier?H-53:H-40;
    box(7,y,T-14,3,'#3d2422');box(8,y,T-16,1,'#c99a56');
    for(let x=-6;x<=6;x++){
      const h=22+Math.abs(x);
      box(16+x,y+2,1,h+1,'#361d21');box(16+x,y+2,1,h-1,Math.abs(x)===6?'#dda859':x<0?'#7a2924':'#9a3627');
      box(16+x,y+h,1,1,'#e4ae5c');
      if(Math.abs(x)<5)box(16+x,y+8+Math.abs(x),1,9-2*Math.abs(x),'#d2a157');
    }
    box(15,y+11,3,3,'#622728');
  }
  cache.set(key,c);
  return c;
}
// side: -1 왼쪽 끝 · 1 오른쪽 끝 · 0 가운데 · 2 한 칸짜리
function stairStrip(fort,column,side,insideAbove,T,cache){
  const key='stair:'+[column,side,insideAbove];
  if(cache.has(key))return cache.get(key);
  const h=insideAbove?STAIR_ART.up:STAIR_ART.down,n=insideAbove?6:10,step=h/n,D=SCENE_DENSITY,c=document.createElement('canvas');
  c.width=T*D;c.height=Math.round(h*D);
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.scale(D,D);
  const box=(x,y,w,height,color)=>{g.fillStyle=color;g.fillRect(x,y,w,height);};
  for(let i=0;i<n;i++){
    const y=Math.round(i*step),t=Math.round((i+1)*step)-y,high=insideAbove?i:n-1-i;   // high: 성벽에 가까울수록 밝다
    const lip=insideAbove?1:3;
    g.drawImage(fort.paving,2+column*32,4+i*20%190,64,t*2,0,y,T,t);
    box(0,y,T,t,'rgba(68,45,39,'+(.3-.24*high/(n-1)).toFixed(3)+')');
    box(0,y,T,1,'#edd2a4');
    for(let x=(i%2?8:24);x<T;x+=32){
      box(x,y,1,t,'#5e403a99');box(x+1,y+1,1,t-2,'#fff0b76b');
    }
    box(0,y+t-lip,T,lip,'#61463b99');
    box(0,y+t-1,T,1,'#50372f');
  }
  for(const x of [side===-1||side===2?0:null,side===1||side===2?T-7:null])if(x!==null){   // 난간
    box(x,0,7,h,'#51372d');box(x+1,0,5,h,'#a68162');box(x+1,0,2,h,'#d5b184');
    for(let y=6;y<h;y+=12)box(x+1,y,5,1,'#614334');
    for(const y of [0,Math.round(h/2)-5,h-12]){
      box(x,y,7,12,'#48302d');box(x+1,y+1,5,9,'#936949');
      box(x+1,y+2,2,7,'#cfa878');box(x+1,y+1,5,2,'#ebcb90');
      box(x+1,y+8,5,2,'#69352a');box(x+1,y+8,5,1,'#bd7a42');
    }
  }
  cache.set(key,c);
  return c;
}

// The real gate spans anchor the paving, so reversed battles share the same plan.
function paintSiegeGround(g,map,W,H,T,theme,soil) {
  const [top,bottom,sign]=map.fort,mid=(top+bottom+1)/2*T,inside=(sign>0?top:bottom+1)*T,pass=!map.yard;
  const tint={fortress:'#552b24',plains:'#645735',mountain:'#3b4143',riverside:'#365352'}[theme]||'#534437';
  const paving=g.createPattern(BATTLE_ART.rampart.paving,'repeat');
  paving.setTransform?.(new DOMMatrix().scale(.5));
  const fill=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  let seed=map.siegeSeed||1;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  g.save();
  if(!pass){
    const y=map.yard[0]*T,h=(map.yard[1]-map.yard[0])*T;
    fill(0,y,W,h,soil);
    g.globalAlpha=.58;fill(0,y,W,h,paving);g.globalAlpha=1;
    fill(0,y,W,h,tint+'44');
    const promenade=inside-sign*T*4;   // 계단 두 칸 앞을 지나는 큰길
    // Flush stone borders and corner keys keep the rear courts distinct from lanes.
    const rim=(x,y,w,h,size,col)=>{
      fill(x,y,w,size,col);fill(x,y+h-size,w,size,col);
      fill(x,y+size,size,h-size*2,col);fill(x+w-size,y+size,size,h-size*2,col);
    };
    const inner=sign>0?y:promenade+40,depth=h-6*T;
    const bounds=[0,...map.gateList.map(a=>(a.x0+a.x1+1)*T/2),W];
    for(let j=1;j<bounds.length;j++){
      const x=bounds[j-1]+(j===1?18:110),w=bounds[j]-x-(j===bounds.length-1?18:110);
      if(w<96)continue;
      const a=inner+24,b=depth-52;
      rim(x,a,w,b,5,'#32243644');rim(x+7,a+7,w-14,b-14,2,'#fbd39955');
      for(const u of [x,x+w-28])for(const v of [a,a+b-28]){
        fill(u,v,28,28,tint+'99');rim(u+4,v+4,20,20,2,'#fbd39977');fill(u+10,v+10,8,8,'#221f2966');
      }
    }
    // Sunken stone banding around the parade grounds and along each entry.
    const avenue=(x,y,w,h,along)=>{
      fill(x,y,w,h,paving);fill(x,y,w,h,tint+'50');
      for(const d of [0,(along?w:h)-8]){
        const stripe=(offset,size,color)=>along?fill(x+d+offset,y,size,h,color):fill(x,y+d+offset,w,size,color);
        stripe(0,8,'#37293188');stripe(1,1,'#f9db9777');stripe(6,1,'#fff2c555');
        for(let i=12;i<(along?h:w);i+=24)fill(x+(along?d:i),y+(along?i:d),along?8:1,along?1:8,'#251f2977');
      }
    };
    for(const gate of map.gateList){
      const x=(gate.x0+gate.x1+1)*T/2,w=Math.min((gate.x1-gate.x0)*T,6*T);
      avenue(x-w/2,y,w,h,true);
    }
    avenue(0,promenade-40,W,80,false);
    for(const gate of map.gateList){
      const x=(gate.x0+gate.x1+1)*T/2;
      // Inlaid lozenges at the junctions.
      for(let i=-28;i<=28;i+=2){
        const r=30-Math.abs(i);
        fill(x-r,promenade+i,2*r,2,'#3b252d66');
        for(const d of [-1,1]){
          fill(x+d*(r-1)-1,promenade+i,2,2,'#f6cb8277');
          if(r>10)fill(x+d*(r-10)-1,promenade+i,2,2,'#f6cb8288');
          if(theme==='fortress'&&Math.abs(i)<10)fill(x+d*4-1,promenade+i,2,2,'#ffda8c88');
          if(theme==='mountain'&&r>15)fill(x+d*(r-15)-1,promenade+i,2,2,'#ffda8c77');
          if(theme==='riverside'&&Math.abs(i)===4)fill(x+d*5-5,promenade+i,10,2,'#ffda8c77');
        }
      }
    }
  }
  // Draw the approaches in two-pixel rows, under all water, rocks and trees.
  for(const gate of map.gateList){
    const center=(gate.x0+gate.x1+1)*T/2,half=(gate.x1-gate.x0+1)*T/2;
    const phase=rnd()*6;
    for(const side of pass?[1,-1]:[sign]){
      const length=side>0?H-mid:mid;
      for(let d=0;d<length;d+=2){
        const y=mid+(side>0?d:-d-2),fade=Math.min(1,Math.max(0,(d-60)/340));
        const x=Math.round(center+fade*(30*Math.sin(d/134+phase)+14*Math.sin(d/79+phase)));
        const r=Math.round((half-4)*(1-fade)+(pass?67:42)*fade+5*Math.sin(d/23+phase)+rnd()*5);
        fill(x-r,y,2*r,2,soil);fill(x-r,y,2*r,2,tint+'24');
        for(const s of [-1,1]){
          const e=x+s*r;
          g.globalAlpha=.55;fill(e-(s<0?16:0),y,16,2,soil);g.globalAlpha=1;
          const p=e+s*Math.floor(rnd()*27);
          fill(p,y,2+Math.floor(rnd()*5),2,rnd()<.5?'#bea77688':'#37251444');
          if(rnd()<.82){
            const u=x+s*(pass?26:19)+Math.floor(3*Math.sin(d/35)+rnd()*2);
            fill(u,y,4,2,'#412d2244');fill(u+4,y,2,2,'#e7c69933');
          }
        }
      }
    }
    fill(center-half-2*T,top*T,half*2+4*T,(bottom-top+1)*T,soil);
    fill(center-half,top*T,half*2,(bottom-top+1)*T,paving);
    fill(center-half,top*T,half*2,(bottom-top+1)*T,tint+'55');
    // Keep the paired wheel grooves and curbs on the road when the doors open.
    const depth=(bottom-top+1)*T;
    for(const s of [-1,1]){
      const edge=center+s*(half-8);
      fill(edge-6,top*T,12,depth,'#402b2a65');
      fill(edge-3,top*T,6,depth,'#997454');fill(edge-3,top*T,1,depth,'#d7b479');
      for(let y=0;y<depth;y+=12)fill(edge-3,top*T+y,6,1,'#51332e');
      const rut=center+s*(pass?26:19);
      fill(rut,top*T,4,depth,'#3b262438');fill(rut+4,top*T,1,depth,'#f3d59850');
    }
    for(let i=0;i<7;i++)fill(center-half,(gate.y0+2)*T-3+i*2,half*2,2,'rgba(35,21,22,'+(.32-.044*i)+')');
  }
  g.restore();
}

// The gate and tower silhouettes can disappear independently of the terrain.
function refreshFortMini(c,T){
  const m=c.mini.getContext('2d');
  m.save();m.drawImage(c.miniBase,0,0);m.scale(4/T,4/T);
  for(const o of c.objects)if(o.wallIndex!=null||o.gate)m.drawImage(o.image,o.x,o.y,o.w,o.h);
  m.restore();
}
// map: 0 풀 1 숲 2 바위 3 강 4 여울. 판정 격자는 그대로다. 땅만 한 장으로 굽고,
// 나무·바위는 c.objects 에 담아 병사와 앞뒤 순서대로 그린다. 미니맵은 전부 합친 c.mini 를 쓴다.
function buildTerrain(map,MW,MH,TILE,theme='riverside') {
  const D=SCENE_DENSITY,W=MW*TILE,H=MH*TILE,light=BATTLE_LIGHT[theme]||BATTLE_LIGHT.plains;
  const c=document.createElement('canvas');c.width=W*D;c.height=H*D;c.density=D;c.objects=[];c.battleAtlasReady=!!BATTLE_ART.terrainObjects;
  if(!BATTLE_ART.terrainObjects)return c;
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.scale(D,D);
  // 땅 무늬를 병사 그림과 비슷한 정밀도로 줄여 조약돌·풀이 사람보다 커 보이지 않게 한다.
  const patterns=BATTLE_ART.groundTiles.map(image=>{const p=g.createPattern(image,'repeat');p?.setTransform?.(new DOMMatrix().scale(GROUND_SCALE));return p;});
  g.fillStyle=patterns[0];g.fillRect(0,0,W,H);
  let seed=12345;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  g.fillStyle=patterns[1];
  const cx=W*.5,cy=H*.5,rx=W*.24,ry=H*.075;
  const fort=map.fort&&map.gateList?.length&&BATTLE_ART.rampart;
  if(!fort)for(let y=Math.floor(cy-ry*1.4);y<cy+ry*1.4;y++){
    const dy=((y-cy)/ry)**2, edge=.83+.13*Math.sin(y/23)+.06*Math.sin(y/6);
    let from=-1;   // 이어진 점은 한 줄로 묶어 칠한다
    for(let x=Math.floor(cx-rx*1.4);x<=cx+rx*1.4+1;x++){
      const d=((x-cx)/rx)**2+dy+.21*Math.sin(x/41+y/31)+.1*Math.cos(x/15-y/17)+.05*Math.sin(x/6+y/4);
      if(d<edge-.14 || (d<edge+.14 && rnd()<(edge+.14-d)/.28)){if(from<0)from=x;}
      else if(from>=0){g.fillRect(from,y,x-from,1);from=-1;}
    }
  }
  if(fort)paintSiegeGround(g,map,W,H,TILE,theme,patterns[1]);
  else if(map.yard){g.fillStyle=patterns[1];g.fillRect(0,map.yard[0]*TILE,W,(map.yard[1]-map.yard[0])*TILE);}   // 성 안은 흙바닥
  // 길과 여울은 같은 판정이다. 강변 전장에서만 얕은 물을 그린다.
  const river=theme==='riverside';
  // On dry siege maps all ROAD cells are part of the painted approaches.
  if(!fort||river)for(let ty=0;ty<MH;ty++)for(let tx=0;tx<MW;tx++){
    const t=map[ty*MW+tx];
    if(t!==3&&t!==4)continue;
    g.fillStyle=patterns[t===3?2:river?3:1];
    g.fillRect(tx*TILE,ty*TILE,TILE,TILE);
  }
  if(!fort||river)for(let ty=0;ty<MH;ty++)for(let tx=0;tx<MW;tx++){
    const t=map[ty*MW+tx];
    if(t!==3&&t!==4)continue;
    // 물가·흙길을 바깥으로 들쭉날쭉 번지게 해 칸의 직선을 지운다. 흙길은 테두리 선 없이 풀에 스민다.
    for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]]){
      const nx=tx+dx,ny=ty+dy;
      if(nx<0||ny<0||nx>=MW||ny>=MH||map[ny*MW+nx]===t||t===3&&map[ny*MW+nx]===4)continue;
      const water=river&&map[ny*MW+nx]===3,put=(i,from,n)=>{if(n>0)g.fillRect(dx?tx*TILE+(dx>0?TILE+from:-from-n):tx*TILE+i,dy?ty*TILE+(dy>0?TILE+from:-from-n):ty*TILE+i,dx?n:1,dy?n:1);};
      for(let i=0;i<TILE;i++){
        const s=dx?ty*TILE+i:tx*TILE+i,wave=3+2*Math.sin(s*.13+tx+ty*2)+1.5*Math.sin(s*.37),n=Math.max(0,Math.round(wave+rnd()*(river?1:4)));
        g.fillStyle=patterns[t===3?2:river?3:1];put(i,0,n);
        if(river&&!water){g.fillStyle='#8fb9a666';put(i,n-1,1);g.fillStyle='#3a332466';put(i,n,2);}
      }
    }
  }
  // 수풀·바위는 투명 이미지를 겹쳐 타일의 사각 테두리가 드러나지 않게 한다.
  const covered=new Set(),sprites=new Map();
  const sprite=(kind,size)=>{   // 원화 1도트가 정수 픽셀이 되는 크기(나무 64·96)로 한 번만 줄이고 공기색을 입힌다
    const key=kind+'|'+size;if(sprites.has(key))return sprites.get(key);
    const object=BATTLE_ART.terrainObjects[kind],q=document.createElement('canvas');q.width=size*D;q.height=Math.round(size*D*object.height/object.width);q.density=D;
    const h=q.getContext('2d');h.imageSmoothingEnabled=kind>1;h.imageSmoothingQuality='high';h.drawImage(object,0,0,q.width,q.height);
    h.globalCompositeOperation='source-atop';h.fillStyle=`rgba(${light.haze},.2)`;h.fillRect(0,0,q.width,q.height);
    sprites.set(key,q);return q;
  };
  for(let ty=0;ty<MH;ty++)for(let tx=0;tx<MW;tx++){
    const index=ty*MW+tx,t=map[index];if(t!==1&&t!==2||covered.has(index))continue;
    if(map.stairs?.has(index))continue;   // 계단은 성벽 띠와 함께 그린다
    const wall=map.walls?.get(index);
    if(wall&&fort){
      if(map.walls.has(index-MW))continue;
      const base=(map.fort[1]+1)*TILE,sort=base-TILE*.6,insideAbove=map.fort[2]>0,h=WALL_ART_H;
      const step=x=>x>=0&&x<MW&&map.stairs.has((insideAbove?map.fort[0]-1:map.fort[1]+1)*MW+x),open=step(tx);
      const shoulder=map.gateList.some(g=>tx===g.x0-2)?-1:map.gateList.some(g=>tx===g.x1+2)?1:0;
      c.objects.push({image:deepWall(fort,tx%5,open,insideAbove,TILE,sprites,!insideAbove&&wall===2,shoulder),wallIndex:index,x:tx*TILE,y:base-h,w:TILE,h,base,sort,alpha:1});
      if(open){   // 위쪽 계단은 병사 발밑에, 아래쪽 계단은 성벽 바로 앞에 그린다
        const left=!step(tx-1),right=!step(tx+1),image=stairStrip(fort,tx%5,left&&right?2:left?-1:right?1:0,insideAbove,TILE,sprites),sh=insideAbove?STAIR_ART.up:STAIR_ART.down;
        const y=insideAbove?map.fort[0]*TILE-2*TILE-2:base-42;
        if(!insideAbove)groundShadow(g,tx*TILE+TILE/2,y+sh,TILE*.7,6,.45);
        c.objects.push({image,stair:true,wallIndex:index,x:tx*TILE,y,w:TILE,h:sh,base:y+sh,sort:insideAbove?-1:sort+.005,alpha:1});
      }
      if(wall===2){
        const foot=(map.gateList[0].y0+2)*TILE,th=fort.tower.height/D;
        c.objects.push({image:fort.tower,wallIndex:index,x:tx*TILE-20,y:foot-th,w:72,h:th,base:foot,sort:sort+.01,alpha:1});
      }   // 문루는 성문 줄에 선다
      continue;
    }
    if(wall){
      const image=wallSprite(wall===2,[!map.walls.has(index-MW),!map.walls.has(index+MW)],light.haze,TILE),base=(ty+1)*TILE;
      c.objects.push({image,x:tx*TILE,y:base-TILE-image.rise,w:TILE,h:TILE+image.rise,base,sort:base-TILE*.6,alpha:1});groundShadow(g,tx*TILE+TILE*.7,base+2,TILE*.7,7,.5);continue;
    }
    if(fort&&t===2&&!map.yard){
      // Break up the continuous cliff mass. Tall outcrops only sit over solid rock.
      const rock=i=>map[i]===2&&!map.walls.has(i);
      const limit=2+Math.floor(rnd()*3);
      let span=0;
      while(span<limit&&tx+span<MW&&rock(index+span)&&rock(index+span-MW))span++;
      if(span>=2){
        for(let j=1;j<span;j++)covered.add(index+j);
        const base=(ty+1)*TILE,x=tx*TILE-6,w=span*TILE+12;
        const pine=span>2&&rnd()<.32;
        const h=46+Math.floor(rnd()*20)+(span-2)*5;
        groundShadow(g,x+w/2,base-3,w*.5,10,.55);
        g.save();g.translate(x+w/2,base+1);
        if(rnd()<.5)g.scale(-1,1);
        g.drawImage(pine?fort.crag:fort.bare,-w/2,-h,w,h);
        g.restore();
        for(let j=0;j<span;j++)if(!rock(index+j+MW)){
          const size=17+Math.floor(rnd()*13);
          g.drawImage(sprite(2,48),x+j*TILE+5,base-size+5,size+8,size);
        }
        continue;
      }
    }
    const group=t===1&&tx+1<MW&&ty+1<MH&&[index+1,index+MW,index+MW+1].every(i=>map[i]===1&&!covered.has(i));
    if(group)for(const i of [index+1,index+MW,index+MW+1])covered.add(i);
    // Keep tree crowns clear of the foot of a flight of stairs.
    const landing = fort && t===1 && ty>map.fort[1] && ty<=map.fort[1]+5 &&
      [-1,0,1,2].some(dx=>tx+dx>=0 && tx+dx<MW && map.stairs.has((map.fort[1]+2)*MW+tx+dx));
    const w=t===2?48:landing?(group?64:32):group?96:64,image=sprite((t===1?0:2)+Math.floor(rnd()*2),w),h=image.height/D;
    const x=Math.round((tx+(group?1:.5))*TILE-w/2),base=(ty+(group?2:1))*TILE;
    groundShadow(g,x+w*.56,base-w*.05,w*.47,w*.15,.6);
    // 절벽 안쪽 바위: 뒤에 병사가 설 수 없으니 땅에 구워 둔다 (관문 전장은 바위가 수백 개)
    if(map.walls&&t===2&&ty>1&&[index-MW-1,index-MW,index-MW+1,index-MW*2].every(i=>map[i]===2)){g.drawImage(image,x,base-h+3,w,h);continue;}
    // 같은 칸에 선 병사(발 = 칸 가운데)는 나무 앞에, 한 칸 위의 병사는 나무 뒤에 온다.
    c.objects.push({image,x,y:base-h+3,w,h,base,sort:base-TILE*.6,alpha:1});
  }
  g.globalCompositeOperation='multiply';g.fillStyle=light.ground;g.fillRect(0,0,W,H);
  c.mini=document.createElement('canvas');c.mini.width=MW*4;c.mini.height=MH*4;
  const mini=fort?(c.miniBase=document.createElement('canvas')):c.mini;
  if(fort){mini.width=c.mini.width;mini.height=c.mini.height;}
  const m=mini.getContext('2d');m.drawImage(c,0,0,mini.width,mini.height);m.scale(4/TILE,4/TILE);
  for(const o of c.objects)if(o.wallIndex==null)m.drawImage(o.image,o.x,o.y,o.w,o.h);
  if(fort)refreshFortMini(c,TILE);
  return c;
}
