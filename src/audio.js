'use strict';
// 사운드 (명세 96): 음원 파일 없이 WebAudio 로 합성한다 — 라이선스 문제 없음.
// 톤: D 5음계(궁상각치우 D E F# A B)만 써서 어떤 음이 겹쳐도 어울린다. 북·징·고쟁·대금 느낌 (TKC 아트방향 7장).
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

  // ---------- 배경음: 미리 0.4초 분량을 예약한다 (frame 마다 tick) ----------
  const TRACKS = {
    map: { bpm: 60, len: 32, play(t, i, b) {   // 지도·로비: 고쟁 선율 + 대금 지속음, 쓸쓸한 황혼
      const mel = [5, -1, 7, -1, 8, 7, 5, -1, 3, -1, 5, -1, 2, -1, -1, -1, 5, -1, 8, -1, 10, 8, 7, -1, 5, -1, 3, 2, 0, -1, -1, -1];
      if (mel[i] >= 0) pluck(bgmBus, note(mel[i]), t, 0.2, 1.1);
      if (i % 8 === 0) flute(bgmBus, note(i % 16 ? -2 : -5), t, b * 7.5, 0.1);
      if (i % 16 === 0) drum(bgmBus, t, 0.25, 90);
    } },
    battle: { bpm: 112, len: 32, play(t, i, b) {   // 전투: 북이 리듬을 끌고 5음 선율 반복
      if ([0, 3, 4, 6].includes(i % 8)) drum(bgmBus, t, i % 8 === 0 ? 0.55 : 0.35, i % 8 === 0 ? 110 : 140);
      const mel = [10, -1, 8, 7, 8, -1, 5, -1, 7, -1, 8, -1, 10, -1, -1, -1, 12, -1, 10, 8, 7, -1, 8, -1, 5, -1, 3, -1, 5, -1, -1, -1];
      if (mel[i] >= 0) pluck(bgmBus, note(mel[i] - 5), t, 0.16, 0.45);
      if (i % 4 === 0) pluck(bgmBus, note(-5), t, 0.18, 0.6);
      if (i === 0) gong(bgmBus, t, 0.12, 147, 2.4);
    } },
  };
  function music(name) { if (name === track) return; track = name; step = 0; if (ctx) nextAt = ctx.currentTime + 0.15; }
  function tick() {
    if (!ctx || ctx.state !== 'running' || !track || mode !== 'all') return;
    const tr = TRACKS[track], beat = 60 / tr.bpm / 2;   // 8분음표 단위
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;   // 탭을 떠났다 오면 밀린 음을 몰아 치지 않는다
    while (nextAt < ctx.currentTime + 0.4) { tr.play(nextAt, step, beat); step = (step + 1) % tr.len; nextAt += beat; }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });   // 백그라운드에서는 소리를 멈춘다
  return { unlock, play, music, tick, cycle, get mode() { return mode; }, get label() { return MODE_NAME[mode]; }, get short() { return { all: '소리 켬', sfx: '효과음만', off: '소리 끔' }[mode]; }, get track() { return track; }, get state() { return ctx ? ctx.state : 'none'; }, note, SFX };
})();
