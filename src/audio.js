'use strict';
// 사운드 (명세 96): 음원 파일 없이 WebAudio 로 합성한다 — 라이선스 문제 없음.
// 톤: 효과음은 D 5음계(어떤 음이 겹쳐도 어울림, TKC 아트방향 7장), 배경음은 삼국지5 의 관현악 편성을 참고한 합성 관현악(명세 102·128, 선율은 모두 새로 지음).
// 믹스: 효과음 동시 8개·같은 소리 40ms 간격 제한, 배경음은 효과음보다 작게(BGM_VOL). AudioContext 가 없으면(시험 샌드박스) 모두 아무 일도 안 한다.
const SND = (() => {
  const AC = typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null;
  const MODES = ['all', 'sfx', 'off'], MODE_NAME = { all: '소리: 모두', sfx: '소리: 효과음만', off: '소리: 끔' };
  const PENTA = [293.66, 329.63, 369.99, 440, 493.88], note = i => PENTA[((i % 5) + 5) % 5] * 2 ** Math.floor(i / 5);   // i: 5음계 계단 (0 = D4, 5 = D5, −5 = D3)
  let ctx = null, master, sfxBus, bgmBus, noiseBuf = null, mode = 'all', vol = { bgm: 1, sfx: 1 }, voices = 0, track = null, nextAt = 0, step = 0;
  const last = {}, BGM_VOL = 0.8;   // 명세 128: 악기를 좌우로 벌리면 3dB 작아져 0.55 에서 올렸다
  try { mode = MODES.includes(localStorage.getItem('sgsp-sound')) ? localStorage.getItem('sgsp-sound') : 'all'; } catch (e) { /* 저장소 없음 */ }

  try { const v = JSON.parse(localStorage.getItem('sgsp-volume')); for (const k of ['bgm', 'sfx']) if (Number.isFinite(v[k]) && v[k] >= 0 && v[k] <= 1) vol[k] = v[k]; } catch (e) { /* 없거나 깨진 값은 100% */ }

  function unlock() {   // 브라우저 자동 재생 정책: 첫 터치·클릭·키 입력 때 만든다
    if (!AC) return;
    if (!ctx) {
      ctx = new AC(); master = ctx.createGain(); const cap = ctx.createDynamicsCompressor(); cap.threshold.value = -3; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = 0.002; cap.release.value = 0.1; master.connect(cap); cap.connect(ctx.destination);   // 큰 효과음이 겹쳐도 소리가 깨지지 않게 누른다
      sfxBus = ctx.createGain(); sfxBus.connect(master); bgmBus = ctx.createGain(); bgmBus.connect(master);
      const verb = ctx.createConvolver(), wet = ctx.createGain(), len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);   // 배경음 잔향(합성 임펄스 2.8초, 연주회장)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      verb.buffer = ir; wet.gain.value = 0.3; bgmBus.connect(verb); verb.connect(wet); wet.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      apply();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function apply() { if (!ctx) return; master.gain.value = mode === 'off' ? 0 : 0.8; sfxBus.gain.value = vol.sfx; bgmBus.gain.value = mode === 'all' ? BGM_VOL * vol.bgm : 0; }
  function setMode(m) { mode = m; try { localStorage.setItem('sgsp-sound', mode); localStorage.setItem('sgsp-volume', JSON.stringify(vol)); } catch (e) { /* 무시 */ } apply(); return mode; }
  const cycle = () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
  function volume(k, d) { vol[k] = Math.max(0, Math.min(1, Math.round((vol[k] + d) * 5) / 5)); return setMode(d < 0 ? mode : k === 'bgm' ? 'all' : mode === 'off' ? 'sfx' : mode); }   // 명세 134: 20%씩. 꺼 둔 소리를 올리면 켜진다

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

  // ---------- 배경음 (명세 128): 관현악 합주(현악·금관·목관·하프·팀파니)에 디즈·얼후 독주. 삼국지5 는 편성만 참고했고 선율·화음은 모두 새로 지었다 ----------
  const PC = { C: 0, 'C#': 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, Ab: 8, A: 9, Bb: 10, B: 11 };
  const mid = s => { const [, n, o] = /^([A-G][#b]?)(\d)$/.exec(s); return PC[n] + 12 * (+o + 1); }, hz = m => 440 * 2 ** ((m - 69) / 12);   // 음이름(A4) ↔ MIDI ↔ Hz
  const line = s => { const out = []; for (const tok of s.split(/\s+/)) { if (!tok || tok === '|') continue; const [d, n = 1] = tok.split(':'); out.push(d === '.' ? null : [mid(d), +n]); for (let k = 1; k < n; k++) out.push(null); } return out; };   // "음:길이" (8분음표 칸, | 는 마디선, '.' 는 쉼)
  const chordOf = s => { const [, r, q, b] = /^([A-G][#b]?)(m?)(?:\/([A-G][#b]?))?$/.exec(s); return { r: PC[r], iv: q ? [0, 3, 7] : [0, 4, 7], b: PC[b || r] }; };   // Bm, D/F#(베이스가 F#)
  const near = (pc, m) => m + ((pc - m) % 12 + 18) % 12 - 6;   // m 에서 가장 가까운 pc 음
  function score(T) {   // 악보 준비: 화음 3성부는 앞 화음에서 가장 적게 움직이고(평행 이동 없음), 대선율은 반 마디마다 선율 아래의 화음음을 잇는다
    T.len = T.mel.length; T.ch = T.prog.map(chordOf); let v = [57, 62, 66];
    T.pad = T.ch.map(c => { const n = c.iv.map(x => (c.r + x) % 12); let best = null, bd = 1e9; for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const w = p.map((k, i) => near(n[k], v[i])), d = w.reduce((a, m, i) => a + Math.abs(m - v[i]), 0) + Math.abs(w[1] - 62) * 0.6 + (w[0] < w[1] && w[1] < w[2] ? 0 : 50); if (d < bd) { bd = d; best = w; } } return v = best; });
    let last = 64, top = 74; T.inner = Array.from({ length: T.len / 4 }, (_, h) => { for (let k = h * 4; k < h * 4 + 4; k++) if (T.mel[k]) { top = T.mel[k][0]; break; } const c = T.ch[h >> 1], own = c.iv.map(x => near((c.r + x) % 12, last)).flatMap(m => [m - 12, m, m + 12]).filter(m => m >= 55 && m <= Math.min(72, top - 3)); if (own.length) last = own.sort((a, b) => Math.abs(a - last) + (a === last ? 1.5 : 0) - Math.abs(b - last) - (b === last ? 1.5 : 0))[0]; return last; });
    return T;
  }
  const bassOf = c => 36 + c.b;   // C2~B2
  const cents = c => 2 ** (c / 1200);
  function strings(bus, ms, t, d, vol, { a = 0.4, cut = 2400, r = 0.25, trem = 0, vib = 0 } = {}) {   // 현악 합주: 음마다 톱니파 3대(±9센트) → 저역 통과, 천천히 부푼다. trem = 트레몰로 Hz
    const flt = ctx.createBiquadFilter(), g = ctx.createGain(); flt.type = 'lowpass'; flt.frequency.value = cut; flt.Q.value = 0.5; flt.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, d - 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + r);
    if (trem) { const tg = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); tg.gain.value = 0.6; lfo.frequency.value = trem; lg.gain.value = 0.4; lfo.connect(lg); lg.connect(tg.gain); g.connect(tg); tg.connect(bus); lfo.start(t); lfo.stop(t + d + r + 0.05); }
    else g.connect(bus);
    let lg = null; if (vib) { const lfo = ctx.createOscillator(); lg = ctx.createGain(); lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + Math.min(0.5, d * 0.7)); lfo.connect(lg); lfo.start(t); lfo.stop(t + d + r + 0.05); }   // vib = 비브라토 깊이(센트)
    for (const m of ms) for (const c of [-9, 0, 9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m) * cents(c); if (lg) lg.connect(o.detune); o.connect(flt); o.start(t); o.stop(t + d + r + 0.05); }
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
  function oboe(bus, m, t, d, vol) {   // 오보에: 톱니파를 콧소리 대역(1.1kHz)으로 걸러 낸다
    const f = hz(m), o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), flt = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.5, d * 0.7));
    flt.type = 'bandpass'; flt.frequency.value = Math.max(1100, f * 1.6); flt.Q.value = 0.9; lfo.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.07); g.gain.setValueAtTime(vol, t + Math.max(0.08, d * 0.85)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    o.connect(flt); flt.connect(g); g.connect(bus); o.start(t); lfo.start(t); o.stop(t + d + 0.12); lfo.stop(t + d + 0.12);
  }
  const timp = (bus, m, t, vol = 0.3) => { const f = hz(m); tone(bus, f, t, 1.0, { vol, a: 0.004 }); tone(bus, f * 1.8, t, 0.09, { vol: vol * 0.4, to: f, a: 0.003 }); noise(bus, t, 0.05, { vol: vol * 0.4, f: 350, q: 0.8 }); };   // 팀파니
  const roll = (bus, m, t, d, vol = 0.16) => { const n = Math.floor(d / 0.07); for (let k = 0; k < n; k++) timp(bus, m, t + k * 0.07, vol * (0.35 + 0.65 * k / n)); };   // 팀파니 굴림(점점 크게)
  const cymbal = (bus, t, vol = 0.1) => { noise(bus, t, 0.9, { vol, f: 6500, type: 'highpass' }); noise(bus, t, 0.5, { vol: vol * 0.6, f: 4200, q: 1.5 }); };
  const snare = (bus, t, vol) => { noise(bus, t, 0.11, { vol, f: 2300, q: 0.7 }); tone(bus, 210, t, 0.07, { vol: vol * 0.5, to: 160, a: 0.002 }); };
  // 자리: 연주회장처럼 제1바이올린·하프는 왼쪽, 첼로·베이스·금관은 오른쪽 (곡마다 한 벌)
  const SEATS = { vn: -0.45, va: 0.15, vc: 0.45, br: 0.3, ww: -0.1, hp: -0.6, pc: 0 };
  const seat = bus => Object.fromEntries(Object.entries(SEATS).map(([k, x]) => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = x; p.connect(bus); return [k, p]; }));
  const LEAD = {   // 선율 악기 (o: 자리, m: 음, d: 길이)
    vn: (o, m, t, d, v = 1) => { strings(o.vn, [m], t, d, 0.034 * v, { a: Math.min(0.12, d / 3), cut: 3400, r: 0.18, vib: 11 }); strings(o.va, [m - 12], t, d, 0.026 * v, { a: Math.min(0.12, d / 3), cut: 2200, r: 0.18 }); },   // 바이올린과 비올라가 옥타브로
    flute: (o, m, t, d, v = 1) => flute(o.ww, hz(m), t, d, 0.085 * v), oboe: (o, m, t, d, v = 1) => oboe(o.ww, m, t, d, 0.1 * v), erhu: (o, m, t, d, v = 1) => erhu(o.ww, m, t, d, 0.055 * v),
    horn: (o, m, t, d, v = 1) => brass(o.br, m - 12, t, d, 0.05 * v, 0.6), tpt: (o, m, t, d, v = 1) => brass(o.br, m, t, d, 0.05 * v, 0.95), vc: (o, m, t, d, v = 1) => strings(o.vc, [m - 24], t, d, 0.055 * v, { a: 0.1, cut: 1300, r: 0.2, vib: 8 }),
  };
  function bed(T, o, t, i, b, { pad = 0.022, bass = 0.045, cut = 1900, inner = 0, by = 'va', harp = 0, trem = 0, up = 0 }) {   // 반주: 화음 현, 베이스, 대선율(비올라 또는 호른), 하프
    const bar = i >> 3, k = i % 8, c = T.ch[bar], P = T.pad[bar];
    if (k === 0) { strings(o.vn, P.map(m => m + up), t, b * 8, pad, { a: trem ? 0.15 : 0.5, cut, trem }); if (bass) strings(o.vc, [bassOf(c)], t, b * 8, bass, { a: 0.2, cut: 750 }); }
    if (inner && k % 4 === 0) by === 'horn' ? brass(o.br, T.inner[i >> 2], t, b * 3.8, inner, 0.45) : strings(o.va, [T.inner[i >> 2]], t, b * 4, inner, { a: 0.15, cut: 1700, vib: 7 });
    if (harp && (harp < 0 ? k % 2 === 0 : true)) pluck(o.hp, hz([P[0], P[1], P[2], P[0] + 12, P[1] + 12, P[0] + 12, P[2], P[1]][k]), t, Math.abs(harp), 1.1);
  }
  const TRACKS = {
    title: score({ bpm: 68, prog: 'D C G A | D A/C# Bm F#m G D/F# Em A | D A/C# Bm F#m G A D D | Bm F#m G D Em Bm G A | D C G D/F# G A D D'.split(/[ |]+/),   // 로비 서곡: 호른 부름 → 현악 주제 → 되풀이 → 오보에 → 총주
      mel: line('D4:3 A4:1 D5:4 | E5:3 D5:1 C5:4 | B4:3 D5:1 G5:4 | E5:6 .:2 | ' +
        'F#5:3 E5:1 D5:2 A4:2 | C#5:3 D5:1 E5:4 | D5:3 C#5:1 B4:2 F#5:2 | A5:4 F#5:2 C#5:2 | B5:3 A5:1 G5:2 D5:2 | F#5:3 G5:1 A5:4 | G5:3 F#5:1 E5:2 B4:2 | C#5:2 E5:2 A4:4 | ' +
        'F#5:3 E5:1 D5:2 A5:2 | E5:3 F#5:1 E5:2 C#5:2 | D5:3 E5:1 F#5:2 B5:2 | A5:6 F#5:2 | B5:4 D6:2 B5:2 | C#6:3 B5:1 A5:2 E5:2 | D6:6 A5:2 | F#5:6 .:2 | ' +
        'B4:3 C#5:1 D5:2 F#5:2 | F#5:3 E5:1 C#5:4 | D5:3 B4:1 G4:2 B4:2 | A4:6 D5:2 | E5:3 F#5:1 G5:2 B5:2 | F#5:4 D5:2 B4:2 | G5:3 A5:1 B5:2 D6:2 | C#6:6 .:2 | ' +
        'D6:3 A5:1 F#5:2 A5:2 | G5:3 E5:1 C5:2 E5:2 | D5:2 G5:2 B5:2 D6:2 | A5:6 F#5:2 | B5:3 A5:1 G5:2 B5:2 | E5:2 A5:2 C#6:2 E6:2 | D6:8 | .:8'),
      play(o, t, i, b) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], S = bar < 4 ? 0 : bar < 12 ? 1 : bar < 20 ? 2 : bar < 28 ? 3 : 4, d = m && m[1] * b, B = bassOf(this.ch[bar]) + 12;
        bed(this, o, t, i, b, [{ pad: 0.018 }, { inner: 0.022, harp: -0.045 }, { pad: 0.026, inner: 0.028, by: 'horn', harp: 0.04 }, { pad: 0.018, bass: 0.035, harp: -0.05 }, { pad: 0.03, bass: 0.055, cut: 2600, inner: 0.034, by: 'horn', harp: 0.035 }][S]);
        if (m) { [LEAD.horn, LEAD.vn, LEAD.vn, LEAD.oboe, LEAD.vn][S](o, m[0] + (S ? 0 : 12), t, d, [1.1, 1, 1.15, 1, 1.25][S]); if (S === 2) LEAD.flute(o, m[0], t, d, 0.5); if (S === 4) LEAD.tpt(o, m[0], t, d, 0.75); }
        if ((bar === 3 || bar === 27) && k === 4) roll(o.pc, B, t, b * 4, 0.12); if (k === 0 && (bar === 4 || bar === 12 || bar === 28)) { cymbal(o.pc, t, bar === 28 ? 0.08 : 0.045); timp(o.pc, B, t, 0.24); }
        if (S === 4 && k === 4 || S === 2 && k === 0 && bar % 2 === 0) timp(o.pc, B, t, 0.14);
      } }),
    map: score({ bpm: 76, prog: 'G D/F# Em Bm C G/B Am D | G D/F# Em Bm C D G G | Em Bm C G Am Em F D | C D Bm Em Am D G G'.split(/[ |]+/),   // 전략 지도: 디즈 → 현악 → 얼후 → 오보에와 현악. 북은 거의 쓰지 않는다
      mel: line('B4:3 D5:1 G5:2 E5:2 | D5:6 A4:2 | G4:3 B4:1 E5:2 G5:2 | F#5:4 D5:4 | E5:3 G5:1 C6:2 G5:2 | D5:3 E5:1 D5:2 B4:2 | C5:3 D5:1 E5:2 A5:2 | F#5:4 D5:2 A4:2 | ' +
        'B4:3 D5:1 G5:2 B5:2 | A5:6 F#5:2 | G5:3 A5:1 B5:2 E5:2 | D5:6 F#5:2 | E5:3 G5:1 C6:4 | A5:3 B5:1 A5:2 F#5:2 | G5:8 | .:8 | ' +
        'E5:3 F#5:1 G5:2 B5:2 | F#5:6 D5:2 | E5:3 D5:1 C5:2 E5:2 | D5:6 B4:2 | C5:3 D5:1 E5:2 A5:2 | G5:4 E5:2 B4:2 | A4:3 C5:1 F5:2 A5:2 | F#5:6 .:2 | ' +
        'G5:3 E5:1 C5:2 E5:2 | A5:3 F#5:1 D5:2 F#5:2 | D5:2 F#5:2 B5:4 | G5:3 F#5:1 E5:2 B4:2 | C5:2 E5:2 A5:2 C6:2 | A5:3 F#5:1 D5:4 | G5:8 | .:8'),
      play(o, t, i, b) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], S = bar >> 3, d = m && m[1] * b;
        bed(this, o, t, i, b, [{ harp: 0.05 }, { pad: 0.024, inner: 0.024, harp: -0.05 }, { pad: 0.02, cut: 1500, harp: -0.05 }, { pad: 0.025, inner: 0.026, by: 'horn', harp: 0.042 }][S]);
        if (m) { [LEAD.flute, LEAD.vn, LEAD.erhu, LEAD.vn][S](o, m[0], t, d, [1.05, 0.9, 1, 0.9][S]); if (S === 3) LEAD.oboe(o, m[0], t, d, 0.55); }
        if (k === 0 && bar % 8 === 0) timp(o.pc, bassOf(this.ch[bar]) + 12, t, 0.1);
      } }),
    battle: score({ bpm: 138, prog: 'Dm Dm Bb C Dm Gm A A | Dm C Bb F Gm A Dm Dm | Bb C F Dm Gm C F A | Dm C Bb F/A Gm A Dm A'.split(/[ |]+/),   // 공격전: 행진 리듬 위 금관 주제. 셋째 단은 장조로 열리는 현악
      mel: line('D5:3 E5:1 F5:2 A5:2 | D5:2 A4:2 D5:4 | F5:3 D5:1 Bb4:2 D5:2 | E5:3 F5:1 G5:4 | A5:3 G5:1 F5:2 D5:2 | Bb5:3 A5:1 G5:2 D5:2 | C#5:2 E5:2 A5:2 G5:2 | E5:6 .:2 | ' +
        'F5:3 G5:1 A5:2 D6:2 | C6:3 Bb5:1 G5:4 | Bb5:3 A5:1 F5:2 D5:2 | C5:2 F5:2 A5:4 | Bb5:2 D6:2 G5:2 Bb5:2 | A5:3 G5:1 E5:2 C#5:2 | D5:8 | .:4 A4:2 D5:2 | ' +
        'F5:4 D5:2 F5:2 | G5:4 E5:2 G5:2 | A5:3 G5:1 F5:2 C6:2 | A5:6 F5:2 | G5:3 A5:1 Bb5:2 D6:2 | C6:4 G5:2 E5:2 | F5:3 G5:1 A5:2 C6:2 | C#6:4 E6:4 | ' +
        'D6:3 C6:1 A5:2 F5:2 | E5:2 G5:2 C6:4 | D6:3 C6:1 Bb5:2 F5:2 | A5:3 Bb5:1 C6:4 | Bb5:2 A5:2 G5:2 D6:2 | C#6:3 D6:1 E6:4 | D6:8 | .:4 A4:2 C#5:2'),
      play(o, t, i, b, lv) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], S = bar >> 3, B = bassOf(this.ch[bar]) + 12, hi = lv === 2, d = m && m[1] * b * 0.95;
        bed(this, o, t, i, b, { pad: hi ? 0.032 : lv ? 0.026 : 0.018, bass: 0, up: hi ? 12 : 0, trem: hi ? 13 : 0, inner: lv && S > 1 ? 0.034 : 0, by: 'horn' });
        if (lv || k % 2 === 0) stac(o.vc, B + [0, 0, 12, 0, 7, 0, 12, 7][k], t, k % 4 === 0 ? 0.09 : 0.06);
        if (k === 0 || (lv && k === 4)) timp(o.pc, B, t, lv ? 0.26 : 0.18);
        if (lv && [0, 3, 4, 6].includes(k)) drum(o.pc, t, k === 0 ? 0.4 : 0.22, k === 0 ? 85 : 130);
        if (m) { if (!lv) LEAD.vc(o, m[0], t, d, 0.8); else if (S === 2) { LEAD.vn(o, m[0], t, d, 1.3); if (hi) LEAD.horn(o, m[0], t, d, 0.9); } else { LEAD.horn(o, m[0], t, d, 1.1); if (hi) LEAD.tpt(o, m[0], t, d, 1.25); } }
        if (hi) { if (k === 0 && bar % 4 === 0) cymbal(o.pc, t, 0.08); if (bar % 4 === 3 && k >= 4) snare(o.pc, t, 0.05 + 0.02 * (k - 4)); }
        if (lv && bar % 8 === 7 && k === 4) roll(o.pc, B, t, b * 4, 0.12);
      } }),
    defense: score({ bpm: 126, prog: 'Em C Am B Em D C B | Em C Am B C D Em Em | G D Am Em C G Am B | Em C Am B C B Em B'.split(/[ |]+/),   // 방어전: 현악 트레몰로와 첼로의 버티는 음형, 셋째 단에서 얼후가 노래한다
      mel: line('E5:2 B4:1 E5:1 G5:4 | G5:2 E5:1 G5:1 C6:4 | A5:3 G5:1 E5:2 C5:2 | D#5:2 F#5:2 B4:4 | E5:2 G5:2 B5:4 | A5:3 F#5:1 D5:4 | E5:2 G5:2 C6:2 B5:2 | B5:3 A5:1 F#5:2 D#5:2 | ' +
        'G5:2 E5:1 G5:1 B5:4 | C6:3 B5:1 G5:2 E5:2 | A5:2 C6:2 E6:4 | D#6:3 B5:1 F#5:4 | G5:3 A5:1 G5:2 E5:2 | F#5:3 G5:1 A5:2 F#5:2 | E5:8 | .:8 | ' +
        'D5:3 G5:1 B5:4 | A5:3 B5:1 A5:2 F#5:2 | E5:3 A5:1 C6:4 | B5:3 G5:1 E5:4 | G5:3 E5:1 C5:2 E5:2 | D5:2 G5:2 B5:2 D6:2 | C6:4 A5:2 E5:2 | F#5:4 D#5:2 F#5:2 | ' +
        'E6:3 D6:1 B5:2 G5:2 | C6:3 B5:1 G5:4 | A5:2 C6:2 E6:2 C6:2 | B5:6 F#5:2 | E5:2 G5:2 C6:4 | D#5:2 F#5:2 B5:4 | E5:8 | .:4 B4:2 D#5:2'),
      play(o, t, i, b, lv) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], S = bar >> 3, B = bassOf(this.ch[bar]) + 12, hi = lv === 2, d = m && m[1] * b * 0.95;
        bed(this, o, t, i, b, { pad: hi ? 0.034 : lv ? 0.025 : 0.018, bass: 0, trem: 13, inner: lv && S > 1 ? 0.034 : 0, by: 'horn' });
        stac(o.vc, B + (k === 6 ? 7 : k === 3 ? 12 : 0), t, k % 4 === 0 ? 0.085 : lv ? 0.055 : 0.035);
        if (k === 0 || (lv && k === 6)) timp(o.pc, B, t, lv ? 0.26 : 0.18); if (lv && k % 2 === 0) drum(o.pc, t, k === 0 ? 0.38 : 0.18, k === 0 ? 80 : 135);
        if (m) { if (!lv) LEAD.vc(o, m[0], t, d, 0.8); else if (S === 2) { LEAD.erhu(o, m[0], t, d, 1.25); if (hi) LEAD.vn(o, m[0], t, d, 1); } else { LEAD.vn(o, m[0], t, d, 1.35); if (hi) LEAD.horn(o, m[0], t, d, 1.2); } }
        if (hi) { if (k === 0 || k === 3) brass(o.br, B, t, b * 1.5, 0.05, 0.5); if (k === 0 && bar % 4 === 0) cymbal(o.pc, t, 0.06); if (k % 2 && bar % 4 === 3) snare(o.pc, t, 0.06); }
      } }),
    victory: score({ bpm: 104, prog: 'D A/C# Bm G D/F# G A A | D C G D/F# G A D D'.split(/[ |]+/),   // 승리: 트럼펫 팡파르, 뒤 여덟 마디는 현악까지 총주
      mel: line('D5:2 D5:1 D5:1 F#5:2 A5:2 | A5:3 E5:1 C#5:4 | B4:2 D5:2 F#5:2 B5:2 | B5:4 G5:4 | A5:3 F#5:1 D5:2 F#5:2 | G5:2 A5:2 B5:4 | C#6:3 B5:1 A5:4 | E5:6 .:2 | ' +
        'D6:3 A5:1 F#5:4 | G5:2 E5:2 C6:4 | B5:3 A5:1 G5:2 B5:2 | A5:6 F#5:2 | G5:2 B5:2 D6:4 | C#6:3 D6:1 E6:4 | D6:8 | .:8'),
      play(o, t, i, b) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], B = bassOf(this.ch[bar]) + 12, d = m && m[1] * b * 0.95, all = bar > 7;
        bed(this, o, t, i, b, { pad: 0.028, bass: 0.05, inner: all ? 0.034 : 0.026, by: 'horn', harp: 0.045 }); if (m) { LEAD.tpt(o, m[0], t, d, all ? 0.85 : 0.95); all ? LEAD.vn(o, m[0], t, d, 1.2) : LEAD.horn(o, m[0], t, d, 0.8); }
        if (k === 0 || k === 4) timp(o.pc, B, t, 0.2); if (k === 0 && bar % 8 === 0) cymbal(o.pc, t, 0.08); if (bar === 7 && k === 4) roll(o.pc, B, t, b * 4, 0.12);
      } }),
    defeat: score({ bpm: 56, prog: 'Dm C/E F Bb Gm Dm/F A A | Dm C Bb F/A Gm A Dm Dm'.split(/[ |]+/),   // 패배: 얼후 독주 → 첼로와 바이올린이 이어받는다
      mel: line('A4:4 D5:2 F5:2 | E5:4 C5:2 G4:2 | A4:3 C5:1 F5:4 | D5:6 Bb4:2 | G4:3 Bb4:1 D5:2 G5:2 | F5:4 D5:4 | C#5:4 E5:2 A5:2 | E5:6 .:2 | ' +
        'F5:3 E5:1 D5:2 A5:2 | G5:4 E5:2 C5:2 | D5:3 F5:1 Bb5:4 | A5:4 F5:2 C5:2 | Bb4:3 D5:1 G5:2 Bb5:2 | A5:3 G5:1 E5:2 C#5:2 | D5:8 | .:8'),
      play(o, t, i, b) {
        const bar = i >> 3, k = i % 8, m = this.mel[i], d = m && m[1] * b * 0.95, all = bar > 7;
        bed(this, o, t, i, b, { pad: 0.02, bass: 0.042, cut: 1300, inner: all ? 0.026 : 0, harp: k === 0 || k === 4 ? 0.045 : 0 }); if (m) all ? LEAD.vn(o, m[0], t, d, 0.9) : LEAD.erhu(o, m[0], t, d, 1.15);
        if (i % 64 === 0) { gong(o.pc, t, 0.08, 98, 3.2); drum(o.pc, t, 0.26, 60); }
      } }),
  };
  const FADE = 1.5;   // 곡 전환 교차 페이드(초)
  let trackBus = null, seats = null, lv = 0, want = 0, calm = 0;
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
    if (!trackBus) { trackBus = ctx.createGain(); trackBus.gain.setValueAtTime(0.0001, ctx.currentTime); trackBus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2); trackBus.connect(bgmBus); seats = seat(trackBus); }
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;   // 탭을 떠났다 오면 밀린 음을 몰아 치지 않는다
    while (nextAt < ctx.currentTime + 0.4) {
      if (step % 8 === 0) { if (want >= lv) { lv = want; calm = 0; } else if (++calm >= 2) { lv = want; calm = 0; } }
      tr.play(seats, nextAt, step, beat, lv); step = (step + 1) % tr.len; nextAt += beat;
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });   // 백그라운드에서는 소리를 멈춘다
  return { unlock, play, music, level, tick, cycle, volume, vol, TRACKS, get lv() { return lv; }, get mode() { return mode; }, get label() { return MODE_NAME[mode]; }, get short() { return { all: '소리 켬', sfx: '효과음만', off: '소리 끔' }[mode]; }, get track() { return track; }, get state() { return ctx ? ctx.state : 'none'; }, note, SFX };
})();
