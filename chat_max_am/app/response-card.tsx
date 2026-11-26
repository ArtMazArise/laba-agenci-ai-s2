"use client";
import type { HTMLAttributes, ReactNode } from "react";
type Props = HTMLAttributes<HTMLDivElement> & { author: ReactNode; actions?: ReactNode; badges?: ReactNode; messageRole?: "user" | "assistant" | "system"; busy?: boolean };
export default function ResponseCard({ author, actions, badges, messageRole = "assistant", busy, className = "", children, ...attributes }: Props) {
  return <div {...attributes} className={`message message-${messageRole} response-card ${className}`} aria-busy={busy}>
    <div className="message-heading"><span className="message-author">{author}</span>{badges}{actions && <div className="message-copy-controls">{actions}</div>}</div>
    {children}
  </div>;
}
