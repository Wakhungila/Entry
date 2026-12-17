"use client";

export default function DownloadPdfButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print"
      style={{ marginTop: "1.5rem", padding: "0.6rem 1rem", background: "#111", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}
    >
      Print / Save as PDF
    </button>
  );
}
