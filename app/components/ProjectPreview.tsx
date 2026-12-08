import { useEffect, useRef, useState } from "react";
import { projects, projectsById, type ProjectId } from "~/data/projects";

const OFFSET = 22;
const EDGE = 16;

/**
 * A card that follows the cursor over any element with `data-preview="<project id>"`.
 * Fine pointers only. Decorative (aria-hidden): every fact in it is also in the page.
 * Position is written to the DOM directly so pointer moves never re-render React.
 */
export function ProjectPreview() {
  const [projectId, setProjectId] = useState<ProjectId | null>(null);
  const [visible, setVisible] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let tx = 0, ty = 0, x = 0, y = 0;
    let raf = 0;
    let last = 0;
    let shown = false;
    let lastX = -1, lastY = -1;

    const place = (cx: number, cy: number) => {
      const w = card.offsetWidth || 300;
      const h = card.offsetHeight || 320;
      let nx = cx + OFFSET;
      let ny = cy + OFFSET;
      const flip = nx + w > window.innerWidth - EDGE;
      if (flip) nx = cx - OFFSET - w;
      // the card grows out of the corner nearest the cursor
      card.dataset.side = flip ? "left" : "right";
      if (ny + h > window.innerHeight - EDGE) ny = Math.max(EDGE, window.innerHeight - EDGE - h);
      tx = nx;
      ty = ny;
    };

    const paint = () => {
      card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    };

    const loop = (now: number) => {
      // 20% of the way per 60Hz frame, scaled by real frame time so 120Hz screens don't run fast
      const dt = last ? Math.min(64, now - last) : 16.7;
      last = now;
      const k = reduceMotion.matches ? 1 : 1 - Math.pow(0.8, dt / 16.7);
      x += (tx - x) * k;
      y += (ty - y) * k;
      paint();
      raf = shown && (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) ? requestAnimationFrame(loop) : 0;
      if (!raf) last = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    // A tooltip inside a row (the link destination) takes over from the card
    const previewTarget = (el: EventTarget | null) => {
      const node = el as Element | null;
      if (node?.closest?.(".tip")) return null;
      return node?.closest?.<HTMLElement>("[data-preview]") ?? null;
    };

    const show = (id: string, cx: number, cy: number) => {
      if (!(id in projectsById)) return;
      setProjectId(id as ProjectId);
      place(cx, cy);
      if (!shown) {
        x = tx;
        y = ty;
        paint();
      }
      shown = true;
      setVisible(true);
      kick();
    };
    const hide = () => {
      shown = false;
      setVisible(false);
    };

    const onOver = (e: PointerEvent) => {
      if (!finePointer.matches || e.pointerType === "touch") return;
      const t = previewTarget(e.target);
      if (t) show(t.dataset.preview!, e.clientX, e.clientY);
      else if (shown) hide();
    };
    const onOut = (e: PointerEvent) => {
      const from = previewTarget(e.target);
      if (from && previewTarget(e.relatedTarget) !== from) hide();
    };
    const onMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (!shown) return;
      place(e.clientX, e.clientY);
      kick();
    };
    // The page can scroll under a still cursor: re-check what is under it
    const onScroll = () => {
      if (!shown || lastX < 0) return;
      const t = previewTarget(document.elementFromPoint(lastX, lastY));
      if (t) show(t.dataset.preview!, lastX, lastY);
      else hide();
    };

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("click", hide);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("blur", hide);

    // Warm the screenshots once the page is idle
    const warm = () => {
      for (const p of projects) if (p.image) new Image().src = p.image;
    };
    // Safari has no requestIdleCallback
    const hasIdle = typeof window.requestIdleCallback === "function";
    const idle = hasIdle ? window.requestIdleCallback(warm, { timeout: 2500 }) : setTimeout(warm, 1200);

    return () => {
      cancelAnimationFrame(raf);
      if (hasIdle) window.cancelIdleCallback(idle as number);
      else clearTimeout(idle);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("click", hide);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("blur", hide);
    };
  }, []);

  const p = projectId ? projectsById[projectId] : null;

  return (
    <div ref={cardRef} className={`preview${visible ? " is-visible" : ""}`} aria-hidden="true">
      <div className="preview__card">
        <div className="preview__media">
          {p?.image ? (
            <img src={p.image} alt="" width={1600} height={1000} />
          ) : p?.repo ? (
            <div className="term">
              <div className="term__bar">
                <i />
                <i />
                <i />
              </div>
              <div className="term__line">
                <b>$</b> git clone github.com/kartikayshukla17/{p.repo}
              </div>
              <div className="term__line">
                <b>$</b> cd {p.repo}
              </div>
              <div className="term__line term__line--dim">Cloning into ‘{p.repo}’…</div>
            </div>
          ) : null}
        </div>
        <div className="preview__body">
          <p className="preview__title">{p?.title}</p>
          <p className="preview__desc">{p?.description}</p>
          <p className="preview__tech">{p?.tech.join(" · ")}</p>
        </div>
      </div>
    </div>
  );
}
