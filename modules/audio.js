// v84: procedural sound (no sample files): footsteps by surface, glass, doors, and reverb that follows the size of the room the player stands in.
// Client only: nothing here touches the simulation. The page makes no network requests; every sound is synthesised from noise and filters.
(function () {
  const A = { muted: false, ac: null, dry: null, send: null, conv: null, wet: null, room: 0, noise: null, last: {} };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // surface -> [band-pass centre Hz, Q, length s, level, click Hz]
  const SURF = { snow: [1400, 0.7, 0.13, 0.5, 0], wood: [420, 1.1, 0.09, 0.8, 160], concrete: [900, 0.9, 0.07, 0.65, 90], metal: [2400, 2.5, 0.12, 0.55, 500], grass: [700, 0.5, 0.11, 0.4, 0], asphalt: [1100, 0.8, 0.06, 0.55, 80] };
  // room volume (m3) -> reverb time (s); 0 outdoors
  function rt60(v) { return v > 0 ? clamp(0.12 + 0.065 * Math.cbrt(v), 0.2, 1.8) : 0; }
  function impulse(ac, sec) { const n = Math.max(64, Math.floor(ac.sampleRate * sec)), b = ac.createBuffer(2, n, ac.sampleRate); let seed = 12345; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = r() * Math.pow(1 - i / n, 3.2); } return b; }
  function init(ac) {
    if (A.ac === ac) return; A.ac = ac; A.dry = ac.createGain(); A.dry.connect(ac.destination);
    A.send = ac.createGain(); A.send.gain.value = 0; A.conv = ac.createConvolver(); A.wet = ac.createGain(); A.wet.gain.value = 0.55; A.send.connect(A.conv); A.conv.connect(A.wet); A.wet.connect(ac.destination);
    const n = Math.floor(ac.sampleRate * 0.5); A.noise = ac.createBuffer(1, n, ac.sampleRate); const d = A.noise.getChannelData(0); let seed = 777; for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = seed / 4294967296 * 2 - 1; }
  }
  // volume of the room the listener is in, m3 (0 = outdoors). Rebuilds the impulse response only when the reverb time changes noticeably.
  // impulse responses are built once per 0.1 s step of reverb time and reused (no synchronous rebuild of up to 1.8 s of noise on every room change)
  const IR = {}; function cachedImpulse(t) { const k = Math.round(t * 10); return IR[k] || (IR[k] = impulse(A.ac, k / 10)); }
  function setRoom(v) {
    if (!A.ac) return; const t = rt60(v); if (Math.abs(t - A.room) < 0.08 && (t > 0) === (A.room > 0)) return; A.room = t;
    if (A.wind) wind(true);
    if (t > 0) { A.conv.buffer = cachedImpulse(t); A.send.gain.setTargetAtTime(0.5, A.ac.currentTime, 0.1); } else A.send.gain.setTargetAtTime(0, A.ac.currentTime, 0.1);
  }
  function out(node) { if (!A.ac) return; node.connect(A.dry); node.connect(A.send); }
  function burst(freq, q, dur, vol, type) {
    const ac = A.ac; if (!ac || A.muted || !A.noise || vol < 0.005) return; const t = ac.currentTime;
    const src = ac.createBufferSource(); src.buffer = A.noise; src.playbackRate.value = 0.9 + 0.2 * Math.random();
    const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); out(g); src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.02); return g;
  }
  function thump(freq, dur, vol) {
    const ac = A.ac; if (!ac || A.muted || vol < 0.005) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq, t + dur * 0.6); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g); out(g); o.start(t); o.stop(t + dur + 0.02);
  }
  // footstep: surface key, loudness 0..1 (sprint louder)
  function step(surface, loud) { const S = SURF[surface] || SURF.snow, k = clamp(loud == null ? 0.6 : loud, 0, 1); burst(S[0] * (0.9 + 0.2 * Math.random()), S[1], S[2], 0.22 * S[3] * k + 0.02, 'bandpass'); if (S[4]) thump(S[4], 0.07, 0.12 * k * S[3]); }
  // glass: bright noise crack plus a few falling tinkles
  function glass(vol) { const v = clamp(vol == null ? 0.6 : vol, 0, 1); burst(4200, 0.6, 0.35, 0.35 * v, 'highpass'); burst(6500, 1.2, 0.5, 0.18 * v, 'bandpass'); const ac = A.ac; if (!ac) return; for (let i = 0; i < 5; i++) setTimeout(() => burst(3000 + Math.random() * 4000, 3, 0.12, 0.1 * v, 'bandpass'), 80 + i * 70 + Math.random() * 60); }
  // door: 'open' creak, 'close' knock, 'kick' heavy hit with splintering
  function door(kind, vol) {
    const v = clamp(vol == null ? 0.6 : vol, 0, 1);
    if (kind === 'kick') { thump(70, 0.25, 0.5 * v); burst(900, 0.7, 0.25, 0.4 * v, 'bandpass'); burst(2500, 1, 0.15, 0.15 * v, 'bandpass'); }
    else if (kind === 'close') { thump(95, 0.14, 0.32 * v); burst(1200, 0.9, 0.08, 0.2 * v, 'bandpass'); }
    else { burst(520, 6, 0.35, 0.12 * v, 'bandpass'); thump(110, 0.1, 0.12 * v); }
  }
  // listener distance (px) -> volume 0..1 (a shot is heard further than a step)
  function atDistance(d, range) { return clamp(1 - d / (range || 900), 0, 1); }
  // Use the listener's right vector and keep distant reports softer and darker.
  function direction(x,y,yaw) {
    return clamp((y*Math.cos(yaw)-x*Math.sin(yaw))/Math.max(1,Math.hypot(x,y)),-1,1);
  }
  function shot(freq,volume,pan,quiet) {
    const ac=A.ac;
    if (!ac || A.muted || volume<0.01) return;
    const t=ac.currentTime, bus=ac.createGain();
    bus.gain.value=volume*(quiet?0.28:1);
    const stereo=ac.createStereoPanner?.();
    if (stereo) { stereo.pan.value=clamp(pan,-1,1); bus.connect(stereo); out(stereo); }
    else out(bus);
    const heavy=freq<500;
    function layer(delay, center, duration, gain) {
      const src=ac.createBufferSource(), filter=ac.createBiquadFilter(), env=ac.createGain();
      src.buffer=A.noise;
      filter.type='bandpass'; filter.frequency.value=center; filter.Q.value=0.7;
      env.gain.setValueAtTime(gain,t+delay);
      env.gain.exponentialRampToValueAtTime(0.0001,t+delay+duration);
      src.connect(filter); filter.connect(env); env.connect(bus);
      src.start(t+delay); src.stop(t+delay+duration);
    }
    layer(0,quiet?650:1400+volume*5700,0.055,1.65);
    layer(0.008,freq,heavy?0.32:0.19,1.1);
    if (!quiet) layer(0.085,420,0.37,0.29);
    const bass=ac.createOscillator(), gain=ac.createGain();
    bass.frequency.setValueAtTime(heavy?130:190,t);
    bass.frequency.exponentialRampToValueAtTime(54,t+0.12);
    gain.gain.setValueAtTime(heavy?0.62:0.31,t);
    gain.gain.exponentialRampToValueAtTime(0.0001,t+0.17);
    bass.connect(gain); gain.connect(bus); bass.start(t); bass.stop(t+0.18);
  }
  // The wind follows the raid and recedes indoors. A slow modulation breaks up the loop.
  function wind(on) {
    const ac=A.ac;
    if (!ac) return;
    if (on && !A.wind) {
      const src=ac.createBufferSource(), filter=ac.createBiquadFilter(), level=ac.createGain();
      const lfo=ac.createOscillator(), depth=ac.createGain();
      src.buffer=ac.createBuffer(2,ac.sampleRate*4,ac.sampleRate);
      for (let c=0;c<2;c++) {
        const data=src.buffer.getChannelData(c);
        let seed=141+c;
        for(let i=0;i<data.length;i++) {
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          data[i]=seed/2147483648-1;
        }
      }
      src.loop=true; filter.type='lowpass'; filter.frequency.value=420;
      lfo.frequency.value=0.088; depth.gain.value=200;
      lfo.connect(depth); depth.connect(filter.frequency);
      level.gain.value=0;
      src.connect(filter); filter.connect(level); level.connect(A.dry);
      lfo.start(); src.start();
      A.wind={src,lfo,level};
    }
    if (!A.wind) return;
    if (!on) {
      A.wind.level.gain.setTargetAtTime(0,ac.currentTime,0.08);
      A.wind.src.stop(ac.currentTime+0.5); A.wind.lfo.stop(ac.currentTime+0.5); A.wind=null;
    } else A.wind.level.gain.setTargetAtTime(A.room?0.012:0.065,ac.currentTime,0.35);
  }
  function chime(success) {
    if (!A.ac || A.muted) return;
    const ac=A.ac;
    (success?[294,440,587,880]:[220,164,110]).forEach((hz,i)=>{
      const o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime+i*0.155;
      o.frequency.value=hz;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.095,t+0.018);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.82);
      o.connect(g); g.connect(A.dry); o.start(t); o.stop(t+0.85);
    });
  }
  function setMuted(m) {
    A.muted = !!m;
    if (!A.ac) return;
    A.dry.gain.setTargetAtTime(A.muted?0:1,A.ac.currentTime,0.01);
    A.wet.gain.setTargetAtTime(A.muted?0:0.55,A.ac.currentTime,0.01);
  }
  window.WL_AUDIO = { setMuted, shot, direction, wind, chime, init, setRoom, out, step, glass, door, atDistance, rt60, SURF, _state: A };
})();
