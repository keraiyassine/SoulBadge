import React, { useState } from "react";
import { AlertCircle, Check, CheckCircle2, Copy, Info, Loader2 } from "lucide-react";
import { useWeb3 } from "../context/Web3Context.jsx";
import { formatContractError } from "../utils/contractErrors.js";

const NOTE_ICONS = { error: AlertCircle, success: CheckCircle2, warning: AlertCircle, info: Info };

export function Note({ type = "info", children, action }) {
  const Icon = NOTE_ICONS[type];
  return (
    <div className={`note note-${type}`}>
      <Icon size={16} />
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Panel({ title, action, children, flush }) {
  return (
    <section className="panel">
      {title && (
        <div className="panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {flush ? children : <div className="panel-body">{children}</div>}
    </section>
  );
}

export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export function Avatar({ address, large }) {
  const n = parseInt((address || "0x0").slice(2, 10), 16) || 0;
  const h1 = n % 360;
  const h2 = (h1 + 50 + (n % 80)) % 360;
  return (
    <span
      className={`avatar ${large ? "avatar-lg" : ""}`}
      style={{ background: `linear-gradient(${n % 180}deg, hsl(${h1} 55% 52%), hsl(${h2} 60% 62%))` }}
    />
  );
}

export function Address({ value, full }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
      <code title={value}>{full ? value : short(value)}</code>
      <button
        type="button"
        className="icon-btn"
        title="Copy address"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1000);
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
    </span>
  );
}

export function Modal({ onClose, children }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export const Spinner = () => <Loader2 size={15} className="spin" />;

export function useTx() {
  const { writeContract } = useWeb3();
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState(null);

  async function run(send, done) {
    if (!writeContract) return setNote({ type: "error", text: "Connect a wallet on the local network first." });
    setPending(true);
    setNote(null);
    try {
      const receipt = await (await send(writeContract)).wait();
      const text = await done?.(receipt, writeContract);
      if (text) setNote({ type: "success", text });
      return receipt;
    } catch (err) {
      setNote({ type: "error", text: err.userMessage || formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  const view = note && <Note type={note.type}>{note.text}</Note>;
  return { run, pending, note: view, setNote };
}
