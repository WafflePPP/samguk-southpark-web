'use strict';
// 사운드 (명세 96): 음원 파일 없이 WebAudio 로 합성한다 — 라이선스 문제 없음.
// 톤: D 5음계(궁조 D E F# A B, 배경음 일부는 계면조 D F G A C)만 써서 어떤 음이 겹쳐도 어울린다. 북·징·장구·꽹과리·고쟁·거문고·대금·해금 느낌 (TKC 아트방향 7장).
// 믹스: 효과음 동시 8개·같은 소리 40ms 간격 제한, 배경음은 효과음보다 −10dB 이하. AudioContext 가 없으면(시험 샌드박스) 모두 아무 일도 안 한다.
const SND = (() => {
  const AC = typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null;
  const MODES = ['all', 'sfx', 'off'], MODE_NAME = { all: '소리: 모두', sfx: '소리: 효과음만', off: '소리: 끔' };
  const PENTA = [293.66, 329.63, 369.99, 440, 493.88], note = i => PENTA[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);   // i: 5음계 계단 (0 = D4, 5 = D5, −5 = D3)
  let ctx = null, master, sfxBus, bgmBus, noiseBuf = null, mode = 'all', voices = 0, track = null, nextAt = 0, step = 0;
  const last = {};
  try { mode = MODES.includes(localStorage.getItem('sgsp-sound')) ? localStorage.getItem('sgsp-sound') : 'all'; } catch (e) { /* 저장소 없음 */ }

  function unlock() {   // 브라우저 자동 재생 정책: 첫 터치·클릭·키 입력 때 만든다
    if (!AC) return;
    if (!ctx) {
      ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.connect(master); bgmBus = ctx.createGain(); bgmBus.gain.value = 0.28; bgmBus.connect(master);   // 0.28 ≈ −11dB
      const verb = ctx.createConvolver(), wet = ctx.createGain(), len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);   // 명세 99: 배경음 잔향(합성 임펄스 2.2초)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      verb.buffer = ir; wet.gain.value = 0.22; bgmBus.connect(verb); verb.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function apply() { if (!ctx) return; master.gain.value = mode === 'off' ? 0 : 0.8; bgmBus.gain.value = mode === 'all' ? 0.28 : 0; }
  function cycle() { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; try { localStorage.setItem('sgsp-sound', mode); } catch (e) { /* 무시 */ } apply(); return mode; }

  // ---------- 합성 부품 ----------
  function env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(bus, f, t, d, { type = 'sine', vol = 0.3, to = 0, a = 0.005 } = {}) {   // to: 끝 주파수(스윕)
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    env(g, t, vol, a, d); o.connect(g); g.connect(bus); o.start(t); o.stop(t + a + d + 0.02);
  }
  function noise(bus, t, d, { vol = 0.3, f = 1200, q = 1, type = 'bandpass', to = 0 } = {}) {
    const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q; if (to) flt.frequency.exponentialRampToValueAtTime(to, t + d);
    env(g, t, vol, 0.003, d); s.connect(flt); flt.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  const drum = (bus, t, vol = 0.6, f = 120) => { tone(bus, f, t, 0.32, { vol, to: 40 }); noise(bus, t, 0.06, { vol: vol * 0.35, f: 900 }); };   // 북: 사인 급강하 + 짧은 노이즈
  const gong = (bus, t, vol = 0.25, f = 196, d = 1.6) => [1, 2.32, 3.17, 4.53].forEach((m, i) => tone(bus, f * m, t, d / (1 + i * 0.5), { vol: vol / (1 + i), a: 0.01 }));   // 징: 비정수배 배음
  const pluck = (bus, f, t, vol = 0.22, d = 0.5) => { tone(bus, f, t, d, { type: 'triangle', vol, a: 0.003 }); tone(bus, f * 2, t, d * 0.4, { vol: vol * 0.25, a: 0.003 }); };   // 고쟁·비파
  const flute = (bus, f, t, d, vol = 0.12) => {   // 대금: 사인 + 느린 떨림 + 숨소리
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); o.frequency.value = f; lfo.frequency.value = 5; lg.gain.value = f * 0.008;
    lfo.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.12); g.gain.setValueAtTime(vol, t + d - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(bus); o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05); noise(bus, t, Math.min(0.3, d), { vol: vol * 0.15, f: f * 3, q: 2 });
  };

  // ---------- 효과음: 이름 → (시작 시각, 크기) → 길이(초) ----------
  const SFX = {
    hit: (t, v) => { noise(sfxBus, t, 0.06, { vol: 0.35 * v, f: 1400, q: 0.8 }); tone(sfxBus, 190, t, 0.07, { vol: 0.25 * v, to: 90 }); return 0.1; },   // 일반 타격
    hitHeavy: (t, v) => { drum(sfxBus, t, 0.45 * v, 150); noise(sfxBus, t, 0.09, { vol: 0.3 * v, f: 2600, q: 3 }); return 0.35; },   // 상성 불리(큰 피해): 북 + 금속
    guard: (t, v) => { tone(sfxBus, 1320, t, 0.09, { type: 'triangle', vol: 0.16 * v }); tone(sfxBus, 1975, t, 0.06, { vol: 0.08 * v }); return 0.1; },   // 상성 방어: 맑은 쇳소리
    arrow: (t, v) => { noise(sfxBus, t, 0.02, { vol: 0.3 * v, f: 3000, q: 2 }); tone(sfxBus, 2200, t + 0.01, 0.16, { vol: 0.06 * v, to: 800 }); return 0.18; },   // 활시위 + 하강 휘파람
    magic: (t, v) => { tone(sfxBus, note(5), t, 0.22, { vol: 0.1 * v, to: note(10) }); pluck(sfxBus, note(8), t + 0.05, 0.08 * v, 0.3); return 0.3; },   // 장풍·불새·얼음·회오리·불공 시전
    boom: (t, v) => { drum(sfxBus, t, 0.6 * v, 90); noise(sfxBus, t, 0.45, { vol: 0.35 * v, f: 700, type: 'lowpass', to: 120 }); return 0.5; },   // 폭발·번개·지진
    heal: (t, v) => { tone(sfxBus, note(8), t, 0.18, { vol: 0.1 * v }); tone(sfxBus, note(10), t + 0.09, 0.25, { vol: 0.1 * v }); return 0.35; },   // 맑은 상행 2음
    fall: (t, v) => { tone(sfxBus, 110, t, 0.18, { vol: 0.25 * v, to: 55 }); noise(sfxBus, t, 0.12, { vol: 0.15 * v, f: 400 }); return 0.2; },   // 병사 쓰러짐
    heroFall: (t, v) => { gong(sfxBus, t, 0.3 * v, 147, 2.2); drum(sfxBus, t, 0.5 * v, 80); return 1.2; },   // 이름 있는 장수 쓰러짐: 낮은 징
    levelup: (t, v) => { [5, 7, 10].forEach((n, i) => pluck(sfxBus, note(n), t + i * 0.08, 0.14 * v, 0.5)); return 0.6; },   // 금빛 상행 3음
    start: (t, v) => { [0, 0.22, 0.44].forEach(d => drum(sfxBus, t + d, 0.7 * v)); gong(sfxBus, t + 0.7, 0.28 * v); return 1.6; },   // 전투 시작: 북 3연타 + 징
    win: (t, v) => { [0, 2, 3, 5, 7, 10].forEach((n, i) => pluck(sfxBus, note(n), t + i * 0.13, 0.2 * v, 0.7)); drum(sfxBus, t, 0.5 * v); drum(sfxBus, t + 0.65, 0.6 * v); gong(sfxBus, t + 0.78, 0.22 * v, 294); return 1.8; },   // 5음 상행
    lose: (t, v) => { [5, 3, 2, 0].forEach((n, i) => pluck(sfxBus, note(n) / 2, t + i * 0.22, 0.16 * v, 0.8)); gong(sfxBus, t + 0.2, 0.3 * v, 110, 2.6); return 2 },   // 하행 + 낮은 징
    dash: (t, v) => { noise(sfxBus, t, 0.14, { vol: 0.25 * v, f: 500, q: 1.5, to: 2400 }); return 0.15; },   // 돌진: 빠른 휙 (상승)
    ui: (t, v) => { tone(sfxBus, 880, t, 0.04, { type: 'triangle', vol: 0.12 * v }); return 0.05; },   // 목탁 느낌
    uiBack: (t, v) => { tone(sfxBus, 660, t, 0.06, { type: 'triangle', vol: 0.1 * v, to: 440 }); return 0.07; },
    turn: (t, v) => { drum(sfxBus, t, 0.5 * v); drum(sfxBus, t + 0.18, 0.35 * v, 100); return 0.5; },   // 진행하기
    news: (t, v) => { gong(sfxBus, t, 0.12 * v, 392, 0.9); return 0.6; },   // 소식 팝업: 작은 징
  };
  function play(name, v = 1) {
    if (!ctx || mode === 'off' || !SFX[name] || v <= 0.02) return false;
    const t = ctx.currentTime; if (voices >= 8 || last[name] > t - 0.04) return false;
    last[name] = t; voices++; const d = SFX[name](t + 0.005, Math.min(1, v)); setTimeout(() => voices--, d * 1000); return true;
  }

  // ---------- 배경음 (명세 99): 장면별 6곡, 전투는 열기 3단계, 곡 전환은 교차 페이드, 잔향 ----------
  const SCALE = { gung: PENTA, gye: [293.66, 349.23, 392, 440, 523.25] };   // 궁조(밝음 D E F# A B) / 계면조(어두움 D F G A C)
  const noteIn = (sc, i) => sc[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);
  const line = s => { const out = []; for (const tok of s.split(/\s+/)) { if (!tok || tok === '|') continue; const [d, n = 1] = tok.split(':'); out.push(d === '.' ? null : [+d, +n]); for (let k = 1; k < n; k++) out.push(null); } return out; };   // "음:길이" (8분음표 칸) — 음은 5음계 계단, '.' 는 쉼
  const bass = (bus, f, t, d, vol = 0.2) => { tone(bus, f, t, d, { type: 'triangle', vol, a: 0.004 }); tone(bus, f * 2, t, d * 0.5, { vol: vol * 0.3, a: 0.004 }); noise(bus, t, 0.03, { vol: vol * 0.25, f: f * 4, q: 1 }); };   // 거문고: 낮은 현 + 술대 소리
  const bowed = (bus, f, t, d, vol = 0.1) => {   // 해금: 톱니파 + 낮은 통과 필터 + 떨림, 느린 시작
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), flt = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; lfo.frequency.value = 5.5; lg.gain.value = f * 0.012; flt.type = 'lowpass'; flt.frequency.value = f * 3; flt.Q.value = 0.7;
    lfo.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.18, d / 3)); g.gain.setValueAtTime(vol, t + d * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(flt); flt.connect(g); g.connect(bus); o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
  };
  const janggu = (bus, t, vol = 0.3, high = false) => { tone(bus, high ? 330 : 200, t, 0.12, { vol, to: high ? 260 : 120 }); noise(bus, t, 0.05, { vol: vol * 0.6, f: high ? 3200 : 1800, q: 1.2 }); };   // 장구: 채편(높음)·궁편(낮음)
  const kkwaeng = (bus, t, vol = 0.08) => { [1650, 2310, 3120].forEach((f, k) => tone(bus, f, t, 0.18 / (1 + k * 0.4), { type: 'square', vol: vol / (1 + k), a: 0.002 })); noise(bus, t, 0.08, { vol: vol * 0.8, f: 5000, type: 'highpass' }); };   // 꽹과리: 쇳소리 비정수배
  const chord = r => [r, r + 2, r + 3, r + 5];   // 5음계에서 어울리는 화음(근음·3·4·옥타브 계단)
  const strum = (bus, n, r, t, vol = 0.1, d = 1.2) => chord(r).forEach((k, j) => pluck(bus, n(k), t + j * 0.035, vol, d));
  const at = (roots, i) => roots[Math.floor(i / 8) % roots.length];   // 마디(8칸)마다 근음
  const TRACKS = {
    title: { bpm: 70, scale: 'gung', len: 64, roots: [-5, -3, -2, -5, -5, -1, -2, -5],   // 로비 서곡: 징으로 열고 대금이 길게 노래한다
      mel: line('7:4 8:2 10:2 | 8:4 7:2 5:2 | 3:4 5:2 7:2 | 5:8 | 7:4 8:2 10:2 | 12:4 10:2 8:2 | 7:4 5:2 3:2 | 5:8'),
      play(bus, n, t, i, b) {
        const r = at(this.roots, i), m = this.mel[i];
        if (i === 0) { gong(bus, t, 0.16, 147, 3.2); drum(bus, t, 0.4, 80); }
        if (m) flute(bus, n(m[0]), t, m[1] * b, 0.11);
        if (i % 2 === 0) pluck(bus, n(chord(r + 5)[(i / 2) % 4]), t, 0.07, 0.9);
        if (i % 8 === 0) bass(bus, n(r), t, b * 7, 0.16);
      } },
    map: { bpm: 76, scale: 'gung', len: 128, roots: [-5, -1, -2, -5, -5, -4, -2, -5, -4, -2, -3, -1, -5, -4, -2, -5],   // 전략 지도: 앞 8마디 고쟁, 뒤 8마디 대금이 이어받는다
      melA: line('5:2 7:2 8:3 7:1 | 5:4 3:2 2:2 | 3:2 5:2 7:2 5:2 | 3:6 .:2 | 5:2 7:2 8:2 10:2 | 12:4 10:2 8:2 | 7:2 8:2 7:2 5:2 | 3:2 2:2 0:4'),
      melB: line('10:6 8:2 | 7:8 | 8:4 10:4 | 7:6 .:2 | 5:4 7:2 8:2 | 10:4 8:4 | 7:4 5:2 3:2 | 5:8'),
      play(bus, n, t, i, b) {
        const r = at(this.roots, i), A = i < 64, m = A ? this.melA[i] : this.melB[i - 64];
        if (m) A ? pluck(bus, n(m[0]), t, 0.17, 1.1) : flute(bus, n(m[0]), t, m[1] * b, 0.1);
        if (!A && i % 2 === 0) pluck(bus, n(chord(r + 5)[(i / 2) % 4]), t, 0.06, 0.8);
        if (i % 8 === 0) bass(bus, n(r), t, b * 6, 0.15);
        if ([0, 3, 5].includes(i % 8)) janggu(bus, t, i % 8 ? 0.07 : 0.11, i % 8 === 5);
        if (i % 64 === 0) drum(bus, t, 0.28, 90);
      } },
    battle: { bpm: 120, scale: 'gung', len: 128, roots: [-5, -5, -3, -3, -2, -2, -1, -2, -5, -4, -3, -2, -5, -4, -2, -5],   // 공격전: 북이 끌고 고쟁이 선율, 격전이면 대금·꽹과리가 더해진다
      mel: line('10:2 8:1 7:1 8:2 5:2 | 7:2 8:2 10:4 | 12:2 10:1 8:1 7:2 8:2 | 5:6 .:2 | 7:2 7:1 8:1 10:2 12:2 | 13:3 12:1 10:4 | 8:2 10:2 8:2 7:2 | 5:4 3:2 5:2 | ' +
        '10:1 10:1 12:2 10:2 8:2 | 10:1 10:1 12:2 13:4 | 15:2 13:2 12:2 10:2 | 12:6 .:2 | 8:2 10:2 12:2 10:2 | 8:2 7:2 5:4 | 7:2 8:2 10:2 12:2 | 10:8'),
      high: line('10:16 | 12:16 | 8:16 | 10:16 | 13:16 | 12:16 | 10:16 | 8:16'),
      play(bus, n, t, i, b, lv) {
        const r = at(this.roots, i), m = this.mel[i], h = this.high[i], k = i % 8, fill = i % 32 >= 28;
        if (lv === 0) { if (k === 0 || k === 4) drum(bus, t, k ? 0.28 : 0.42, 110); }
        else { if ([0, 3, 4, 6].includes(k) || (lv === 2 && fill)) drum(bus, t, k === 0 ? 0.5 : 0.32, k === 0 ? 110 : 140); if (k === 2 || k === 6) janggu(bus, t, 0.12, true); }
        if (lv === 2 && k % 2 === 1) kkwaeng(bus, t, 0.05);
        if (lv === 2 && i % 32 === 0) gong(bus, t, 0.12, 147, 2.4);
        if (m) pluck(bus, n(m[0] - 5), t, lv ? 0.15 : 0.11, 0.45);
        if (lv === 2 && h) flute(bus, n(h[0] - 5), t, h[1] * b, 0.07);
        if ([0, 2, 3, 4, 6].includes(k) && (lv || k % 4 === 0)) bass(bus, n(r), t, b * 0.9, k === 0 ? 0.17 : 0.12);
      } },
    defense: { bpm: 128, scale: 'gye', len: 128, roots: [-5, -5, -4, -5, -2, -3, -4, -5, -5, -4, -3, -2, -1, -2, -4, -5],   // 방어전: 계면조, 해금이 다급하게, 북이 더 촘촘하다
      mel: line('7:3 8:1 7:2 5:2 | 3:2 5:2 2:4 | 7:3 8:1 10:2 8:2 | 7:6 .:2 | 10:2 8:2 7:2 8:2 | 10:3 12:1 10:4 | 8:2 7:2 5:2 3:2 | 2:4 0:4 | ' +
        '5:1 5:1 7:2 5:1 5:1 8:2 | 7:2 5:2 3:4 | 5:1 5:1 7:2 8:2 10:2 | 12:6 .:2 | 10:2 12:2 13:2 12:2 | 10:2 8:2 7:4 | 5:2 7:2 3:2 2:2 | 0:8'),
      play(bus, n, t, i, b, lv) {
        const r = at(this.roots, i), m = this.mel[i], k = i % 8;
        if (lv === 0 ? k % 4 === 0 : [0, 2, 3, 4, 6, 7].includes(k)) drum(bus, t, k === 0 ? 0.5 : 0.3, k === 0 ? 100 : 135);
        if (lv && (k === 2 || k === 6)) janggu(bus, t, 0.11, true);
        if (lv === 2) kkwaeng(bus, t, k % 2 ? 0.04 : 0.06);
        if (lv === 2 && i % 16 === 0) gong(bus, t, 0.1, 131, 1.8);
        if (m) bowed(bus, n(m[0]), t, m[1] * b * 0.95, lv ? 0.075 : 0.06);
        if (lv || k % 2 === 0) bass(bus, n(k % 4 === 3 ? r + 5 : r), t, b * 0.8, 0.13);
      } },
    victory: { bpm: 84, scale: 'gung', len: 64, roots: [-5, -2, -1, -2, -3, -4, -2, -5],   // 승리: 고쟁 화음을 긁고 대금이 상행
      mel: line('5:2 7:2 8:2 10:2 | 12:6 10:2 | 8:2 10:2 12:2 10:2 | 8:6 .:2 | 7:2 8:2 10:2 12:2 | 13:4 12:2 10:2 | 12:2 10:2 8:2 7:2 | 10:8'),
      play(bus, n, t, i, b) {
        const r = at(this.roots, i), m = this.mel[i], k = i % 8;
        if (i === 0) gong(bus, t, 0.14, 294, 2.6);
        if (m) flute(bus, n(m[0] - 5), t, m[1] * b, 0.11);
        if (k === 0 || k === 4) strum(bus, n, r + 5, t, k ? 0.06 : 0.09);
        if (k === 0) bass(bus, n(r), t, b * 7, 0.15);
        if (k === 0 || k === 3 || k === 4) drum(bus, t, k ? 0.25 : 0.38, 100);
      } },
    defeat: { bpm: 54, scale: 'gye', len: 64, roots: [-5, -4, -3, -5, -2, -3, -4, -5],   // 패배: 계면조 해금이 느리게, 낮은 징
      mel: line('7:4 5:2 3:2 | 2:6 .:2 | 3:4 5:2 7:2 | 5:8 | 7:4 8:2 7:2 | 5:4 3:4 | 2:4 3:2 2:2 | 0:8'),
      play(bus, n, t, i, b) {
        const r = at(this.roots, i), m = this.mel[i];
        if (i % 32 === 0) gong(bus, t, 0.14, 110, 3.2);
        if (m) bowed(bus, n(m[0] - 5), t, m[1] * b * 0.95, 0.08);
        if (i % 8 === 0) bass(bus, n(r), t, b * 7.5, 0.14);
        if (i % 4 === 2) pluck(bus, n(chord(r + 5)[(i / 4 | 0) % 4]), t, 0.05, 1.4);
      } },
  };
  const FADE = 1.5;   // 곡 전환 교차 페이드(초)
  let trackBus = null, lv = 0, want = 0, calm = 0;
  function music(name, delay = 0.15) {   // name: TRACKS 키 또는 null(무음) / delay: 새 곡 첫 음까지(승리·패배 곡은 효과음이 끝난 뒤)
    if (name === track) return; track = name; step = 0; lv = want = calm = 0;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (trackBus) { const old = trackBus; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(Math.max(0.0001, old.gain.value), t); old.gain.exponentialRampToValueAtTime(0.0001, t + FADE); setTimeout(() => old.disconnect(), (FADE + 4) * 1000); }
    trackBus = null; nextAt = t + delay;
  }
  function level(n) { want = Math.max(0, Math.min(2, n | 0)); }   // 전투 열기 0 대치 / 1 교전 / 2 격전 — 마디 첫 칸에서만 바뀐다(올라갈 땐 바로, 내려갈 땐 2마디 뒤)
  function tick() {
    if (!ctx || ctx.state !== 'running' || !track || mode !== 'all') return;
    const tr = TRACKS[track], beat = 60 / tr.bpm / 2, n = i => noteIn(SCALE[tr.scale], i);   // beat = 8분음표
    if (!trackBus) { trackBus = ctx.createGain(); trackBus.gain.setValueAtTime(0.0001, ctx.currentTime); trackBus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2); trackBus.connect(bgmBus); }
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;   // 탭을 떠났다 오면 밀린 음을 몰아 치지 않는다
    while (nextAt < ctx.currentTime + 0.4) {
      if (step % 8 === 0) { if (want >= lv) { lv = want; calm = 0; } else if (++calm >= 2) { lv = want; calm = 0; } }
      tr.play(trackBus, n, nextAt, step, beat, lv); step = (step + 1) % tr.len; nextAt += beat;
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });   // 백그라운드에서는 소리를 멈춘다
  return { unlock, play, music, level, tick, cycle, TRACKS, get lv() { return lv; }, get mode() { return mode; }, get label() { return MODE_NAME[mode]; }, get short() { return { all: '소리 켬', sfx: '효과음만', off: '소리 끔' }[mode]; }, get track() { return track; }, get state() { return ctx ? ctx.state : 'none'; }, note, SFX };
})();
