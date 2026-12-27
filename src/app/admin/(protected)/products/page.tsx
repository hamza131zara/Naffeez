import { redirect } from "next/navigation";

export default function ProductsAdminLandingPage() {
  redirect("/admin/products/all");
}
