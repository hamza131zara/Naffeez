import Link from "next/link";
import { redirect } from "next/navigation";
import { EmailChangeForm } from "@/components/password-recovery-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { addCustomerAddress, deleteCustomerAddress, setDefaultCustomerAddress, signOutCustomer, updateCustomerProfile } from "./actions";

export const metadata = { title: "Your account" };
type AccountPageProps = { searchParams: Promise<{ error?: string; updated?: string }> };

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/account/login?reason=not-configured");
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) redirect("/account/login");
  const [{ data: profile }, { data: addresses }, { data: adminMembership }, params] = await Promise.all([
    supabase.from("customer_profiles").select("*").eq("user_id", authData.user.id).maybeSingle(),
    supabase.from("customer_addresses").select("*").eq("user_id", authData.user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("current_admin_membership").select("role").maybeSingle(),
    searchParams
  ]);
  return <div className="container page-section account-page">
    <div className="account-heading">
      <div><p className="eyebrow">YOUR NAFFEEZ ACCOUNT</p><h1>Account settings</h1><p>Manage your details and saved delivery addresses.</p></div>
      <div className="account-heading__actions">{adminMembership && <Link className="button button--primary" href="/admin">Admin panel</Link>}<form action={signOutCustomer}><button className="button button--secondary" type="submit">Sign out</button></form></div>
    </div>
    {params.updated && <p className="auth-message auth-message--success" role="status">Your account details have been saved.</p>}
    {params.error && <p className="auth-message auth-message--error" role="alert">We could not save those changes. Please review the fields and try again.</p>}
    <div className="account-grid">
      <section className="account-panel">
        <p className="eyebrow">PROFILE</p><h2>Personal details</h2>
        <form className="auth-form" action={updateCustomerProfile}>
          <label>Full name<input name="fullName" required minLength={2} maxLength={100} defaultValue={profile?.full_name || String(authData.user.user_metadata?.full_name || "")} /></label>
          <label>Mobile / WhatsApp<input name="phone" type="tel" required maxLength={24} defaultValue={profile?.phone || String(authData.user.user_metadata?.phone || "")} placeholder="+92 3XX XXXXXXX" /></label>
          <label className="account-check"><input type="checkbox" name="marketingOptIn" defaultChecked={profile?.marketing_email_opt_in || false} /> Email me about new arrivals, articles and offers. I can unsubscribe from marketing emails at any time.</label>
          <button className="button button--primary" type="submit">Save profile</button>
        </form>
        <div className="account-divider" /><h3>Email address</h3>
        <p className="account-muted">Current verified address: {authData.user.email || "Not available"}</p>
        {authData.user.email && <EmailChangeForm currentEmail={authData.user.email} />}
      </section>
      <section className="account-panel">
        <p className="eyebrow">DELIVERY DETAILS</p><h2>Saved addresses</h2>
        {addresses?.length ? <div className="address-list">{addresses.map((address) => <article className="address-card" key={address.id}>
          <div className="address-card__top"><strong>{address.label}</strong>{address.is_default && <span className="address-default">DEFAULT</span>}</div>
          <p>{address.recipient_name} · {address.phone}</p>
          <p>{address.address_line1}{address.address_line2 ? ", " + address.address_line2 : ""}</p>
          <p>{address.city}{address.province ? ", " + address.province : ""}{address.postal_code ? " " + address.postal_code : ""}, Pakistan</p>
          {address.delivery_instructions && <p className="account-muted">{address.delivery_instructions}</p>}
          <div className="address-card__actions">
            {!address.is_default && <form action={setDefaultCustomerAddress}><input type="hidden" name="addressId" value={address.id} /><button className="text-action" type="submit">Set as default</button></form>}
            <form action={deleteCustomerAddress}><input type="hidden" name="addressId" value={address.id} /><button className="text-action text-action--danger" type="submit">Remove</button></form>
          </div>
        </article>)}</div> : <p className="account-muted">No saved addresses yet. Add one for faster checkout.</p>}
        <div className="account-divider" /><h3>Add a delivery address</h3>
        <form className="auth-form" action={addCustomerAddress}>
          <div className="account-form-row">
            <label>Address label<input name="label" required maxLength={40} defaultValue="Home" placeholder="Home, Work…" /></label>
            <label>Recipient name<input name="recipientName" required minLength={2} maxLength={100} defaultValue={profile?.full_name || ""} /></label>
          </div>
          <label>Mobile / WhatsApp<input name="phone" type="tel" required maxLength={24} defaultValue={profile?.phone || ""} placeholder="+92 3XX XXXXXXX" /></label>
          <label>Address line 1<input name="addressLine1" required minLength={5} maxLength={240} placeholder="House, street, area" /></label>
          <label>Address line 2 <span className="account-muted">(optional)</span><input name="addressLine2" maxLength={240} /></label>
          <div className="account-form-row"><label>City<input name="city" required minLength={2} maxLength={100} /></label><label>Province<input name="province" maxLength={100} /></label></div>
          <label>Postal code <span className="account-muted">(optional)</span><input name="postalCode" maxLength={24} /></label>
          <label>Delivery instructions <span className="account-muted">(optional)</span><textarea name="deliveryInstructions" rows={2} maxLength={500} /></label>
          <button className="button button--primary" type="submit">Save address</button>
        </form>
      </section>
    </div>
    <p className="account-footnote">Your profile and saved addresses are private to your signed-in account.</p>
    <p><Link className="text-link" href="/account/orders">View my orders ↗</Link></p>
    <p><Link className="text-link" href="/account/notifications">Order & payment notifications ↗</Link></p>
    <p><Link className="text-link" href="/account/security">Security & sessions ↗</Link></p>
    <p><Link href="/shop">Continue shopping</Link></p>
  </div>;
}
