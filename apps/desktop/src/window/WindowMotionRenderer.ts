export function installWindowMotionRenderer(
  subscribe: (listener: (motion: unknown) => void) => () => void,
): () => void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Map<HTMLElement, Animation>();
  const stop = () => {
    for (const animation of active.values()) animation.cancel();
    active.clear();
  };
  const unsubscribe = subscribe((motion) => {
    if (reduced.matches || document.hidden) {
      stop();
      return;
    }
    if (typeof motion !== "object" || motion === null) return;
    if ("reset" in motion && motion.reset === true) {
      stop();
      return;
    }
    if (!("x" in motion) || !("y" in motion)) return;
    if (typeof motion.x !== "number" || typeof motion.y !== "number") return;
    if (!Number.isFinite(motion.x) || !Number.isFinite(motion.y)) return;
    const x = Math.max(-8, Math.min(8, -motion.x * 0.3));
    const y = Math.max(-5, Math.min(5, -motion.y * 0.2));
    const skew = Math.max(-0.6, Math.min(0.6, -motion.x * 0.025));
    if (x === 0 && y === 0) return;
    for (const [element, animation] of active) {
      if (!element.isConnected) {
        animation.cancel();
        active.delete(element);
      }
    }
    // The OS owns the outer frame; only the two app surfaces flex inside it.
    for (const element of document.querySelectorAll<HTMLElement>(
      '[data-slot="sidebar-inset"], [data-app-sidebar]',
    )) {
      const current = getComputedStyle(element).transform;
      active.get(element)?.cancel();
      const transform = (amount: number) =>
        `translate(${x * amount}px, ${y * amount}px) skewX(${skew * amount}deg)`;
      const animation = element.animate(
        [
          { transform: current, offset: 0 },
          { transform: transform(1), offset: 0.12 },
          { transform: transform(-0.32), offset: 0.4 },
          { transform: transform(0.12), offset: 0.65 },
          { transform: "none", offset: 1 },
        ],
        { duration: 460, easing: "ease-out" },
      );
      active.set(element, animation);
      animation.onfinish = () => {
        if (active.get(element) === animation) active.delete(element);
      };
    }
  });
  const visibility = () => {
    if (document.hidden) stop();
  };
  reduced.addEventListener("change", stop);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    unsubscribe();
    stop();
    reduced.removeEventListener("change", stop);
    document.removeEventListener("visibilitychange", visibility);
  };
}
