import type { MetadataRoute } from "next";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/terms`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/privacy`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/data-protection`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];
  try {
    const db = getDb();
    const rows = db
      .prepare("SELECT slug, starts_at FROM events WHERE status = 'published'")
      .all() as { slug: string; starts_at: string }[];
    for (const row of rows) {
      entries.push({
        url: `${baseUrl}/events/${row.slug}`,
        lastModified: new Date(row.starts_at),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch {
    // ignore
  }
  return entries;
}