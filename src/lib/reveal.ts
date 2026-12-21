/** Revela o elemento ao entrar na tela (transform/opacity). Sem IntersectionObserver ou com
 *  prefers-reduced-motion, o elemento já nasce visível. */
export function reveal(node: HTMLElement, once = true) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    node.classList.add("in");
    return {};
  }
  node.classList.add("will-reveal");
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        node.classList.add("in");
        if (once) io.disconnect();
      }
    }
  }, { threshold: 0.18 });
  io.observe(node);
  return { destroy: () => io.disconnect() };
}

/** Chama `onEnter` uma vez quando o elemento aparece (ou na hora, sem animação). */
export function whenVisible(node: HTMLElement, onEnter: () => void) {
  if (!("IntersectionObserver" in window)) { onEnter(); return {}; }
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { onEnter(); io.disconnect(); }
  }, { threshold: 0.3 });
  io.observe(node);
  return { destroy: () => io.disconnect() };
}
