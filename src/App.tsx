import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import { ROUTE_NOT_QUALIFIED, ROUTE_QUALIFIED } from "@/lib/qualification";

// Las thank you y la página 404 se cargan aparte: la landing pesa menos.
// Igual se descargan solas en segundo plano apenas el navegador está libre,
// para que al enviar el formulario la thank you aparezca sin demora.
const loadGracias = () => import("./pages/Gracias");
const loadGraciasNC = () => import("./pages/GraciasNC");
const loadNotFound = () => import("./pages/NotFound");
const Gracias = lazy(loadGracias);
const GraciasNC = lazy(loadGraciasNC);
const NotFound = lazy(loadNotFound);
const MiAsesor = lazy(() => import('./pages/MiAsesor'));

const prefetchThankYou = () => {
  void loadGracias();
  void loadGraciasNC();
};

const App = () => {
  useEffect(() => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const timer = idle ? idle(prefetchThankYou) : window.setTimeout(prefetchThankYou, 2500);
    return () => {
      if (!idle) window.clearTimeout(timer);
    };
  }, []);

  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Index variant={0} />} />
          <Route path="/1" element={<Index variant={1} />} />
          <Route path="/2" element={<Index variant={2} />} />
          <Route path="/3" element={<Index variant={3} />} />
          <Route path="/mi-consultor" element={<MiAsesor />} />
          <Route path="/miasesor" element={<MiAsesor />} />
          <Route path="/mi-asesor" element={<MiAsesor />} />
          <Route path={ROUTE_QUALIFIED} element={<Gracias />} />
          <Route path={ROUTE_NOT_QUALIFIED} element={<GraciasNC />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
