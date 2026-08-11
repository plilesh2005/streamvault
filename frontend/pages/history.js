import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Navbar from "../components/Navbar";
import { api } from "../lib/api";

export default function History() {
  const router = useRouter();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    if (!localStorage.getItem("sv_token")) {
      router.replace("/login");
      return;
    }
    api("/history").then((r) => setRows(r || []));
  }, [router]);

  return (
    <div className="page">
      <Navbar />
      <div className="container">
        <h2 style={{ margin: "20px 0" }}>Watch History</h2>
        {rows.length === 0 && <div className="empty">Nothing watched yet.</div>}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {rows.map((r) => {
            const pct = r.durationSec ? Math.round((r.positionSec / r.durationSec) * 100) : 0;
            return (
              <Link
                key={r._id}
                href={`/watch/${r.video._id}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "12px 16px",
                }}
              >
                <div>
                  <div style={{ fontWeight: 500 }}>{r.video.title}</div>
                  <div className="card-meta">{r.video.folderPath}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  {r.completed ? (
                    <span className="badge-watched">Watched</span>
                  ) : (
                    <span className="card-meta">{pct}% &middot; resume at {Math.floor(r.positionSec / 60)}m</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
