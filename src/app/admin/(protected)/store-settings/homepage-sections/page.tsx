import { AdminStoreSettingsPage, type StoreSettingsSearchParams } from "@/components/admin-store-settings-page";

export const metadata = { title: "Homepage Section Editor" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<StoreSettingsSearchParams> }) {
  return <AdminStoreSettingsPage section="homepage-sections" searchParams={searchParams} />;
}
