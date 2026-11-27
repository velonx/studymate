// Prints the SHA-256 fingerprint of a signing key, ready to paste into twa.config.json.
//   node scripts/fingerprint.mjs path/to/upload-key.jks [alias]
// keytool asks for the keystore password itself, so it never passes through this script.
import { spawnSync } from "node:child_process";

const [keystore, alias = "upload"] = process.argv.slice(2);
if (!keystore) {
  console.error("Usage: node scripts/fingerprint.mjs <keystore.jks> [alias]");
  process.exit(1);
}
const r = spawnSync("keytool", ["-list", "-v", "-keystore", keystore, "-alias", alias], { stdio: ["inherit", "pipe", "inherit"], encoding: "utf8" });
const match = r.stdout?.match(/SHA256:\s*([0-9A-F:]+)/);
if (!match) {
  console.error("Couldn't read a SHA-256 fingerprint. Check the keystore path, alias and password.");
  process.exit(1);
}
console.log(match[1]);
