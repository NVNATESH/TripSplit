import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./app/styles.css";
import "./app/workspace.css";
import Landing from "./pages/Landing";
const Workspace = lazy(() => import("./layouts/Workspace"));
const Auth = lazy(() => import("./features/auth/Auth"));
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, networkMode: "always" } },
});
if (location.pathname === "/" && location.hash.includes("access_token=")) {
  const dest = location.hash.includes("type=recovery") ? "/auth/reset" : "/app";
  history.replaceState(null, "", dest + location.hash);
}
const invitation = new URLSearchParams(location.search).get("join");
if (invitation) {
  sessionStorage.invitation = invitation;
  history.replaceState(null, "", "/app");
}
document.documentElement.classList.toggle(
  "dark",
  localStorage.theme === "dark",
);
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Suspense fallback={<div className="skeleton" aria-label="Loading" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth/:mode" element={<Auth />} />
          {["demo", "app"].map((base) => (
            <Route
              key={base}
              path={"/" + base + "/:tripId?/:page?"}
              element={<Workspace key={base} demo={base === "demo"} />}
            />
          ))}
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
      <Toaster richColors position="top-center" />
    </BrowserRouter>
  </QueryClientProvider>,
);
