// Runs before the app loads so the saved theme and accent paint on the first frame.
// Kept as a file (not inline) so the Content-Security-Policy can forbid inline scripts.
// Full logic lives in src/lib/theme.ts.
try {
  document.documentElement.dataset.theme = localStorage.getItem("sm-theme") || "sunny";
  var accent = localStorage.getItem("sm-accent");
  if (accent && /^#[0-9a-f]{6}$/i.test(accent)) document.documentElement.style.setProperty("--accent", accent);
} catch (e) {
  /* storage unavailable: default theme */
}
