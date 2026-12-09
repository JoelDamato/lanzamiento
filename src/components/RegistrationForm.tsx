import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { captureLead, submitLead } from "@/lib/crm";
import { trackFormSubmitted } from "@/lib/pixel";
import {
  REVENUE_OPTIONS,
  REVENUE_QUESTION,
  ROUTE_NOT_QUALIFIED,
  ROUTE_QUALIFIED,
  isQualified,
  isMetaQualified,
} from "@/lib/qualification";

const COUNTRY_CODES = [
  { code: "+54", label: "🇦🇷 +54" },
  { code: "+52", label: "🇲🇽 +52" },
  { code: "+57", label: "🇨🇴 +57" },
  { code: "+34", label: "🇪🇸 +34" },
  { code: "+598", label: "🇺🇾 +598" },
  { code: "+56", label: "🇨🇱 +56" },
  { code: "+51", label: "🇵🇪 +51" },
  { code: "+1", label: "🇺🇸 +1" },
];

const RegistrationForm = () => {
  const navigate = useNavigate();
  const captures = useRef(new Map<string, { id: string; pending?: Promise<string> }>());
  const busy = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState("+54");
  const [revenue, setRevenue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Capture starts only after the visitor confirms their registration.
  const ensureCapture = (): Promise<string> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim() ? `${countryCode}${phone}`.replace(/[^+\d]/g, '') : '';
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    const phoneValid = /^\+\d{8,15}$/.test(cleanPhone);
    if (cleanEmail ? !emailValid : !phoneValid) {
      return Promise.reject(new Error('Ingresá un email o teléfono válido.'));
    }
    const key = cleanEmail ? `email:${cleanEmail}` : `phone:${cleanPhone}`;
    let entry = captures.current.get(key);
    if (!entry) {
      entry = { id: crypto.randomUUID() };
      captures.current.set(key, entry);
    }
    if (!entry.pending) {
      const current = entry;
      current.pending = captureLead({ email: cleanEmail, phone: phoneValid ? cleanPhone : '', consent: true }, current.id)
        .then(token => {
          try { window.fbq?.('trackCustom', 'WebinarContactCaptured', { campaign: 'webinar-2026-11-26' }); } catch { /* Analytics must not block registration. */ }
          return token;
        })
        .catch(err => { current.pending = undefined; throw err; });
    }
    return entry.pending!;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    if (!name.trim() || !email.trim() || !phone.trim() || !revenue) return;
    busy.current = true;

    setSubmitting(true);
    setError("");
    const qualified = isQualified(revenue);

    try {
      const captureToken = await ensureCapture();
      await submitLead({
        name: name.trim(),
        email: email.trim(),
        phone: `${countryCode} ${phone.trim()}`.trim(),
        revenue,
      }, captureToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar tu registro.");
      setSubmitting(false); busy.current = false;
      return;
    }

    trackFormSubmitted(qualified, {
      name: name.trim(),
      email: email.trim(),
      phone: `${countryCode} ${phone.trim()}`.trim(),
    }, isMetaQualified(revenue));

    setSubmitting(false); busy.current = false;
    navigate(qualified ? ROUTE_QUALIFIED : ROUTE_NOT_QUALIFIED);
  };

  return (
    <div className="form-card">
      <div className="form-card__head">
        <span className="frame-label">
          <span className="frame-label__dot" aria-hidden="true" />
          Registro
        </span>
        <h2 className="form-card__title">Reservá tu lugar</h2>
      </div>
      <form className="form-card__form" onSubmit={handleSubmit} aria-busy={submitting}>
        <p className="form-note">Completá tus datos para reservar tu lugar gratis.</p>
        <div>
          <label htmlFor="reg-name" className="field-label">
            Nombre
          </label>
          <input
            id="reg-name"
            type="text"
            className="field-input"
            placeholder="Tu nombre"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="field-label">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            className="field-input"
            placeholder="tu@email.com"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="reg-phone" className="field-label">
            WhatsApp
          </label>
          <div className="phone-group">
            <select
              className="country-select"
              aria-label="Código de país"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              id="reg-phone"
              type="tel"
              className="field-input"
              placeholder="Tu número"
              required
              inputMode="numeric"
              autoComplete="tel-national"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-revenue" className="field-label">
            {REVENUE_QUESTION}
          </label>
          <select
            id="reg-revenue"
            className="field-select"
            required
            value={revenue}
            onChange={(e) => setRevenue(e.target.value)}
          >
            <option value="" disabled>
              Elegí una opción
            </option>
            {REVENUE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="cta-button cta-button--block" disabled={submitting}>
          {submitting ? "Guardando…" : "Confirmar mi inscripción gratis"}
        </button>

        {error && <p role="alert">{error}</p>}
        <p className="form-note">
          Sin costo. <strong>Los cupos son limitados.</strong> El acceso te
          llega por WhatsApp y por email.
        </p>
      </form>
    </div>
  );
};

export default RegistrationForm;
