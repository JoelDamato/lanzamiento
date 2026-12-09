import { useEffect, useState } from "react";
import { CLASS_START_ISO, CLASS_DATE_LABEL, CLASS_DURATION_MIN } from "@/config";

const TARGET = new Date(CLASS_START_ISO).getTime();

const getTimeLeft = () => {
  const diff = TARGET - Date.now();
  if (diff <= 0) return null;
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
};

const pad = (n: number) => String(n).padStart(2, "0");

export const TopbarCountdown = () => {
  const [left, setLeft] = useState(getTimeLeft);

  useEffect(() => {
    const t = setInterval(() => setLeft(getTimeLeft()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!left) {
    return (
      <div className="countdown countdown--live">
        <span className="countdown__dot countdown__dot--live" />
        {Date.now() < TARGET + CLASS_DURATION_MIN * 60000 ? "¡En vivo ahora!" : "La clase finalizó"}
      </div>
    );
  }

  return (
    <div
      className="countdown"
      title={`Cuenta regresiva hasta el ${CLASS_DATE_LABEL.toLowerCase()} a las 19:00 hs (Argentina)`}
    >
      <span className="countdown__label">Empieza en</span>
      <span className="countdown__dot" />
      <span className="countdown__time">
        {pad(left.days)}<small>d</small> : {pad(left.hours)}<small>h</small> :{" "}
        {pad(left.minutes)}<small>m</small> : {pad(left.seconds)}<small>s</small>
      </span>
    </div>
  );
};
