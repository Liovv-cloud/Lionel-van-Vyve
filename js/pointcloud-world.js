/* ================================================================
   POINTCLOUD-WORLD.JS – v3 2026-12-24 (D15: Lionel's own scan)
   One persistent three.js world behind the whole site: the basilica of
   Koekelberg drawn as black stipple dots (denser on the edges).
   It changes state with the page (the DOM is the source of truth):

     intro    sparse, pale points floating in space
     card 1-3 the points assemble into the basilica: main facade,
              low angle on the towers, plan from above
     travel   (pencil videos) the points disperse – hides camera moves
     desk     sparse, very pale floating points
     contact  nothing (D16)

   Appearance (D24): the scattered points converge to form the basilica, on every
   card; the drawing fades in once they are in place.

   Pointer (D19): where the mouse / finger passes, the loose wall points drift
   a little, in black and white; the lines of the building stay in place.

   Reduced motion: no pointer effect, no floating / scroll drift; states snap.
   No WebGL: nothing is added (the site stays as before).
   v2 (Oude Kerk, Delft) in _CONTEXT/99_ARCHIVE/2026-12-24_oude-kerk-cloud/.

   Data: NavVis scan by Lionel van Vyve, 2023, taken from the ground (no
   roofs, no dome). pc/koekelberg-*.bin – format in pc/README.md.
   Uses the global THREE (r158) already loaded for the Journey globe.
   ================================================================ */
(function () {
  if (typeof THREE === 'undefined') return;

  const stage = document.querySelector('.media-stage');
  if (!stage) return;

  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── State ledger ──────────────────────────────────────────────────
  // World: 1 unit = 7.5 m, nave along x (facade towards +x), ground y = 0.
  // assemble 0 = scattered, 1 = basilica · density = share of points drawn
  // opacity = global ink strength · solid 1 = the front hides what is behind
  // drawing 1 = front elevation shown when seen from the front, plan 1 = floor plan below
  // haze 1 = the higher, the more transparent (points and front drawing): a scan
  // made from the ground does not see everything up there
  // porch 1 = porch drawn in 3D lines over the points
  // orbit(t) = camera around the building, t = seconds in this state:
  //   az = angle (0 = main facade, turns towards the side), el = height angle,
  //   d = distance, at = point looked at, fill = share of the free space used (1)
  // look = part of the building that must fit the free space
  const ease = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const FLOAT = () => ({ az: Math.PI / 2, el: 0.04, d: 26, at: [0, 6, 0] });
  const STATES = {
    intro: { assemble: 0, density: 0.2, opacity: 0.65, orbit: FLOAT },
    // 1. opens on the exact viewpoint of the front drawing (drawing + points on top of
    // each other), then swings slowly to each side; the drawing fades with the angle
    card0: { assemble: 1, density: 1, opacity: 1, solid: 1, look: 'front', drawing: 1, haze: 1, trees: 0.6,
      orbit: t => { const s = Math.sin(0.2 * Math.max(0, t - 5.5));
        return { az: 0.8 * s, el: 0.17 * s * s, d: 19.49, at: [6, 0, 0] }; } },
    // 2. detail: the porch, slow approach and swing from side to side
    card1: { assemble: 1, density: 1, opacity: 1, solid: 1, look: 'porch', porch: 1, trees: 0.35,
      orbit: t => ({ az: 0.6 * Math.cos(t * 0.2), el: 0.07, d: 10, at: [9, 1.3, 0], fill: 0.72 + 0.28 * ease(0, 7, t) }) },
    // 3. straight above the floor plan, then tilts: the scan stands up on its plan
    card2: { assemble: 1, density: 1, opacity: 1, solid: 1, look: 'plan', plan: 1, trees: 3.2, // trees stand out on the map
      roof: t => 1.6 - 1.15 * ease(2.5, 5.5, t), // seen from above, then the roof fades to a light trace and the plan shows
      orbit: t => ({ az: 0.35 * ease(3.5, 14, t), el: 1.54 - 0.62 * ease(3.5, 12, t), d: 32, at: [0, 1, 0] }) },
    travel: { assemble: 0, density: 0.3, opacity: 0.3, orbit: null }, // keeps the last view
    // desk: sparse, very pale floating points (a dense cloud read as a stain)
    desk: { assemble: 0, density: 0.12, opacity: isMobile ? 0.25 : 0.35, orbit: FLOAT },
    contact: { assemble: 0, density: 0.12, opacity: 0, orbit: FLOAT } // D16: no points here
  };

  // ── Renderer (one canvas above the media, below the cards) ─────────
  const canvas = document.createElement('canvas');
  canvas.className = 'pc-world';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);

  // Caption: only while the basilica is formed; hidden on phones (style.css)
  const credit = document.createElement('div');
  credit.className = 'pc-credit';
  credit.innerHTML = '<span class="lang-en">Koekelberg Basilica – I grew up nearby</span>' +
    '<span class="lang-fr">Basilique de Koekelberg – j\'ai grandi tout près</span>' +
    '<span class="lang-nl">Basiliek van Koekelberg – ik ben er vlakbij opgegroeid</span>';
  stage.appendChild(credit);
  // credits asked by the licences, on every screen: roofs (LiDAR, CC BY 4.0) with the
  // basilica, base map (OpenStreetMap, ODbL) with the floor plan
  const sources = document.createElement('div');
  sources.className = 'pc-osm';
  sources.innerHTML = '<button type="button" class="pc-osm__btn" aria-label="Credits" aria-expanded="false">©</button><div class="pc-osm__list"><span title="© Lionel van Vyve">© Lionel</span>' +
    '<a href="https://datastore.brussels/web/urbis-download" target="_blank" rel="noopener" title="LiDAR 2021 © UrbIS – Paradigm, CC BY 4.0">© UrbIS</a>' +
    '<a class="pc-osm__map" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" title="© OpenStreetMap contributors, ODbL">© OSM</a></div>';
  sources.style.visibility = 'hidden';
  stage.appendChild(sources);
  const osm = sources.querySelector('.pc-osm__map');
  sources.firstChild.addEventListener('click', e => { // phones: the list opens on tap
    e.stopPropagation();
    e.currentTarget.setAttribute('aria-expanded', sources.classList.toggle('is-open'));
  });

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch (e) {
    canvas.remove();
    credit.remove(); sources.remove();
    return;
  }
  renderer.setClearColor(0xffffff, 0);
  const DPR_CAP = isMobile ? 1.5 : 2;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ── Stipple material ───────────────────────────────────────────────
  // position = point in the tower; aScatter = its place in the free cloud;
  // aRand = 0..1 per point (density mask, speeds, phases)
  const TRAIL = 10; // last pointer positions: x, y (screen, height = 2), strength
  const trail = Array.from({ length: TRAIL }, () => new THREE.Vector3(9, 9, 0));
  const uTrail = { value: trail }, uAspect = { value: 1 }, uTan = { value: 0.4 };
  const uHaze = { value: 0 }; // 0..1, see hazeAt
  const uKind = { value: new THREE.Vector3(1, 1, 1) }; // strength of the scan, the roofs (airborne LiDAR), the trees (D28)
  const HAZE_GLSL = `
      uniform float uHaze;
      float hazeAt(float y) { return uHaze * smoothstep(2.8, 9.0, y); } // 21 m to 67 m
`;
  const TRAIL_GLSL = HAZE_GLSL + `
      uniform vec3 uTrail[${TRAIL}];
      uniform float uAspect, uTan;
      // returns strength 0..1 and the direction away from the pointer
      vec3 touchAt(vec4 clip) {
        vec2 s = clip.xy / clip.w * vec2(uAspect, 1.0);
        vec3 best = vec3(0.0, 1.0, 0.0);
        for (int i = 0; i < ${TRAIL}; i++) {
          vec2 d = s - uTrail[i].xy;
          float l = length(d);
          float h = uTrail[i].z * smoothstep(0.20, 0.02, l);
          if (h > best.x) best = vec3(h, d / max(l, 0.001));
        }
        return best;
      }`;

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSize: { value: isMobile ? 0.062 : 0.06 },
      uScale: { value: 1 },
      uMaxPx: { value: 3 },
      uNear: { value: new THREE.Vector3() }, // which drawing the points follow: front, porch, plan
      uOpacity: { value: 0 },
      uAssemble: { value: 0 },
      uDensity: { value: 0.14 },
      uTime: { value: 0 },
      uFade: { value: new THREE.Vector2(100, 200) },
      uHaze, uKind, uBold: { value: 0 }, // 1 = plan view, bigger points
      uTrail, uAspect, uTan
    },
    vertexShader: TRAIL_GLSL + `
      attribute float aIntensity;
      attribute float aRand;
      attribute float aKind; // 0 own scan, 1 roof, 2 tree
      uniform float uBold;
      uniform vec3 uKind;
      attribute vec4 aFace; // outward wall direction, w = 0: none
      attribute vec3 aScatter;
      attribute vec3 aNear; // 1 = on a line of the front / porch / plan drawing
      uniform vec3 uNear;
      varying float vNear;
      uniform float uMaxPx; // largest dot, so that close-ups stay fine
      uniform float uSize, uScale, uAssemble, uDensity, uTime;
      uniform vec2 uFade;
      varying float vInk;
      varying float vKeep;
      varying float vFace, vForm;
      void main() {
        // free cloud: slow floating around the scatter position
        vec3 drift = vec3(sin(uTime * 0.21 + aRand * 40.0),
                          cos(uTime * 0.17 + aRand * 31.0),
                          sin(uTime * 0.13 + aRand * 23.0)) * 0.6;
        vec3 floatPos = aScatter + drift;
        vec3 freePos = floatPos;
        // each point leaves / joins the tower at its own pace
        float t = clamp(uAssemble * 1.6 - aRand * 0.6, 0.0, 1.0);
        t = t * t * (3.0 - 2.0 * t);
        float haze = hazeAt(position.y) * t;
        vec3 p = mix(freePos, position, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float ink = 1.0 - aIntensity;
        vInk = ink;
        vKeep = step(aRand, uDensity);
        // assembled: walls turned away from the camera are hidden, far ones paler
        float facing = dot(normalize((modelViewMatrix * vec4(aFace.xyz, 0.0)).xyz), normalize(-mv.xyz));
        float front = mix(0.6, smoothstep(-0.2, 0.05, facing), aFace.w);
        vFace = mix(1.0, front, t);
        vForm = t;
        vNear = clamp(dot(aNear, uNear), 0.0, 1.0) * t;
        if (vFace < 0.02) vKeep = 0.0;
        // aerial perspective: near = dark and bigger, far = pale and finer
        float far = smoothstep(uFade.x, uFade.y, -mv.z) * t;
        // first view: the portal at the back of the porch stays pale, it has its own view
        float portal = step(7.6, position.x) * step(position.x, 8.75) * step(abs(position.z), 1.2) * step(position.y, 2.2);
        vFace *= (1.0 - 0.85 * haze) * (1.0 - 0.75 * portal * uHaze * t);
        vFace *= 1.0 - 0.68 * far;
        vFace *= mix(1.0, aKind < 0.5 ? uKind.x : aKind < 1.5 ? uKind.y : uKind.z, t);
        if (vFace < 0.01) vKeep = 0.0;
        // capped so a point passing near the camera never becomes a big disc
        // pointer: a light drift of the wall points; the darker the point (edges,
        // arches, windows), the less it moves, so the drawing always holds
        vec3 touch = touchAt(projectionMatrix * mv);
        float loose = 1.0 - smoothstep(0.30, 0.60, ink);
        float h = touch.x * t * loose;
        float own = fract(aRand * 91.7); // 0..1, other than aRand
        vec2 wave = vec2(sin(p.y * 1.7 + uTime * 0.9 + own * 5.0), cos(p.x * 1.5 - uTime * 0.8 + own * 6.0));
        mv.xy += (touch.yz * 0.09 + wave * 0.035) * h * (0.3 + own) * -mv.z * uTan;
        mv.z += h * 0.3;
        gl_PointSize = min(uSize * (0.55 + 0.9 * ink) * uScale * (1.0 + 0.25 * t * (1.0 - far)) / -mv.z, uMaxPx) * (1.0 + 0.3 * vNear) * (1.0 + (aKind > 0.5 && aKind < 1.5 ? 0.15 : 0.5) * uBold * t);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying float vInk;
      varying float vKeep;
      varying float vFace, vForm, vNear;
      void main() {
        if (vKeep < 0.5) discard;
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float ink = mix(0.35 + 0.6 * vInk, min(1.0, 0.30 + 1.2 * vInk), vForm);
        ink = mix(ink, 1.0, 0.8 * vNear); // points on a drawn line stand out
        float a = min(1.0, smoothstep(0.5, 0.35, d) * ink * vFace * uOpacity * (1.0 + 0.7 * vNear));
        gl_FragColor = vec4(vec3(0.067), a);
      }`
  });

  // Invisible pass: the same points as bigger discs, depth only, pushed back a
  // little – the front walls really hide the ones behind (hidden-line drawing).
  const solidMaterial = new THREE.ShaderMaterial({
    colorWrite: false,
    uniforms: { uSplat: { value: 0 }, uKind },
    vertexShader: `
      attribute float aKind;
      uniform vec3 uKind;
      attribute vec4 aFace;
      uniform float uSplat;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float facing = dot(normalize((modelViewMatrix * vec4(aFace.xyz, 0.0)).xyz), normalize(-mv.xyz));
        mv.z -= 0.35;
        gl_PointSize = min(uSplat / -mv.z, 40.0);
        gl_Position = projectionMatrix * mv;
        if (uSplat < 0.01 || aFace.w < 0.5 || facing < 0.05 || (aKind > 0.5 && (uKind.y < 0.6 || position.y < 4.6))) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      void main() {
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        gl_FragColor = vec4(1.0);
      }`
  });

  let points = null, solid = null;
  const framePts = { all: [], porch: [], front: [], plan: [] };

  // ── CAD drawings: front elevation and floor plan (see tools/) ──────

  // segments drawn as thin quads: same width on every screen, straight, with the grain of
  // a pencil (D27): uneven pressure along the line, ends that run over a little
  const GRAIN_GLSL = `
    float hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
    float noise2(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
    }`;
  // the base map dissolves away from the basilica
  const FAR_GLSL = 'float farFade(vec2 p) { return 1.0 - smoothstep(17.0, 40.0, length(p - vec2(-0.5, 0.0))); }\n';
  // hidden = lines behind a wall are not drawn, haze = more transparent with the height
  function lineMaterial(grey, hidden, haze, map) {
    return new THREE.ShaderMaterial({
      transparent: true, depthTest: !!hidden, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uAlpha: { value: 0 }, uPx: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1.1 }, uHaze: haze ? uHaze : { value: 0 } },
      vertexShader: HAZE_GLSL + FAR_GLSL + `
        attribute vec2 aAlong; // distance along the segment, seed of the segment
        attribute vec3 aEnd;   // other end of the segment
        attribute float aEdge; // -1 / +1 = the two long edges of the line
        attribute float aSide; // -1 / +1, larger = thicker line
        uniform vec2 uPx;      // half size of the canvas, CSS px
        uniform float uWidth;
        varying float vHaze, vAcross, vHalf, vFar;
        varying vec2 vAlong;
        void main() {
          vHaze = hazeAt(position.y);
          vAlong = aAlong;
          vFar = ${map ? 'farFade(position.xz)' : '1.0'};
          vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          vec4 b = projectionMatrix * modelViewMatrix * vec4(aEnd, 1.0);
          vHalf = abs(aSide) * uWidth * 0.5;
          vAcross = aEdge * (vHalf + 0.75);
          vec2 d = (b.xy / b.w - a.xy / a.w) * uPx;
          float len = length(d);
          d = d / max(len, 0.0001);
          a.xy -= d * min(2.5, 0.04 * len) / uPx * a.w; // runs over the corner, like a ruler line
          a.xy += vec2(-d.y, d.x) * sign(aSide) * (vHalf + 0.75) / uPx * a.w; // a little wider for soft, clean edges
          gl_Position = a;
        }`,
      fragmentShader: GRAIN_GLSL + `
        uniform float uAlpha;
        varying float vHaze, vAcross, vHalf, vFar;
        varying vec2 vAlong;
        void main() {
          float line = clamp(vHalf + 0.5 - abs(vAcross), 0.0, 1.0);
          float press = 0.72 + 0.4 * noise2(vec2(vAlong.x * 2.2, vAlong.y));
          float grain = 0.5 + 0.75 * noise2(vec2(vAlong.x * 42.0, vAcross * 1.4 + vAlong.y * 7.0));
          gl_FragColor = vec4(vec3(${grey}), min(1.0, uAlpha * press * grain * 1.12) * line * vFar * (1.0 - 0.8 * vHaze));
        }`
    });
  }
  function lineMesh(seg, mat, strong = Infinity) { // from index strong on: finer lines
    // seg = x,y,z, x,y,z per segment
    const n = seg.length / 6, p = new Float32Array(n * 12), e = new Float32Array(n * 12), side = new Float32Array(n * 4), edge = new Float32Array(n * 4), along = new Float32Array(n * 8), idx = [];
    for (let i = 0; i < n; i++) {
      for (let v = 0; v < 4; v++) {
        const own = v < 2 ? 0 : 3;
        for (let c = 0; c < 3; c++) {
          p[i * 12 + v * 3 + c] = seg[i * 6 + own + c];
          e[i * 12 + v * 3 + c] = seg[i * 6 + 3 - own + c];
        }
      }
      const w = Math.min(seg[i * 6 + 1], seg[i * 6 + 4]) > 12.015 ? 1.3 : i >= strong ? 0.55 : 1; // cross on the dome: a slightly thicker line, same transparency
      const len = Math.hypot(seg[i * 6] - seg[i * 6 + 3], seg[i * 6 + 1] - seg[i * 6 + 4], seg[i * 6 + 2] - seg[i * 6 + 5]), s0 = (i * 37) % 251;
      along.set([s0, s0, s0, s0, s0 + len, s0, s0 + len, s0], i * 8);
      edge.set([-1, 1, -1, 1], i * 4);
      side.set([-w, w, w, -w], i * 4); // the direction flips at the other end
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(e, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setAttribute('aAlong', new THREE.BufferAttribute(along, 2));
    g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return m;
  }
  let front = null, planLines = null, planWalls = null, drawA = 0, planA = 0;
  let porch = null, porchA = 0, frontWalls = null;
  // invisible walls, depth only: they hide the lines behind them, not the points
  function hidingWalls(tri, order) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide }));
    m.onBeforeRender = r => { r.state.buffers.depth.setMask(true); r.clearDepth(); }; // forget the depth of the points
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  }
  // OpenStreetMap around the basilica, black and white, under the plan (D27)
  let map = null;
  function buildMap(m) {
    const y = 0, seg = [], tri = [];
    const add = l => { for (let i = 0; i + 3 < l.length; i += 2) seg.push(l[i], y, l[i + 1], l[i + 2], y, l[i + 3]); };
    const isTree = l => l.length === 18 && l[0] === l[16] && l[1] === l[17]; // small closed circle
    m.strong.forEach(add);
    m.thin.filter(isTree).forEach(add);
    const strong = seg.length / 6;
    m.thin.filter(l => !isTree(l)).forEach(add);
    m.buildings.forEach(r => {
      const v = [];
      for (let i = 0; i < r.length; i += 2) v.push(new THREE.Vector2(r[i], r[i + 1]));
      THREE.ShapeUtils.triangulateShape(v, []).forEach(f => f.forEach(k => tri.push(v[k].x, y, v[k].y)));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
    const fill = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uAlpha: { value: 0 } },
      vertexShader: FAR_GLSL + 'varying float vFar; void main() { vFar = farFade(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uAlpha; varying float vFar; void main() { gl_FragColor = vec4(vec3(0.0), 0.085 * uAlpha * vFar); }'
    }));
    fill.frustumCulled = false;
    fill.visible = false;
    fill.renderOrder = -4;
    scene.add(fill);
    const lines = lineMesh(seg, lineMaterial('0.2', false, false, true), strong);
    lines.renderOrder = -3;
    map = { fill, lines };
  }
  function buildDrawings(elev, plan, por) {
    if (por) {
      const main = lineMesh(por.main, lineMaterial('0.067', true)), fine = lineMesh(por.fine, lineMaterial('0.067', true));
      main.material.uniforms.uWidth.value = 1.5;
      fine.material.uniforms.uWidth.value = 0.9;
      main.renderOrder = fine.renderOrder = 4;
      porch = { main, fine, walls: hidingWalls(por.tri, 3) };
    }
    if (elev) {
      front = lineMesh(elev.seg, lineMaterial('0.067', true, true), elev.strong);
      frontWalls = hidingWalls(elev.tri, 1);
      front.renderOrder = 2;
      framePts.front.push(...elev.seg);
    }
    if (plan) {
      const seg = [], tri = [], y = 0.02;
      plan.lines.forEach(l => { for (let i = 0; i + 3 < l.length; i += 2) seg.push(l[i], y, l[i + 1], l[i + 2], y, l[i + 3]); });
      for (let i = 0; i < seg.length; i += 3) framePts.plan.push(seg[i], 0, seg[i + 2]);
      plan.walls.forEach(rings => {
        const v = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; });
        const flat = [].concat(...v);
        THREE.ShapeUtils.triangulateShape(v[0], v.slice(1)).forEach(f => f.forEach(k => tri.push(flat[k].x, y, flat[k].y)));
      });
      planLines = lineMesh(seg, lineMaterial('0.16'));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
      planWalls = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8c8c8c, transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      planWalls.frustumCulled = false;
      planWalls.visible = false;
      planWalls.renderOrder = planLines.renderOrder = -2; // under the points
      scene.add(planWalls);
    }
  }

  function buildFromBuffer(buf, nearBuf) {
    // Format (little endian): uint32 count, float32 scale,
    // count × int16 xyz (×scale/32767 = units), count × uint8 intensity,
    // count × uint8 wall azimuth (254 = full turn, 255 = none)
    const dv = new DataView(buf);
    const count = dv.getUint32(0, true);
    const scale = dv.getFloat32(4, true);
    const q = new Int16Array(buf, 8, count * 3);
    const inten = new Uint8Array(buf, 8 + count * 6, count);
    const azim = new Uint8Array(buf, 8 + count * 7, count);
    const face = new Float32Array(count * 4);
    const pos = new Float32Array(count * 3);
    const k = scale / 32767;
    for (let i = 0; i < count * 3; i++) pos[i] = q[i] * k;
    const ia = new Float32Array(count);
    const rnd = new Float32Array(count);
    const sc = new Float32Array(count * 3);
    // deterministic pseudo-random (same cloud at every visit)
    let s = 20261220;
    const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < count; i++) {
      ia[i] = inten[i] / 255;
      const a = azim[i] / 254 * Math.PI * 2;
      face[i * 4] = Math.cos(a);
      face[i * 4 + 2] = Math.sin(a);
      face[i * 4 + 3] = azim[i] === 255 ? 0 : 1;
      rnd[i] = rand();
      sc[i * 3] = (rand() - 0.5) * 44;      // x: -22..22
      sc[i * 3 + 1] = rand() * 30 - 6;      // y: -6..24
      sc[i * 3 + 2] = (rand() - 0.5) * 30;  // z: -15..15
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aIntensity', new THREE.BufferAttribute(ia, 1));
    g.setAttribute('aFace', new THREE.BufferAttribute(face, 4));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    // kind of each point, at the end of the file (missing in older files: all from the scan)
    const kind = buf.byteLength >= 8 + count * 9 ? new Uint8Array(buf, 8 + count * 8, count) : new Uint8Array(count);
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    const near = nearBuf && nearBuf.byteLength === count * 3 ? new Uint8Array(nearBuf) : new Uint8Array(count * 3);
    g.setAttribute('aNear', new THREE.BufferAttribute(near, 3, true));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8, 0), 40); // covers scatter + rain
    // framing: one point per 3 m cube, isolated points left out, towers included
    const cells = new Map(), enough = count / 32000;
    for (let i = 0; i < count; i++) {
      if (kind[i] === 2) continue; // the trees do not count for the framing
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const id = (Math.floor(x / 0.4) + 50) * 10000 + (Math.floor(y / 0.4) + 5) * 100 + Math.floor(z / 0.4) + 50;
      const seen = (cells.get(id) || 0) + 1;
      cells.set(id, seen);
      if (seen !== Math.ceil(enough)) continue;
      framePts.all.push(x, y, z);
      if (kind[i] === 0) framePts.plan.push(x, y, z);
      if (x > 8.2 && y < 2.7 && Math.abs(z) < 1.75) framePts.porch.push(x, y, z);
    }
    framePts.front.push(...framePts.all);
    points = new THREE.Points(g, material);
    solid = new THREE.Points(g, solidMaterial);
    solid.renderOrder = -1;
    points.add(solid); // turns with the points
    scene.add(points);
  }

  // Load after the page itself (intro video first); lighter file on phones.
  let loadStarted = false;
  function loadCloud() {
    if (loadStarted) return;
    loadStarted = true;
    const url = 'pc/koekelberg-' + (isMobile ? 'lite' : 'full') + '.bin?v=20261224o';
    const json = name => fetch('pc/koekelberg-' + name + '.json?v=20261224o').then(r => r.ok ? r.json() : null).catch(() => null);
    Promise.all([
      fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
      json('front'), json('plan'), json('porch'),
      fetch(url.replace('.bin', '-near.bin')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null) // without them the points still show
    ])
      .then(([buf, elev, plan, por, near]) => { buildDrawings(elev, plan, por); buildFromBuffer(buf, near); return json('map'); })
      .then(m => { if (m) buildMap(m); }) // last: only the third card needs it
      .catch(() => { /* missing data: nothing shown */ });
  }
  if (document.readyState === 'complete') setTimeout(loadCloud, 1200);
  else window.addEventListener('load', () => setTimeout(loadCloud, 1200));

  // ── Page state (DOM is the source of truth) ────────────────────────
  const $ = id => document.getElementById(id);
  const shown = el => el && !el.classList.contains('hidden');
  const inActive = el => { const s = el && el.closest('.stage-slide'); return !s || s.classList.contains('active'); };
  const VIDEOS = ['video1', 'video3', 'video5', 'video7', 'video9', 'video13'].map($);
  const bureau = document.querySelector('.bureau-interactive-layer');

  let pageState = 'intro';
  function readState() {
    if (document.body.classList.contains('panel-open')) return pageState; // overlay on top: keep
    if ((shown($('img14')) && inActive($('img14'))) || (shown($('img15')) && inActive($('img15')))) return 'contact';
    if (shown(bureau) && inActive(bureau)) return 'desk';
    const cards = ['img4', 'img6', 'img8'];
    for (let i = 0; i < cards.length; i++) {
      const el = $(cards[i]);
      if (shown(el) && inActive(el)) return 'card' + i;
    }
    if (VIDEOS.some(v => shown(v) && inActive(v) && v.id !== 'video1' && v.id !== 'video3')) return 'travel';
    return 'intro'; // landing image and the two greeting videos
  }

  // ── Camera: orbit + automatic framing ──────────────────────────────
  let stateTime = 0;  // seconds in the current state
  let first = true;   // true = jump to the goal, no glide
  const cur = { assemble: 0, density: 0.14, opacity: 0, near: 100, far: 200 };
  let appear = 0; // fades the whole world in once the data has arrived
  const cam = { az: Math.PI / 2, el: 0.04, d: 26, x: 0, y: 6, z: 0 };
  const speed = { az: 0, el: 0, d: 0, x: 0, y: 0, z: 0 };
  // zoom = px for a slope of 1; cx, cy = where the axis falls on screen (px)
  const view = { zoom: 900, cx: 0, cy: 0 };
  let goalOrbit = FLOAT();

  // critically damped spring: leaves and arrives gently, never overshoots
  function glide(key, goal, smooth, dt) {
    const w = 2 / smooth, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = cam[key] - goal, tmp = (speed[key] + w * d) * dt;
    speed[key] = (speed[key] - w * tmp) * e;
    cam[key] = goal + (d + tmp) * e;
  }

  // Largest free rectangle around the text card (left, right, above or below it),
  // clear of the step bar and the bottom bar. Read from the page, so it follows
  // any screen size, language or text length.
  const CARD_BOX = { card0: '#info4 .info-card', card1: '#info6 .info-card', card2: '#info8 .info-card' };
  const rectOf = q => {
    const el = document.querySelector(q);
    const b = el && el.getBoundingClientRect();
    return b && b.width > 0 && b.height > 0 ? b : null;
  };
  let freeRects = [], freeAge = 99, freeKey = '';
  function readFree(W, H) {
    const card = rectOf(CARD_BOX[pageState]);
    const o = stage.getBoundingClientRect();
    const label = rectOf('.step-nav__item.active .step-nav__label');
    const nav = rectOf('.step-nav__list'), bar = rectOf('.site-nav');
    const m = Math.max(10, Math.min(W, H) * 0.03);
    let left = m, right = W - m, top = m, bottom = H - m;
    if (nav) {
      if (nav.height > nav.width) right = Math.min(right, (label ? label.left : nav.left) - o.left - m); // side bar
      else top = Math.max(top, nav.bottom - o.top + m); // top bar (phones)
    }
    if (bar) bottom = Math.min(bottom, bar.top - o.top - m);
    if (!card) { freeRects = [[left, top, right, bottom]]; return; }
    const c = { l: card.left - o.left, r: card.right - o.left, t: card.top - o.top, b: card.bottom - o.top };
    freeRects = [[c.r + m, top, right, bottom], [left, top, c.l - m, bottom],
                 [left, c.b + m, right, bottom], [left, top, right, c.t - m]]
      .filter(q => q[2] - q[0] > 60 && q[3] - q[1] > 60);
    if (!freeRects.length) freeRects = [[left, Math.min(c.b + 4, H - 120), right, H]]; // tiny screens: behind the bar
  }

  const eye = new THREE.Vector3(), at = new THREE.Vector3();
  const fwd = new THREE.Vector3(), rightV = new THREE.Vector3(), upV = new THREE.Vector3();
  function placeEye() {
    const h = Math.cos(cam.el) * cam.d;
    at.set(cam.x, cam.y, cam.z);
    eye.set(cam.x + h * Math.cos(cam.az), cam.y + Math.sin(cam.el) * cam.d, cam.z + h * Math.sin(cam.az));
    fwd.subVectors(at, eye).normalize();
    rightV.crossVectors(fwd, camera.up.set(0, 1, 0)).normalize();
    upV.crossVectors(rightV, fwd);
  }

  // goal for view + depth range, from the present camera and the free space
  function frameGoal(look, W, H) {
    const p = framePts[look];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] - eye.x, y = p[i + 1] - eye.y, z = p[i + 2] - eye.z;
      const depth = x * fwd.x + y * fwd.y + z * fwd.z;
      const sx = (x * rightV.x + y * rightV.y + z * rightV.z) / depth;
      const sy = (x * upV.x + y * upV.y + z * upV.z) / depth;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      z0 = Math.min(z0, depth); z1 = Math.max(z1, depth);
    }
    let best = null;
    freeRects.forEach(q => {
      const zoom = Math.min((q[2] - q[0]) / (x1 - x0), (q[3] - q[1]) / (y1 - y0));
      if (!best || zoom > best.zoom) best = { zoom, q };
    });
    const zoom = best.zoom * (goalOrbit.fill || 1), q = best.q;
    return { zoom, z0, z1,
      cx: (q[0] + q[2]) / 2 - zoom * (x0 + x1) / 2,
      cy: (q[1] + q[3]) / 2 + zoom * (y0 + y1) / 2 };
  }

  // ── Pointer trail ──────────────────────────────────────────────────
  const goalStrength = new Float32Array(TRAIL);
  let head = 0, lastX = 9, lastY = 9;
  function touchPoint(x, y) { // x, y in screen units (height = 2)
    if (Math.hypot(x - lastX, y - lastY) < 0.05) { goalStrength[head] = 1; trail[head].x = x; trail[head].y = y; return; }
    head = (head + 1) % TRAIL;
    trail[head].set(x, y, 0);
    goalStrength[head] = 1;
    lastX = x; lastY = y;
  }
  if (!reduceMotion) {
    window.addEventListener('pointermove', e => {
      const b = canvas.getBoundingClientRect();
      if (!b.height || !pageState.startsWith('card')) return;
      touchPoint((2 * (e.clientX - b.left) / b.width - 1) * b.width / b.height, 1 - 2 * (e.clientY - b.top) / b.height);
    }, { passive: true });
  }
  function updateTrail(dt) {
    for (let i = 0; i < TRAIL; i++) {
      goalStrength[i] *= Math.exp(-1.5 * dt); // back in place in about 2 s
      trail[i].z = damp(trail[i].z, goalStrength[i], goalStrength[i] > trail[i].z ? 12 : 4, dt);
    }
  }

  const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
  let last = performance.now(), time = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.125); // slow phones: same speed, fewer frames
    last = now;
    if (!reduceMotion) time += dt;

    const next = readState();
    if (next !== pageState) { pageState = next; stateTime = 0; freeAge = 99; }
    const st = STATES[pageState];

    appear = points ? (reduceMotion ? 1 : damp(appear, 1, 1.5, dt)) : 0;
    if (reduceMotion) {
      cur.assemble = st.assemble; cur.density = st.density; cur.opacity = st.opacity;
    } else {
      // nothing to assemble before the data is there: the points always start scattered
      cur.assemble = points ? damp(cur.assemble, st.assemble, 1.3, dt) : 0;
      cur.density = damp(cur.density, st.density, 2.0, dt);
      cur.opacity = damp(cur.opacity, st.opacity, 2.5, dt);
    }
    if (!reduceMotion && points) stateTime += dt;
    updateTrail(dt);
    const op = cur.opacity * appear;
    const u = material.uniforms;
    u.uOpacity.value = op;
    u.uAssemble.value = cur.assemble;
    u.uDensity.value = cur.density;
    u.uTime.value = time;

    const vis = op < 0.01 ? 'hidden' : 'visible';
    canvas.style.visibility = vis;
    sources.style.visibility = credit.style.visibility = op >= 0.01 && pageState.startsWith('card') ? 'visible' : 'hidden';
    if (op < 0.01) return;

    const W = stage.clientWidth, H = stage.clientHeight;
    if (st.orbit) goalOrbit = st.orbit(stateTime);
    const g = goalOrbit;
    // shortest way round to the new angle
    const turns = Math.round((cam.az - g.az) / (2 * Math.PI)) * 2 * Math.PI;
    const goals = { az: g.az + turns, el: g.el, d: g.d, x: g.at[0], y: g.at[1], z: g.at[2] };
    const jump = first || reduceMotion;
    for (const k in goals) {
      if (jump) { cam[k] = goals[k]; speed[k] = 0; } else glide(k, goals[k], 1.1, dt);
    }
    placeEye();

    const key = pageState + W + 'x' + H;
    if (++freeAge > 12 || key !== freeKey) { readFree(W, H); freeAge = 0; }
    const resized = key !== freeKey && freeKey.startsWith(pageState);
    freeKey = key;
    let v;
    if (st.look && framePts[st.look].length) v = frameGoal(st.look, W, H);
    else if (st.orbit) v = { zoom: H * (W < H ? 0.83 : 1.07), cx: W / 2, cy: H / 2, z0: 100, z1: 200 };
    if (v) {
      const snap = jump || resized;
      for (const k of ['zoom', 'cx', 'cy']) view[k] = snap ? v[k] : damp(view[k], v[k], 3, dt);
      const near = v.z0 + 0.12 * (v.z1 - v.z0), far = v.z1 + 0.25 * (v.z1 - v.z0);
      const cut = snap || cur.assemble < 0.5; // no visible change while dispersed
      cur.near = cut ? near : damp(cur.near, near, 3, dt);
      cur.far = cut ? far : damp(cur.far, far, 3, dt);
    }
    first = false;
    u.uFade.value.set(cur.near, cur.far);

    const tan = H / 2 / view.zoom, dpr = renderer.getPixelRatio();
    camera.position.copy(eye);
    camera.fov = Math.atan(tan) * 360 / Math.PI;
    camera.setViewOffset(W, H, W / 2 - view.cx, H / 2 - view.cy, W, H);
    camera.updateProjectionMatrix();
    camera.lookAt(at);
    u.uMaxPx.value = 2.7 * dpr;
    u.uScale.value = dpr * (0.24 * view.zoom + 150); // dots follow the zoom, never too fine
    uAspect.value = W / H;
    uTan.value = tan;
    // drawings: the elevation holds near its own viewpoint and fades with the angle
    const off = Math.abs(Math.atan2(Math.sin(cam.az), Math.cos(cam.az)));
    const seen = 1 - ease(0.08, 0.6, off);
    drawA = reduceMotion ? (st.drawing || 0) : damp(drawA, st.drawing && cur.assemble > 0.9 ? 1 : 0, st.drawing ? 1.6 : 4, dt);
    planA = reduceMotion ? (st.plan || 0) : damp(planA, st.plan && cur.assemble > 0.85 ? 1 : 0, st.plan ? 1.6 : 4, dt);
    const da = drawA * seen * appear, pa = planA * appear;
    if (front) { front.visible = frontWalls.visible = da > 0.01; front.material.uniforms.uAlpha.value = 0.92 * da; front.material.uniforms.uPx.value.set(W / 2, H / 2); }
    if (planLines) {
      planLines.visible = planWalls.visible = pa > 0.01;
      planLines.material.uniforms.uAlpha.value = 0.8 * pa; planLines.material.uniforms.uPx.value.set(W / 2, H / 2);
      planLines.material.uniforms.uWidth.value = 1;
      planWalls.material.opacity = pa;
    }
    osm.style.display = map && pa > 0.05 ? '' : 'none';
    if (map) {
      map.fill.visible = map.lines.visible = pa > 0.01;
      map.fill.material.uniforms.uAlpha.value = pa;
      map.lines.material.uniforms.uAlpha.value = 0.5 * pa;
      map.lines.material.uniforms.uPx.value.set(W / 2, H / 2);
    }
    // the porch lines come once the points are nearly in place
    porchA = reduceMotion ? (st.porch || 0) : damp(porchA, st.porch && cur.assemble > 0.85 ? 1 : 0, st.porch ? 1.6 : 4, dt);
    const ra = porchA * appear;
    if (porch) {
      porch.main.visible = porch.fine.visible = porch.walls.visible = ra > 0.01;
      [porch.main, porch.fine].forEach((m, i) => {
        m.material.uniforms.uAlpha.value = (i ? 0.75 : 0.95) * ra;
        m.material.uniforms.uPx.value.set(W / 2, H / 2);
      });
    }
    const roof = st.roof ? (reduceMotion ? 0 : st.roof(stateTime)) : 1, trees = st.trees || 0.5;
    uKind.value.x = 1 + 1.2 * planA; // plan view: the cloud comes first
    material.uniforms.uBold.value = planA;
    uKind.value.y = reduceMotion ? roof : damp(uKind.value.y, roof, 5, dt);
    uKind.value.z = reduceMotion ? trees : damp(uKind.value.z, trees, 2.5, dt);
    uHaze.value = reduceMotion ? (st.haze || 0) : damp(uHaze.value, st.haze || 0, 2.5, dt);
    u.uNear.value.set(drawA, porchA, planA); // stays on while the front drawing fades with the turn
    u.uOpacity.value = op * (st.look ? 0.72 : 1) * (1 - 0.35 * (front ? da : 0) - 0.25 * (porch ? ra : 0)); // lets the lines read through the points
    const formed = st.solid ? Math.max(0, Math.min(1, (cur.assemble - 0.85) / 0.14)) : 0;
    solidMaterial.uniforms.uSplat.value = 0.2 * formed * dpr * view.zoom;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
