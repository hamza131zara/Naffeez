import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/supabase/permissions";

export const metadata = { title: "Orders" };

export default async function RetiredInvoiceTemplatePreviewPage() {
  await requireAdminPermission("invoices.manage");
  redirect("/admin/orders");
}
