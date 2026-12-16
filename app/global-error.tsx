"use client";

import { useEffect } from "react";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>500 · Server error · Entry</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "32px 20px",
          background: "#f3f0e8",
          color: "#151513",
          fontFamily: '"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <main style={{ width: "100%", maxWidth: 640 }}>
          <div style={{ fontWeight: 760, fontSize: 26, letterSpacing: "-0.05em", marginBottom: 40 }}>
            entry<span style={{ color: "#ff5a1f" }}>.</span>
          </div>
          <p style={{ margin: "0 0 12px", fontSize: 11, fontWeight: 650, letterSpacing: "0.14em", textTransform: "uppercase", color: "#5d594f" }}>
            500 · Server error
          </p>
          <div style={{ fontSize: "clamp(88px, 20vw, 160px)", fontWeight: 760, letterSpacing: "-0.075em", lineHeight: 0.82, marginBottom: 24 }}>
            500<span style={{ color: "#ff5a1f" }}>.</span>
          </div>
          <h1 style={{ margin: "0 0 14px", fontSize: "clamp(32px, 6vw, 52px)", fontWeight: 680, letterSpacing: "-0.05em", lineHeight: 1 }}>
            The house lights <em style={{ fontFamily: '"Instrument Serif", Georgia, serif', fontWeight: 400 }}>flickered.</em>
          </h1>
          <p style={{ maxWidth: 460, margin: "0 0 26px", fontSize: 16.5, lineHeight: 1.6, color: "#5d594f" }}>
            Something broke on our side. No order was charged. Try again in a moment, or head back to discover.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                border: "1px solid #151513",
                borderRadius: 999,
                background: "#151513",
                color: "#f3f0e8",
                padding: "13px 22px",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <a
              href="/"
              style={{
                border: "1px solid rgba(21,21,19,0.24)",
                borderRadius: 999,
                background: "transparent",
                color: "#151513",
                padding: "13px 22px",
                fontSize: 15,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Back to discover
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
