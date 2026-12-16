"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { useAuth } from "@/components/auth-context";

let cachedIds: Set<string> | null = null;
let loadingPromise: Promise<Set<string>> | null = null;

function loadSavedIds(): Promise<Set<string>> {
  if (cachedIds) return Promise.resolve(cachedIds);
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetch("/api/saved", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { events: [] }))
    .then((data) => {
      const ids = new Set<string>((data.events ?? []).map((e: { id: string }) => e.id));
      cachedIds = ids;
      return ids;
    })
    .catch(() => new Set<string>());
  return loadingPromise;
}

export function invalidateSaved() {
  cachedIds = null;
  loadingPromise = null;
}

export default function SavedButton({ eventId }: { eventId: string }) {
  const { user, openAuth } = useAuth();
  const [saved, setSaved] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) {
      setReady(true);
      return;
    }
    loadSavedIds().then((ids) => {
      setSaved(ids.has(eventId));
      setReady(true);
    });
  }, [user, eventId]);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuth("signin");
      return;
    }
    const next = !saved;
    setSaved(next);
    try {
      if (next) {
        await fetch("/api/saved", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId }),
        });
      } else {
        await fetch("/api/saved", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId }),
        });
      }
      invalidateSaved();
    } catch {
      setSaved(!next);
    }
  }

  if (!ready) return null;

  return (
    <button
      type="button"
      className={`saved-btn ${saved ? "saved" : ""}`}
      aria-label={saved ? "Unsave event" : "Save event"}
      onClick={toggle}
    >
      <Heart size={16} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
