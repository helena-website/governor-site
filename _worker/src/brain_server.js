/* Server-side brain search, for phone calls (no browser involved). Uses the exact same search code
   as the website (assets/brain.js), but without the town boost: a caller names their town, and the
   help usually comes from a state agency, not the town hall and the published index on GitHub Pages, cached per Worker instance. */
import "./brain_shim.js";
import "../../assets/brain.js";

const SITE = "https://helena-website.github.io/governor-site/";
export async function brainSearch(text) {
  const B = globalThis.window.Brain;
  await B.load(SITE);
  const r = B.ask(String(text || ""), { max: 5, noTown: true });
  return {
    confident: !!r.confident,
    passages: (r.results || []).map((x, i) => ({ n: i + 1, source: x.source.name, title: x.passage.title, url: x.passage.url,
      text: String(x.passage.text || "").replace(/\s+/g, " ").slice(0, 1500) })),
  };
}
