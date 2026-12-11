// The install file, served at /manifest.webmanifest. Content: src/lib/pwa/manifest.ts
import type { MetadataRoute } from "next";
import { appConfig } from "@/config/app.config";
import { buildManifest } from "@/lib/pwa/manifest";

export default function manifest(): MetadataRoute.Manifest {
  return buildManifest(appConfig);
}
