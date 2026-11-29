import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Create account" };
type PageProps = { searchParams: Promise<{ next?: string }> };

export default async function AccountSignupPage({ searchParams }: PageProps) {
  const params = await searchParams;
  return <div className="container auth-page"><AuthForm mode="signup" nextPath={params.next} /></div>;
}
