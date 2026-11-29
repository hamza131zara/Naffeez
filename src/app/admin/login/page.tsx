import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Admin sign in" };
export default function AdminLoginPage() {
  return <div className="container auth-page">
    <div className="auth-admin-context"><p className="eyebrow">NAFFEEZ ADMINISTRATION</p>
      <p>Sign in with an invited staff account. Customer registration does not grant admin access.</p></div>
    <AuthForm mode="login" nextPath="/admin" />
    <p className="auth-switch"><Link href="/account/login">Customer sign in</Link></p>
  </div>;
}
