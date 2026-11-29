import Link from "next/link";
import { StoreIcon } from "@/components/store-icon";

// Owner-supplied launch profiles are visible immediately. Admin Store Settings will
// replace these defaults with editable database values in the next implementation slice.
const socials = [
  { label: "Instagram", href: process.env.NEXT_PUBLIC_INSTAGRAM_URL || "https://www.instagram.com/naffeezofficial", icon: "instagram" as const, tone: "instagram" },
  { label: "Facebook", href: process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/share/1JUA8MGvGM/", icon: "facebook" as const, tone: "facebook" },
  { label: "TikTok", href: process.env.NEXT_PUBLIC_TIKTOK_URL || "https://www.tiktok.com/@naffeezofficial", icon: "tiktok" as const, tone: "tiktok" },
  { label: "Threads", href: process.env.NEXT_PUBLIC_THREADS_URL || "https://www.threads.com/@naffeezofficial", icon: "threads" as const, tone: "threads" }
];

export function StoreFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link className="wordmark wordmark--footer" href="/">NAFFEEZ</Link>
          <p>Discover your style. Explore every detail. Shop with confidence.</p>
          <Link className="footer-support-link" href="/contact" aria-label="Customer support">
            <span className="footer-support-link__icon"><StoreIcon name="headset" size={19} /></span>
            <span className="footer-support-link__label">Customer Support</span>
            <StoreIcon name="arrow-right" size={15} className="footer-support-link__arrow" />
          </Link>
          <section className="footer-social-card" aria-label="Follow Naffeez on social media">
            <div className="footer-social-card__heading">
              <span className="footer-social-card__eyebrow">SOCIALS</span>
              <strong>Follow Naffeez</strong>
            </div>
            <nav className="footer-social-card__links" aria-label="Naffeez social media">
              {socials.map((social) => (
                <a
                  className={"footer-social-card__link footer-social-card__link--" + social.tone}
                  href={social.href}
                  key={social.label}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={"Naffeez on " + social.label}
                  title={social.label}
                >
                  <StoreIcon name={social.icon} size={19} />
                  <span>{social.label}</span>
                </a>
              ))}
            </nav>
          </section>
        </div>
        <div className="footer-column">
          <h2>Shop</h2>
          <Link href="/shop?category=casual-shirts">Casual Shirts</Link>
          <Link href="/shop?category=dress-shirts">Dress Shirts</Link>
          <Link href="/shop?category=seasonal-trousers">Seasonal Trousers</Link>
          <Link href="/shop?category=winter-trousers">Winter Trousers</Link>
          <Link href="/shop?category=hoodies">Hoodies</Link>
        </div>
        <div className="footer-column">
          <h2>Support</h2>
          <Link href="/contact">Contact</Link>
          <Link href="/size-guide">Size Guide</Link>
          <Link href="/shipping-returns">Shipping & Returns</Link>
          <Link href="/faqs">FAQs</Link>
        </div>
        <div className="footer-column">
          <h2>Naffeez</h2>
          <Link href="/about">Our Story</Link>
          <Link href="/journal">Journal</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Naffeez. All rights reserved.</span>
        <span>Pakistan · PKR</span>
      </div>
    </footer>
  );
}
