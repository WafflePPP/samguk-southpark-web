'use strict';
// 사운드 (명세 96): 음원 파일 없이 WebAudio 로 합성한다 — 라이선스 문제 없음.
// 톤: 효과음은 D 5음계(어떤 음이 겹쳐도 어울림, TKC 아트방향 7장), 배경음은 코에이 삼국지풍 관현악(명세 102, 선율은 새로 지음).
// 믹스: 효과음 동시 8개·같은 소리 40ms 간격 제한, 배경음은 효과음보다 작게(BGM_VOL). AudioContext 가 없으면(시험 샌드박스) 모두 아무 일도 안 한다.
const SND = (() => {
  const AC = typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null;
  const MODES = ['all', 'sfx', 'off'], MODE_NAME = { all: '소리: 모두', sfx: '소리: 효과음만', off: '소리: 끔' };
  const PENTA = [293.66, 329.63, 369.99, 440, 493.88], note = i => PENTA[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);   // i: 5음계 계단 (0 = D4, 5 = D5, −5 = D3)
  let ctx = null, master, sfxBus, bgmBus, noiseBuf = null, mode = 'all', voices = 0, track = null, nextAt = 0, step = 0;
  const last = {}, BGM_VOL = 0.55;   // 명세 102: 0.28 은 지도 곡이 평균 −39dB 라 거의 안 들렸다
  try { mode = MODES.includes(localStorage.getItem('sgsp-sound')) ? localStorage.getItem('sgsp-sound') : 'all'; } catch (e) { /* 저장소 없음 */ }

  function unlock() {   // 브라우저 자동 재생 정책: 첫 터치·클릭·키 입력 때 만든다
    if (!AC) return;
    if (!ctx) {
      ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.connect(master); bgmBus = ctx.createGain(); bgmBus.connect(master);
      const verb = ctx.createConvolver(), wet = ctx.createGain(), len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);   // 명세 99: 배경음 잔향(합성 임펄스 2.2초)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      verb.buffer = ir; wet.gain.value = 0.3; bgmBus.connect(verb); verb.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function apply() { if (!ctx) return; master.gain.value = mode === 'off' ? 0 : 0.8; bgmBus.gain.value = mode === 'all' ? BGM_VOL : 0; }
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

  // ---------- 배경음 (명세 102): 코에이 삼국지풍 관현악(현악 합주·금관·팀파니·큰북·하프·디즈·얼후). 편성·분위기만 참고했고 선율은 모두 새로 지었다 ----------
  const PC = { C: 0, 'C#': 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11 };
  const mid = s => { const [, n, o] = /^([A-G][#b]?)(\d)$/.exec(s); return PC[n] + 12 * (+o + 1); }, hz = m => 440 * 2 ** ((m - 69) / 12);   // 음이름(A4) ↔ MIDI ↔ Hz
  const line = s => { const out = []; for (const tok of s.split(/\s+/)) { if (!tok || tok === '|') continue; const [d, n = 1] = tok.split(':'); out.push(d === '.' ? null : [mid(d), +n]); for (let k = 1; k < n; k++) out.push(null); } return out; };   // "음:길이" (8분음표 칸, | 는 마디선, '.' 는 쉼)
  const chordOf = s => { const [, r, q] = /^([A-G][#b]?)(m?)$/.exec(s); return { r: PC[r], iv: q ? [0, 3, 7] : [0, 4, 7] }; };
  const voice = (c, lo) => { const b = lo + ((c.r - lo) % 12 + 12) % 12; return [b, b + c.iv[1], b + c.iv[2], b + 12]; }, bassOf = c => 36 + c.r;   // lo 이상에서 시작하는 화음 4음 / 베이스 근음(C2~B2)
  const cents = c => 2 ** (c / 1200);
  function strings(bus, ms, t, d, vol, { a = 0.4, cut = 2400, r = 0.25, trem = 0 } = {}) {   // 현악 합주: 음마다 톱니파 3대(±9센트) → 저역 통과, 천천히 부푼다. trem = 트레몰로 Hz
    const flt = ctx.createBiquadFilter(), g = ctx.createGain(); flt.type = 'lowpass'; flt.frequency.value = cut; flt.Q.value = 0.5; flt.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, d - 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + r);
    if (trem) { const tg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); tg.gain.value = 0.6; lfo.frequency.value = trem; lg.gain.value = 0.4; lfo.connect(lg); lg.connect(tg.gain); g.connect(tg); tg.connect(bus); lfo.start(t); lfo.stop(t + d + r + 0.05); }
    else g.connect(bus);
    for (const m of ms) for (const c of [-9, 0, 9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m) * cents(c); o.connect(flt); o.start(t); o.stop(t + d + r + 0.05); }
  }
  const stac = (bus, m, t, vol) => strings(bus, [m], t, 0.1, vol, { a: 0.012, cut: 1500, r: 0.08 });   // 저음 현 짧게 끊기 (오스티나토)
  function brass(bus, m, t, d, vol, bright = 1) {   // 금관: 톱니파 2대, 필터가 확 열렸다 닫히고(브라스 어택) 음을 살짝 밀어 올린다. bright 1 = 트럼펫, 0.6 = 호른
    const f = hz(m), flt = ctx.createBiquadFilter(), g = ctx.createGain(), hold = t + Math.max(0.08, d - 0.1); flt.type = 'lowpass'; flt.Q.value = 1.2; flt.frequency.automationRate = 'k-rate'; flt.connect(g); g.connect(bus);   // k-rate: 필터 계수를 표본마다 다시 계산하지 않게 (모바일 부하)
    flt.frequency.setValueAtTime(f * 1.2, t); flt.frequency.exponentialRampToValueAtTime(f * 6 * bright, t + 0.07); flt.frequency.exponentialRampToValueAtTime(f * 3 * bright, t + 0.28);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol * 0.85, hold); g.gain.exponentialRampToValueAtTime(0.0001, hold + 0.18);
    for (const c of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * cents(c - 40), t); o.frequency.exponentialRampToValueAtTime(f * cents(c), t + 0.05); o.connect(flt); o.start(t); o.stop(hold + 0.25); }
  }
  const erhu = (bus, m, t, d, vol) => {   // 얼후: 톱니파 + 낮은 통과 필터 + 떨림, 느린 시작
    const f = hz(m), o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), flt = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * cents(-50), t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    lfo.frequency.value = 5.8; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.014, t + Math.min(0.4, d * 0.6)); flt.type = 'lowpass'; flt.frequency.value = f * 3.2; flt.Q.value = 0.8;
    lfo.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.12, d / 3)); g.gain.setValueAtTime(vol, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.1);
    o.connect(flt); flt.connect(g); g.connect(bus); o.start(t); lfo.start(t); o.stop(t + d + 0.15); lfo.stop(t + d + 0.15);
  };
  const timp = (bus, m, t, vol = 0.3) => { const f = hz(m); tone(bus, f, t, 1.0, { vol, a: 0.004 }); tone(bus, f * 1.8, t, 0.09, { vol: vol * 0.4, to: f, a: 0.003 }); noise(bus, t, 0.05, { vol: vol * 0.4, f: 350, q: 0.8 }); };   // 팀파니
  const roll = (bus, m, t, d, vol = 0.16) => { const n = Math.floor(d / 0.07); for (let k = 0; k < n; k++) timp(bus, m, t + k * 0.07, vol * (0.35 + 0.65 * k / n)); };   // 팀파니 굴림(점점 크게)
  const cymbal = (bus, t, vol = 0.1) => { noise(bus, t, 0.9, { vol, f: 6500, type: 'highpass' }); noise(bus, t, 0.5, { vol: vol * 0.6, f: 4200, q: 1.5 }); };
  const snare = (bus, t, vol) => { noise(bus, t, 0.11, { vol, f: 2300, q: 0.7 }); tone(bus, 210, t, 0.07, { vol: vol * 0.5, to: 160, a: 0.002 }); };
  const TRACKS = {
    title: { bpm: 72, len: 128, prog: 'D Bm G A D F#m G A Bm G D A G A D D'.split(' '),   // 로비 서곡: 금관 → 디즈·하프, 현악이 끝까지 받친다
      mel: line('A4:3 D5:1 E5:2 F#5:2 | F#5:4 E5:2 D5:2 | B4:2 D5:2 G5:3 F#5:1 | E5:8 | A4:3 D5:1 E5:2 F#5:2 | A5:4 F#5:2 E5:2 | D5:2 E5:2 G5:2 F#5:2 | E5:6 .:2 | ' +
        'F#5:4 D5:2 B4:2 | G5:2 F#5:2 E5:2 D5:2 | F#5:6 A5:2 | E5:6 .:2 | B5:4 A5:2 G5:2 | A5:3 G5:1 F#5:2 E5:2 | D5:8 | .:8'),
      play(bus, t, i, b) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i], B = bassOf(c);
        if (i === 0) { roll(bus, 38, t, 1.4); cymbal(bus, t + 1.4, 0.08); }
        if (k === 0) { strings(bus, voice(c, 50), t, b * 8, 0.03, { a: 0.7 }); strings(bus, [B], t, b * 8, 0.05, { a: 0.3, cut: 800 }); if (bar % 4 === 0 && bar) timp(bus, B + 12, t, 0.2); }
        if (m) bar < 8 ? brass(bus, m[0], t, m[1] * b, 0.05, 0.8) : flute(bus, hz(m[0]), t, m[1] * b, 0.09);
        if (bar >= 8 && k % 2 === 0) pluck(bus, hz(voice(c, 62)[k / 2]), t, 0.06, 1.1);
      } },
    map: { bpm: 80, len: 128, prog: 'D A Bm F#m G D Em A G A F#m Bm Em A D D'.split(' '),   // 전략 지도: 얼후 → 디즈·하프, 첼로 저음과 옅은 큰북
      mel: line('D5:3 E5:1 F#5:2 A5:2 | A5:4 G5:2 F#5:2 | F#5:3 E5:1 D5:2 B4:2 | C#5:6 .:2 | B4:3 D5:1 G5:2 F#5:2 | F#5:3 E5:1 D5:4 | E5:2 G5:2 B5:2 A5:2 | A5:6 .:2 | ' +
        'B5:4 A5:2 G5:2 | A5:3 B5:1 C#6:4 | A5:2 C#6:2 F#5:4 | F#5:3 E5:1 D5:2 F#5:2 | G5:4 E5:2 B4:2 | C#5:2 E5:2 A5:4 | F#5:4 E5:2 D5:2 | D5:6 .:2'),
      play(bus, t, i, b) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i], A = bar < 8;
        if (k === 0) { strings(bus, voice(c, 50), t, b * 8, 0.022, { a: 0.8, cut: 1900 }); strings(bus, [bassOf(c)], t, b * 8, 0.045, { a: 0.25, cut: 700 }); if (bar % 2 === 0) drum(bus, t, 0.14, 80); }
        if (m) A ? erhu(bus, m[0], t, m[1] * b, 0.06) : flute(bus, hz(m[0]), t, m[1] * b, 0.09);
        if (A ? k % 4 === 0 : k % 2 === 0) pluck(bus, hz(voice(c, 62)[(A ? k / 4 : k / 2) % 4]), t, A ? 0.045 : 0.06, 1.0);
      } },
    battle: { bpm: 132, len: 128, prog: 'Dm Dm Bb C Dm Dm Gm A Bb C Dm A Bb C Gm A'.split(' '),   // 공격전: 저음 현 오스티나토 → 호른 선율 → 트럼펫·심벌·고음 현 트레몰로
      mel: line('A4:1 D5:1 F5:1 A5:1 D6:3 C6:1 | A5:2 F5:1 G5:1 A5:4 | Bb5:3 A5:1 G5:2 F5:2 | G5:2 E5:2 C5:2 E5:2 | A4:1 D5:1 F5:1 A5:1 D6:3 E6:1 | F6:2 E6:1 D6:1 C6:2 A5:2 | Bb5:2 D6:2 G5:3 A5:1 | A5:4 C#6:2 E6:2 | ' +
        'D6:3 C6:1 Bb5:2 F5:2 | E5:2 G5:1 A5:1 G5:2 C6:2 | A5:3 G5:1 F5:2 D5:2 | E5:4 C#5:2 A4:2 | F5:2 Bb5:2 D6:2 C6:1 Bb5:1 | C6:3 Bb5:1 A5:2 G5:2 | G5:2 A5:2 Bb5:2 D6:2 | C#6:6 .:2'),
      play(bus, t, i, b, lv) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i], B = bassOf(c), hi = lv === 2;
        if (k === 0) strings(bus, voice(c, hi ? 62 : 50), t, b * 8, hi ? 0.045 : lv ? 0.026 : 0.02, { a: 0.2, trem: hi ? 13 : 0 });
        if (lv || k % 2 === 0) stac(bus, B + 12 + [0, 0, 12, 0, 7, 0, 12, 7][k], t, k % 4 === 0 ? 0.09 : 0.06);
        if (k === 0 || (lv && k === 4)) timp(bus, B + 12, t, lv ? 0.28 : 0.2);
        if (lv && [0, 3, 4, 6].includes(k)) drum(bus, t, k === 0 ? 0.42 : 0.24, k === 0 ? 85 : 130);
        if (m && lv) brass(bus, m[0] - 12, t, m[1] * b * 0.95, 0.055, 0.6);
        if (hi) { if (m) brass(bus, m[0], t, m[1] * b * 0.95, 0.07, 1); if (k === 0 && bar % 4 === 0) cymbal(bus, t, 0.09); if (bar % 4 === 3 && k >= 4) snare(bus, t, 0.05 + 0.02 * (k - 4)); }
      } },
    defense: { bpm: 144, len: 128, prog: 'Em Em C B Em Am B B Am B Em C Am B Em B'.split(' '),   // 방어전: 화성단음계 E, 현악 트레몰로와 다급한 얼후, 저음 금관이 받친다
      mel: line('E5:1 E5:1 G5:2 F#5:1 E5:1 D#5:2 | E5:2 B4:2 E5:2 G5:2 | G5:1 G5:1 C6:2 B5:1 A5:1 G5:2 | F#5:6 .:2 | E5:1 E5:1 G5:2 B5:2 G5:2 | A5:2 C6:2 B5:1 A5:1 E5:2 | D#5:2 F#5:2 A5:2 F#5:2 | B5:6 .:2 | ' +
        'C6:3 B5:1 A5:2 E5:2 | B5:3 A5:1 F#5:2 D#5:2 | G5:2 F#5:2 E5:2 B4:2 | C5:2 E5:2 G5:2 C6:2 | A5:3 G5:1 F#5:2 E5:2 | D#5:2 F#5:2 B5:4 | E5:2 G5:2 B5:2 E6:2 | F#5:4 D#5:4'),
      play(bus, t, i, b, lv) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i], B = bassOf(c), hi = lv === 2;
        if (k === 0) strings(bus, voice(c, 57), t, b * 8, hi ? 0.04 : lv ? 0.024 : 0.018, { a: 0.15, trem: 14 });
        stac(bus, B + 12 + (k % 2 ? 0 : k === 6 ? 7 : 0), t, k % 4 === 0 ? 0.08 : lv ? 0.055 : 0.035);
        if (k === 0 || (lv && k === 4)) timp(bus, B + 12, t, lv ? 0.26 : 0.18);
        if (lv && k % 2 === 0) drum(bus, t, k === 0 ? 0.38 : 0.2, k === 0 ? 80 : 135);
        if (m && lv) erhu(bus, m[0], t, m[1] * b * 0.95, 0.065);
        if (hi) { if (k === 0 || k === 3) brass(bus, B + 12, t, b * 1.5, 0.06, 0.5); if (m) brass(bus, m[0] - 12, t, m[1] * b * 0.9, 0.06, 0.8); if (k === 0 && bar % 2 === 0) cymbal(bus, t, 0.05); if (k % 2 && bar % 4 === 3) snare(bus, t, 0.06); }
      } },
    victory: { bpm: 100, len: 64, prog: 'D G D A D G A D'.split(' '),   // 승리: 금관 팡파르 + 하프 상행 + 팀파니
      mel: line('D5:1 D5:1 D5:1 F#5:1 A5:4 | G5:2 B5:2 D6:4 | A5:2 F#5:2 D5:2 F#5:2 | E5:6 .:2 | D5:1 D5:1 D5:1 F#5:1 A5:4 | B5:2 A5:2 G5:2 B5:2 | A5:2 C#6:2 E6:4 | D6:8'),
      play(bus, t, i, b) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i], B = bassOf(c);
        if (i === 0) cymbal(bus, t, 0.09);
        if (k === 0) { strings(bus, voice(c, 50), t, b * 8, 0.03, { a: 0.25 }); strings(bus, [B], t, b * 8, 0.05, { a: 0.1, cut: 800 }); }
        if (k === 0 || k === 4) timp(bus, B + 12, t, 0.24);
        if (m) { brass(bus, m[0], t, m[1] * b * 0.95, 0.045, 1); brass(bus, m[0] - 12, t, m[1] * b * 0.95, 0.04, 0.6); }
        if (k % 2 === 0) pluck(bus, hz(voice(c, 62)[k / 2]), t, 0.06, 0.8);
      } },
    defeat: { bpm: 56, len: 64, prog: 'Dm Bb Gm A Dm Gm A Dm'.split(' '),   // 패배: 얼후 독주, 낮은 현악과 먼 큰북
      mel: line('A4:4 F5:2 E5:2 | D5:4 F5:2 D5:2 | G4:4 Bb4:2 D5:2 | C#5:6 .:2 | A4:3 D5:1 F5:2 A5:2 | G5:4 F5:2 D5:2 | E5:4 C#5:2 E5:2 | D5:8'),
      play(bus, t, i, b) {
        const bar = i >> 3, k = i % 8, c = chordOf(this.prog[bar]), m = this.mel[i];
        if (i % 32 === 0) { gong(bus, t, 0.1, 98, 3.2); drum(bus, t, 0.3, 60); }
        if (k === 0) { strings(bus, voice(c, 48), t, b * 8, 0.022, { a: 1.2, cut: 1300 }); strings(bus, [bassOf(c)], t, b * 8, 0.045, { a: 0.5, cut: 600 }); }
        if (m) erhu(bus, m[0], t, m[1] * b * 0.95, 0.07);
        if (k === 4) pluck(bus, hz(voice(c, 62)[bar % 4]), t, 0.045, 1.4);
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
    const tr = TRACKS[track], beat = 60 / tr.bpm / 2;   // beat = 8분음표
    if (!trackBus) { trackBus = ctx.createGain(); trackBus.gain.setValueAtTime(0.0001, ctx.currentTime); trackBus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2); trackBus.connect(bgmBus); }
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;   // 탭을 떠났다 오면 밀린 음을 몰아 치지 않는다
    while (nextAt < ctx.currentTime + 0.4) {
      if (step % 8 === 0) { if (want >= lv) { lv = want; calm = 0; } else if (++calm >= 2) { lv = want; calm = 0; } }
      tr.play(trackBus, nextAt, step, beat, lv); step = (step + 1) % tr.len; nextAt += beat;
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });   // 백그라운드에서는 소리를 멈춘다
  return { unlock, play, music, level, tick, cycle, TRACKS, get lv() { return lv; }, get mode() { return mode; }, get label() { return MODE_NAME[mode]; }, get short() { return { all: '소리 켬', sfx: '효과음만', off: '소리 끔' }[mode]; }, get track() { return track; }, get state() { return ctx ? ctx.state : 'none'; }, note, SFX };
})();
