/**
 * The app's own solid icon set, drawn on a 24×24 grid.
 * F = filled shape (a second subpath inside the first cuts a hole),
 * L = thick rounded line, for arrows, ticks and other glyphs with no body.
 */
import type { ReactNode, SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "strokeWidth"> & {
  size?: number | string;
  /** Accepted so call sites stay simple; solid icons have one weight. */
  strokeWidth?: number;
};
export type AppIcon = (props: IconProps) => ReactNode;

const F = (d: string) => <path key={d} d={d} fillRule="evenodd" clipRule="evenodd" />;
const L = (d: string, width = 3) => (
  <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);
/** Circle as a subpath, so it can be filled or cut out of another shape. */
const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** Rounded rectangle subpath. */
const r = (x: number, y: number, w: number, h: number, rad = 2) =>
  `M${x + rad} ${y}h${w - 2 * rad}a${rad} ${rad} 0 0 1 ${rad} ${rad}v${h - 2 * rad}a${rad} ${rad} 0 0 1 ${-rad} ${rad}h${2 * rad - w}a${rad} ${rad} 0 0 1 ${-rad} ${-rad}v${2 * rad - h}a${rad} ${rad} 0 0 1 ${rad} ${-rad}Z`;

function icon(...shapes: ReactNode[]): AppIcon {
  return function Icon({ size = 24, strokeWidth, children, ...props }: IconProps) {
    void strokeWidth;
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden={props["aria-label"] ? undefined : true}
        focusable="false"
        {...props}
      >
        {shapes}
        {children}
      </svg>
    );
  };
}

// Shared bodies
const disc = c(12, 12, 10.5);
const head = c(9, 7.5, 4.5);
const torso = "M1.5 20.5c0-4.2 3.4-7 7.5-7s7.5 2.8 7.5 7c0 .9-.7 1.5-1.5 1.5H3c-.8 0-1.5-.6-1.5-1.5Z";
const calendar = [F("M7 1.5a1.5 1.5 0 0 1 1.5 1.5v1h7V3a1.5 1.5 0 0 1 3 0v1H19a3 3 0 0 1 3 3v1.5H2V7a3 3 0 0 1 3-3h.5V3A1.500 1.500 0 0 1 7 1.500Z")];
const calendarBody = "M2 10h20v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3Z";
const eye = "M12 4.500c5.500 0 9.300 4.300 10.600 6.500a2 2 0 0 1 0 2c-1.300 2.200-5.100 6.500-10.600 6.500S2.700 15.200 1.400 13a2 2 0 0 1 0-2C2.700 8.800 6.500 4.500 12 4.500Z";
const lens = c(10.500, 10.500, 8.500);
const handle = L("M17 17l4 4", 3.500);
const slash = L("M3.500 3.500l17 17", 2.500);

export const Activity = icon(L("M2 12h4l3-8 6 16 3-8h4"));
export const AlertCircle = icon(F(`${disc}M10.500 7a1.500 1.500 0 0 1 3 0v5.500a1.500 1.500 0 0 1-3 0Z${c(12, 16.700, 1.600)}`));
export const AlertTriangle = icon(F(`M9.800 3.300a2.500 2.500 0 0 1 4.400 0l8.500 15a2.500 2.500 0 0 1-2.200 3.700h-17a2.500 2.500 0 0 1-2.200-3.700ZM10.600 9a1.400 1.400 0 0 1 2.800 0v5a1.400 1.400 0 0 1-2.800 0Z${c(12, 18, 1.500)}`));
export const Archive = icon(F(r(2, 3, 20, 5, 1.500)), F(`M3.500 9.500h17V19a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 19Z${r(8.500, 12, 7, 2.500, 1.200)}`));
export const ArrowDown = icon(L("M12 4v16M5.500 13.500L12 20l6.500-6.500"));
export const ArrowUp = icon(L("M12 20V4M5.500 10.500L12 4l6.500 6.500"));
export const ArrowLeft = icon(L("M20 12H4M10.500 5.500L4 12l6.500 6.500"));
export const ArrowRight = icon(L("M4 12h16M13.500 5.500L20 12l-6.500 6.500"));
export const ArrowLeftRight = icon(L("M4 8h16M15.500 3.500L20 8l-4.500 4.500M20 16H4M8.500 11.500L4 16l4.500 4.500", 2.500));
export const ArrowUpDown = icon(L("M8 4v16M3.500 15.500L8 20l4.500-4.500M16 20V4M11.500 8.500L16 4l4.500 4.500", 2.500));
export const Award = icon(F(`${c(12, 8.500, 7.500)}${c(12, 8.500, 3)}`), F("M6.500 15.500l-2 6.500 4-1.200 2.500 2.700 1.500-6.500a9 9 0 0 1-6-1.500ZM17.500 15.500l2 6.500-4-1.200-2.500 2.700-1.500-6.500a9 9 0 0 0 6-1.500Z"));
export const Backpack = icon(L("M9 5V4.500a3 3 0 0 1 6 0V5", 2.200), F(`M4 11a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z${r(7.500, 13, 9, 5.500, 1.500)}`));
export const BellRing = icon(F("M12 2.500a7 7 0 0 1 7 7c0 4 .900 5.600 1.800 6.600.700.800.200 2.100-.900 2.100H4.100c-1.100 0-1.600-1.300-.900-2.100.900-1 1.800-2.600 1.800-6.600a7 7 0 0 1 7-7ZM9 19.500h6a3 3 0 0 1-6 0Z"), L("M2 7.500a8 8 0 0 1 2.500-4.500M22 7.500A8 8 0 0 0 19.500 3", 2));
export const BookOpen = icon(F("M2 4.500A1.500 1.500 0 0 1 3.500 3H7a4 4 0 0 1 4 4v14a4 3 0 0 0-4-2H3.500A1.500 1.500 0 0 1 2 17.500ZM22 4.500A1.500 1.500 0 0 0 20.500 3H17a4 4 0 0 0-4 4v14a4 3 0 0 1 4-2h3.500a1.500 1.500 0 0 0 1.500-1.500Z"));
export const Calendar = icon(...calendar, F(`${calendarBody}${r(6, 13, 4, 4, 1)}`));
export const CalendarX2 = icon(...calendar, F(`${calendarBody}M8.400 13.600l1.200-1.200 2.400 2.400 2.400-2.400 1.200 1.200-2.400 2.400 2.400 2.400-1.200 1.200-2.400-2.400-2.400 2.400-1.200-1.200 2.400-2.400Z`));
export const Camera = icon(F(`M8.500 3.500h7L17.500 6H19a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h1.500Z${c(12, 13, 4.200)}`), F(c(12, 13, 2.200)));
export const Check = icon(L("M4 12.500l5 5L20 6.500", 3.500));
export const CheckCircle2 = icon(F(`${disc}M16.300 7.600l1.900 1.900-7.700 7.700-4.700-4.700 1.900-1.900 2.800 2.800Z`));
export const ChevronDown = icon(L("M5.500 9l6.500 6.500L18.500 9", 3.500));
export const ChevronUp = icon(L("M5.500 15L12 8.500l6.500 6.500", 3.500));
export const ChevronLeft = icon(L("M15 5.500L8.500 12l6.500 6.500", 3.500));
export const ChevronRight = icon(L("M9 5.500l6.500 6.500L9 18.500", 3.500));
export const ClipboardList = icon(F(r(8, 1.500, 8, 5, 1.500)), F(`M6.500 4v2.500A1.500 1.500 0 0 0 8 8h8a1.500 1.500 0 0 0 1.500-1.500V4H18a2.500 2.500 0 0 1 2.500 2.500v13A2.500 2.500 0 0 1 18 22H6a2.500 2.500 0 0 1-2.500-2.500v-13A2.500 2.500 0 0 1 6 4Z${r(7, 11, 10, 2, 1)}${r(7, 15.500, 7, 2, 1)}`));
export const Clock = icon(F(`${disc}M10.700 6.500a1.300 1.300 0 0 1 2.600 0v5l3.200 2.100a1.300 1.300 0 0 1-1.500 2.200l-4.300-2.900Z`));
export const Coffee = icon(F("M3 9h13v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5Z"), L("M16.500 11h1a3 3 0 0 1 0 6h-1.500", 2.500), L("M7 2.500v3M11.500 2.500v3", 2.200));
export const Copy = icon(F(r(8, 8, 14, 14, 3)), F("M5 2h9a3 3 0 0 1 3 3v1h-7a4 4 0 0 0-4 4v7H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z"));
export const CreditCard = icon(F(`${r(2, 4.500, 20, 15, 3)}M2 8.500h20v3H2Z${r(5, 15, 6, 2, 1)}`));
export const Crown = icon(F("M2.500 6.500l5 4L12 3.500l4.500 7 5-4L19.500 17h-15ZM4.500 18.500h15V21h-15Z"));
export const Download = icon(L("M12 3v11M7 10l5 5 5-5"), F(r(3, 18.500, 18, 3.500, 1.700)));
export const Upload = icon(L("M12 15V4M7 8.500l5-5 5 5"), F(r(3, 18.500, 18, 3.500, 1.700)));
export const Pencil = icon(F("M15.500 3.300a2.700 2.700 0 0 1 3.800 0l1.400 1.400a2.700 2.700 0 0 1 0 3.800L19.500 9.700 14.300 4.500ZM13 5.800l5.200 5.200L8.500 20.700 2.500 21.500l.800-6Z"));
export const Edit3 = icon(F("M14.500 3.300a2.700 2.700 0 0 1 3.800 0l.900.900a2.700 2.700 0 0 1 0 3.800L9 18.200l-5.500 1 1-5.500Z"), F(r(3, 20.500, 18, 2.500, 1.200)));
export const ExternalLink = icon(L("M14 4h6v6M20 4l-9 9", 2.800), F("M5 5h5v3H6v10h10v-4h3v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"));
export const Eye = icon(F(`${eye}${c(12, 12, 4)}`), F(c(12, 12, 2)));
export const EyeOff = icon(F(`${eye}${c(12, 12, 3.500)}`), slash);
export const FileSpreadsheet = icon(F("M6 2h8v5a2 2 0 0 0 2 2h5v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM7 12v7h10v-7ZM8.500 13.500h2.800V15H8.500ZM12.700 13.500h2.800V15h-2.800ZM8.500 16h2.800v1.500H8.500ZM12.700 16h2.800v1.500h-2.800Z"), F("M15.500 2.500l5 5h-4a1 1 0 0 1-1-1Z"));
export const Flag = icon(F("M5 3.500c4-2 7 2 11 .800 1.700-.500 3 .200 3 1.700v7.500c0 .800-.500 1.400-1.200 1.700-4.500 1.700-7.500-2.200-12.800-.200Z"), L("M5 4v18", 2.800));
export const Flame = icon(F("M13 2c.500 3.500 2.500 5 4.300 7C19 11 20 12.800 20 15a8 7.500 0 0 1-16 0c0-2.600 1.200-4.800 3-6.300.200 1.700 1 2.800 2.200 3.300C8.800 8 10.300 4.300 13 2ZM12 13c-1.800 1.600-3 3-3 4.800a3 3 0 0 0 6 0c0-1.800-1.200-3.200-3-4.800Z"));
export const Gauge = icon(F(`M12 4a10.500 10.500 0 0 1 9.100 15.700 2 2 0 0 1-1.700.800H4.600a2 2 0 0 1-1.700-.800A10.500 10.500 0 0 1 12 4ZM15.800 8.800l-5 4.300a2 2 0 1 0 2.400 2.800Z`));
export const Gift = icon(F("M12 7C10 2 5 2 5.500 5c.200 1.500 2.500 2 6.500 2Zm0 0c2-5 7-5 6.500-2-.200 1.500-2.500 2-6.500 2Z"), L("M12 6.500C9 2 5.500 3 6.500 5.500M12 6.500c3-4.500 6.500-3.500 5.500-1", 2), F("M3.500 8h7v4.500H2.800A.800.800 0 0 1 2 11.700V9.500A1.500 1.500 0 0 1 3.500 8ZM13.500 8h7A1.500 1.500 0 0 1 22 9.500v2.200a.800.800 0 0 1-.800.800h-7.700ZM3.500 14h7v8H5.500a2 2 0 0 1-2-2ZM13.500 14h7v6a2 2 0 0 1-2 2h-5Z"));
export const HelpCircle = icon(F(`${disc}M8.300 9.500a3.800 3.800 0 1 1 5.400 3.400c-.400.200-.500.400-.500.800v.600h-2.600v-.800c0-1.400.800-2.300 1.900-2.800a1.300 1.300 0 1 0-1.700-1.200Z${c(11.900, 17, 1.600)}`));
export const History = icon(L("M4.500 8a8.500 8.500 0 1 1-1 5", 2.800), F("M2 3.500l7 6H2.500a.500.500 0 0 1-.500-.500Z"), L("M12 8v4.500l3 2", 2.500));
export const House = icon(F("M10.400 2.700a2.500 2.500 0 0 1 3.200 0l7.500 6.200a2.500 2.500 0 0 1 .900 1.900V19a3 3 0 0 1-3 3h-3.500v-6a1.500 1.500 0 0 0-1.500-1.500h-4A1.500 1.500 0 0 0 8.500 16v6H5a3 3 0 0 1-3-3v-8.200a2.500 2.500 0 0 1 .900-1.900Z"));
export const ImageOff = icon(F(`${r(2.500, 3.500, 19, 17, 3)}${c(8.500, 9, 1.800)}M5 18l5-5.500 3 3 2.500-2.500L19 16.500V18Z`), L("M2 2l20 20", 2.500));
export const KeyRound = icon(F(`${c(15.500, 8.500, 6.500)}${c(17, 7, 2)}`), L("M11 13l-7.500 7.500M6 18l2.500 2.500M8.500 15.500L11 18"));
export const Layers = icon(F("M12 2l10 5.500L12 13 2 7.500Z"), L("M3 12.500l9 5 9-5M3 17l9 5 9-5", 2.500));
export const LayoutGrid = icon(F(r(2.500, 2.500, 8.500, 8.500)), F(r(13, 2.500, 8.500, 8.500)), F(r(2.500, 13, 8.500, 8.500)), F(r(13, 13, 8.500, 8.500)));
export const LifeBuoy = icon(F(`${disc}${c(12, 12, 4.200)}`), <path key="bands" d="M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4" stroke="var(--background)" strokeWidth={2} fill="none" />);
export const Loader2 = icon(L("M12 3a9 9 0 1 0 9 9", 3.200));
export const Lock = icon(L("M7.500 11V7.500a4.500 4.500 0 0 1 9 0V11", 2.800), F(`${r(3.500, 10, 17, 12, 3)}${c(12, 15, 1.800)}M11 15.500h2V19h-2Z`));
export const LogOut = icon(F("M5 3h6v3H7v12h4v3H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"), L("M10 12h11M16.500 7l5 5-5 5"));
export const Mail = icon(F("M5 4h14a3 3 0 0 1 2.700 1.700L12 12.500 2.300 5.700A3 3 0 0 1 5 4ZM2 8.500l10 7 10-7V17a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3Z"));
export const MapPin = icon(F(`M12 1.500a8.500 8.500 0 0 1 8.500 8.500c0 5.500-6 10.800-7.600 12.100a1.400 1.400 0 0 1-1.800 0C9.500 20.800 3.500 15.500 3.500 10A8.500 8.500 0 0 1 12 1.500Z${c(12, 10, 3.200)}`));
export const Maximize2 = icon(L("M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6"));
export const Minimize2 = icon(L("M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6"));
export const Medal = icon(F("M5 2h5l3 7.500H8.500ZM19 2h-5l-1.500 3.800L14.800 10Z"), F(`${c(12, 15.500, 7)}M12 11.500l1.200 2.500 2.700.400-2 1.900.500 2.700-2.400-1.300-2.400 1.300.500-2.700-2-1.900 2.700-.400Z`));
export const Megaphone = icon(F("M18.500 3.200a1.500 1.500 0 0 1 2.500 1.100v13.400a1.500 1.500 0 0 1-2.500 1.100C15.500 16.200 12.500 15.500 9 15.500H5a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3h4c3.500 0 6.500-.700 9.500-3.300ZM6 17h4.500l1 3.700a1.500 1.500 0 0 1-1.400 1.800H9a1.500 1.500 0 0 1-1.500-1.100Z"));
export const MessageCircle = icon(F("M12 2.500c5.800 0 10.500 4 10.500 9s-4.700 9-10.500 9c-1.300 0-2.600-.200-3.700-.600L3 22l1.400-4.500C2.600 15.900 1.500 13.800 1.500 11.500c0-5 4.700-9 10.500-9Z"));
export const Minus = icon(L("M5 12h14", 3.500));
export const Plus = icon(L("M12 5v14M5 12h14", 3.500));
export const X = icon(L("M6 6l12 12M18 6L6 18", 3.500));
export const Moon = icon(F("M10.500 2.200a1 1 0 0 1 1.100 1.500A7.500 7.500 0 0 0 20.300 12.400a1 1 0 0 1 1.500 1.100A10 10 0 1 1 10.500 2.200Z"));
export const Sun = icon(F(c(12, 12, 5.500)), L("M12 2v1.500M12 20.500V22M2 12h1.500M20.500 12H22M4.900 4.900L6 6M18 18l1.100 1.100M19.100 4.900L18 6M6 18l-1.100 1.100", 2.500));
export const Sunrise = icon(F("M6 17a6 6 0 0 1 12 0Z"), F(r(2, 19, 20, 3, 1.500)), L("M12 3v5M9 5.500l3-3 3 3M3.500 15.500H2.500M21.500 15.500h-1M5.500 9.500l1 1M18.500 9.500l-1 1", 2.300));
export const MoreHorizontal = icon(F(`${c(4.500, 12, 2.300)}${c(12, 12, 2.300)}${c(19.500, 12, 2.300)}`));
export const Move = icon(L("M12 3v18M3 12h18M9 5.500l3-3 3 3M9 18.500l3 3 3-3M5.500 9l-3 3 3 3M18.500 9l3 3-3 3", 2.300));
export const PackageCheck = icon(F("M12 1.500l9.500 4.800-3.700 1.800-9.400-4.800ZM6.400 4.300l9.400 4.800-3.8 1.900-9.500-4.700ZM2 8.200l9 4.500v9.800l-7.600-3.800A2.500 2.500 0 0 1 2 16.500ZM22 8.200v8.300a2.500 2.500 0 0 1-1.400 2.200L13 22.500v-9.800Z"), <path key="tick" d="M14.500 16.500l2 1.800 3.500-4" stroke="var(--background)" strokeWidth={2} fill="none" />);
export const Palette = icon(F(`M12 2c5.800 0 10.500 4 10.500 9 0 3.300-2.500 5-5 5h-2c-1.400 0-2 1.500-1.200 2.600 1 1.400.200 3.400-2.300 3.400C6.200 22 1.500 17.500 1.500 12S6.200 2 12 2Z${c(7, 11, 1.700)}${c(10, 6.800, 1.700)}${c(15, 6.800, 1.700)}${c(18, 11, 1.700)}`));
export const Play = icon(F("M6 4.300c0-1.500 1.600-2.400 2.900-1.600l12 7.700a1.900 1.900 0 0 1 0 3.200l-12 7.700c-1.300.800-2.900-.100-2.900-1.600Z"));
export const PlayCircle = icon(F(`${disc}M9.500 8.200c0-.900 1-1.500 1.800-1l5.500 3.800a1.200 1.200 0 0 1 0 2l-5.500 3.800c-.800.500-1.800-.100-1.800-1Z`));
export const Power = icon(L("M12 2.500v9M6.500 6a8.500 8.500 0 1 0 11 0"));
export const QrCode = icon(F(`${r(2.500, 2.500, 8.500, 8.500, 1.500)}${r(5, 5, 3.500, 3.500, .500)}`), F(`${r(13, 2.500, 8.500, 8.500, 1.500)}${r(15.500, 5, 3.500, 3.500, .500)}`), F(`${r(2.500, 13, 8.500, 8.500, 1.500)}${r(5, 15.500, 3.500, 3.500, .500)}`), F("M13 13h3.500v3.500H13ZM18 13h3.500v3.500H18ZM15.500 16.500H18V19h-2.500ZM13 18.500h2.500v3H13ZM18 18.500h3.500v3H18Z"));
export const RefreshCw = icon(L("M20 10a8.200 8.200 0 0 0-14.500-3.500M4 14a8.200 8.200 0 0 0 14.500 3.500M5 2.500v4.500h4.500M19 21.500V17h-4.500", 2.800));
export const RotateCcw = icon(L("M4.500 8a8.500 8.500 0 1 1-1 5", 3), F("M2 3l7.500 6.500h-7a.500.500 0 0 1-.500-.500Z"));
export const Repeat = icon(L("M17 2.500L20.500 6 17 9.500M20 6H7a4 4 0 0 0-4 4v1M7 21.500L3.500 18 7 14.500M4 18h13a4 4 0 0 0 4-4v-1", 2.700));
export const Search = icon(F(`${lens}${c(10.500, 10.500, 4.500)}`), handle);
export const ZoomIn = icon(F(`${lens}M9.300 6h2.400v3.300H15v2.400h-3.300V15H9.300v-3.300H6V9.300h3.300Z`), handle);
export const ZoomOut = icon(F(`${lens}${r(6, 9.300, 9, 2.400, 1)}`), handle);
export const Send = icon(F("M3.300 2.600l18.500 8a1.500 1.500 0 0 1 0 2.800l-18.500 8c-1.200.500-2.400-.600-2-1.800L3.500 13l9.500-1-9.500-1-2.200-6.600c-.400-1.200.800-2.300 2-1.800Z"));
export const Share2 = icon(F(`${c(18, 5, 3.800)}${c(6, 12, 3.800)}${c(18, 19, 3.800)}`), L("M8 11l8-5M8 13l8 5", 2.300));
export const ShieldCheck = icon(F("M12 1.500l8.500 3.200a1.500 1.500 0 0 1 1 1.400V11c0 5.500-3.700 9.600-8.900 11.400a2 2 0 0 1-1.200 0C6.200 20.600 2.500 16.500 2.500 11V6.100a1.500 1.500 0 0 1 1-1.400ZM15.800 8.300L11 13.100l-2.300-2.300-1.800 1.800 4.100 4.100 6.600-6.600Z"));
export const Shuffle = icon(L("M3 6h3c5 0 7 12 12 12h2.500M3 18h3c5 0 7-12 12-12h2.500M17.500 2.500L21 6l-3.500 3.500M17.500 14.500L21 18l-3.500 3.500", 2.700));
export const SlidersHorizontal = icon(L("M3 6h18M3 12h18M3 18h18", 2.300), F(`${c(15, 6, 3)}${c(8, 12, 3)}${c(16, 18, 3)}`));
export const Smile = icon(F(`${disc}${c(8.500, 9.500, 1.600)}${c(15.500, 9.500, 1.600)}M7 14h10a5 4.500 0 0 1-10 0Z`));
export const Square = icon(F(r(4, 4, 16, 16, 3)));
export const Ticket = icon(F(`M4 5h16a2 2 0 0 1 2 2v2.500a2.500 2.500 0 0 0 0 5V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2.500a2.500 2.500 0 0 0 0-5V7a2 2 0 0 1 2-2Z${r(14, 7.500, 2, 3, 1)}${r(14, 13.500, 2, 3, 1)}`));
export const Timer = icon(F(r(9, 1, 6, 3, 1.500)), F(`${c(12, 13.500, 9.500)}M10.800 8.500a1.200 1.200 0 0 1 2.400 0v5a1.200 1.200 0 0 1-2.400 0Z`), L("M19 5.500l1.500 1.500", 2.500));
export const Trash2 = icon(F("M9 2h6a1.500 1.500 0 0 1 1.500 1.500V4H20a1.500 1.500 0 0 1 0 3H4a1.500 1.500 0 0 1 0-3h3.500v-.500A1.500 1.500 0 0 1 9 2ZM5 8.500h14l-.800 11.200a2.500 2.500 0 0 1-2.500 2.300H8.300a2.500 2.500 0 0 1-2.500-2.300ZM9 11v8h2v-8ZM13 11v8h2v-8Z"));
export const Trophy = icon(F("M6 2.500h12V9a6 6 0 0 1-12 0ZM10.500 14.500h3V18h-3Z"), F("M7 18.500h10a1.500 1.500 0 0 1 1.500 1.500v2h-13v-2A1.500 1.500 0 0 1 7 18.500Z"), L("M6 5H3.500v1.500A4 4 0 0 0 7 10.500M18 5h2.500v1.500a4 4 0 0 1-3.500 4", 2.200));
export const User = icon(F(c(12, 7, 5)), F("M3.500 20.500C3.500 16 7.300 13.500 12 13.500s8.500 2.500 8.500 7c0 .900-.700 1.500-1.500 1.500H5c-.800 0-1.5-.6-1.5-1.5Z"));
export const UserRound = icon(F(`${disc}${c(12, 9.500, 3.800)}M5.800 18.500c1-2.800 3.400-4.200 6.200-4.200s5.200 1.400 6.200 4.200a9 9 0 0 1-12.400 0Z`));
export const Users = icon(F(head), F(torso), F(c(17, 8.500, 3.500)), F("M16 13.800c4-.500 7 2 7 5.700 0 .900-.600 1.500-1.400 1.500H18c0-2.900-.6-5.200-2-7.200Z"));
export const UserPlus = icon(F(head), F(torso), L("M19.500 7v7M16 10.500h7", 2.600));
export const UserMinus = icon(F(head), F(torso), L("M16 10.500h6.500", 2.600));
export const UserCheck = icon(F(head), F(torso), L("M15.500 11l2.500 2.500 4.500-5", 2.600));
export const UserX = icon(F(head), F(torso), L("M17 8l5 5M22 8l-5 5", 2.600));
export const Volume2 = icon(F("M11 3.500c1-.800 2.500-.100 2.500 1.200v14.600c0 1.300-1.500 2-2.500 1.200L6 16.500H3.500A1.500 1.500 0 0 1 2 15V9a1.500 1.500 0 0 1 1.500-1.500H6Z"), L("M17 8.500a5 5 0 0 1 0 7M19.500 5.500a9.500 9.500 0 0 1 0 13", 2.300));
export const WifiOff = icon(L("M2.500 9a14 14 0 0 1 19 0M6 13a9 9 0 0 1 12 0M9.500 16.500a4 4 0 0 1 5 0", 2.600), F(c(12, 20.300, 1.800)), slash);
export const Wrench = icon(F("M15 2a7 7 0 0 1 2.500.500L13.500 6.500l.500 3.500 3.500.500 4-4A7 7 0 0 1 13 15.700L7.200 21.500a3 3 0 0 1-4.200-4.200L8.500 11A7 7 0 0 1 15 2Z"));
export const Zap = icon(F("M13.200 1.700c.800-1 2.400-.300 2.200 1L14.300 9h5.200a1.300 1.300 0 0 1 1 2.100l-9.700 11.200c-.8 1-2.4.3-2.2-1L9.700 15H4.500a1.300 1.300 0 0 1-1-2.100Z"));
