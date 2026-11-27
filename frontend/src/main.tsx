import { persistQueryClientSave, PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";
import { registerServiceWorker } from "./lib/pwa";
import { persistOptions, queryClient } from "./lib/queryClient";

registerServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={persistOptions}
      // Send any task ticks queued offline before the page was closed, then save right
      // away: otherwise the stored copy still lists them and a later reload would replay them.
      onSuccess={() => queryClient.resumePausedMutations().then(() => persistQueryClientSave({ queryClient, ...persistOptions }))}
    >
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </PersistQueryClientProvider>
  </StrictMode>,
);
