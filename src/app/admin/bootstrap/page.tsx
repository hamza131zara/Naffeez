import { redirect } from "next/navigation";
import { AdminBootstrapPanel } from "@/components/admin-bootstrap-panel";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Super Admin setup" };
export default async function AdminBootstrapPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/admin/login");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/admin/login");
  const { data: membership } = await supabase.from("current_admin_membership").select("role,is_active").maybeSingle();
  if (membership?.is_active) redirect("/admin");
  const ownerEmail = process.env.NAFFEEZ_SUPER_ADMIN_EMAIL?.trim().toLowerCase() || "";
  const signedInEmail = data.user.email?.trim().toLowerCase() || "";
  const configured = Boolean(ownerEmail && signedInEmail && ownerEmail === signedInEmail &&
    data.user.email_confirmed_at && process.env.SUPABASE_SECRET_KEY);
  return <div className="container auth-page admin-auth-page"><AdminBootstrapPanel ownerEmail={data.user.email || "Signed-in account"} configured={configured} /></div>;
}
