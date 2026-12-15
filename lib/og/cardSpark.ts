// The map's colour for a score as a plain colour (red through amber to green, no bands), for pictures and embeds, where
// the page's colour variables are not to hand.
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => `rgb(${hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * t)).join(",")})`;
export const shadeHex = (v: number, p = { bad: "#e23a5a", watch: "#d99a12", good: "#17a86b" }) => { const x = Math.max(0, Math.min(100, v)); return x <= 50 ? mix(p.bad, p.watch, x / 50) : mix(p.watch, p.good, (x - 50) / 50); };
export const NIGHT = { bad: "#ff4f6d", watch: "#f5b947", good: "#3ddc97" };
/** The day palette for text: dark enough for contrast on white (as the app's --good-t, --watch-t, --bad-t). */
export const DAY_TEXT = { bad: "#b0213f", watch: "#8a5d00", good: "#0b7a4a" };
