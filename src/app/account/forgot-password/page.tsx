import { PasswordRecoveryForm } from "@/components/password-recovery-form";

export const metadata = { title: "Password recovery" };
export default function ForgotPasswordPage() {
  return <div className="container auth-page"><PasswordRecoveryForm /></div>;
}
