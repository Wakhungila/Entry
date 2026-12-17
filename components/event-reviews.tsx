"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

type Review = { id: string; rating: number; comment: string; created_at: string; name: string };

export default function EventReviews({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/events/${eventId}/reviews`);
    if (res.ok) {
      const data = await res.json();
      setReviews(data.reviews ?? []);
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${eventId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not submit review."));
      setComment("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not submit review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <h3>Reviews</h3>
      {user ? (
        <form onSubmit={submit} style={{ marginTop: 8 }}>
          <label>
            Rating
            <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share your experience" style={{ width: "100%", marginTop: 8 }} />
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy} style={{ marginTop: 8 }}>
            {busy ? "Submitting…" : "Submit review"}
          </button>
        </form>
      ) : (
        <p>Sign in to leave a review.</p>
      )}
      <ul style={{ marginTop: 12, listStyle: "none", padding: 0 }}>
        {reviews.map((r) => (
          <li key={r.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <strong>{r.name}</strong> · {r.rating}/5
            <p style={{ margin: "4px 0 0" }}>{r.comment}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}