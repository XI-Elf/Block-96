// First-person view: painted look (v87). The world and the weapon in hand are drawn into an off-screen target, then one full-screen
// pass turns the frame into flat brush-like patches (a Kuwahara filter), mutes and warms the colours a little and adds a faint
// canvas grain. Art direction: docs/URBAN_FANTASY.md. Only the picture changes: geometry, light, fog and what the player can see
// stay the same, and the HUD overlay is drawn on its own canvas above. Turn it off with ?paint=0 (the frame is then drawn as before).
// Part of the client split (window.WL_CLIENT_INTERNAL). Load order: after vendor/three.min.js, before client/fp.js.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const T = window.THREE;
  if (!T) return;
  let on = true; try { on = new URLSearchParams(location.search).get('paint') !== '0'; } catch (_) { /* no location */ }

  const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // 4-sector Kuwahara, radius 2 (36 taps): every pixel takes the mean colour of the calmest of its four neighbouring squares,
  // so flat areas become even patches with soft edges, like paint laid down with a brush, while object outlines stay readable.
  const FRAG = [
    'uniform sampler2D tDiffuse; uniform vec2 texel; uniform float amt; varying vec2 vUv;',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'void main() {',
    '  vec3 m[4]; vec3 s[4];',
    '  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }',
    '  for (int j = 0; j <= 2; j++) for (int i = 0; i <= 2; i++) {',
    '    vec3 c0 = texture2D(tDiffuse, vUv + vec2(float(-i), float(-j)) * texel).rgb; m[0] += c0; s[0] += c0 * c0;',
    '    vec3 c1 = texture2D(tDiffuse, vUv + vec2(float(i), float(-j)) * texel).rgb; m[1] += c1; s[1] += c1 * c1;',
    '    vec3 c2 = texture2D(tDiffuse, vUv + vec2(float(-i), float(j)) * texel).rgb; m[2] += c2; s[2] += c2 * c2;',
    '    vec3 c3 = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * texel).rgb; m[3] += c3; s[3] += c3 * c3;',
    '  }',
    '  vec3 best = m[0] / 9.0; float bv = 1e9;',
    '  for (int k = 0; k < 4; k++) { vec3 mu = m[k] / 9.0; vec3 v = abs(s[k] / 9.0 - mu * mu); float sv = v.r + v.g + v.b; if (sv < bv) { bv = sv; best = mu; } }',
    '  vec3 src = texture2D(tDiffuse, vUv).rgb;',
    '  vec3 c = mix(src, best, amt);',
    // grade in linear light: a little less saturation, slightly warm, deep shadows lifted a touch so dark scenes read as painted, not black
    '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '  c = mix(vec3(l), c, 1.0 - 0.14 * amt);',
    '  c *= mix(vec3(1.0), vec3(1.04, 1.0, 0.94), amt);',
    '  c = c + amt * 0.006 * (1.0 - smoothstep(0.0, 0.05, l));',
    // canvas grain: low-frequency streaks along a slant (brush direction) and fine tooth, both very faint
    '  vec2 px = vUv / texel;',
    '  float g = vnoise(vec2(px.x * 0.06 + px.y * 0.03, px.y * 0.25)) - 0.5;',
    '  float t = hash(floor(px)) - 0.5;',
    '  c *= 1.0 + amt * (0.05 * g + 0.025 * t);',
    '  gl_FragColor = vec4(max(c, 0.0), 1.0);',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');

  function create(renderer) {
    if (!on) return null;
    const rt = new T.WebGLRenderTarget(2, 2, { depthBuffer: true, type: T.HalfFloatType });
    const mat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: rt.texture }, texel: { value: new T.Vector2(0.5, 0.5) }, amt: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
    const scene = new T.Scene(); scene.add(quad);
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const size = new T.Vector2();
    return {
      // call after renderer.setSize / setPixelRatio
      resize() { renderer.getDrawingBufferSize(size); rt.setSize(size.x, size.y); mat.uniforms.texel.value.set(1 / Math.max(1, size.x), 1 / Math.max(1, size.y)); },
      begin() { renderer.setRenderTarget(rt); },
      end() { renderer.setRenderTarget(null); renderer.render(scene, cam); },
      set amount(v) { mat.uniforms.amt.value = v; },
      dispose() { rt.dispose(); mat.dispose(); quad.geometry.dispose(); }
    };
  }
  PART.FPPAINT = { create, get enabled() { return on; } };
})();
