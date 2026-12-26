import { requireAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import type { Database } from "@/lib/supabase/database.types";

type NotificationRow = Database["public"]["Tables"]["notification_outbox"]["Row"];
import { retryNotification } from "./actions";

export const metadata = { title: "Notifications & Email" };

export default async function AdminNotificationsPage({ searchParams }: {
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  await requireAdminPermission("notifications.manage");
  const params = await searchParams;
  const environment = await getDeploymentEnvironment();
  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin.from("notification_outbox")
    .select("id,event_type,recipient_type,recipient_email,order_id,status,attempts,next_attempt_at,sent_at,last_error,created_at,provider_message_id")
    .eq("deployment_environment", environment)
    .order("created_at", { ascending: false })
    .limit(100);

  const notifications = (rows || []) as NotificationRow[];
  const counts = {
    pending: notifications.filter((row) => ["pending", "retry", "processing"].includes(row.status)).length,
    sent: notifications.filter((row) => row.status === "sent").length,
    blocked: notifications.filter((row) => row.status === "blocked").length
  };

  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">TRANSACTIONAL EMAIL / OUTBOX</p><h1>Notifications & Email</h1>
        <p>Review order emails and delivery attempts. Transactional messages are separate from marketing subscriptions.</p></div>
      <span className="admin-role-pill">{environment.toUpperCase()}</span>
    </header>
    {params.error && <p className="auth-message auth-message--error" role="alert">The notification action failed ({params.error}).</p>}
    {params.updated && <p className="auth-message auth-message--success" role="status">Notification queued for retry.</p>}
    {error && <p className="auth-message auth-message--error" role="alert">The email outbox could not be loaded.</p>}
    <section className="admin-metric-grid">
      <div><span>Awaiting delivery</span><strong>{counts.pending}</strong></div>
      <div><span>Sent</span><strong>{counts.sent}</strong></div>
      <div><span>Blocked / needs attention</span><strong>{counts.blocked}</strong></div>
    </section>
    <section className="admin-settings-panel">
      {notifications.length ? <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Event</th><th>Recipient</th><th>Order</th><th>Status</th><th>Attempts</th><th>Created / sent</th><th>Action</th></tr></thead>
          <tbody>{notifications.map((row) => <tr key={row.id}>
            <td><strong>{String(row.event_type).replaceAll("_", " ")}</strong>{row.last_error && <small>{row.last_error}</small>}</td>
            <td>{row.recipient_type === "admin" ? "Admin inbox" : row.recipient_email || "No recipient"}</td>
            <td><a className="text-action" href={"/admin/orders/" + row.order_id}>Open order ↗</a></td>
            <td><span className={"admin-status-pill " + (row.status === "sent" ? "is-published" : "")}>{row.status}</span></td>
            <td>{row.attempts}</td>
            <td>{new Date(row.sent_at || row.created_at).toLocaleString("en-PK")}</td>
            <td>{["blocked", "retry"].includes(row.status) ? <form action={retryNotification}>
              <input type="hidden" name="notificationId" value={row.id} />
              <button className="button button--secondary" type="submit">Retry</button>
            </form> : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="empty-state"><h2>No transactional notifications yet.</h2><p>Transactional email activity for the selected environment will appear here when an order or payment event is created.</p></div>}
    </section>
    <p className="form-note">Messages are sent only when Resend API credentials, a verified sender and recipient address are configured. This screen does not control promotional mail or marketing consent.</p>
  </div>;
}
