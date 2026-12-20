/* ================================================================
   SCROLL.JS — Lenis Smooth Scroll
   
   ► Modifier la vitesse : lerp (0.05 = très lent, 0.15 = rapide)
   ================================================================ */

// 2026-12-20 (D9): no wheel smoothing when the visitor asks for reduced motion
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const lenis = new Lenis({
  lerp: 0.08,           // Fluidité du smooth scroll
  smoothWheel: !prefersReducedMotion,    // Lissage molette
  wheelMultiplier: 1,   // Vitesse molette (augmenter si trop lent)
  touchMultiplier: 2,   // Vitesse tactile mobile
});

// Exposer globalement pour que video.js puisse bloquer/débloquer le scroll
// pendant la lecture des vidéos 5 / 7 / 9.
window.lenisInstance = lenis;

// Synchroniser Lenis avec GSAP (obligatoire pour ScrollTrigger)
gsap.ticker.add((time) => {
  lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

// Mettre à jour ScrollTrigger à chaque frame Lenis
lenis.on('scroll', ScrollTrigger.update);

