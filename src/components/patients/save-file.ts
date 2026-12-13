/**
 * Saves a file made in the browser. Phones: the share sheet ("Save to Files"). Elsewhere (or
 * over plain http, where sharing isn't allowed): a normal download.
 * downloadOnComputers: a computer always downloads (a Mac's share menu has no "save" choice).
 */
import { isMobile } from "@/lib/pwa/platform";

export async function saveFile(
  file: File,
  { downloadOnComputers = false }: { downloadOnComputers?: boolean } = {},
): Promise<"shared" | "downloaded" | "cancelled"> {
  const computer = !isMobile(navigator.userAgent, navigator.maxTouchPoints);
  const share = !(downloadOnComputers && computer);
  if (share && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      // sharing failed for another reason: fall back to a download
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
