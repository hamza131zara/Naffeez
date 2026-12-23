"use client";

export function AdminDeleteVoucherButton() {
  return <button
    className="text-action text-action--danger"
    type="submit"
    onClick={(event) => {
      const confirmed = window.confirm(
        "Permanently delete this voucher? This is only allowed when it has no redemptions. This action cannot be undone."
      );
      if (!confirmed) event.preventDefault();
    }}
  >
    Delete
  </button>;
}
