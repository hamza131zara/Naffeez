import Link from "next/link";
import { StoreIcon } from "@/components/store-icon";
import { getPublishedStorefrontContent, safePublicHttpsUrl } from "@/lib/storefront/content";

const DEFAULT_SOCIALS = [
  { platform: "instagram", label: "Instagram", href: process.env.NEXT_PUBLIC_INSTAGRAM_URL || "https://www.instagram.com/naffeezofficial", icon: "instagram" as const, tone: "instagram", sortOrder: 1 },
  { platform: "facebook", label: "Facebook", href: process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/share/1JUA8MGvGM/", icon: "facebook" as const, tone: "facebook", sortOrder: 2 },
  { platform: "tiktok", label: "TikTok", href: process.env.NEXT_PUBLIC_TIKTOK_URL || "https://www.tiktok.com/@naffeezofficial", icon: "tiktok" as const, tone: "tiktok", sortOrder: 3 },
  { platform: "threads", label: "Threads", href: process.env.NEXT_PUBLIC_THREADS_URL || "https://www.threads.com/@naffeezofficial", icon: "threads" as const, tone: "threads", sortOrder: 4 }
];

const SOCIAL_META = {
  instagram: { label: "Instagram", icon: "instagram" as const },
  facebook: { label: "Facebook", icon: "facebook" as const },
  tiktok: { label: "TikTok", icon: "tiktok" as const },
  threads: { label: "Threads", icon: "threads" as const }
};

export async function StoreFooter() {
  const content = await getPublishedStorefrontContent("social_links", {
    links: DEFAULT_SOCIALS.map((social) => ({
      platform: social.platform, url: social.href, enabled: true, sort_order: social.sortOrder
    }))
  });

  const socials = Array.isArray(content.links)
    ? content.links.flatMap((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
        const value = entry as Record<string, unknown>;
        const platform = value.platform;
        if (typeof platform !== "string" || !Object.hasOwn(SOCIAL_META, platform) || value.enabled === false) return [];
        const meta = SOCIAL_META[platform as keyof typeof SOCIAL_META];
        const href = safePublicHttpsUrl(value.url);
        if (!href) return [];
        const order = typeof value.sort_order === "number" ? value.sort_order : 99;
        return [{
          label: meta.label, href, icon: meta.icon, tone: platform, sortOrder: order
        }];
      }).sort((a, b) => a.sortOrder - b.sortOrder)
    : DEFAULT_SOCIALS;

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link className="wordmark wordmark--footer" href="/">NAFFEEZ</Link>
          <p>Discover your style. Explore every detail. Shop with confidence.</p>
          <a
            className="footer-support-link footer-support-link--whatsapp"
            href={safePublicHttpsUrl(process.env.NEXT_PUBLIC_WHATSAPP_URL) ?? "https://wa.me/923716499220"}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat with Naffeez on WhatsApp"
          >
            <span className="footer-support-link__icon"><StoreIcon name="whatsapp" size={19} /></span>
            <span className="footer-support-link__label">WhatsApp</span>
            <StoreIcon name="arrow-right" size={15} className="footer-support-link__arrow" />
          </a>
          <Link className="footer-support-link" href="/contact" aria-label="Customer support">
            <span className="footer-support-link__icon"><StoreIcon name="headset" size={19} /></span>
            <span className="footer-support-link__label">Customer Support</span>
            <StoreIcon name="arrow-right" size={15} className="footer-support-link__arrow" />
          </Link>
          {socials.length > 0 && <section className="footer-social-card" aria-label="Follow Naffeez on social media">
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
          </section>}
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
