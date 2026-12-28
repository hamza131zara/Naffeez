"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { StoreIcon } from "./store-icon";

type Message = { role: "user" | "assistant"; content: string };

const STARTER_MESSAGE: Message = {
  role: "assistant",
  content: "Hello. I'm the Naffeez Support Assistant. Ask me about published products, fabrics, prices or how to contact our team."
};

export function SupportChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([STARTER_MESSAGE]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const messageListRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousHeight = root.style.getPropertyValue("--naffeez-visual-viewport-height");
    const viewport = window.visualViewport;
    const updateViewportHeight = () => {
      const height = viewport?.height ?? window.innerHeight;
      root.style.setProperty("--naffeez-visual-viewport-height", Math.max(0, Math.round(height)) + "px");
    };

    updateViewportHeight();
    viewport?.addEventListener("resize", updateViewportHeight);
    viewport?.addEventListener("scroll", updateViewportHeight);
    window.addEventListener("resize", updateViewportHeight);

    return () => {
      viewport?.removeEventListener("resize", updateViewportHeight);
      viewport?.removeEventListener("scroll", updateViewportHeight);
      window.removeEventListener("resize", updateViewportHeight);
      if (previousHeight) root.style.setProperty("--naffeez-visual-viewport-height", previousHeight);
      else root.style.removeProperty("--naffeez-visual-viewport-height");
    };
  }, [open]);


  async function sendMessage(raw: string) {
    const message = raw.trim();
    if (!message || pending) return;
    const history = (Array.isArray(messages) ? messages : []).slice(-8);
    setMessages((current) => [...current, { role: "user", content: message }]);
    setInput("");
    setPending(true);

    try {
      const response = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history })
      });
      const result = await response.json() as { answer?: string; error?: string };
      const content = response.ok && result.answer
        ? result.answer
        : (result.error || "AI Support is unavailable right now. Please contact the Naffeez team.");
      setMessages((current) => [...current, { role: "assistant", content }]);
    } catch {
      setMessages((current) => [...current, {
        role: "assistant",
        content: "I couldn't connect just now. Please use the Contact page or WhatsApp support."
      }]);
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  return (
    <>
      {open && (
        <section id="naffeez-support-panel" className="support-chat-panel" role="dialog" aria-label="Naffeez AI Support">
          <header className="support-chat-panel__header">
            <div>
              <h2>Naffeez Support</h2>
              <p>Product guidance · Customer help</p>
            </div>
            <button className="icon-action" type="button" aria-label="Close support chat" onClick={() => setOpen(false)}>
              <StoreIcon name="close" size={18} />
            </button>
          </header>
          <div className="support-chat-panel__messages" ref={messageListRef} role="log" aria-live="polite" aria-relevant="additions">
            {messages.map((item, index) => (
              <div className={"support-chat-message support-chat-message--" + item.role} key={index}>{item.content}</div>
            ))}
            {pending && <div className="support-chat-message support-chat-message--assistant">Thinking…</div>}
          </div>
          <div className="support-chat-panel__suggestions" aria-label="Suggested questions">
            <button type="button" disabled={pending} onClick={() => void sendMessage("Help me choose a product for everyday wear.")}>Help me choose</button>
            <button type="button" disabled={pending} onClick={() => void sendMessage("What fabric is this product made from?")}>Ask about fabric</button>
            <button type="button" disabled={pending} onClick={() => void sendMessage("How can I contact Naffeez support?")}>Contact support</button>
          </div>
          <form className="support-chat-panel__form" onSubmit={submit}>
            <label className="sr-only" htmlFor="naffeez-support-message">Your message</label>
            <input ref={inputRef} id="naffeez-support-message" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask Naffeez…" maxLength={1200} disabled={pending} />
            <button type="submit" aria-label="Send message" disabled={pending || !input.trim()}>
              <StoreIcon name="send" size={18} />
            </button>
          </form>
          <footer className="support-chat-panel__footer">
            AI answers use published store information and may need staff confirmation. <Link href="/contact" onClick={() => setOpen(false)}>Contact the team</Link>.
          </footer>
        </section>
      )}
      <button className="support-chat-launcher" type="button" aria-haspopup="dialog" aria-controls="naffeez-support-panel" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <StoreIcon name={open ? "close" : "chat"} size={20} />
        <span>{open ? "Close" : "Ask Naffeez"}</span>
      </button>
    </>
  );
}
