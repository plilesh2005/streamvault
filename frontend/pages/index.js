import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Navbar from "../components/Navbar";
import Row from "../components/Row";
import { api } from "../lib/api";

export default function Home() {
  const router = useRouter();
  const [folders, setFolders] = useState({});
  const [continueWatching, setContinueWatching] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("sv_token")) {
      router.replace("/login");
      return;
    }
    Promise.all([
      api("/library"),
      api("/continue-watching"),
      api("/recommended"),
    ])
      .then(([lib, cw, rec]) => {
        setFolders(lib?.folders || {});
        setContinueWatching(cw || []);
        setRecommended(rec || []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [router]);

  const progressMap = Object.fromEntries(continueWatching.map((r) => [r.video._id, r.percent]));
  const folderNames = Object.keys(folders);
  const hasAnything = continueWatching.length || recommended.length || folderNames.length;

  return (
    <div className="page">
      <Navbar />
      <div className="container">
        {loaded && !hasAnything && (
          <div className="empty">
            <h2>Nothing here yet</h2>
            <p>Run the transcode worker to pull videos in from your Drive folder.</p>
          </div>
        )}

        <Row
          title="Continue Watching"
          items={continueWatching.map((r) => r.video)}
          progressMap={progressMap}
        />
        <Row title="Recommended for You" items={recommended} progressMap={progressMap} />
        {folderNames.map((name) => (
          <Row key={name} title={name} items={folders[name]} progressMap={progressMap} />
        ))}
      </div>
    </div>
  );
}
