import { useEffect, useRef } from "react";
import type { Weather } from "../WeatherIcon.tsx";

/**
 * The sky over a place: its colour from where the sun stands, and what falls from it or crosses it
 * from the day's forecast. Everything written over it is white, so no sky here is ever pale.
 */

interface Air {
  top: string;
  bottom: string;
}

function airOf(elevation: number, weather: Weather): Air {
  const dull = weather !== "clear" && weather !== "partly";
  if (elevation < -8) return dull ? { top: "#111821", bottom: "#2a3644" } : { top: "#070f24", bottom: "#22365f" };
  if (elevation < 6) return dull ? { top: "#28323f", bottom: "#5d5a68" } : { top: "#1d2d5e", bottom: "#a8514a" };
  if (weather === "storm") return { top: "#29323d", bottom: "#4d5c6a" };
  return dull ? { top: "#40566a", bottom: "#5b7387" } : { top: "#12549f", bottom: "#3277bd" };
}

interface Fleck {
  x: number;
  y: number;
  /** How near it is, 0 to 1: near ones are larger and faster. */
  near: number;
}

/** Flecks a square of ten thousand pixels holds. */
const DENSITY = { rain: 3.2, drizzle: 1.2, snow: 1.6, stars: 1.8 };

export function Sky(props: { elevation: number; weather: Weather }) {
  const { weather } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const night = props.elevation < -4;
  const air = airOf(props.elevation, weather);
  const falling = weather === "rain" || weather === "storm" ? "rain" : weather === "drizzle" || weather === "showers" ? "drizzle" : weather === "snow" ? "snow" : undefined;
  const stars = night && (weather === "clear" || weather === "partly");

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (element === null || context === null || context === undefined) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const kind = falling ?? (stars ? "stars" : undefined);
    let flecks: Fleck[] = [];
    let frame = 0;
    let shown = true;
    let last = performance.now();

    const draw = (now: number): void => {
      const { clientWidth: width, clientHeight: height } = element;
      const elapsed = Math.min(50, now - last) / 1000;
      last = now;
      context.clearRect(0, 0, width, height);
      for (const fleck of flecks) {
        if (kind === "stars") {
          // Twinkling is each star's own slow wave.
          context.fillStyle = `rgba(255,255,255,${(0.25 + fleck.near * 0.6) * (still ? 1 : 0.75 + 0.25 * Math.sin(now / 900 + fleck.x))})`;
          context.beginPath();
          context.arc(fleck.x, fleck.y * 0.7, 0.5 + fleck.near * 0.9, 0, Math.PI * 2);
          context.fill();
          continue;
        }
        const speed = kind === "snow" ? 25 + fleck.near * 45 : 480 + fleck.near * 520;
        if (!still) {
          fleck.y += speed * elapsed;
          fleck.x += (kind === "snow" ? Math.sin(now / 1400 + fleck.near * 20) * 14 : -speed * 0.16) * elapsed;
        }
        if (fleck.y > height + 20) [fleck.x, fleck.y] = [Math.random() * width * 1.2, -20];
        if (kind === "snow") {
          context.fillStyle = `rgba(255,255,255,${0.35 + fleck.near * 0.5})`;
          context.beginPath();
          context.arc(fleck.x, fleck.y, 1 + fleck.near * 2, 0, Math.PI * 2);
          context.fill();
        } else {
          const length = 9 + fleck.near * 13;
          context.strokeStyle = `rgba(215,232,250,${0.12 + fleck.near * 0.3})`;
          context.lineWidth = 0.8 + fleck.near * 0.7;
          context.beginPath();
          context.moveTo(fleck.x, fleck.y);
          context.lineTo(fleck.x - length * 0.16, fleck.y + length);
          context.stroke();
        }
      }
      frame = !still && shown && flecks.length > 0 ? requestAnimationFrame(draw) : 0;
    };
    const wake = (): void => {
      if (frame === 0) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio);
      const { clientWidth: width, clientHeight: height } = element;
      element.width = width * ratio;
      element.height = height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = kind === undefined ? 0 : Math.round(((width * height) / 10_000) * DENSITY[kind]);
      flecks = Array.from({ length: count }, () => ({ x: Math.random() * width, y: Math.random() * height, near: Math.random() }));
      wake();
    });
    size.observe(element);
    // Nothing is drawn for a sky that has been scrolled away.
    const sight = new IntersectionObserver(([entry]) => {
      shown = entry?.isIntersecting === true;
      if (shown) wake();
    });
    sight.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      sight.disconnect();
    };
  }, [falling, stars]);

  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden" style={{ background: `linear-gradient(180deg, ${air.top}, ${air.bottom})` }}>
      {!night && (weather === "clear" || weather === "partly" || weather === "showers") ? (
        <div className="absolute -top-44 -right-40 size-[34rem] lg:right-[6%] rounded-full bg-[radial-gradient(circle,#fff6dc_0%,#ffe9b0_11%,rgba(255,240,205,.42)_15%,rgba(255,255,255,.16)_38%,transparent_68%)]" />
      ) : null}
      {weather === "clear" ? null : (
        <div className="absolute inset-0 opacity-70 [animation:drift_70s_ease-in-out_infinite_alternate] motion-reduce:animate-none">
          <div className="absolute -top-16 left-[30%] h-40 w-[32rem] rounded-full bg-white/12 blur-3xl" />
          <div className="absolute top-24 -left-24 h-32 w-[26rem] rounded-full bg-white/10 blur-3xl" />
          <div className="absolute top-52 left-[55%] h-36 w-[30rem] rounded-full bg-white/8 blur-3xl" />
        </div>
      )}
      <canvas ref={canvas} className="absolute inset-0 size-full" />
    </div>
  );
}
