const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** Absolute URL of a file under public/vendor (workers need absolute URLs). */
export const vendorUrl = (path) => new URL(`${base}/vendor/${path}`, window.location.origin).href;
