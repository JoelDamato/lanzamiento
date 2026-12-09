import { useEffect, useState } from "react";

// Lugares donde ya hay un botón o el formulario a la vista: ahí la barra se esconde.
const HIDE_WHEN_VISIBLE = "#registro, .hero__cta, .section-cta, .closing__cta";

/**
 * Barra fija inferior con el botón de reserva (solo se ve en celular).
 * Aparece cuando el visitante pasó el primer botón y se esconde cuando
 * hay un botón de la página o el formulario a la vista, para no duplicar
 * botones ni tapar los campos.
 */
const StickyCta = () => {
  const [pastHero, setPastHero] = useState(false);
  const [covered, setCovered] = useState(false);

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll(HIDE_WHEN_VISIBLE));
    if (!targets.length) return;
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        setCovered(visible.size > 0);
      },
      { threshold: 0.1 },
    );
    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, []);

  const show = pastHero && !covered;

  return (
    <div
      className={`sticky-cta ${show ? "sticky-cta--show" : ""}`}
      aria-hidden={!show}
    >
      <a
        href="#registro"
        className="cta-button cta-button--block"
        tabIndex={show ? 0 : -1}
      >
        Quiero reservar mi lugar
        <span aria-hidden="true">→</span>
      </a>
    </div>
  );
};

export default StickyCta;
