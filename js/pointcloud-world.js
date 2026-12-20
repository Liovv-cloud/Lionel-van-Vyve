/* ================================================================
   POINTCLOUD-WORLD.JS – v2 2026-12-20 (D11: the cloud as the thread)
   One persistent three.js world behind the whole site: a laser-scan
   point cloud (Oude Kerk tower, Delft) drawn as black stipple dots.
   It changes state with the page (the DOM is the source of truth):

     intro    sparse, pale points floating in space
     card 1-3 the points assemble into the tower; one camera per card
     travel   (pencil videos) the points disperse – hides camera moves
     desk     sparse, very pale floating points (plan view tested: a stain)
     contact  the points fall slowly like rain

   Reduced motion: no floating / rain / scroll drift; states snap.
   No WebGL: nothing is added (the site stays as before).
   v1 (cards only) archived in _CONTEXT/99_ARCHIVE/2026-12-20_pointcloud-v1/.

   Data: T. Bisschop (2021), Terrestrial Laser Scan point cloud of the
   Oude Kerk, Delft, 4TU.ResearchData, doi:10.4121/14318822.v1, CC BY 4.0.
   Decimated copy: pc/oude-kerk-*.bin (see pc/README.md for the format).
   Uses the global THREE (r158) already loaded for the Journey globe.
   ================================================================ */
(function () {
  if (typeof THREE === 'undefined') return;

  const stage = document.querySelector('.media-stage');
  if (!stage) return;

  const isMobile = window.matchMedia('(max-width: 768px)').matches;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── State ledger ──────────────────────────────────────────────────
  // World: tower normalised to ~11 units high, axis at x = z = 0.
  // assemble 0 = scattered, 1 = tower · fall 0 = float, 1 = rain
  // density = share of points drawn · opacity = global ink strength
  // camera: pos / target / fov / shift (lens shift, fraction of screen)
  const STATES = {
    intro: { assemble: 0, fall: 0, density: 0.2, opacity: 0.65,
      camera: { pos: [0, 7, 26], target: [0, 6, 0], fov: 50, shift: [0, 0] },
      mobile: { pos: [0, 7, 30], target: [0, 6, 0], fov: 62, shift: [0, 0] } },
    card0: { assemble: 1, fall: 0, density: 1, opacity: 1,
      camera: { pos: [11, 5, 14], target: [0, 5.3, 0], fov: 40, shift: [0.31, 0] },
      mobile: { pos: [13, 9, 16], target: [0, 5.5, 0], fov: 55, shift: [0, 0.3] } },
    card1: { assemble: 1, fall: 0, density: 1, opacity: 1,
      camera: { pos: [-5.5, 0.6, 6.5], target: [0, 6.2, 0], fov: 46, shift: [-0.3, 0] },
      mobile: { pos: [-6, 0.5, 8], target: [0, 7.5, 0], fov: 60, shift: [0, 0.28] } },
    card2: { assemble: 1, fall: 0, density: 1, opacity: 1,
      camera: { pos: [0.2, 17, 0.6], target: [0, 0, 0], fov: 32, shift: [0.3, 0] },
      mobile: { pos: [0.2, 20, 0.6], target: [0, 0, 0], fov: 40, shift: [0, 0.3] } },
    travel: { assemble: 0, fall: 0, density: 0.3, opacity: 0.3, camera: null },
    // desk: the plan view from above read as a dark stain on the map drawing
    // (tested 2026-12-20) -> sparse, very pale floating points instead
    desk: { assemble: 0, fall: 0, density: 0.12, opacity: isMobile ? 0.25 : 0.35,
      camera: { pos: [0, 7, 26], target: [0, 6, 0], fov: 50, shift: [0, 0] },
      mobile: { pos: [0, 7, 30], target: [0, 6, 0], fov: 62, shift: [0, 0] } },
    contact: { assemble: 0, fall: 1, density: 0.35, opacity: 0.6,
      camera: { pos: [0, 7, 26], target: [0, 6, 0], fov: 50, shift: [0, 0] },
      mobile: { pos: [0, 7, 30], target: [0, 6, 0], fov: 62, shift: [0, 0] } }
  };

  // ── Renderer (one canvas above the media, below the cards) ─────────
  const canvas = document.createElement('canvas');
  canvas.className = 'pc-world';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);

  // CC BY 4.0 credit, visible whenever the cloud is visible.
  // 2026-12-20 (D13): kept ON but small and discreet (bottom-right corner,
  // pale, full strength on hover / focus) – the CC BY licence requires it.
  const SHOW_CREDIT = true;
  const credit = document.createElement('a');
  credit.className = 'pc-credit';
  credit.href = 'https://doi.org/10.4121/14318822.v1';
  credit.target = '_blank';
  credit.rel = 'noopener';
  credit.textContent = 'Scan: Oude Kerk Delft – T. Bisschop, TU Delft, CC BY 4.0';
  credit.title = 'Terrestrial Laser Scan point cloud of the Oude Kerk, Delft – 4TU.ResearchData, doi:10.4121/14318822.v1';
  if (SHOW_CREDIT) stage.appendChild(credit);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch (e) {
    canvas.remove();
    credit.remove();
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
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSize: { value: isMobile ? 0.03 : 0.024 },
      uScale: { value: 1 },
      uOpacity: { value: 0 },
      uAssemble: { value: 0 },
      uFall: { value: 0 },
      uDensity: { value: 0.14 },
      uTime: { value: 0 }
    },
    vertexShader: `
      attribute float aIntensity;
      attribute float aRand;
      attribute vec3 aScatter;
      uniform float uSize, uScale, uAssemble, uFall, uDensity, uTime;
      varying float vInk;
      varying float vKeep;
      void main() {
        // free cloud: slow floating around the scatter position
        vec3 drift = vec3(sin(uTime * 0.21 + aRand * 40.0),
                          cos(uTime * 0.17 + aRand * 31.0),
                          sin(uTime * 0.13 + aRand * 23.0)) * 0.6;
        vec3 floatPos = aScatter + drift;
        // rain: fall and wrap in a 40-unit column
        vec3 rainPos = aScatter;
        rainPos.y = mod(aScatter.y + 8.0 - uTime * (0.5 + aRand * 1.1), 40.0) - 8.0;
        vec3 freePos = mix(floatPos, rainPos, uFall);
        // each point leaves / joins the tower at its own pace
        float t = clamp(uAssemble * 1.6 - aRand * 0.6, 0.0, 1.0);
        t = t * t * (3.0 - 2.0 * t);
        vec3 p = mix(freePos, position, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float ink = 1.0 - aIntensity;
        vInk = ink;
        vKeep = step(aRand, uDensity);
        // capped so a point passing near the camera never becomes a big disc
        gl_PointSize = min(uSize * (0.55 + 0.9 * ink) * uScale / -mv.z, 5.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying float vInk;
      varying float vKeep;
      void main() {
        if (vKeep < 0.5) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.35, d) * (0.35 + 0.6 * vInk) * uOpacity;
        gl_FragColor = vec4(vec3(0.067), a);
      }`
  });

  let points = null;

  function buildFromBuffer(buf) {
    // Format (little endian): uint32 count, float32 scale,
    // then count × int16 xyz (×scale/32767 = units), then count × uint8 intensity
    const dv = new DataView(buf);
    const count = dv.getUint32(0, true);
    const scale = dv.getFloat32(4, true);
    const q = new Int16Array(buf, 8, count * 3);
    const inten = new Uint8Array(buf, 8 + count * 6, count);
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
      rnd[i] = rand();
      sc[i * 3] = (rand() - 0.5) * 44;      // x: -22..22
      sc[i * 3 + 1] = rand() * 30 - 6;      // y: -6..24
      sc[i * 3 + 2] = (rand() - 0.5) * 30;  // z: -15..15
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aIntensity', new THREE.BufferAttribute(ia, 1));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 8, 0), 40); // covers scatter + rain
    points = new THREE.Points(g, material);
    scene.add(points);
  }

  // Load after the page itself (intro video first); lighter file on phones.
  let loadStarted = false;
  function loadCloud() {
    if (loadStarted) return;
    loadStarted = true;
    const url = 'pc/oude-kerk-' + (isMobile ? 'lite' : 'full') + '.bin?v=20261220b';
    fetch(url)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(buildFromBuffer)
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

  const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();
  const goalPos = new THREE.Vector3(), goalTarget = new THREE.Vector3();
  let fov = 50, goalFov = 50, first = true;
  const shift = [0, 0], goalShift = [0, 0];
  const cur = { assemble: 0, fall: 0, density: 0.14, opacity: 0 };
  let appear = 0; // fades the whole world in once the data has arrived

  function setGoal(name) {
    const st = STATES[name];
    if (!st.camera) return; // travel: keep the last camera goal
    const c = isMobile ? st.mobile : st.camera;
    goalPos.fromArray(c.pos);
    goalTarget.fromArray(c.target);
    goalFov = c.fov;
    goalShift[0] = c.shift[0]; goalShift[1] = c.shift[1];
  }

  const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
  let last = performance.now(), time = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (!reduceMotion) time += dt;

    const next = readState();
    if (next !== pageState) { pageState = next; setGoal(next); }
    const st = STATES[pageState];

    appear = points ? (reduceMotion ? 1 : damp(appear, 1, 1.5, dt)) : 0;
    if (reduceMotion) {
      cur.assemble = st.assemble; cur.fall = st.fall; cur.density = st.density; cur.opacity = st.opacity;
    } else {
      cur.assemble = damp(cur.assemble, st.assemble, 1.3, dt);
      cur.fall = damp(cur.fall, st.fall, 1.0, dt);
      cur.density = damp(cur.density, st.density, 2.0, dt);
      cur.opacity = damp(cur.opacity, st.opacity, 2.5, dt);
    }
    const op = cur.opacity * appear;
    const u = material.uniforms;
    u.uOpacity.value = op;
    u.uAssemble.value = cur.assemble;
    u.uFall.value = cur.fall;
    u.uDensity.value = cur.density;
    u.uTime.value = time;

    const vis = op < 0.01 ? 'hidden' : 'visible';
    canvas.style.visibility = vis;
    credit.style.visibility = vis;
    if (op < 0.01) return;

    if (first || reduceMotion) {
      camPos.copy(goalPos); camTarget.copy(goalTarget); fov = goalFov;
      shift[0] = goalShift[0]; shift[1] = goalShift[1];
      first = false;
    } else {
      camPos.x = damp(camPos.x, goalPos.x, 2.0, dt);
      camPos.y = damp(camPos.y, goalPos.y, 2.0, dt);
      camPos.z = damp(camPos.z, goalPos.z, 2.0, dt);
      camTarget.x = damp(camTarget.x, goalTarget.x, 2.4, dt);
      camTarget.y = damp(camTarget.y, goalTarget.y, 2.4, dt);
      camTarget.z = damp(camTarget.z, goalTarget.z, 2.4, dt);
      fov = damp(fov, goalFov, 2.0, dt);
      shift[0] = damp(shift[0], goalShift[0], 2.0, dt);
      shift[1] = damp(shift[1], goalShift[1], 2.0, dt);
    }

    // slow turn with native scroll (same scroll = same angle)
    if (points) points.rotation.y = reduceMotion ? 0 : (window.scrollY || 0) * 0.00012;

    camera.position.copy(camPos);
    camera.fov = fov;
    const W = stage.clientWidth, H = stage.clientHeight;
    camera.setViewOffset(W, H, -shift[0] * W, -shift[1] * H, W, H);
    camera.updateProjectionMatrix();
    camera.lookAt(camTarget);
    u.uScale.value = renderer.getPixelRatio() * H * 0.5;
    renderer.render(scene, camera);
  }
  setGoal('intro');
  requestAnimationFrame(frame);
})();
