import { AdminStoreSettingsPage, type StoreSettingsSearchParams } from "@/components/admin-store-settings-page";

export const metadata = { title: "Delivery & Policies" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<StoreSettingsSearchParams> }) {
  return <AdminStoreSettingsPage section="delivery" searchParams={searchParams} />;
}
