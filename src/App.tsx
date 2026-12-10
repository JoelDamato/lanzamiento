import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Desafio from "./pages/Desafio";

// Las thank you y la página 404 se cargan aparte: la landing pesa menos.
// Igual se descargan solas en segundo plano apenas el navegador está libre,
// para que al enviar el formulario la thank you aparezca sin demora.
const loadGracias = () => import("./pages/DesafioGracias");
const loadNotFound = () => import("./pages/NotFound");
const Gracias = lazy(loadGracias);
const NotFound = lazy(loadNotFound);
const MiAsesor = lazy(() => import('./pages/MiAsesor'));

const prefetchThankYou = () => {
  void loadGracias();
};

// Las rutas del lanzamiento anterior (/1, /2, /3, /gracias-nc) llevan a las nuevas, con sus UTM.
const KeepSearch = ({ to }: { to: string }) => {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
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
          <Route path="/" element={<Desafio />} />
          <Route path="/1" element={<KeepSearch to="/" />} />
          <Route path="/2" element={<KeepSearch to="/" />} />
          <Route path="/3" element={<KeepSearch to="/" />} />
          <Route path="/mi-consultor" element={<MiAsesor />} />
          <Route path="/miasesor" element={<MiAsesor />} />
          <Route path="/mi-asesor" element={<MiAsesor />} />
          <Route path="/gracias" element={<Gracias />} />
          <Route path="/gracias-nc" element={<KeepSearch to="/gracias" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

export default App;
