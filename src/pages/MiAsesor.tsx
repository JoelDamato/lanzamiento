import { useEffect, useRef, useState, type FormEvent } from 'react';

type Result = { status: 'found'; advisorName: string; whatsappUrl?: string } | { status: 'pending' | 'not_found' };

export default function MiAsesor() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const title = document.title;
    document.title = 'Mi asesor | Matías Randazzo';
    return () => { document.title = title; request.current?.abort(); };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    setLoading(true);
    setResult(null);
    setError('');
    try {
      const response = await fetch('/api/mi-asesor', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email.trim() }), signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No pudimos realizar la consulta. Intentá nuevamente.');
      if (!['found', 'pending', 'not_found'].includes(data.status) || (data.status === 'found' && typeof data.advisorName !== 'string')) {
        throw new Error('No pudimos realizar la consulta. Intentá nuevamente.');
      }
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== 'AbortError' ? cause.message : 'La consulta demoró demasiado. Intentá nuevamente.');
    } finally {
      window.clearTimeout(timeout);
      request.current = null;
      setLoading(false);
    }
  }

  return (
    <main className="advisor-page">
      <div className="advisor-shell">
        <p className="advisor-brand">MATÍAS RANDAZZO</p>
        <div className="form-card">
          <div className="form-card__head">
            <span className="frame-label"><span className="frame-label__dot" aria-hidden="true" /> TU ASESOR</span>
            <h1 className="form-card__title">¿Quién es mi asesor?</h1>
            <p className="advisor-description" id="advisor-help">Ingresá el email o teléfono que usaste al registrarte para conocer quién te fue asignado. Si usás tu teléfono, escribilo como lo cargaste (por ejemplo, 11 2345 6789 o +54 9 11 2345 6789).</p>
          </div>
          <form className="form-card__form" onSubmit={handleSubmit} aria-busy={loading}>
            <div>
              <label className="field-label" htmlFor="advisor-email">Email o teléfono de registro</label>
              <input className="field-input" id="advisor-email" type="text" autoComplete="off" required maxLength={254}
                aria-describedby="advisor-help" placeholder="nombre@empresa.com o +54…" value={email} disabled={loading}
                onChange={event => { setEmail(event.target.value); setResult(null); setError(''); }} />
            </div>
            <button className="cta-button" type="submit" disabled={loading}>{loading ? 'Buscando tu asesor…' : 'Consultar mi asesor'}</button>
            <div aria-live="polite" aria-atomic="true">
              {result && <div className="advisor-result">
                {result.status === 'found' ? <><p>Tu asesor asignado es</p><h2>{result.advisorName}</h2>{result.whatsappUrl && /^https:\/\/wa\.me\/[1-9]\d{7,14}$/.test(result.whatsappUrl) && <a className="cta-button" href={result.whatsappUrl} target="_blank" rel="noopener noreferrer">Hablar con mi asesor por WhatsApp</a>}</> :
                  <p>{result.status === 'pending' ? 'Tu registro está confirmado y la asignación de tu asesor está en proceso. Volvé a consultar en unos minutos.' : 'No encontramos una asignación con ese dato. Revisá que sea el mismo que usaste al registrarte.'}</p>}
              </div>}
            </div>
            {error && <p className="advisor-error" role="alert">{error}</p>}
          </form>
        </div>
      </div>
    </main>
  );
}
