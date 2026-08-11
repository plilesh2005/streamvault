import Link from "next/link";

function fmtDuration(sec) {
  if (!sec) return "";
  const m = Math.round(sec / 60);
  return `${m} min`;
}

export default function Row({ title, items, progressMap }) {
  if (!items || items.length === 0) return null;

  return (
    <section className="row">
      <h2>{title}</h2>
      <div className="row-track">
        {items.map((video) => {
          const percent = progressMap?.[video._id];
          return (
            <Link key={video._id} href={`/watch/${video._id}`} className="card">
              <div className="card-thumb">
                {video.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={video.thumbnailUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )}
                {percent > 0 && <div className="card-progress" style={{ width: `${percent}%` }} />}
              </div>
              <div className="card-body">
                <div className="card-title">{video.title}</div>
                <div className="card-meta">{fmtDuration(video.durationSec)}</div>
                {percent >= 95 && <span className="badge-watched">Watched</span>}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
