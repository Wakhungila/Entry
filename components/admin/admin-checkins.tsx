"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ScanLine, Search, Smartphone } from "lucide-react";
import { AdminError, AdminLoading, AdminPageHead, formatAdminDateTime, methodLabel } from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/http";
import type { AdminCheckin } from "@/lib/types";

type CheckinFilter = "all" | "staff" | "device" | "seed";

export default function AdminCheckins() {
  const [checkins, setCheckins] = useState<AdminCheckin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<CheckinFilter>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(60);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/checkins", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load check-in records."));
      const data = (await response.json()) as { checkins: AdminCheckin[] };
      setCheckins(data.checkins);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load check-in records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setLimit(60);
  }, [filter, query]);

  const isStaff = (method: AdminCheckin["method"]) => method === "list" || method === "manual" || method === "camera";

  const counts = useMemo(
    () => ({
      all: checkins.length,
      staff: checkins.filter((row) => isStaff(row.method)).length,
      device: checkins.filter((row) => row.method === "device").length,
      seed: checkins.filter((row) => row.method === "seed").length,
    }),
    [checkins],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return checkins.filter((row) => {
      if (filter === "staff" && !isStaff(row.method)) return false;
      if (filter === "device" && row.method !== "device") return false;
      if (filter === "seed" && row.method !== "seed") return false;
      if (!needle) return true;
      return [
        row.attendeeName,
        row.buyerEmail,
        row.code,
        row.tierName,
        row.orderReference,
        row.eventTitle,
        row.organizerName,
        row.operatorName,
        row.deviceLocation,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [checkins, filter, query]);

  const tabs: { key: CheckinFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "staff", label: "Organizer tools" },
    { key: "device", label: "Scanner devices" },
    { key: "seed", label: "Imported" },
  ];

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Check-in records"
          title={
            <>
              Every scan, <em>every door.</em>
            </>
          }
          sub="A full record of who came in, when, and through which tool: guest list, code entry, camera, or a scanner device."
        />

        <div className="admin-mini-row reveal">
          <div className="admin-mini">
            <span>
              <ScanLine size={14} /> Total check-ins
            </span>
            <strong>{counts.all.toLocaleString("en-US")}</strong>
            <small>Across {new Set(checkins.map((row) => row.eventId)).size} events</small>
          </div>
          <div className="admin-mini">
            <span>
              <Smartphone size={14} /> Scanner devices
            </span>
            <strong>{counts.device.toLocaleString("en-US")}</strong>
            <small>Token links on door devices</small>
          </div>
          <div className="admin-mini">
            <span>Organizer tools</span>
            <strong>{counts.staff.toLocaleString("en-US")}</strong>
            <small>Guest list, code entry, and camera</small>
          </div>
          <div className="admin-mini">
            <span>Imported</span>
            <strong>{counts.seed.toLocaleString("en-US")}</strong>
            <small>Check-ins carried in from past events</small>
          </div>
        </div>

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && checkins.length === 0 ? <AdminLoading label="Loading check-in records…" /> : null}

        {!error && (checkins.length > 0 || !loading) ? (
          <>
            <div className="admin-toolbar">
              <div className="wallet-tabs" role="tablist" aria-label="Filter check-ins">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.key}
                    className={`wallet-tab ${filter === tab.key ? "active" : ""}`}
                    onClick={() => setFilter(tab.key)}
                  >
                    {tab.label} <span>{counts[tab.key]}</span>
                  </button>
                ))}
              </div>
              <div className="attendee-search admin-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search guest, code, event, device"
                  aria-label="Search check-in records"
                />
              </div>
            </div>

            {checkins.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <ScanLine size={25} />
                </div>
                <h3>No check-ins yet.</h3>
                <p>Scans from organizer tools and scanner devices appear here as they happen.</p>
              </div>
            ) : visible.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <Search size={24} />
                </div>
                <h3>No check-ins match.</h3>
                <p>Try another tab or a different guest, code, event, or device name.</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <div className="admin-table-wrap reveal">
                  <table className="admin-table admin-checkins-table">
                    <thead>
                      <tr>
                        <th>Guest</th>
                        <th>Ticket</th>
                        <th>Event</th>
                        <th>Checked in</th>
                        <th>Method</th>
                        <th>By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.slice(0, limit).map((row) => (
                        <tr key={row.ticketId}>
                          <td>
                            <div className="admin-stack">
                              <strong>{row.attendeeName}</strong>
                              <span>{row.buyerEmail}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <code>{row.code}</code>
                              <span>
                                {row.tierName} · {row.orderReference}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{row.eventTitle}</strong>
                              <span>{row.organizerName}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{formatAdminDateTime(row.checkedInAt, row.eventTimezone)}</strong>
                              <span>{row.eventTimezone.replace("America/", "")}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`admin-pill method-${row.method}`}>{methodLabel(row.method)}</span>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{row.operatorName}</strong>
                              <span>{row.deviceLocation || row.organizerName}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visible.length > limit ? (
                  <div className="attendees-more">
                    <button type="button" className="btn btn-secondary" onClick={() => setLimit((count) => count + 80)}>
                      Show more check-ins ({visible.length - limit} left)
                    </button>
                  </div>
                ) : (
                  <p className="admin-footnote">
                    Showing {Math.min(limit, visible.length)} of {visible.length} check-in
                    {visible.length === 1 ? "" : "s"}
                    {query.trim() ? " matching your search" : ""}.
                  </p>
                )}
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
