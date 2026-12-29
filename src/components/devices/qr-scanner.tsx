"use client";
/**
 * A camera view that reads a QR code (jsQR on video frames; iPhone Safari has no built-in QR reader for pages).
 * Uses the back camera when there is one. Calls onText once with the first code it reads, then stops the camera.
 * The camera needs a secure page (https, or localhost).
 */
import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

export function QrScanner({ onText }: { onText: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onTextRef = useRef(onText);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  // The camera job below reads the current texts (a ref: it isn't restarted when the language changes).
  const texts = useRef(t.devices.approve);
  useEffect(() => {
    texts.current = t.devices.approve;
  }, [t]);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let done = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function stop() {
      done = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
    }

    function tick() {
      const video = videoRef.current;
      if (done || !video || !ctx) return;
      if (video.readyState >= video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (code?.data) {
          stop();
          onTextRef.current(code.data);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(texts.current.cameraUnsupported);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (done) return stop();
        const video = videoRef.current;
        if (!video) return stop();
        video.srcObject = stream;
        await video.play();
        frame = requestAnimationFrame(tick);
      } catch {
        if (!done) setError(texts.current.cameraFailed);
      }
    })();

    return stop;
  }, []);

  if (error) return <p role="alert" className="text-subhead text-danger">{error}</p>;
  return (
    <video
      ref={videoRef}
      playsInline
      muted
      aria-label={t.devices.approve.cameraLabel}
      className="aspect-square w-full max-w-xs self-center rounded-card bg-black object-cover"
    />
  );
}
