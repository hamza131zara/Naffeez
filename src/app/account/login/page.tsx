import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Sign in" };
type PageProps = { searchParams: Promise<{ next?: string; error?: string }> };

export default async function AccountLoginPage({ searchParams }: PageProps) {
  const params = await searchParams;
  return <div className="container auth-page">
    {params.error && <p className="auth-message auth-message--error" role="alert">The sign-in link could not be verified. It may have expired; try again or request a new reset link.</p>}
    <AuthForm mode="login" nextPath={params.next} />
  </div>;
}
