/* ================================================================
   CONTACT-SCREEN.JS – 2026-12-20 (Lionel: "le cadre Let's talk se met
   dans l'écran du téléphone, tout le temps au bon endroit")
   Puts the Contact card (#info15) exactly on the phone screen drawn in
   "15 tel couleur.webp", whatever the window size or the CSS crop
   (contain on desktop, cover on phones). When the screen would be too
   small to read, the image zooms gently onto the phone first.

   Screen measured in the image (1672 × 940 px): x 720–962, y 150–551.
   ================================================================ */
(function () {
  const img = document.getElementById('img15');
  const box = document.getElementById('info15');
  if (!img || !box) return;
  const card = box.querySelector('.info-card');
  if (!card) return;

  const NAT_W = 1672, NAT_H = 940;
  const SCREEN = { x: 720 / NAT_W, y: 150 / NAT_H, w: 242 / NAT_W, h: 401 / NAT_H };
  const INSET = 0.012; // keep a hair of black bezel visible
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function drawnImageRect(el) {
    // element box without our zoom, then object-fit / object-position: center
    const keep = el.style.transform;
    el.style.transform = 'none';
    const r = el.getBoundingClientRect();
    el.style.transform = keep;
    const fit = getComputedStyle(el).objectFit;
    const nw = el.naturalWidth || NAT_W, nh = el.naturalHeight || NAT_H;
    let s = fit === 'cover' ? Math.max(r.width / nw, r.height / nh)
          : fit === 'fill' ? null : Math.min(r.width / nw, r.height / nh);
    const dw = s === null ? r.width : nw * s;
    const dh = s === null ? r.height : nh * s;
    return { el: r, x: r.left + (r.width - dw) / 2, y: r.top + (r.height - dh) / 2, w: dw, h: dh };
  }

  function layout() {
    if (box.classList.contains('hidden')) {
      img.style.transform = '';
      card.removeAttribute('data-ready');
      return;
    }
    const d = drawnImageRect(img);
    const sw = SCREEN.w * d.w, sh = SCREEN.h * d.h;
    const cx = d.x + (SCREEN.x + SCREEN.w / 2) * d.w;
    const cy = d.y + (SCREEN.y + SCREEN.h / 2) * d.h;
    const vw = window.innerWidth, vh = window.innerHeight;
    const phone = vw <= 768;

    // zoom so the screen is readable: phone ≈ 66 % of the width (max 60 % of
    // the height); desktop at least 260 px wide (max 75 % of the height)
    let s = phone ? Math.min(0.66 * vw / sw, 0.6 * vh / sh)
                  : Math.min(Math.max(1, 260 / sw), 0.75 * vh / sh);
    s = Math.max(1, s);
    const tx = phone ? vw / 2 : cx, ty = phone ? vh * 0.48 : cy; // where the screen centre goes
    img.style.transformOrigin = (cx - d.el.left) + 'px ' + (cy - d.el.top) + 'px';
    img.style.transform = s === 1 && tx === cx && ty === cy ? '' :
      'translate(' + (tx - cx) + 'px,' + (ty - cy) + 'px) scale(' + s + ')';

    // card on the final screen, relative to the overlay box
    const o = box.getBoundingClientRect();
    const pad = INSET * sw * s;
    const w = sw * s - 2 * pad, h = sh * s - 2 * pad;
    card.style.setProperty('--sx', (tx - w / 2 - o.left) + 'px');
    card.style.setProperty('--sy', (ty - h / 2 - o.top) + 'px');
    card.style.setProperty('--sw', w + 'px');
    card.style.setProperty('--sh', h + 'px');
    card.setAttribute('data-ready', '');
  }

  img.style.transition = reduceMotion ? 'none' : 'transform 1.3s cubic-bezier(0.65, 0, 0.35, 1), filter 2.4s ease-in-out'; // filter: black and white -> colour (D34)
  new MutationObserver(() => requestAnimationFrame(layout))
    .observe(box, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', () => requestAnimationFrame(layout));
  if (!img.complete) img.addEventListener('load', layout);
  layout();
})();
