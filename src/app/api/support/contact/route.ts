import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(3).max(120),
  orderReference: z.string().trim().max(60).optional().default(""),
  message: z.string().trim().min(10).max(4000),
  website: z.string().max(200).optional().default("")
});

const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 4;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > MAX_ATTEMPTS;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    };
    return entities[character] ?? character;
  });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (rateLimited(ip)) {
    return Response.json({ error: "Too many messages. Please try again later." }, { status: 429 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Please submit a valid support message." }, { status: 400 });
  }

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return Response.json({ error: "Check the form fields and try again." }, { status: 400 });
  }
  if (parsed.data.website.trim()) return Response.json({ success: true });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const to = process.env.SUPPORT_INBOX_EMAIL || "naffeezofficial@gmail.com";
  if (!apiKey || !from) {
    return Response.json({
      error: "The online support form is being configured. Please contact us through WhatsApp or email for now."
    }, { status: 503 });
  }

  const { name, email, subject, orderReference, message } = parsed.data;
  const text = [
    "New Naffeez website support request",
    "",
    "Name: " + name,
    "Customer email: " + email,
    "Topic: " + subject,
    "Order reference: " + (orderReference || "Not provided"),
    "",
    "Message:",
    message
  ].join("\n");
  const html = [
    "<h2>New Naffeez website support request</h2>",
    "<p><strong>Name:</strong> " + escapeHtml(name) + "</p>",
    "<p><strong>Customer email:</strong> " + escapeHtml(email) + "</p>",
    "<p><strong>Topic:</strong> " + escapeHtml(subject) + "</p>",
    "<p><strong>Order reference:</strong> " + escapeHtml(orderReference || "Not provided") + "</p>",
    "<h3>Message</h3><p>" + escapeHtml(message).replace(/\n/g, "<br>") + "</p>"
  ].join("");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: "[Naffeez Support] " + subject,
        text,
        html
      }),
      signal: AbortSignal.timeout(12000),
      cache: "no-store"
    });

    if (!response.ok) {
      console.error("[support/contact] Email provider returned status", response.status);
      return Response.json({ error: "We couldn't deliver your message. Please try WhatsApp or email support." }, { status: 502 });
    }
    return Response.json({ success: true });
  } catch {
    console.error("[support/contact] Email delivery request failed");
    return Response.json({ error: "Support email is temporarily unavailable. Please try WhatsApp or email support." }, { status: 502 });
  }
}
