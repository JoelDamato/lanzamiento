import { captureAttribution } from "./lib/attribution";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import "@fontsource/poppins/900.css";
import "@fontsource-variable/inter/index.css";
import "./index.css";

captureAttribution();

createRoot(document.getElementById("root")!).render(<App />);
