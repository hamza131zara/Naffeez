import { requireAdminPermission } from "@/lib/supabase/permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";
import { reviewAccountRecoveryRequest } from "./actions";

export const metadata = { title: "Account recovery requests" };
type PageProps = { searchParams: Promise<{ error?: string; updated?: string }> };

const STATUSES = ["submitted", "under_review", "verification_required", "approved", "rejected", "completed"];

export default async function AdminAccountRecoveryPage({ searchParams }: PageProps) {
  await requireAdminPermission("customers.manage");
  const [environment, params] = await Promise.all([getDeploymentEnvironment(), searchParams]);
  const admin = createSupabaseAdminClient();
  const { data: requests, error } = await admin.from("account_recovery_requests").select("*")
    .eq("deployment_environment", environment).order("created_at", { ascending: false }).limit(100);
  return <div className="admin-content">
    <header className="admin-page-heading"><div><p className="eyebrow">CUSTOMER SUPPORT · ACCESS RECOVERY</p><h1>Account recovery requests</h1>
      <p>Review identity details and authorize verified password-reset emails. Staff never see or choose the customer&apos;s password.</p></div>
      <span className="admin-role-pill">{environment}</span></header>
    {params.updated && <p className="auth-message auth-message--success" role="status">The recovery request was updated.</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">{params.error === "reset-email" ? "The password-reset request could not be sent. Check email delivery and the Supabase redirect allow-list." : "The requested recovery update could not be completed."}</p>}
    {error && <p className="auth-message auth-message--error">Recovery requests could not be loaded.</p>}
    {(requests || []).length ? <div className="admin-recovery-list">{(requests || []).map((item) => <article className="admin-settings-panel admin-recovery-card" key={item.id}>
      <div className="admin-panel-heading"><div><p className="eyebrow">{item.reference_code} · {new Date(item.created_at).toLocaleString("en-PK")}</p><h2>{item.full_name}</h2>
        <p>{item.registered_email}{item.registered_phone ? " · " + item.registered_phone : ""}</p></div>
        <span className="admin-status-pill">{item.status.replaceAll("_", " ")}</span></div>
      <dl className="admin-order-definition-list">
        <div><dt>Alternate contact</dt><dd>{item.alternate_contact || "Not provided"}</dd></div>
        <div><dt>Previous order</dt><dd>{item.previous_order_reference || "Not provided"}</dd></div>
        <div><dt>Approximate purchase</dt><dd>{item.approximate_last_purchase || "Not provided"}</dd></div>
        <div><dt>Request details</dt><dd>{item.explanation}</dd></div>
        {item.reset_email_requested_at && <div><dt>Reset email requested</dt><dd>{new Date(item.reset_email_requested_at).toLocaleString("en-PK")}</dd></div>}
      </dl>
      {item.status !== "completed" && item.status !== "rejected" && <form action={reviewAccountRecoveryRequest} className="admin-form-grid">
        <input type="hidden" name="requestId" value={item.id} />
        <label className="admin-field"><span>Review outcome</span><select name="status" defaultValue={item.status === "submitted" ? "under_review" : item.status}>
          {STATUSES.filter((status) => ["under_review", "verification_required", "approved", "rejected"].includes(status)).map((status) => <option value={status} key={status}>{status.replaceAll("_", " ")}</option>)}
        </select></label>
        <label className="admin-field admin-field--wide"><span>Internal staff note</span><textarea name="staffNote" rows={2} maxLength={2000} defaultValue={item.staff_note || ""} /></label>
        <p className="form-note admin-field--wide">Approving requests a Supabase password-reset email to the submitted account email. If no account matches, the email service should not disclose account existence. The customer must complete the reset before the case is marked completed.</p>
        <button className="button button--secondary" type="submit">Save review</button>
      </form>}
    </article>)}</div> : <section className="admin-settings-panel"><div className="empty-state"><h2>No recovery requests</h2><p>Customer requests will appear here after submission.</p></div></section>}
  </div>;
}
