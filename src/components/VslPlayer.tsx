import { useCallback, useEffect, useRef, useState } from "react";

// Exponente de la curva de progreso visual.
// menor que 1 acelera el comienzo y frena el final; 1 es lineal.
const EXPONENTE = 0.6;

const IconMuted = () => (
  <svg
    width="28"
    height="28"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="vsl-player__btn-icon"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="23" y1="9" x2="17" y2="15" />
    <line x1="17" y1="9" x2="23" y2="15" />
  </svg>
);

const IconSpeaker = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
  </svg>
);

const IconPlay = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="6 4 20 12 6 20 6 4" />
  </svg>
);

const IconPause = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </svg>
);

const IconFullscreen = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M8 3H5a2 2 0 0 0-2 2v3" />
    <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
    <path d="M3 16v3a2 2 0 0 0 2 2h3" />
    <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
  </svg>
);

interface VslPlayerProps {
  src: string;
  /** Duración real del video en segundos (respaldo si la metadata no cargó aún). */
  durationFallback?: number;
  /**
   * Exponente de la curva de progreso visual.
   * menor que 1 acelera el comienzo y frena el final; 1 es lineal.
   * Por defecto 0.6 (valor histórico de la landing principal).
   */
  exponent?: number;
  variant?: "landscape" | "portrait";
}

const VslPlayer = ({
  src,
  durationFallback = 196,
  exponent = 0.6,
  variant = "landscape",
}: VslPlayerProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  // overlay dismissed (user clicked to listen) — never comes back
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [showControls, setShowControls] = useState(false);
  const [autoplayFailed, setAutoplayFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  const applyPlaybackRate = useCallback(() => {
    if (videoRef.current) videoRef.current.playbackRate = 1.15;
  }, []);

  // Curva acelerada: progresoVisual = progresoReal ^ EXPONENTE
  const handleTimeUpdate = useCallback(() => {
    const v = videoRef.current;
    const duration =
      v?.duration && isFinite(v.duration) ? v.duration : durationFallback;
    if (!duration) return;
    const real = Math.min(1, Math.max(0, (v?.currentTime ?? 0) / duration));
    const visual = Math.pow(real, exponent);
    setProgress(visual * 100);
  }, [durationFallback, exponent]);

  const handleEnded = useCallback(() => {
    setProgress(100);
  }, []);

  // Autoplay muted on mount
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.volume = 1;
    const p = v.play();
    if (p) {
      p.then(() => setPlaying(true)).catch(() => setAutoplayFailed(true));
    }
  }, []);

  // Overlay click: unmute, restart, play with audio, hide overlay forever
  const handleOverlayClick = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    v.currentTime = 0;
    applyPlaybackRate();
    const p = v.play();
    if (p) p.then(() => setPlaying(true)).catch(() => {});
    setStarted(true);
    setAutoplayFailed(false);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    applyPlaybackRate();
    if (v.paused) {
      v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const handleVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    if (!v) return;
    const val = parseFloat(e.target.value);
    v.volume = val;
    setVolume(val);
    if (val === 0) {
      v.muted = true;
      setMuted(true);
    } else if (v.muted) {
      v.muted = false;
      setMuted(false);
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Controls auto-hide
  const revealControls = useCallback(() => {
    if (!started) return;
    setShowControls(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(
      () => setShowControls(false),
      2000,
    );
  }, [started]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const onVideoPlay = () => {
    applyPlaybackRate();
    setPlaying(true);
  };
  const onVideoPause = () => setPlaying(false);

  const overlayText = autoplayFailed ? "Tocá para reproducir" : "Tocá para escuchar";
  const overlayLead = autoplayFailed ? "Tu video te está esperando" : "Tu video ya comenzó";

  return (
    <div
      className={`vsl-player ${variant === "portrait" ? "vsl-player--portrait" : ""}`}
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => setShowControls(false)}
      onTouchStart={revealControls}
    >
      <video
        ref={videoRef}
        className="vsl-player__video"
        src={src}
        preload="metadata"
        playsInline
        muted
        controls={false}
        controlsList="nodownload noplaybackrate noremoteplayback"
        disablePictureInPicture
        onContextMenu={(e) => e.preventDefault()}
        onLoadedMetadata={applyPlaybackRate}
        onPlay={onVideoPlay}
        onPause={onVideoPause}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
      />

      {/* Click-to-listen / click-to-play overlay (disappears forever after click) */}
      {!started && (
        <button
          type="button"
          className="vsl-player__overlay"
          onClick={handleOverlayClick}
          aria-label={overlayText}
        >
          <span className="vsl-player__btn">
            <span className="vsl-player__lead">{overlayLead}</span>
            <IconMuted />
            <span>{overlayText}</span>
          </span>
        </button>
      )}

      {/* Custom controls bar */}
      {started && (
        <div
          className={`vsl-player__controls ${showControls ? "vsl-player__controls--show" : ""}`}
        >
          <button
            type="button"
            className="vsl-player__ctrl-btn"
            onClick={togglePlay}
            aria-label={playing ? "Pausar" : "Reproducir"}
          >
            {playing ? <IconPause /> : <IconPlay />}
          </button>
          <button
            type="button"
            className="vsl-player__ctrl-btn"
            onClick={toggleMute}
            aria-label={muted ? "Quitar silencio" : "Silenciar"}
          >
            {muted || volume === 0 ? <IconMuted /> : <IconSpeaker />}
          </button>
          <input
            type="range"
            className="vsl-player__volume"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={handleVolume}
            aria-label="Volumen"
          />
          <span className="vsl-player__spacer" />
          <button
            type="button"
            className="vsl-player__ctrl-btn"
            onClick={toggleFullscreen}
            aria-label="Pantalla completa"
          >
            <IconFullscreen />
          </button>
        </div>
      )}

      {/* Non-linear progress bar — always visible once started, non-interactive */}
      {started && (
        <div className="vsl-player__progress" aria-hidden="true">
          <div
            className="vsl-player__progress-fill"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
};

export default VslPlayer;
