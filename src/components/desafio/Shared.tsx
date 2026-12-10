import { CASOS } from "@/copy/desafio";

export const Label = ({ children }: { children: React.ReactNode }) => (
  <div className="label-row">
    <span className="frame-label"><span className="frame-label__dot" aria-hidden="true" />{children}</span>
  </div>
);

export const WhatsAppIcon = () => (
  <svg className="wa-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.18c-.24.68-1.4 1.3-1.94 1.38-.5.07-1.12.1-1.81-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.17-1.56-1.17-2.97 0-1.41.74-2.11 1-2.4.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.41-.07.65.49.24.57.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.15.31-.29.48-.14.17-.29.37-.42.5-.14.14-.28.29-.12.57.16.28.72 1.19 1.55 1.93 1.06.95 1.96 1.24 2.24 1.38.28.14.44.12.6-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.67.79 1.95.93.29.14.48.21.55.33.07.12.07.68-.17 1.36z" />
  </svg>
);

export const CasosCards = () => (
  <div className="result-cards">
    {CASOS.map((c) => (
      <figure className="result-card" key={c.e}>
        <div className="result-card__stars" aria-label="5 de 5 estrellas">★★★★★</div>
        <blockquote className="result-card__quote">“{c.q}”</blockquote>
        <figcaption className="result-card__brand">
          <img className="result-card__logo" src={`/logos/${c.l}`} alt="" width={44} height={44} loading="lazy" />
          <div>
            <p className="result-card__name">{c.e}</p>
            {c.p && <p className="result-card__handle">{c.p}</p>}
          </div>
        </figcaption>
      </figure>
    ))}
  </div>
);

/** Bloque "Tu anfitrión". `dark` cambia los colores para fondos oscuros. */
export const Host = ({ dark = false }: { dark?: boolean }) => (
  <div className="host">
    <div className="host__photo">
      <div className="photo-frame">
        <img className="photo-img" src="/matias.jpg" alt="Matías Randazzo dando una charla" width={800} height={1000} loading="lazy" decoding="async" />
        <div className="photo-badge"><strong>+15</strong><span>Años de experiencia</span></div>
      </div>
    </div>
    <div className="host__text">
      <h2 className={`section-title ${dark ? "section-title--light" : ""}`}>Soy Matías Randazzo</h2>
      <p>Soy <strong>Licenciado en Administración (UBA)</strong>, con posgrado en Costos y Gestión Empresarial. Hace más de 15 años ayudo a emprendedores y dueños de pymes de distintos rubros a ordenar sus números, profesionalizar la gestión y ganar más con lo que ya venden.</p>
      <p>Fui docente en la UCES y en la UBA, hoy soy panelista en Bravo TV y creé el Club del Costo para que cualquier emprendedor pueda tener sus números en orden.</p>
      <div className="host__facts">
        <div><strong>+15</strong><span>años</span></div>
        <div><strong>+10.000</strong><span>emprendedores</span></div>
        <div><strong>+500</strong><span>pymes</span></div>
      </div>
    </div>
  </div>
);

export const Footer = () => <footer className="site-footer"><p>Club del Costo · Matías Randazzo · © 2026</p></footer>;
