/**
 * ServiceWorkerRegistrar — registers `public/sw.js`. Renders nothing.
 *
 * A component rather than an inline `<script>`: this needs `useEffect` (there is no
 * service worker before hydration), and keeping it here means the root layout stays
 * a Server Component.
 *
 * Registration is what makes install possible — Chrome fires
 * `beforeinstallprompt` only when a manifest AND a fetch-handling worker are both
 * present. It is mounted in the ROOT layout, not the app shell, because the
 * install prompt has to be available on the MARKETING page, which is where the
 * "Install app" button lives.
 */
"use client"

import * as React from "react"

export function ServiceWorkerRegistrar() {
  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return

    /**
     * Skipped in development. Turbopack serves modules that change on every edit,
     * and a worker holding a cache across HMR reloads produces "why is my change
     * not showing" bugs that cost far more than the feature is worth locally.
     * Install can be tested against a production build or a preview deploy.
     */
    if (process.env.NODE_ENV !== "production") return

    /**
     * Registered after `load`. Registration competes for bandwidth with the page's
     * own critical assets, and on a slow connection — the case this is meant to
     * help — winning that race would make the first visit slower to help the
     * second. The worker only matters from the next navigation onward.
     */
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
        // A failed registration must never break the page. The app works without
        // a worker; it just loses offline asset caching and installability.
        console.error("[sw] registration failed:", error)
      })
    }

    if (document.readyState === "complete") register()
    else window.addEventListener("load", register, { once: true })

    return () => window.removeEventListener("load", register)
  }, [])

  return null
}
