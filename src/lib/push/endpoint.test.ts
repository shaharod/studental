import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { isAllowedPushEndpoint, pushEndpointSchema } from "./endpoint";

const hosts = appConfig.push.allowedHosts;

describe("isAllowedPushEndpoint", () => {
  it("accepts every configured push service and its sub-hosts", () => {
    for (const h of hosts) {
      expect(isAllowedPushEndpoint(`https://${h}/send/abc`, hosts)).toBe(true);
      expect(isAllowedPushEndpoint(`https://x1.${h}/send/abc`, hosts)).toBe(true);
    }
  });

  it("refuses other hosts, look-alikes, http and odd addresses", () => {
    const h = hosts[0];
    for (const bad of [
      "https://example.com/push",
      `https://${h}.example.com/x`,
      `https://evil${h}/x`,
      `http://${h}/x`,
      `https://user:pw@${h}/x`,
      "not a url",
    ]) {
      expect(isAllowedPushEndpoint(bad, hosts)).toBe(false);
    }
  });

  it("the schema uses the same rule", () => {
    expect(pushEndpointSchema.safeParse(`https://${hosts[0]}/x`).success).toBe(true);
    expect(pushEndpointSchema.safeParse("https://example.com/x").success).toBe(false);
  });
});
