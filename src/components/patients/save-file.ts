/**
 * Saves a file made in the browser. Phones: the share sheet ("Save to Files"). Elsewhere (or
 * over plain http, where sharing isn't allowed): a normal download.
 */
export async function saveFile(file: File): Promise<"shared" | "downloaded" | "cancelled"> {
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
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
