import ThankYouPage from "@/components/ThankYouPage";

// Ruta no calificada: leads que facturan menos de USD 30.000 por mes.
const GraciasNC = () => <ThankYouPage qualified={false} />;

export default GraciasNC;
