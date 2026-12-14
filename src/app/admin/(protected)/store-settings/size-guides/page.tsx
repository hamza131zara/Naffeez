import { AdminStoreSettingsPage, type StoreSettingsSearchParams } from "@/components/admin-store-settings-page";

export const metadata = { title: "Category Size Guides" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<StoreSettingsSearchParams> }) {
  return <AdminStoreSettingsPage section="size-guides" searchParams={searchParams} />;
}
