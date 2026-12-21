import type { ReactNode } from "react";
import styles from "./StoryCanvas.module.css";

function range<T>(count: number, make: (i: number) => T) {
  return Array.from({ length: count }, (_, i) => make(i));
}

const DEG = Math.PI / 180;
const n = (value: number) => value.toFixed(1);

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <svg className={styles.background} viewBox="0 0 1080 1920" fill="none" aria-hidden="true">
      {children}
    </svg>
  );
}

export function CourtLines({ color }: { color: string }) {
  return (
    <Backdrop>
      <g stroke={color} strokeWidth="5">
        <rect x="40" y="40" width="1000" height="1840" rx="44" />
        <path d="M40 218H1040M40 1702H1040M540 40V218M540 1702V1880" />
      </g>
    </Backdrop>
  );
}

/** Holes spread evenly over a sphere, flattened toward the edge like a real ball. */
export function BallHoles({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  return range(44, (i) => {
    const y = 1 - (2 * (i + 0.5)) / 44;
    const ring = Math.sqrt(1 - y * y);
    const x = ring * Math.cos(i * 2.39996);
    const z = ring * Math.sin(i * 2.39996);
    if (z < 0.15) return null;
    return (
      <ellipse
        key={i}
        transform={`translate(${n(cx + x * r)} ${n(cy + y * r)}) rotate(${n(Math.atan2(y, x) / DEG)})`}
        rx={n(r * 0.085 * z)}
        ry={n(r * 0.085)}
        fill={color}
      />
    );
  });
}

function Palm({ x, height, lean }: { x: number; height: number; lean: number }) {
  const topX = x + 60 * lean;
  const topY = 1960 - height;
  return (
    <g stroke="#1d0a30" strokeLinecap="round">
      <path d={`M${x} 1960q${20 * lean} ${-height / 2} ${60 * lean} ${-height}`} strokeWidth="24" />
      {[-165, -140, -110, -65, -35, -12].map((angle) => {
        const dx = Math.cos(angle * DEG) * 170;
        const dy = Math.sin(angle * DEG) * 170;
        return (
          <path
            key={angle}
            d={`M${topX} ${topY}Q${n(topX + dx * 0.6)} ${n(topY + dy * 0.75 - 20)} ${n(topX + dx)} ${n(topY + dy * 0.5 + 75)}`}
            strokeWidth="26"
          />
        );
      })}
    </g>
  );
}

export function SunsetBackground() {
  return (
    <Backdrop>
      <circle cx="800" cy="330" r="285" fill="#ffe680" />
      <BallHoles cx={800} cy={330} r={285} color="#ffc658" />
      <Palm x={90} height={300} lean={1} />
      <Palm x={1000} height={250} lean={-1} />
      <g stroke="#1d0a30" strokeWidth="4" opacity="0.9">
        {range(28, (i) => <path key={`v${i}`} d={`M${i * 40} 1790V1920`} />)}
        {range(4, (i) => <path key={`h${i}`} d={`M0 ${1812 + i * 32}H1080`} />)}
      </g>
      <rect y="1772" width="1080" height="20" fill="#fff2d2" />
    </Backdrop>
  );
}

const BUNTING_COLORS = ["#d81f2f", "#ffffff", "#12934f", "#2456c7", "#ef5fa7"];
const TRIM_COLORS = ["#d81f2f", "#2456c7", "#12934f"];

export function FiestaBackground() {
  const ray = (angle: number) =>
    `${n(540 + 2000 * Math.cos(angle * DEG))} ${n(760 + 2000 * Math.sin(angle * DEG))}`;
  return (
    <Backdrop>
      {range(18, (i) => <path key={i} d={`M540 760L${ray(i * 20)}L${ray(i * 20 + 10)}Z`} fill="#ffb400" />)}
      {[{ y: 10, shift: 0 }, { y: 120, shift: 3 }].map(({ y, shift }) => (
        <g key={y}>
          <path d={`M-20 ${y}Q540 ${y + 100} 1100 ${y}`} stroke="#1c2a6b" strokeWidth="7" />
          {range(11, (i) => {
            const t = (i * 100 + 70) / 1120;
            return (
              <path
                key={i}
                d={`M${i * 100 + 2} ${n(y + 200 * t * (1 - t))}h92l-46 88z`}
                fill={BUNTING_COLORS[(i + shift) % BUNTING_COLORS.length]}
              />
            );
          })}
        </g>
      ))}
      {range(18, (i) => (
        <g key={`trim${i}`}>
          <path d={`M${i * 60} 1920v-90l30-50 30 50v90z`} fill={TRIM_COLORS[i % 3]} />
          <circle cx={i * 60 + 30} cy="1850" r="12" fill="#fff" />
        </g>
      ))}
    </Backdrop>
  );
}

export function ArcadeBackground() {
  return (
    <Backdrop>
      <g fill="#fff" opacity="0.35">
        {range(70, (i) => <rect key={i} x={(i * 397) % 1080} y={(i * 733) % 1920} width="8" height="8" />)}
      </g>
      {["#e0297c", "#ff9d2e", "#54e0ff"].map((color, row) => (
        <g key={color} fill={color}>
          {range(9, (i) => <rect key={i} x={i * 120 + 6} y={40 + row * 54} width="108" height="42" />)}
        </g>
      ))}
      <rect x="330" y="1820" width="260" height="34" fill="#54e0ff" />
      <path d="M700 1730h40v20h20v40h-20v20h-40v-20h-20v-40h20z" fill="#d4ff3c" />
      <path d="M620 1790h16v16h-16zM580 1806h12v12h-12z" fill="#d4ff3c" opacity="0.6" />
      <path d={range(240, (i) => `M0 ${i * 8 + 1}H1080`).join("")} stroke="#000" strokeWidth="2" opacity="0.28" />
    </Backdrop>
  );
}
