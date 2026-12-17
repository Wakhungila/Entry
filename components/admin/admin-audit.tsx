"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import Pagination, { PAGE_SIZE } from "@/components/pagination";

type Entry = {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ip: string;
  createdAt: string;
};

export default function AdminAudit() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/audit")
      .then((r) => r.json())
      .then((j) => setEntries(j.entries ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="admin-panel">
      <div className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Audit log</h1>
          <p className="page-sub">Recent admin actions and changes.</p>
        </div>
      </div>
      {loading ? (
        <p className="panel-loading">Loading…</p>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><FileText size={24} /></div>
          <h3>No activity yet</h3>
          <p>Admin actions will appear here.</p>
        </div>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((e) => (
                  <tr key={e.id}>
                    <td>{new Date(e.createdAt).toLocaleString()}</td>
                    <td>{e.actorName || "—"}</td>
                    <td>{e.action}</td>
                    <td>{e.targetType ? `${e.targetType}:${e.targetId}` : "—"}</td>
                    <td>{e.ip || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} total={entries.length} onChange={setPage} />
        </>
      )}
    </div>
  );
}
