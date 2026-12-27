import { useEffect, useRef, useState } from "react";
import { useWorld } from "../world/Stage.tsx";

/**
 * The number that stands in the sky. The page holds it as text, for whoever listens and for a
 * browser that cannot draw the world; the world draws it among its own clouds, in the same place.
 * Cold pulls its letters narrow and tall, and heat spreads them.
 */

const STRETCHES = [
  { under: 1, name: "extra-condensed", share: 62.5 },
  { under: 8, name: "condensed", share: 75 },
  { under: 14, name: "semi-condensed", share: 87.5 },
  { under: 21, name: "normal", share: 100 },
  { under: 28, name: "semi-expanded", share: 112.5 },
  { under: Infinity, name: "expanded", share: 125 },
];
/** Room round the letters in the picture, for their shadow. */
const ROOM = 60;
const FONT = '"Archivo Variable"';

const pen = document.createElement("canvas").getContext("2d");

export function Figure(props: { text: string; value: number | undefined }) {
  const text = props.text.replace("-", "−");
  const world = useWorld();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  const stretch = STRETCHES.find((each) => (props.value ?? 16) < each.under) ?? { name: "normal", share: 100 };

  // As big as its place lets it be.
  useEffect(() => {
    const parent = box.current?.parentElement;
    if (parent === null || parent === undefined) return;
    const fit = (): void => {
      if (pen === null) return;
      pen.font = `760 ${stretch.name} 100px ${FONT}`;
      const wide = Math.max(pen.measureText(text).width, 90) / 100;
      setSize(Math.round(Math.min((parent.clientWidth * 0.96) / wide, window.innerHeight * 0.36, 420)));
    };
    const watch = new ResizeObserver(fit);
    watch.observe(parent);
    void document.fonts.load(`760 100px ${FONT}`).then(fit);
    return () => watch.disconnect();
  }, [text, stretch.name]);

  useEffect(() => {
    const element = box.current;
    if (world === undefined || element === null || size === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    const picture = document.createElement("canvas");
    const [width, height] = [element.offsetWidth, element.offsetHeight];
    picture.width = Math.max(1, Math.round(width * ratio));
    picture.height = Math.max(1, Math.round(height * ratio));
    const context = picture.getContext("2d");
    if (context === null) return;
    // The letters in red and their shadow in green: the world lays each down in its own way.
    context.fillStyle = "#000";
    context.fillRect(0, 0, picture.width, picture.height);
    context.scale(ratio, ratio);
    context.font = `760 ${stretch.name} ${size}px ${FONT}`;
    context.textBaseline = "alphabetic";
    const letters = context.measureText("0");
    const base = height / 2 + letters.actualBoundingBoxAscent / 2;
    context.shadowColor = "#0f0";
    context.shadowBlur = 46 * ratio;
    context.fillStyle = "#0f0";
    context.fillText(text, ROOM, base);
    context.shadowColor = "transparent";
    context.fillStyle = "#f00";
    context.fillText(text, ROOM, base);
    world.setFigure(picture, element);
    return () => world.setFigure(undefined, undefined);
  }, [world, text, size, stretch.name]);

  return (
    <div className="relative" style={{ height: size * 0.76 }}>
      <div ref={box} className="pointer-events-none absolute" style={{ inset: -ROOM }} />
      <p
        className={`absolute inset-0 flex items-center leading-none font-[760] whitespace-nowrap select-none ${world === undefined ? "" : "text-transparent text-shadow-none"}`}
        style={{ fontSize: size, fontStretch: `${stretch.share}%` }}
      >
        {text}
      </p>
    </div>
  );
}
