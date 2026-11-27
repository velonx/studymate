import type { ThemeId } from "./types";

export const THEMES: { id: ThemeId; name: string; blurb: string; swatch: string[] }[] = [
  { id: "sunny", name: "Sunny", blurb: "Bright, playful and bold — the StudyMate classic.", swatch: ["#FFD66B", "#E8730C", "#DCEBFF", "#FFC9C4"] },
  { id: "paper", name: "Paper Journal", blurb: "Warm and handwritten, like your favourite notebook.", swatch: ["#F5ECD9", "#C56C38", "#627B5B", "#647D91"] },
  { id: "minimal", name: "Minimal", blurb: "Clean, professional, distraction-free.", swatch: ["#FFFFFF", "#2F6FED", "#EEF3FE", "#17191C"] },
  { id: "pastel", name: "Pastel", blurb: "Soft and friendly colours.", swatch: ["#E6DCFF", "#8B6CF0", "#DFF1FF", "#FFDBE7"] },
  { id: "dark_focus", name: "Dark Focus", blurb: "Low light, low noise. For late-night sessions.", swatch: ["#17191C", "#F08A2C", "#2B2617", "#ECEBE7"] },
  { id: "midnight", name: "Midnight", blurb: "Premium deep blue and purple.", swatch: ["#141735", "#9B7BFF", "#2A2152", "#E9E8FF"] },
];

export const DARK_THEMES: ThemeId[] = ["dark_focus", "midnight"];

export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("sm-theme", theme);
  } catch {
    /* storage unavailable */
  }
}

export const ACCENTS = [
  { hex: "#E8730C", name: "Tangerine" },
  { hex: "#D9473B", name: "Tomato" },
  { hex: "#D94F8A", name: "Raspberry" },
  { hex: "#8B6CF0", name: "Violet" },
  { hex: "#2F6FED", name: "Blue" },
  { hex: "#0E8FA0", name: "Teal" },
  { hex: "#2E9E6A", name: "Green" },
  { hex: "#B98900", name: "Mustard" },
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text colour on top of the accent: whichever of ink or white has more contrast. */
export function onAccent(hex: string): string {
  const l = luminance(hex);
  const vsInk = (l + 0.05) / (luminance("#1e1e1e") + 0.05);
  const vsWhite = 1.05 / (l + 0.05);
  return vsInk > vsWhite ? "#1e1e1e" : "#ffffff";
}

/** "default" follows the theme; a hex overrides the accent in every theme. */
export function applyAccent(accent: string) {
  const root = document.documentElement.style;
  if (/^#[0-9a-f]{6}$/i.test(accent)) {
    root.setProperty("--accent", accent);
    // Mixing toward the ink colour darkens in light themes and lightens in dark ones.
    root.setProperty("--accent-strong", `color-mix(in oklab, ${accent} 78%, var(--ink))`);
    root.setProperty("--on-accent", onAccent(accent));
  } else {
    ["--accent", "--accent-strong", "--on-accent"].forEach((p) => root.removeProperty(p));
  }
  try {
    localStorage.setItem("sm-accent", accent);
  } catch {
    /* storage unavailable */
  }
}
