// Lets the site's own brain search (assets/brain.js, written for the browser) run inside the Worker.
globalThis.window = globalThis.window || globalThis;
