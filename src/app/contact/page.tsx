import Link from "next/link";
import { ContactForm } from "@/components/contact-form";

export const metadata = { title: "Contact & Support" };

export default function ContactPage() {
  return (
    <div className="container page-section--compact">
      <header className="page-intro">
        <p className="eyebrow">CUSTOMER SUPPORT</p>
        <h1>We’re here to help.</h1>
        <p>Ask us about products, fabrics, orders or a problem you have experienced while using the Naffeez website.</p>
      </header>
      <div className="contact-layout">
        <aside className="contact-panel">
          <div>
            <p className="eyebrow">DIRECT SUPPORT</p>
            <h2>Talk to our team</h2>
          </div>
          <p>For a quick response, contact Naffeez through the official support channels.</p>
          <Link className="button button--primary" href="https://wa.me/923716492220" target="_blank" rel="noreferrer">Message us on WhatsApp ↗</Link>
          <a href="mailto:naffeezofficial@gmail.com">naffeezofficial@gmail.com</a>
          <p className="contact-form__hint">Our AI Support Assistant can help with published product information. For order-specific or account issues, please contact the team.</p>
        </aside>
        <ContactForm />
      </div>
    </div>
  );
}
