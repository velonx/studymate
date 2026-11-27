// Writes frontend/public/.well-known/assetlinks.json from twa.config.json.
//
// Android only opens the app full-screen (no browser bar) when the website lists the
// SHA-256 fingerprints of the keys that sign the app. Add BOTH to sha256Fingerprints:
//   1. your upload key   (node scripts/fingerprint.mjs <keystore>)
//   2. Google Play's app signing key (Play Console → Test and release → App integrity)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const config = JSON.parse(readFileSync(new URL("twa.config.json", root), "utf8"));
const fingerprint = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

const bad = config.sha256Fingerprints.filter((f) => !fingerprint.test(f));
if (bad.length) {
  console.error(`Not a SHA-256 fingerprint (expected AA:BB:… with 32 pairs): ${bad.join(", ")}`);
  process.exit(1);
}

const statement = [
  {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: config.packageId, sha256_cert_fingerprints: config.sha256Fingerprints },
  },
];
const dir = new URL("../frontend/public/.well-known/", root);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("assetlinks.json", dir), JSON.stringify(statement, null, 2) + "\n");
console.log(`Wrote frontend/public/.well-known/assetlinks.json for ${config.packageId} with ${config.sha256Fingerprints.length} fingerprint(s).`);
if (!config.sha256Fingerprints.length) console.log("No fingerprints yet: the app will open with a browser bar until you add them.");
