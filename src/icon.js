// The browser tab icon: one emoji drawn as text in a 100-unit SVG, carried in the page as a data: URI. The page stays one file
// and sends no request, and the policy's img-src data: already allows it (src/csp.js), so a page needs no rule of its own.
// The whole SVG is percent-encoded, which also escapes the emoji, so the attribute cannot break. esc() covers the XML itself.
import { esc } from './svg/text.js';

// `<text>` at x=50 with text-anchor middle keeps the glyph centred at 16 px; y=.9em sits the baseline so the glyph fills the box.
const iconSvg = (icon) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y=".9em" font-size="90" text-anchor="middle">${esc(icon)}</text></svg>`;

// The icon a draft gains when it names none, so a forgotten line still leaves the page a page, not the browser's blank tab.
// An explicitly empty `icon:` still shows nothing: undefined means the key is absent, '' means the author wrote it and chose none.
const DEFAULT_ICON = '📄';

// '' only when the draft writes an empty icon: a page that opts out gains no bytes and keeps the browser's default tab.
export function iconLink(icon) {
  const text = icon === undefined || icon === null ? DEFAULT_ICON : String(icon).trim();
  if (!text) return '';
  return `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(iconSvg(text))}">`;
}
