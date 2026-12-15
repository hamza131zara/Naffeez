import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import type { Database } from "@/lib/supabase/database.types";

type CustomerNotification = Database["public"]["Tables"]["customer_notifications"]["Row"];
import { markCustomerNotificationRead } from "./actions";

export const metadata = { title: "Notifications" };

export default async function CustomerNotificationsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login");
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) redirect("/account/login?next=/account/notifications");
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin.from("customer_notifications")
    .select("id,event_type,title,body,href,read_at,created_at")
    .eq("user_id", auth.user.id)
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .limit(100);
  const notifications = (rows || []) as CustomerNotification[];
  const unread = notifications.filter((row) => !row.read_at).length;

  return <div className="container page-section account-page">
    <header className="account-heading">
      <div><p className="eyebrow">YOUR NAFFEEZ ACCOUNT</p><h1>Notifications</h1><p>Order, payment and delivery updates.</p></div>
      <div className="account-heading__actions">
        <span className="admin-status-pill">{unread} unread</span>
        <Link className="button button--secondary" href="/account">Account</Link>
      </div>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">We could not update that notification.</p>}
    {params.updated && <p className="auth-message auth-message--success" role="status">Notification marked as read.</p>}
    {error && <p className="auth-message auth-message--error" role="alert">Notifications could not be loaded. Refresh the page or contact support.</p>}
    {notifications.length ? <div className="customer-notification-list">
      {notifications.map((row) => <article className={"customer-notification-card " + (!row.read_at ? "is-unread" : "")} key={row.id}>
        <div className="customer-notification-card__content">
          <div className="customer-notification-card__meta">
            <span className="eyebrow">{String(row.event_type).replaceAll("_", " ")}</span>
            <time>{new Date(row.created_at).toLocaleString("en-PK")}</time>
          </div>
          <h2>{row.title}</h2>
          <p>{row.body}</p>
          <Link className="text-action" href={row.href || "/account/orders"}>Open update ↗</Link>
        </div>
        {!row.read_at && <form action={markCustomerNotificationRead}>
          <input type="hidden" name="notificationId" value={row.id} />
          <button className="text-action" type="submit">Mark read</button>
        </form>}
      </article>)}
    </div> : <div className="empty-state"><h2>You are all caught up.</h2><p>Order and payment updates will appear here after you place an order.</p><Link className="button button--primary" href="/shop">Explore Naffeez</Link></div>}
  </div>;
}
