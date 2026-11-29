import { startAutoUpdate } from "./autoUpdate";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { initializeTheme } from "./theme";
import { ConfirmationProvider } from "./Confirmation";
initializeTheme();
createRoot(document.getElementById("root")!).render(
  <ConfirmationProvider>
    <App />
  </ConfirmationProvider>,
);
if (import.meta.env.PROD) startAutoUpdate();
