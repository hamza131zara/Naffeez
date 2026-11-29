import { PasswordUpdateForm } from "@/components/password-recovery-form";

export const metadata = { title: "Set a new password" };
export default function ResetPasswordPage() {
  return <div className="container auth-page"><PasswordUpdateForm /></div>;
}
