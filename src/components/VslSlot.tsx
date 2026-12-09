import { useEffect, useRef, useState } from "react";

const ACCOUNT_ID = "f2731136-98ca-448a-966f-e779f8cf0481";

interface VslSlotProps {
  playerId: string;
  videoId: string;
  label: string;
}

/** Monta el web component de VTurb antes de cargar su script asíncrono. */
const VslSlot = ({ playerId, videoId, label }: VslSlotProps) => {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setFailed(false);
    const scriptUrl = `https://scripts.converteai.net/${ACCOUNT_ID}/players/${playerId}/v4/player.js`;
    const videoUrl = `https://cdn.converteai.net/${ACCOUNT_ID}/${videoId}/main.m3u8`;
    const hints = [[scriptUrl, "script"], [videoUrl, "fetch"]].map(([href, as]) => {
      const link = document.createElement("link");
      link.rel = "preload";
      link.href = href;
      link.as = as;
      if (as === "fetch") link.crossOrigin = "anonymous";
      document.head.appendChild(link);
      return link;
    });

    // VTurb administra el contenido del elemento, fuera del árbol de React.
    const player = document.createElement("vturb-smartplayer");
    player.id = `vid-${playerId}`;
    player.style.cssText = "display:block;margin:0 auto;width:100%";
    const placeholder = document.createElement("div");
    placeholder.className = "vturb-player-placeholder";
    placeholder.style.cssText = "position:relative;width:100%;padding:56.25% 0 0;z-index:0;background-color:black";
    player.appendChild(placeholder);
    container.appendChild(player);

    // El script de cada video configura una instancia concreta. Debe ejecutarse
    // otra vez al remontar; la biblioteca compartida se deduplica dentro de VTurb.
    let script: HTMLScriptElement;
    let retryTimer: number | undefined;
    let retries = 0;
    const load = () => {
      script = document.createElement("script");
      script.src = scriptUrl;
      script.async = true;
      script.onerror = () => {
        script.remove();
        if (retries++ < 1) retryTimer = window.setTimeout(load, 1000);
        else setFailed(true);
      };
      document.head.appendChild(script);
    };
    load();

    return () => {
      window.clearTimeout(retryTimer);
      script.onerror = null;
      script.remove();
      player.remove();
      hints.forEach((link) => link.remove());
    };
  }, [playerId, videoId, attempt]);

  return (
    <div role="region" aria-label={label}>
      <div ref={containerRef} />
      {failed && (
        <div role="alert" className="text-center p-4">
          <p>No pudimos cargar el video. Revisá tu conexión e intentá otra vez.</p>
          <button type="button" className="underline" onClick={() => setAttempt((value) => value + 1)}>
            Reintentar video
          </button>
        </div>
      )}
    </div>
  );
};

export default VslSlot;
