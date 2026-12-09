import { useEffect, useLayoutEffect, useState } from "react";
import Reveal from "@/components/Reveal";
import VslSlot from "@/components/VslSlot";
import { openCalendarPopup } from "@/lib/calendar";
import { tagWhatsappClick } from "@/lib/crm";
import { trackCalendarClick, trackWhatsappClick } from "@/lib/pixel";
import { THANKS_VSL, WHATSAPP_COMMUNITY_URL, CLASS_DATE_LABEL, CLASS_TIME_LABEL } from "@/config";

// Estructura de la thank you: la misma de clase-b2b, bloque por bloque.
//   Header -> Confirmación -> Video -> Los regalos -> Agendá la clase -> Cierre -> Pie

const WhatsAppIcon = () => (
  <svg className="wa-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.18c-.24.68-1.4 1.3-1.94 1.38-.5.07-1.12.1-1.81-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.17-1.56-1.17-2.97 0-1.41.74-2.11 1-2.4.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.41-.07.65.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.15.31-.29.48-.14.17-.29.37-.42.5-.14.14-.28.29-.12.57.16.28.72 1.19 1.55 1.93 1.06.95 1.96 1.24 2.24 1.38.28.14.44.12.6-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.67.79 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z" />
  </svg>
);

const Label = ({
  children,
  proof = false,
}: {
  children: React.ReactNode;
  proof?: boolean;
}) => (
  <span className={`frame-label ${proof ? "frame-label--proof" : ""}`}>
    <span className="frame-label__dot" aria-hidden="true" />
    {children}
  </span>
);

interface ThankYouPageProps {
  /** true: ruta calificada (/gracias). false: ruta no calificada (/gracias-nc). */
  qualified: boolean;
}

const ThankYouPage = ({ qualified }: ThankYouPageProps) => {
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  // La navegación desde el formulario conserva el scroll de la landing.
  // Reiniciarlo antes de pintar evita abrir la confirmación a mitad de página.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [qualified]);

  // La thank you no debe indexarse en buscadores.
  useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", "noindex, nofollow");
  }, []);

  const onWhatsapp = async (event: React.MouseEvent) => {
    event.preventDefault();
    if (opening) return;
    setOpening(true);
    setError("");
    try {
      const url = await tagWhatsappClick();
      trackWhatsappClick(qualified);
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Intentá nuevamente.");
    } finally { setOpening(false); }
  };

  const onCalendar = () => {
    trackCalendarClick(qualified);
    openCalendarPopup();
  };

  const whatsappProps = {
    href: WHATSAPP_COMMUNITY_URL,
    target: "_blank",
    "aria-disabled": opening,
    rel: "noopener noreferrer",
    onClick: onWhatsapp,
  };

  return (
    <div id="top" className="page">
      {/* Barra superior: solo el botón de WhatsApp */}
      <header className="topbar topbar--slim">
        <a {...whatsappProps} className="wa-button wa-button--small">
          <WhatsAppIcon />
          Entrar al grupo de WhatsApp
        </a>
      </header>

      <main>
        {error && <p role="alert" className="text-center">{error}</p>}
        {opening && <p role="status" className="text-center">Abriendo el grupo…</p>}
        <section className="block block--dark zone zone--ty">
        {/* Bloque 1 — Confirmación */}
        <div className="zone__part zone__part--hero hero">
          <div className="wrap wrap--narrow text-center">
            <Reveal>
              <h1 className="hero__title hero__title--sm ty-alert">
                No cierres esta página
              </h1>
            </Reveal>
          </div>
        </div>

        {/* Bloque 2 — Video */}
        <div className="zone__part">
          <div className="wrap wrap--narrow text-center">
            <Reveal>
              <h2 className="section-title section-title--light">
                Video obligatorio{" "}
                <span className="ty-highlight">para acceder a la clase</span>{" "}
                (45 segundos)
              </h2>
            </Reveal>
            <Reveal delay={80}>
              <div className="hero__video">
                <VslSlot
                  playerId={THANKS_VSL.playerId}
                  videoId={THANKS_VSL.videoId}
                  label="VSL de la thank you page"
                />
              </div>
            </Reveal>
            <Reveal delay={140}>
              <div className="ty-cta">
                <a {...whatsappProps} className="wa-button">
                  <WhatsAppIcon />
                  Entrar al grupo de WhatsApp
                </a>
              </div>
              <p className="ty-micro">
                Entrá al grupo para recibir el acceso a la clase.
              </p>
            </Reveal>
          </div>
        </div>
        </section>

        {/* Bloque 4 — Calendario */}
        <section className="block block--light block--tint" id="agendar">
          <div className="wrap wrap--narrow">
            <Reveal>
              <div className="calendar-card">
                <Label>Segundo paso</Label>
                <h2 className="section-title">Agendá la clase</h2>
                <p className="section-sub">
                  {CLASS_DATE_LABEL}, {CLASS_TIME_LABEL} (ARG). Un click y queda
                  guardada con recordatorio.
                </p>
                <button
                  type="button"
                  className="cta-button cta-button--block"
                  onClick={onCalendar}
                >
                  Agregar a Google Calendar
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Bloque 5 — Cierre */}
        <section className="block block--blue block--closing">
          <div className="wrap wrap--narrow text-center">
            <Reveal>
              <div className="label-row">
                <Label>Nos vemos ahí</Label>
              </div>
              <p className="antetitulo antetitulo--light">todo listo ↓</p>
              <h2 className="closing__title">
                Nos vemos el{" "}
                <span className="ty-highlight">{CLASS_DATE_LABEL.toLowerCase()}</span> a las{" "}
                <span className="ty-highlight">{CLASS_TIME_LABEL}</span> (ARG)
              </h2>
              <p className="closing__text">
                Es en vivo y no queda grabada.
              </p>
              <div className="closing__cta">
                <a {...whatsappProps} className="wa-button">
                  <WhatsAppIcon />
                  Entrar al grupo de WhatsApp
                </a>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <p>© 2026 · Todos los derechos reservados</p>
      </footer>
    </div>
  );
};

export default ThankYouPage;
