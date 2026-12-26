import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";

export const metadata = { title: "Orders" };

export default async function RetiredParcelLabelTemplatePreviewPage() {
  await requireAdminPermission("dispatch.manage");
  redirect("/admin/orders");
}
