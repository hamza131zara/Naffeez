import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin access unavailable" };
export default async function AdminNoAccessPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  return <div className="container auth-page admin-auth-page"><section className="auth-card">
    <p className="eyebrow">ADMIN ACCESS</p><h1>Access is not assigned to this account.</h1>
    <p className="auth-card__intro">You are signed in{data.user?.email ? " as " + data.user.email : ""}, but this account does not have an active Naffeez staff membership. Customer registration never creates admin permissions.</p>
    <div className="auth-actions"><Link className="button button--secondary" href="/admin/bootstrap">Owner bootstrap</Link><Link className="button button--primary" href="/account">Go to customer account</Link>
      <Link className="button button--secondary" href="/">Return to storefront</Link></div>
  </section></div>;
}
