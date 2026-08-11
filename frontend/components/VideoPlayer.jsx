import { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import { api } from "../lib/api";

function fmt(sec) {
  if (!Number.isFinite(sec)) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h ? String(m).padStart(2, "0") : m;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function VideoPlayer({ videoId, src, title, resumeAt = 0, onNext }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const wrapRef = useRef(null);
  const hideTimer = useRef(null);
  const saveTimer = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(resumeAt);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [levels, setLevels] = useState([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = auto (ABR)
  const [loading, setLoading] = useState(true);

  // --- attach hls.js / native HLS (Safari) ---
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    if (Hls.isSupported()) {
      const hls = new Hls({ maxBufferLength: 30, enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(hls.levels);
        setLoading(false);
        if (resumeAt > 1) video.currentTime = resumeAt;
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => setCurrentLevel(data.level));
      return () => hls.destroy();
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      video.addEventListener("loadedmetadata", () => {
        setLoading(false);
        if (resumeAt > 1) video.currentTime = resumeAt;
      });
    }
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- progress persistence: every 10s + on pause/unmount ---
  const saveProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    api(`/history/${videoId}`, {
      method: "POST",
      body: JSON.stringify({ positionSec: video.currentTime, durationSec: video.duration }),
    }).catch(() => {});
  }, [videoId]);

  useEffect(() => {
    saveTimer.current = setInterval(saveProgress, 10000);
    return () => {
      clearInterval(saveTimer.current);
      saveProgress();
    };
  }, [saveProgress]);

  // --- native video element event wiring ---
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTime = () => setCurrent(video.currentTime);
    const onDur = () => setDuration(video.duration || 0);
    const onProgress = () => {
      if (video.buffered.length) setBuffered(video.buffered.end(video.buffered.length - 1));
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      saveProgress();
    };
    const onEnded = () => {
      saveProgress();
      onNext?.();
    };

    video.addEventListener("timeupdate", onTime);
    video.addEventListener("durationchange", onDur);
    video.addEventListener("progress", onProgress);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("durationchange", onDur);
      video.removeEventListener("progress", onProgress);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
    };
  }, [saveProgress, onNext]);

  // --- auto-hide controls while playing ---
  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimer.current);
    if (playing) {
      hideTimer.current = setTimeout(() => setControlsVisible(false), 2800);
    }
  }, [playing]);

  useEffect(() => wakeControls(), [playing, wakeControls]);

  // --- keyboard shortcuts ---
  useEffect(() => {
    const onKey = (e) => {
      const video = videoRef.current;
      if (!video) return;
      if (e.code === "Space") { e.preventDefault(); togglePlay(); }
      if (e.code === "ArrowRight") video.currentTime += 10;
      if (e.code === "ArrowLeft") video.currentTime -= 10;
      if (e.code === "KeyF") toggleFullscreen();
      if (e.code === "KeyM") toggleMute();
      wakeControls();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function togglePlay() {
    const video = videoRef.current;
    if (video.paused) video.play(); else video.pause();
  }

  function seek(e) {
    const video = videoRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    video.currentTime = pct * duration;
  }

  function toggleMute() {
    const video = videoRef.current;
    video.muted = !video.muted;
    setMuted(video.muted);
  }

  function changeVolume(e) {
    const v = Number(e.target.value);
    videoRef.current.volume = v;
    setVolume(v);
    setMuted(v === 0);
  }

  function toggleFullscreen() {
    const el = wrapRef.current;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.();
      setFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setFullscreen(false);
    }
  }

  function setQuality(levelIndex) {
    if (hlsRef.current) hlsRef.current.currentLevel = levelIndex; // -1 = back to auto ABR
    setCurrentLevel(levelIndex);
  }

  const pct = duration ? (current / duration) * 100 : 0;
  const bufferedPct = duration ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={wrapRef}
      className="player"
      onMouseMove={wakeControls}
      onClick={() => wakeControls()}
    >
      <video
        ref={videoRef}
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        playsInline
      />

      {loading && <div className="player-spinner" />}

      <div className={`player-controls ${controlsVisible ? "visible" : ""}`}>
        <div className="player-top">
          <span className="player-title">{title}</span>
          <span className="player-audio-tag">HINDI</span>
        </div>

        <div className="player-seek" onClick={seek}>
          <div className="player-seek-buffered" style={{ width: `${bufferedPct}%` }} />
          <div className="player-seek-played" style={{ width: `${pct}%` }} />
          <div className="player-seek-handle" style={{ left: `${pct}%` }} />
        </div>

        <div className="player-bottom">
          <div className="player-bottom-left">
            <button onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
              {playing ? "❚❚" : "▶"}
            </button>
            <button onClick={toggleMute} aria-label="Mute">{muted || volume === 0 ? "🔇" : "🔊"}</button>
            <input
              type="range" min="0" max="1" step="0.05"
              value={muted ? 0 : volume}
              onChange={changeVolume}
              className="player-volume"
            />
            <span className="player-time">{fmt(current)} / {fmt(duration)}</span>
          </div>

          <div className="player-bottom-right">
            {levels.length > 0 && (
              <select
                className="player-quality"
                value={currentLevel}
                onChange={(e) => setQuality(Number(e.target.value))}
              >
                <option value={-1}>Auto</option>
                {levels.map((lvl, i) => (
                  <option key={i} value={i}>{lvl.height}p</option>
                ))}
              </select>
            )}
            <button onClick={toggleFullscreen} aria-label="Fullscreen">
              {fullscreen ? "⤢" : "⛶"}
            </button>
          </div>
        </div>
      </div>

      <style jsx>{`
        .player {
          position: relative;
          width: 100%;
          aspect-ratio: 16/9;
          background: #000;
          border-radius: 10px;
          overflow: hidden;
        }
        video { width: 100%; height: 100%; object-fit: contain; background: #000; cursor: pointer; }

        .player-spinner {
          position: absolute; inset: 0;
          display: flex; align-items: center; justify-content: center;
        }
        .player-spinner::after {
          content: ""; width: 36px; height: 36px;
          border: 3px solid rgba(242,169,59,0.25); border-top-color: var(--accent);
          border-radius: 50%; animation: spin 0.9s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .player-controls {
          position: absolute; inset: 0;
          display: flex; flex-direction: column; justify-content: space-between;
          padding: 14px 16px;
          background: linear-gradient(180deg, rgba(0,0,0,0.55) 0%, transparent 18%, transparent 70%, rgba(0,0,0,0.75) 100%);
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.2s ease;
        }
        .player-controls.visible { opacity: 1; pointer-events: auto; }

        .player-top { display: flex; justify-content: space-between; align-items: center; }
        .player-title { font-family: var(--font-body); font-size: 14px; font-weight: 500; color: #f3f1ea; }
        .player-audio-tag {
          font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.08em;
          border: 1px solid var(--accent-dim); color: var(--accent);
          padding: 2px 6px; border-radius: 4px;
        }

        .player-seek {
          position: relative; height: 14px; display: flex; align-items: center; cursor: pointer;
        }
        .player-seek::before {
          content: ""; position: absolute; left: 0; right: 0; height: 3px;
          background: rgba(255,255,255,0.2); border-radius: 2px;
        }
        .player-seek-buffered, .player-seek-played {
          position: absolute; left: 0; height: 3px; border-radius: 2px;
        }
        .player-seek-buffered { background: rgba(255,255,255,0.35); }
        .player-seek-played { background: var(--accent); }
        .player-seek-handle {
          position: absolute; width: 12px; height: 12px; margin-left: -6px;
          background: var(--accent); border-radius: 50%;
          box-shadow: 0 0 0 4px rgba(242,169,59,0.2);
        }

        .player-bottom { display: flex; justify-content: space-between; align-items: center; }
        .player-bottom-left, .player-bottom-right { display: flex; align-items: center; gap: 12px; }
        .player-bottom button { font-size: 16px; color: #f3f1ea; }
        .player-time { font-family: var(--font-mono); font-size: 12px; color: #d8d6cc; }
        .player-volume { width: 70px; accent-color: var(--accent); }
        .player-quality {
          background: rgba(0,0,0,0.4); color: #f3f1ea; border: 1px solid rgba(255,255,255,0.25);
          border-radius: 6px; font-size: 12px; padding: 3px 6px;
        }

        @media (max-width: 640px) {
          .player-volume { display: none; }
          .player-title { max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        }
      `}</style>
    </div>
  );
}
