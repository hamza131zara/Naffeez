import type { SVGProps } from "react";

export type StoreIconName =
  | "search" | "user" | "heart" | "bag" | "menu" | "close"
  | "sun" | "moon" | "chat" | "send" | "arrow-right" | "arrow-left-right"
  | "eye" | "headset" | "whatsapp" | "facebook" | "instagram" | "tiktok" | "threads";

type Props = SVGProps<SVGSVGElement> & { name: StoreIconName; size?: number };

export function StoreIcon({ name, size = 20, ...props }: Props) {
  const common = {
    width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 1.7,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
    "aria-hidden": true as const, focusable: false as const, ...props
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
    case "chat":
      return <svg {...common}><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.5-4.3a7.5 7.5 0 1 1 14.5-4.2Z" /><path d="M8 11.5h.01M12 11.5h.01M16 11.5h.01" /></svg>;
    case "send":
      return <svg {...common}><path d="m21 3-7.2 18-3.3-7.5L3 10.2 21 3Z" /><path d="M10.5 13.5 21 3" /></svg>;
    case "arrow-right":
      return <svg {...common}><path d="M4 12h15M13 5l7 7-7 7" /></svg>;
    case "arrow-left-right":
      return <svg {...common}><path d="M3 8h17l-4-4m4 4-4 4M21 16H4l4 4m-4-4 4-4" /></svg>;
    case "eye":
      return <svg {...common}><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.6" /></svg>;
    case "headset":
      return <svg {...common}><path d="M3 13v-1a9 9 0 0 1 18 0v1" /><rect x="2.5" y="12" width="4.5" height="7" rx="2" /><rect x="17" y="12" width="4.5" height="7" rx="2" /><path d="M19 19a4 4 0 0 1-4 3h-2" /></svg>;
    case "whatsapp":
      return <svg {...common} viewBox="0 0 24 24">
        <path d="M20.2 11.7a8.2 8.2 0 0 1-12.1 7.2L3.6 20l1.2-4.2a8.2 8.2 0 1 1 15.4-4.1Z" />
        <path d="M9 8.4c.2-.5.5-.6.9-.6h.5c.2 0 .4.1.5.4l.7 1.7c.1.3.1.5-.1.7l-.5.6c-.2.2-.2.4 0 .7.5.9 1.3 1.6 2.2 2 .3.1.5.1.7-.1l.7-.9c.2-.2.4-.3.7-.2l1.6.8c.3.2.4.3.4.6 0 .4-.2 1.1-.7 1.5-.5.5-1.2.8-2 .8-1.1 0-2.5-.6-3.9-1.8-1.5-1.3-2.5-2.9-2.6-4.1-.1-.9.3-1.7.9-2.1Z" />
      </svg>;
    case "facebook":
      return <svg {...common} fill="currentColor" stroke="none" viewBox="0 0 24 24"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1V8c0-.9.3-1.5 1.6-1.5h1.7V3.7c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2H7.3V13h2.8v8h3.4Z" /></svg>;
    case "instagram":
      return <svg {...common} viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.6 6.5h.01" /></svg>;
    case "tiktok":
      return <svg {...common} fill="currentColor" stroke="none" viewBox="0 0 24 24"><path d="M15.7 3c.2 2.2 1.4 3.7 3.6 4v3.1a8.3 8.3 0 0 1-3.6-1.2v6.2a5.8 5.8 0 1 1-5.8-5.8c.4 0 .8 0 1.2.1v3.2a2.8 2.8 0 1 0 1.6 2.5V3h3Z" /></svg>;
    case "threads":
      return <svg {...common} viewBox="0 0 24 24">
        <path d="M12 3.1c-4.8 0-8 3.5-8 8.9 0 5.5 3 8.9 8 8.9 4.3 0 6.8-2.1 6.8-5.7 0-3.2-2.2-5.2-5.5-5.2-2.5 0-4.2 1.2-4.2 3.1 0 1.4 1 2.4 2.5 2.4 1.5 0 2.5-1.1 2.5-2.7 0-3.3-2.2-5.8-5.9-5.8" />
        <path d="M8.3 9.2c1.2-.9 2.7-1.3 4.4-1.1 2.6.3 4.4 1.6 5.5 3.8" />
      </svg>;
  }
}