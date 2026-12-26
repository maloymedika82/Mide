export function installTypingReveal(): void {
  if (!CSS.highlights || typeof Highlight === "undefined") return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const entries = new Map<string, { range: Range; start: number; color: string }>();
  let frame = 0;
  let sequence = 0;
  const style = document.createElement("style");
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const name of entries.keys()) CSS.highlights.delete(name);
    entries.clear();
    style.textContent = "";
  };
  const tick = (now: number) => {
    frame = 0;
    const rules: string[] = [];
    for (const [name, item] of entries) {
      const progress = Math.min(1, (now - item.start) / 220);
      if (progress >= 1 || !item.range.startContainer.isConnected || item.range.collapsed) {
        CSS.highlights.delete(name);
        entries.delete(name);
      } else {
        const opacity = 25 + 75 * (1 - (1 - progress) ** 3);
        rules.push(
          `::highlight(${name}) { color: color-mix(in srgb, ${item.color} ${opacity}%, transparent); }`,
        );
      }
    }
    style.textContent = rules.join("\n");
    if (entries.size) frame = requestAnimationFrame(tick);
  };
  document.addEventListener("input", (event) => {
    if (!(event instanceof InputEvent) || event.isComposing || event.inputType !== "insertText")
      return;
    if (!event.data || reduced.matches || document.hidden) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches('.ProseMirror[contenteditable="true"]'))
      return;
    const selection = document.getSelection();
    if (!selection?.isCollapsed || !selection.focusNode || !target.contains(selection.focusNode))
      return;
    const node = selection.focusNode;
    const end = selection.focusOffset;
    if (node.nodeType !== Node.TEXT_NODE || end < event.data.length) return;
    const range = document.createRange();
    range.setStart(node, end - event.data.length);
    range.setEnd(node, end);
    if (range.toString() !== event.data) return;
    if (entries.size >= 32) clear();
    if (!style.isConnected) document.head.append(style);
    const name = `maloy-typing-${sequence++ % 100000}`;
    CSS.highlights.set(name, new Highlight(range));
    entries.set(name, {
      range,
      start: performance.now(),
      color: getComputedStyle(node.parentElement!).color,
    });
    if (!frame) tick(performance.now());
  });
  document.addEventListener("beforeinput", (event) => {
    if (event instanceof InputEvent && event.inputType !== "insertText") clear();
  });
  document.addEventListener("compositionstart", clear);
  document.addEventListener("selectionchange", () => {
    if (!document.getSelection()?.isCollapsed) clear();
  });
  document.addEventListener("visibilitychange", clear);
  reduced.addEventListener("change", clear);
  window.addEventListener("pagehide", clear);
}
