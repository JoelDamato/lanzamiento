import Carousel, { type Slide } from "@/components/desafio/Carousel";
import DesafioForm from "@/components/desafio/DesafioForm";
import { CasosCards, Footer, Host, Label } from "@/components/desafio/Shared";
import Reveal from "@/components/Reveal";
import StickyCta from "@/components/StickyCta";
import { TEMAS } from "@/copy/desafio";
import { LANDING_ART } from "@/copy/desafioArt";

const SLIDES: Slide[] = [
  { art: LANDING_ART[0], step: "Paso 1", title: "Agendá la fecha", body: <p>Guardá el jueves 17 de diciembre a las 19 hs en tu calendario. Es en vivo y no queda grabado.</p> },
  {
    art: LANDING_ART[1], step: "Paso 2", title: "Recibí los 3 regalos",
    body: (
      <ul>
        <li>App de rentabilidad: costo, precio y cuánto te deja cada producto.</li>
        <li>Calculadora de punto de equilibrio, con tu sueldo incluido.</li>
        <li>Estado de resultados simple para ver cuánto ganaste.</li>
      </ul>
    ),
  },
  { art: LANDING_ART[2], step: "Paso 3", title: "Asistí al desafío en vivo", body: <p>Te muestro el paso a paso claro para saber qué trabajar y ordenar los números de tu negocio.</p> },
  { art: LANDING_ART[3], step: "Paso 4", title: "Empezá a aplicar", body: <p>Con los números ordenados, tenés tu negocio listo para tomar decisiones y hacerlo crecer.</p> },
];

const Cta = ({ children, className }: { children: React.ReactNode; className: string }) => (
  <div className={className}>
    <a href="#registro" className="cta-button cta-button--block">{children}<span aria-hidden="true">→</span></a>
  </div>
);

const Desafio = () => (
  <div id="top" className="page has-sticky">
    <header className="topbar">
      <div className="countdown">
        <span className="countdown__dot" style={{ background: "#22c55e" }} />
        <span className="countdown__label">Gratis y en vivo · Jueves 17/12 · 19 hs</span>
      </div>
    </header>

    <main>
      <section className="block block--dark zone">
        <div className="zone__part zone__part--hero hero">
          <div className="wrap wrap--narrow text-center">
            <Reveal>
              <div className="label-row"><span className="frame-label"><span className="frame-label__dot" aria-hidden="true" />Desafío de Organización y Expansión de Negocios</span></div>
              <h1 className="hero__title">Ordená las finanzas de tu negocio <span className="u-blue">de forma simple</span></h1>
            </Reveal>
            <Reveal>
              <p className="hero__sub">Te muestro paso a paso qué hacer para ordenar los números de tu negocio, tomar decisiones de crecimiento y tener bases sólidas. Para que tengas la tranquilidad de saber que lo estás haciendo bien.</p>
            </Reveal>
            <Reveal><Carousel slides={SLIDES} label="Cómo funciona el desafío" /></Reveal>
          </div>
        </div>

        <div className="zone__part">
          <div className="wrap wrap--narrow text-center">
            <Cta className="hero__cta">Quiero reservar mi lugar</Cta>
            <div className="chips">
              <span className="chip"><span aria-hidden="true">📅</span> Jueves 17/12</span>
              <span className="chip"><span aria-hidden="true">🕖</span> 19 hs (ARG)</span>
              <span className="chip"><span aria-hidden="true">💻</span> Gratis y en vivo</span>
            </div>
          </div>
        </div>

        <div id="registro" className="zone__part">
          <div className="wrap wrap--narrow"><DesafioForm /></div>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap wrap--narrow">
          <Label>En el desafío</Label>
          <Reveal className="section-head">
            <h2 className="section-title section-title--light">Qué vamos a ver en el desafío</h2>
            <p className="section-sub">Los temas que más dudas generan cuando querés ordenar los números de tu negocio, explicados paso a paso.</p>
          </Reveal>
          <div className="timeline">
            {TEMAS.map((x, i) => (
              <div className="timeline__item" key={x.t}>
                <span className="timeline__num">{i + 1}</span>
                <div className="timeline__card"><p><span className="timeline-hl">{x.t}</span> {x.d}</p></div>
              </div>
            ))}
          </div>
          <p className="goal-note">El objetivo: que termines con la tranquilidad y la paz mental de saber que estás haciendo bien las cosas.</p>
          <Reveal className="section-cta"><a href="#registro" className="cta-button cta-button--block">Quiero mi lugar gratis<span aria-hidden="true">→</span></a></Reveal>
        </div>
      </section>

      <section className="block block--light">
        <div className="wrap">
          <Label>Tu anfitrión</Label>
          <Reveal><Host /></Reveal>
        </div>
      </section>

      <section className="block block--dark">
        <div className="wrap">
          <Label>Casos de éxito</Label>
          <Reveal className="section-head"><h2 className="section-title section-title--light">Negocios que ya ordenaron sus números</h2></Reveal>
          <CasosCards />
          <Reveal className="section-cta"><a href="#registro" className="cta-button cta-button--block">Quiero mi lugar gratis<span aria-hidden="true">→</span></a></Reveal>
        </div>
      </section>

      <section className="block block--blue block--closing">
        <div className="wrap wrap--narrow text-center">
          <Label>Tu lugar</Label>
          <Reveal>
            <h2 className="closing__title">Jueves 17 de diciembre, 19 hs. Es en vivo y no queda grabado.</h2>
            <Cta className="closing__cta">Quiero reservar mi lugar</Cta>
            <p className="closing__sub">Son 3 datos y te lleva 20 segundos.</p>
          </Reveal>
        </div>
      </section>
    </main>

    <Footer />
    <StickyCta />
  </div>
);

export default Desafio;
