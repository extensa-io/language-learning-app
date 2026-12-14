import "@fontsource-variable/inter";
import "@fontsource-variable/literata";
import "./styles/index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { APP_NAME } from "./constants";
import { AppError } from "./lib/app-error";
import { shouldStartMocks } from "./mocks/mock-flag";

async function startMocksIfEnabled(): Promise<void> {
  // `import.meta.env.DEV` is false in production builds, so the bundler drops
  // this branch and the mock worker and fixtures never reach the bundle.
  if (import.meta.env.DEV && shouldStartMocks(import.meta.env)) {
    const { startMockWorker } = await import("./mocks/browser");
    await startMockWorker();
  }
}

function render(): void {
  const container = document.getElementById("root");
  if (!container) throw new AppError("Root element is missing");
  document.title = APP_NAME;
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void startMocksIfEnabled().then(render);
