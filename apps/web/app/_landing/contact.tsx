"use client";

import { useState, type FormEvent } from "react";

/** Opens WhatsApp with the note. Same channel the product already uses for setup help. */
export function ContactBox() {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const send = (e: FormEvent) => {
    e.preventDefault();
    const text = [`Help me set up my store`, name && `Name: ${name}`, note].filter(Boolean).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <form className="contact" onSubmit={send}>
      <h3>Write to us.</h3>
      <p className="hint">Setup help goes to WhatsApp. Tell us the store and what is stuck.</p>
      <label>
        Your name
        <input name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label>
        What do you need?
        <textarea name="note" value={note} onChange={(e) => setNote(e.target.value)} required />
      </label>
      <button type="submit" className="landing-btn primary">
        Send on WhatsApp
      </button>
    </form>
  );
}
