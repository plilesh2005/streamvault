import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Navbar from "../../components/Navbar";
import VideoPlayer from "../../components/VideoPlayer";
import { api } from "../../lib/api";

export default function Watch() {
  const router = useRouter();
  const { id } = router.query;
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!id) return;
    if (!localStorage.getItem("sv_token")) {
      router.replace("/login");
      return;
    }
    api(`/video/${id}`).then(setData);
  }, [id, router]);

  if (!data) return <div className="page"><Navbar /></div>;

  return (
    <div className="page">
      <Navbar />
      <div className="container" style={{ paddingTop: 20 }}>
        <VideoPlayer
          videoId={data.video._id}
          src={data.video.hlsMasterUrl}
          title={data.video.title}
          resumeAt={data.resumeAt}
        />
        <h1 style={{ fontSize: 22, marginTop: 18 }}>{data.video.title}</h1>
        <p className="card-meta" style={{ marginTop: 6 }}>{data.video.folderPath}</p>
      </div>
    </div>
  );
}
