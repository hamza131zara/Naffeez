import { AccountRecoveryForm } from "@/components/account-recovery-form";

export const metadata = { title: "Account recovery support" };

export default function AccountRecoveryPage() {
  return <div className="container auth-page"><AccountRecoveryForm /></div>;
}
