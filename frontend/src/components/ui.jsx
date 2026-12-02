import React, { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, Info, XCircle } from "lucide-react";

const ALERT_ICONS = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info };

export function Alert({ type = "info", children, action }) {
  const Icon = ALERT_ICONS[type] || Info;
  return (
    <div className={`alert alert-${type}`}>
      <Icon size={18} />
      <div className="alert-body">{children}</div>
      {action}
    </div>
  );
}

export function Avatar({ address, large }) {
  const seed = parseInt((address || "0x0").slice(2, 10), 16) || 0;
  const a = seed % 360;
  const b = (a + 140) % 360;
  return (
    <span
      className={`avatar ${large ? "avatar-lg" : ""}`}
      style={{ background: `conic-gradient(from ${seed % 90}deg, hsl(${a} 75% 55%), hsl(${b} 80% 60%), hsl(${a} 75% 55%))` }}
    />
  );
}

export const short = (a) => (a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "");

export function Address({ value, full }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <span className="row" style={{ gap: 4, display: "inline-flex" }}>
      <code title={value}>{full ? value : short(value)}</code>
      <button type="button" className="icon-btn" onClick={copy} title="Copy">
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </span>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={36} strokeWidth={1.5} />}
      <strong style={{ color: "var(--text)" }}>{title}</strong>
      {children && <span>{children}</span>}
    </div>
  );
}

export function Status({ value }) {
  if (!value?.text) return null;
  return <Alert type={value.type}>{value.text}</Alert>;
}
