import { AdminStoreSettingsPage, type StoreSettingsSearchParams } from "@/components/admin-store-settings-page";

export const metadata = { title: "Store Navigation" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<StoreSettingsSearchParams> }) {
  return <AdminStoreSettingsPage section="navigation" searchParams={searchParams} />;
}
