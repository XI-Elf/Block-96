// v84: procedural audio. A mock AudioContext records what is built; nothing is played. node tests/audio.test.js
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.B96_ROOT || path.join(__dirname, '..'));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
function mockAC() {
  const log = { filters: [], bufs: [], gains: [], osc: 0, conv: null, srcs: 0 };
  const param = (v) => ({ value: v || 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(t) { this.value = t; }, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {} });
  return { log, sampleRate: 8000, currentTime: 0, destination: node(),
    createGain() { const g = Object.assign(node(), { gain: param(1) }); log.gains.push(g); return g; },
    createBuffer(ch, n) { const b = { n, data: Array.from({ length: ch }, () => new Float32Array(n)), getChannelData(i) { return this.data[i]; } }; log.bufs.push(b); return b; },
    createBufferSource() { log.srcs++; return Object.assign(node(), { buffer: null, playbackRate: param(1), start() {}, stop() {} }); },
    createBiquadFilter() { const f = Object.assign(node(), { type: '', frequency: param(), Q: param() }); log.filters.push(f); return f; },
    createOscillator() { log.osc++; return Object.assign(node(), { type: '', frequency: param(), start() {}, stop() {} }); },
    createConvolver() { const c = Object.assign(node(), { buffer: null }); log.conv = c; return c; } };
}
const win = { setTimeout: (f) => 0 }; win.window = win; const ctx = vm.createContext(Object.assign(win, { Math, Float32Array, console }));
vm.runInContext(fs.readFileSync(path.join(ROOT, 'modules/audio.js'), 'utf8'), ctx, { filename: 'audio.js' });
const A = ctx.WL_AUDIO, ac = mockAC(); A.init(ac);
ok(A.rt60(0) === 0 && A.rt60(40) < A.rt60(400) && A.rt60(400) < A.rt60(4000) && A.rt60(1e9) <= 1.8, 'reverb time grows with room volume: 40 m3 ' + A.rt60(40).toFixed(2) + ' s, 400 ' + A.rt60(400).toFixed(2) + ', 4000 ' + A.rt60(4000).toFixed(2) + ', capped at 1.8');
A.setRoom(60); const n1 = ac.log.conv.buffer.n; ok(n1 > 0 && A._state.send.gain.value > 0, 'a flat gives a short reverb tail (' + n1 + ' samples at 8 kHz) and opens the send');
A.setRoom(3000); const n2 = ac.log.conv.buffer.n; ok(n2 > n1 * 1.5, 'a hall gives a longer tail (' + n2 + ' samples)');
A.setRoom(0); ok(A._state.send.gain.value === 0, 'outdoors: reverb send closes');
const f0 = ac.log.filters.length; const freqs = {};
for (const sf of ['snow', 'wood', 'concrete', 'metal']) { const b = ac.log.filters.length; A.step(sf, 0.8); freqs[sf] = ac.log.filters[b].frequency.value; }
ok(new Set(Object.values(freqs).map(v => Math.round(v / 100))).size === 4, 'four surfaces sound different (filter centres ' + JSON.stringify(Object.fromEntries(Object.entries(freqs).map(([k, v]) => [k, Math.round(v)]))) + ' Hz)');
const g0 = ac.log.filters.length; A.step('wood', 1); const loud = ac.log.gains[ac.log.gains.length - 1]; ok(ac.log.filters.length > g0, 'a step builds a filtered noise burst');
const b0 = ac.log.srcs; A.glass(0.7); ok(ac.log.srcs >= b0 + 2, 'glass breaking: several noise layers');
const o0 = ac.log.osc; A.door('kick', 0.8); ok(ac.log.osc === o0 + 1, 'a kicked door has a low thump');
A.setMuted(true); const s0 = ac.log.srcs; A.step('snow', 1); A.door('open', 1); ok(ac.log.srcs === s0, 'muted: nothing is built');
A.setMuted(false); ok(A.atDistance(0) === 1 && A.atDistance(900) === 0 && A.atDistance(450) > 0.4 && A.atDistance(450) < 0.6, 'volume falls with distance');
ok(A.direction(0,1,0)===1 && A.direction(0,-1,0)===-1 && A.direction(1,0,Math.PI/2)===-1, 'shot panning follows the camera');
const reports=ac.log.srcs;
A.shot(380,0.4,0,false);
ok(ac.log.srcs===reports+3,'muzzle crack, body and tail');
A.shot(700,0.2,0,true);
ok(ac.log.srcs===reports+5,'suppressed shot omits echo');
A.setMuted(true);
A.shot(380,0.4,0,false);
ok(ac.log.srcs===reports+5 && A._state.dry.gain.value===0 && A._state.wet.gain.value===0,'mute silences direct sound and room tails');
A.setMuted(false);
const src = fs.readFileSync(path.join(ROOT, 'modules/audio.js'), 'utf8'); ok(!/https?:\/\/|fetch\(|XMLHttpRequest|new Audio\(|\.mp3|\.ogg|\.wav/.test(src), 'no network requests and no sound files');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
