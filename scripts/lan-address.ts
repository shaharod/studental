/**
 * Prints the address to open on a phone on the same Wi-Fi as this computer.
 * Used by `npm run dev:lan`. Only real network adapters ("en0", "en1"… on a Mac)
 * are listed, not the virtual ones made by OrbStack/Docker.
 */
import { networkInterfaces } from "node:os";

const port = process.env.PORT ?? "3000";
const ipv4 = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
  (list ?? []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => ({ name, address: a.address })),
);
const real = ipv4.filter((a) => /^(en|eth|wl)/.test(a.name));
const shown = real.length > 0 ? real : ipv4;

if (shown.length === 0) {
  console.log("\n  No network address found. Is this computer connected to Wi-Fi?\n");
} else {
  console.log("\n  Open this on your phone (same Wi-Fi):");
  for (const a of shown) console.log(`    http://${a.address}:${port}`);
  console.log("");
}
