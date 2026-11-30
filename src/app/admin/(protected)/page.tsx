import { requireAdmin } from "@/lib/supabase/authorization";

export const metadata = { title: "Admin overview" };

export default async function AdminOverviewPage() {
  const { user, role } = await requireAdmin();
  return <div className="admin-content">
    <header className="admin-page-heading">
      <div><p className="eyebrow">NAFFEEZ OPERATIONS</p><h1>Overview</h1>
        <p>Welcome back, {user.user_metadata?.full_name || user.email}. Your protected workspace is ready.</p></div>
      <span className="admin-role-pill">{role.replaceAll("_", " ")}</span>
    </header>
    <section className="admin-welcome-panel">
      <p className="eyebrow">PHASE 4.2A · ACCESS FOUNDATION</p>
      <h2>Admin access is protected.</h2>
      <p>Only active staff accounts can enter this workspace. Website Control Center is complete; manual order operations are the current Staging workstream. Checkout, payments, invoices and dispatch notifications remain separate gated phases.</p>
      <ul>
        <li>Customer sign-up, sign-in, email verification and password recovery connect to Supabase Auth.</li>
        <li>Profiles and saved addresses are scoped to the signed-in customer by row-level security.</li>
        <li>Staff permissions come from the private admin membership record, not editable profile metadata.</li>
        <li>The first Super Admin is created once through the owner-email bootstrap flow.</li>
      </ul>
    </section>
    <section className="admin-next-steps">
      <h2>Implementation sequence</h2>
      <div><strong>4.2B</strong><span>Website Control Center</span><small>Complete</small></div>
      <div><strong>4.2C</strong><span>Operational Order Management</span><small>In progress</small></div>
      <div><strong>4.2D</strong><span>Checkout and Payments</span><small>Next</small></div>
      <div><strong>4.2E</strong><span>Invoices, Dispatch and Notifications</span><small>Planned</small></div>
    </section>
  </div>;
}
