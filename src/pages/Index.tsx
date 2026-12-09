import RegistrationForm from "@/components/RegistrationForm";
import Reveal from "@/components/Reveal";
import VslSlot from "@/components/VslSlot";
import StickyCta from "@/components/StickyCta";
import { TopbarCountdown } from "@/components/TopbarCountdown";
import { LANDING_VSL, CLASS_SHORT_DATE } from "@/config";
import { GIFTS } from "@/copy/gifts";
import { HERO_VARIANTS, type HeroVariantId } from "@/copy/heroVariants";

// Estructura de la landing: la misma de clase-b2b (la validada), bloque por bloque.
//   Topbar -> Hero -> Botón y chips -> Registro -> Regalos -> En la clase ->
//   El experto -> Casos de éxito -> Para quién es -> Cierre -> Pie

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

const CtaButton = ({ children }: { children: React.ReactNode }) => (
  <a href="#registro" className="cta-button cta-button--block">
    {children}
    <span aria-hidden="true">→</span>
  </a>
);

const Topbar = () => (
  <header className="topbar">
    <TopbarCountdown />
  </header>
);

/* ---------- 1. Hero ---------- */
const Hero = ({ variant }: { variant: HeroVariantId }) => {
  const title = HERO_VARIANTS[variant];
  return (
  <div className="zone__part zone__part--hero hero">
    <div className="wrap wrap--narrow text-center">
      <Reveal>
        <h1 className="hero__title">
          {title.before}{" "}
          <span className="u-blue">{title.highlight}</span>{" "}
          {title.after}
        </h1>
      </Reveal>

      <Reveal delay={80}>
        <p className="hero__sub">
          Son los pasos que apliqué con más de 450 clientes pymes y empresas.
          En esta clase en vivo te muestro dónde se te está yendo la
          rentabilidad y te regalo todo para recuperarla por tu cuenta.
        </p>
        <span className="alert-pill">
          Atención: mirá el video antes de avanzar
        </span>
      </Reveal>

      <Reveal delay={140}>
        <div className="hero__video">
          <VslSlot
            playerId={LANDING_VSL.playerId}
            videoId={LANDING_VSL.videoId}
            label="VSL de la landing"
          />
        </div>
      </Reveal>
    </div>
  </div>
  );
};

/* ---------- 2. Botón y chips ---------- */
const CTAAndPills = () => (
  <div className="zone__part">
    <div className="wrap wrap--narrow text-center">
      <div className="hero__cta">
        <CtaButton>Quiero reservar mi lugar</CtaButton>
      </div>
      <div className="chips">
        <span className="chip">
          <span aria-hidden="true">📅</span> {CLASS_SHORT_DATE}
        </span>
        <span className="chip">
          <span aria-hidden="true">🕖</span> 19hs
        </span>
        <span className="chip">
          <span aria-hidden="true">💻</span> Gratis y en vivo
        </span>
      </div>
      <p className="hero__note">
        Sin vender más ni subir precios: ganás más con lo que ya vendés.
      </p>
    </div>
  </div>
);

/* ---------- 3. Registro ---------- */
const FormSection = () => (
  <div id="registro" className="zone__part">
    <div className="wrap wrap--narrow">
      <RegistrationForm />
    </div>
  </div>
);

/* ---------- 4. Los regalos ---------- */
const GiftsSection = () => (
  <section className="block block--light">
    <div className="wrap">
      <div className="label-row">
        <Label>Los regalos</Label>
      </div>
      <Reveal className="section-head">
        <p className="antetitulo antetitulo--big">todo esto te lo llevás gratis asistiendo a la clase ↓</p>
        <h2 className="section-title section-title--sm">
          Las tres herramientas que van a hacer que incrementes entre un 5 y
          un 15% tu rentabilidad
        </h2>
      </Reveal>

      <div className="card-grid">
        {GIFTS.map((g, i) => (
          <Reveal key={g.title} delay={i * 80}>
            <article className="info-card">
              <span className="tag-free">Gratis</span>
              <span className="info-card__num">0{i + 1}</span>
              <p className="info-card__pain">“{g.pain}”</p>
              <h3 className="info-card__title">{g.title}</h3>
              <p className="info-card__body">{g.body}</p>
            </article>
          </Reveal>
        ))}
      </div>

      <Reveal className="section-cta">
        <CtaButton>Quiero mi lugar gratis</CtaButton>
      </Reveal>
    </div>
  </section>
);

/* ---------- 5. En la clase (línea de tiempo) ---------- */
const TrainingSection = () => (
  <section className="block block--dark">
    <div className="wrap wrap--narrow">
      <div className="label-row">
        <Label>En la clase</Label>
      </div>
      <Reveal className="section-head">
        <p className="antetitulo antetitulo--light">de la duda a los números ↓</p>
        <h2 className="section-title section-title--light">
          Tres problemas que vas a resolver en vivo
        </h2>
      </Reveal>

      <div className="timeline">
        <Reveal>
          <div className="timeline__item">
            <span className="timeline__num">1</span>
            <div className="timeline__card">
              <p>
                <span className="timeline-hl">Primero, costos y precios.</span>{" "}
                Dejás de fijar precios con una rentabilidad que en realidad es
                otra, por los costos ocultos que vas a empezar a detectar. Eso
                te permite decidir qué hacer con esos costos: absorberlos,
                trasladarlos, o asumir un menor margen y trabajar con productos
                de mayor margen.
              </p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={90}>
          <div className="timeline__item">
            <span className="timeline__num">2</span>
            <div className="timeline__card">
              <p>
                <span className="timeline-hl">Segundo, rentabilidad.</span>{" "}
                El problema es no saber cuál es la rentabilidad real de tu
                empresa. Vas a ver el paso a paso y el método correcto para
                calcularla bien, y tomar decisiones para incrementarla.
              </p>
            </div>
          </div>
        </Reveal>
        <Reveal delay={180}>
          <div className="timeline__item">
            <span className="timeline__num">3</span>
            <div className="timeline__card">
              <p>
                <span className="timeline-hl">Y tercero, cash flow.</span>{" "}
                El problema es llegar a fin de mes con las cuentas en rojo y no
                tener claridad de los próximos meses: si vas a poder pagar
                cheques, aguinaldos y sueldos, o si vas a necesitar un
                préstamo. Con tus saldos a la vista, podés pedir un préstamo
                en vez de girar en descubierto, o mover fechas de pago, y
                decidir con anticipación.
              </p>
            </div>
          </div>
        </Reveal>
      </div>

      <Reveal className="section-cta">
        <CtaButton>Quiero mi lugar gratis</CtaButton>
      </Reveal>
    </div>
  </section>
);

/* ---------- 6. El experto ---------- */
const HostSection = () => (
  <section className="block block--light">
    <div className="wrap">
      <div className="label-row">
        <Label>El experto</Label>
      </div>
      <div className="host">
        <Reveal className="host__photo">
          <div className="photo-frame">
            <img
              className="photo-img"
              src="/matias.jpg"
              alt="Matías Randazzo dando una charla sobre costos y rentabilidad"
              width={800}
              height={1000}
              loading="lazy"
              decoding="async"
            />
            <div className="photo-badge">
              <strong>+15</strong>
              <span>Años de experiencia</span>
            </div>
          </div>
        </Reveal>

        <Reveal className="host__text" delay={80}>
          <p className="antetitulo">tu anfitrión →</p>
          <h2 className="section-title">Soy Matías Randazzo</h2>
          <p>
            Soy <strong>Licenciado en Administración (UBA)</strong>, con
            posgrado en Costos y Gestión Empresarial. Hace más de 15 años
            asesoro a empresarios y dueños de PyMEs de distintos rubros para
            que profesionalicen la gestión de su empresa e incrementen su
            rentabilidad. En ese camino asesoré a más de 450 pymes y empresas.
            Fui docente en la UCES y en la UBA, y hoy soy panelista en Bravo
            TV.
          </p>
          <p>
            Vi una y otra vez la misma realidad, con alta o con baja
            inflación: dueños de empresas que ya vendían bien, tenían equipo y
            movimiento, pero llevaban los números con intuición, sin
            profesionalizar. Empresas familiares, grandes, medianas y chicas:
            todas con el mismo quilombo.
          </p>
          <p>
            No importa el tamaño ni la cantidad de personas: si no manejan
            estos tres pilares (costos y precios, rentabilidad y cash flow)
            terminan con la caja en rojo o sin rentabilidad. Por eso hago esta
            clase.
          </p>
        </Reveal>
      </div>
    </div>
  </section>
);

/* ---------- 7. Casos de éxito ---------- */
// Testimonios de clientes. El de Noly está redactado a partir de lo que informó el equipo.
const cases = [
  {
    company: "Noly Argentina",
    person: "",
    logo: "/logos/noly.jpg",
    quote:
      "Estamos muy agradecidos por el trabajo en costos que hicieron y por el aumento de rentabilidad que logramos.",
  },
  {
    company: "Romipack",
    person: "Jesica Korn",
    logo: "/logos/romipack.jpg",
    quote:
      "Hicieron un excelente trabajo en costos en todos nuestros productos que nos permitieron tomar acciones para llegar a nuevos clientes siendo rentables.",
  },
  {
    company: "Franquicia de Mi gusto",
    person: "Matias Bruno",
    logo: "/logos/migusto.jpg",
    quote:
      "Ganamos mucha claridad a la hora de ver la rentabilidad por canal y también rentabilidad a nivel empresa.",
  },
  {
    company: "VM Global Store",
    person: "Marco Mariña",
    logo: "/logos/vmglobal.jpg",
    quote:
      "Gracias al método pude identificar fugas y recuperé dinero que ni siquiera sabía que estaba perdiendo. Fue un antes y un después para la rentabilidad de la empresa.",
  },
  {
    company: "Rudolf",
    person: "Tomás Ferrari",
    logo: "/logos/rudolf.jpg",
    quote:
      "Con Matías trabajamos con los costos y precios, comisiones de pasarelas de pagos, y estados de resultados para saber realmente cuánta rentabilidad nos dejaba cada medio de cobro.",
  },
  {
    company: "Climatización HD",
    person: "Diego Hirschfeld",
    logo: "/logos/climatizacionhd.jpg",
    quote:
      "Éramos muy buenos evaluando lo que pasó, pero con lo que trabajamos con Matías ahora podemos proyectar a futuro. Esta nueva economía nos obliga a ser mejores empresarios y el MEG fue clave para la profesionalización de nuestras finanzas.",
  },
];

const CasesSection = () => (
  <section className="block block--dark">
    <div className="wrap">
      <div className="label-row">
        <Label>Casos de éxito</Label>
      </div>
      <Reveal className="section-head">
        <h2 className="section-title section-title--light">
          Empresas que ya incrementaron su rentabilidad
        </h2>
      </Reveal>
      <div className="result-cards">
        {cases.map((c, i) => (
          <Reveal key={c.company} delay={(i % 3) * 80}>
            <figure className="result-card">
              <div className="result-card__stars" aria-label="5 de 5 estrellas">
                ★★★★★
              </div>
              <blockquote className="result-card__quote">“{c.quote}”</blockquote>
              <figcaption className="result-card__brand">
                <img
                  className="result-card__logo"
                  src={c.logo}
                  alt=""
                  width={44}
                  height={44}
                  loading="lazy"
                  decoding="async"
                />
                <div>
                  <p className="result-card__name">{c.company}</p>
                  {c.person && <p className="result-card__handle">{c.person}</p>}
                </div>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
      <Reveal className="section-cta">
        <CtaButton>Quiero mi lugar gratis</CtaButton>
      </Reveal>
    </div>
  </section>
);

/* ---------- 8. Para quién es ---------- */
const yes = [
  "Tu empresa funciona y vendés, pero sentís que podría funcionar mejor",
  "Laburás todo el día y por lo que trabajás debería quedarte más plata",
  "Querés profesionalizar la gestión de tu empresa",
  "Querés dejar de decidir con intuición y decidir con información",
];
const no = [
  "Todavía no tenés un negocio funcionando o no estás facturando",
  "Estás arrancando y tu único problema son los primeros clientes",
  "Llevás todo en un cuaderno, sin ningún sistema",
  "No querés trabajar sobre números reales",
];

const AudienceList = ({ items, mark }: { items: string[]; mark: "yes" | "no" }) => (
  <ul className="audience-list">
    {items.map((t) => (
      <li key={t} className="audience-item">
        <span className={`audience-mark audience-mark--${mark}`} aria-hidden="true">
          {mark === "yes" ? "✓" : "✕"}
        </span>
        <span>{t}</span>
      </li>
    ))}
  </ul>
);

const AudienceSection = () => (
  <section className="block block--light block--tint">
    <div className="wrap">
      <div className="label-row">
        <Label>Para quién es</Label>
      </div>
      <Reveal className="section-head">
        <h2 className="section-title">
          Con la empresa que tenés, deberías llevarte más plata
        </h2>
      </Reveal>
      <div className="card-grid card-grid--2">
        <Reveal>
          <div className="audience audience--yes">
            <h3 className="audience__title">Esta clase es para vos si…</h3>
            <AudienceList items={yes} mark="yes" />
          </div>
        </Reveal>
        <Reveal delay={90}>
          <div className="audience audience--no">
            <h3 className="audience__title">No es para vos si…</h3>
            <AudienceList items={no} mark="no" />
          </div>
        </Reveal>
      </div>
      <Reveal className="section-cta">
        <CtaButton>Quiero mi lugar gratis</CtaButton>
      </Reveal>
    </div>
  </section>
);

/* ---------- 9. Cierre ---------- */
const ClosingSection = () => (
  <section className="block block--blue block--closing">
    <div className="wrap wrap--narrow text-center">
      <div className="label-row">
        <Label>Tu lugar</Label>
      </div>
      <Reveal>
        <p className="antetitulo antetitulo--light">último paso ↓</p>
        <h2 className="closing__title">
          Tu empresa no necesita vender más. Necesita{" "}
          <span className="u-blue">ganar más con lo que ya vende.</span>
        </h2>
        <p className="closing__text">
          Empezá el año que viene con una base sólida: números claros y la
          caja ordenada, antes de que tu competencia te gane mercado y puntos
          de rentabilidad.
        </p>
        <div className="closing__cta">
          <CtaButton>Quiero reservar mi lugar</CtaButton>
        </div>
        <p className="closing__sub">Registrate en menos de 30 segundos.</p>
      </Reveal>
    </div>
  </section>
);

const Index = ({ variant = 1 }: { variant?: HeroVariantId }) => (
  <div id="top" className="page has-sticky">
    <Topbar />
    <main>
      <section className="block block--dark zone">
        <Hero variant={variant} />
        <CTAAndPills />
        <FormSection />
      </section>
      <GiftsSection />
      <TrainingSection />
      <HostSection />
      <CasesSection />
      <AudienceSection />
      <ClosingSection />
    </main>
    <footer className="site-footer">
      <p>© 2026 · Todos los derechos reservados</p>
    </footer>
    <StickyCta />
  </div>
);

export default Index;
