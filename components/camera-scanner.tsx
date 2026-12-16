"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";
import jsQR from "jsqr";

export default function CameraScanner({
  paused,
  onDetect,
  onFallback,
}: {
  paused: boolean;
  onDetect: (value: string) => void;
  onFallback: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const detectRef = useRef(onDetect);
  const [error, setError] = useState("");

  pausedRef.current = paused;
  detectRef.current = onDetect;

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let frame = 0;
    let lastScan = 0;
    let lastValue = "";
    let resetTimer = 0;

    async function start() {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setError("This browser cannot use the camera. Enter the ticket code instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        frame = window.requestAnimationFrame(tick);
      } catch (caught) {
        if (cancelled) return;
        const name = caught instanceof DOMException ? caught.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "Camera access was blocked. Allow the camera, or enter the code instead."
            : "No camera was available. Enter the code instead.",
        );
      }
    }

    function tick(now: number) {
      if (cancelled) return;
      frame = window.requestAnimationFrame(tick);
      if (pausedRef.current || now - lastScan < 240) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;
      lastScan = now;
      const scale = Math.min(1, 640 / video.videoWidth);
      canvas.width = Math.max(1, Math.floor(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.floor(video.videoHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
      if (result?.data && result.data !== lastValue) {
        lastValue = result.data;
        detectRef.current(result.data);
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          lastValue = "";
        }, 1500);
      }
    }

    void start();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(resetTimer);
      if (stream) stream.getTracks().forEach((track) => track.stop());
      const video = videoRef.current;
      if (video) video.srcObject = null;
    };
  }, []);

  if (error) {
    return (
      <div className="camera-error">
        <CameraOff size={24} />
        <p>{error}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onFallback}>
          Enter code instead
        </button>
      </div>
    );
  }

  return (
    <div className="camera-wrap">
      <div className={`camera-frame ${paused ? "paused" : ""}`}>
        <video ref={videoRef} muted playsInline aria-label="Camera preview for QR scanning" />
        <div className="scan-frame" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        {paused ? <span className="camera-paused">Scan paused</span> : <span className="scan-line" aria-hidden="true" />}
      </div>
      <canvas ref={canvasRef} className="camera-canvas" aria-hidden="true" />
      <p className="camera-hint">
        <Camera size={14} /> Point the camera at the QR code in the guest&apos;s wallet. It scans automatically.
      </p>
    </div>
  );
}
