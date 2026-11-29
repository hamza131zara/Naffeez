import type { SVGProps } from "react";

export type StoreIconName = "search" | "user" | "heart" | "bag" | "menu" | "close" | "sun" | "moon" | "monitor" | "chat" | "send";

type Props = SVGProps<SVGSVGElement> & {
  name: StoreIconName;
  size?: number;
};

export function StoreIcon({ name, size = 20, ...props }: Props) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
    ...props
  };

  switch (name) {
    case "search":
      return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>;
    case "user":
      return <svg {...common}><circle cx="12" cy="8" r="3.4" /><path d="M5.2 20a6.8 6.8 0 0 1 13.6 0" /></svg>;
    case "heart":
      return <svg {...common}><path d="M20.2 8.8c0 4.1-8.2 10-8.2 10s-8.2-5.9-8.2-10A4.5 4.5 0 0 1 12 6.2a4.5 4.5 0 0 1 8.2 2.6Z" /></svg>;
    case "bag":
      return <svg {...common}><path d="M4.5 8h15l1 12h-17l1-12Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>;
    case "menu":
      return <svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
    case "close":
      return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "sun":
      return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>;
    case "moon":
      return <svg {...common}><path d="M20.2 15.1A8.7 8.7 0 0 1 8.9 3.8 8.8 8.8 0 1 0 20.2 15.1Z" /></svg>;
    case "monitor":
      return <svg {...common}><rect x="3" y="4" width="18" height="13" rx="1.8" /><path d="M8 21h8m-4-4v4" /></svg>;
    case "chat":
      return <svg {...common}><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.5-4.3a7.5 7.5 0 1 1 14.5-4.2Z" /><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" /></svg>;
    case "send":
      return <svg {...common}><path d="m21 3-7.2 18-3.3-7.5L3 10.2 21 3Z" /><path d="M10.5 13.5 21 3" /></svg>;
  }
}
