const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
let warming;

export function registerServiceWorker() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(`${base}/sw.js`).catch(console.error);
}

/** Starts the OCR engine once so the service worker saves its files for offline use. */
export function cacheOcr() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  warming ??= (async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
      );
    }
    const { createOcr } = await import("./ocr");
    await (await createOcr()).close();
  })().catch(() => {
    warming = undefined; // Try again with the next image.
  });
}
