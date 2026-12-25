// Power OFF: pause only the looping animations (rings, globe, circuit lines, glows).
// Entrance animations are left alone, so panels that mount while OFF still appear.
let frozen = false;
let observer = null;

function pauseLoops() {
  if (!frozen || !document.getAnimations) return;
  document.getAnimations().forEach((anim) => {
    const iterations = anim.effect?.getTiming?.().iterations;
    if (iterations === Infinity && anim.playState === 'running') anim.pause();
  });
}

export function setStill(on) {
  frozen = on;
  if (on) {
    pauseLoops();
    // New panels can mount while OFF (e.g. switching tabs); freeze their loops too
    if (!observer) {
      observer = new MutationObserver(() => requestAnimationFrame(pauseLoops));
      observer.observe(document.body, { childList: true, subtree: true });
    }
  } else {
    observer?.disconnect();
    observer = null;
    if (document.getAnimations) {
      document.getAnimations().forEach((anim) => {
        if (anim.playState === 'paused') anim.play();
      });
    }
  }
}
