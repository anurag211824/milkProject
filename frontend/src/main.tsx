import "@fontsource-variable/fraunces";
import "@fontsource-variable/instrument-sans";
import "./styles/reset.css";
import "./styles/tokens.css";
import "./styles/global.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/providers";
import { applyTheme, readTheme } from "./lib/theme";

applyTheme(readTheme());

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root is missing from index.html");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
