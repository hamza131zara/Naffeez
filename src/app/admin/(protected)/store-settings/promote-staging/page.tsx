import { redirect } from "next/navigation";
import { ProductionPromotionRunner } from "@/components/production-promotion-runner";
import { requireAdmin } from "@/lib/supabase/authorization";
import { getDeploymentEnvironment } from "@/lib/deployment/environment";

export const metadata = { title: "Promote Staging Content" };

export default async function PromoteStagingContentPage() {
  const { role } = await requireAdmin();
  const environment = await getDeploymentEnvironment();
  if (role !== "super_admin" || environment !== "production") redirect("/admin");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Production operations</p>
        <h1 className="text-3xl font-semibold tracking-tight">Promote latest Staging content</h1>
        <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
          Transfer the current published Staging storefront, catalogue and media into Production.
          This restricted one-off utility is available only to the Production Super Admin.
        </p>
      </div>
      <ProductionPromotionRunner />
    </div>
  );
}
