import { useCallback, useEffect, useRef, useState } from "react";

export interface Slide { art: string; step: string; title: string; body: React.ReactNode }

/** Carrusel deslizable con flechas, puntos y avance automático que se frena al tocarlo. */
const Carousel = ({ slides, label }: { slides: Slide[]; label: string }) => {
  const track = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const [cur, setCur] = useState(0);
  const curRef = useRef(0);

  const go = useCallback((i: number) => {
    const tr = track.current;
    if (!tr) return;
    const next = (i + slides.length) % slides.length;
    const el = tr.children[next] as HTMLElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tr.scrollTo({ left: el.offsetLeft - tr.offsetLeft, behavior: reduce ? "auto" : "smooth" });
  }, [slides.length]);

  const stop = useCallback(() => {
    if (timer.current !== null) { window.clearInterval(timer.current); timer.current = null; }
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer.current = window.setInterval(() => go(curRef.current + 1), 5000);
    return stop;
  }, [go, stop]);

  const onScroll = () => {
    const tr = track.current;
    if (!tr) return;
    const first = tr.children[0] as HTMLElement;
    const i = Math.round(tr.scrollLeft / (first.offsetWidth + 12));
    curRef.current = i;
    setCur(i);
  };

  const manual = (i: number) => { stop(); go(i); };

  return (
    <div className="car" aria-roledescription="carrusel" aria-label={label}>
      <div
        className="track"
        tabIndex={0}
        ref={track}
        onScroll={onScroll}
        onPointerDown={stop}
        onTouchStart={stop}
        onWheel={stop}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") manual(curRef.current + 1);
          if (e.key === "ArrowLeft") manual(curRef.current - 1);
        }}
      >
        {slides.map((s, i) => (
          <article className="slide" key={s.step} aria-label={`Paso ${i + 1} de ${slides.length}`}>
            <div className="art" dangerouslySetInnerHTML={{ __html: s.art }} />
            <div className="sbody">
              <span className="step">{s.step}</span>
              <h3>{s.title}</h3>
              {s.body}
            </div>
          </article>
        ))}
      </div>
      <div className="ctrl">
        <button className="nav prev" type="button" aria-label="Anterior" onClick={() => manual(curRef.current - 1)}>‹</button>
        <div className="dots">
          {slides.map((_, i) => (
            <button key={i} type="button" aria-label={`Paso ${i + 1}`} aria-current={i === cur} onClick={() => manual(i)} />
          ))}
        </div>
        <button className="nav next" type="button" aria-label="Siguiente" onClick={() => manual(curRef.current + 1)}>›</button>
      </div>
    </div>
  );
};

export default Carousel;
