import Link from "next/link";
import { StoreIcon } from "@/components/store-icon";

const socials = [
  { label: "Facebook", href: process.env.NEXT_PUBLIC_FACEBOOK_URL, icon: "facebook" as const },
  { label: "Instagram", href: process.env.NEXT_PUBLIC_INSTAGRAM_URL, icon: "instagram" as const },
  { label: "TikTok", href: process.env.NEXT_PUBLIC_TIKTOK_URL, icon: "tiktok" as const }
].flatMap((item) => item.href ? [{ ...item, href: item.href }] : []);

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
          {socials.length > 0 && (
            <nav className="footer-socials" aria-label="Naffeez social media">
              {socials.map((social) => (
                <a
                  className="footer-socials__link"
                  href={social.href}
                  key={social.label}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={"Naffeez on " + social.label}
                >
                  <StoreIcon name={social.icon} size={18} />
                </a>
              ))}
            </nav>
          )}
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
