"use client";

import { useMemo, useState } from "react";

type CategoryOption = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  isActive: boolean;
};

export function AdminProductCategoryFields({
  categories,
  defaultCategoryId = ""
}: {
  categories: CategoryOption[];
  defaultCategoryId?: string;
}) {
  const roots = useMemo(() => categories.filter((item) => !item.parentId)
    .sort((a, b) => a.slug === "tops" ? -1 : b.slug === "tops" ? 1 : a.slug.localeCompare(b.slug)), [categories]);
  const selected = categories.find((item) => item.id === defaultCategoryId);
  const [parentId, setParentId] = useState(selected?.parentId || "");
  const [childId, setChildId] = useState(selected?.parentId ? selected.id : "");
  const children = categories.filter((item) => item.parentId === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedChild = categories.find((item) => item.id === childId);
  const categoryId = selectedChild ? selectedChild.id : "";

  function changeParent(value: string) {
    setParentId(value);
    setChildId("");
  }

  return (
    <div className="admin-form-grid admin-product-category-fields">
      <label className="admin-field">
        <span>Category</span>
        <select value={parentId} required onChange={(event) => changeParent(event.target.value)}>
          <option value="">Choose TOPS or BOTTOMS</option>
          {roots.map((item) => (
            <option key={item.id} value={item.id} disabled={!item.isActive}>
              {item.name.toUpperCase()}{item.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
        <small>TOPS includes shirts, hoodies and T-shirts. BOTTOMS includes trousers and other lower-body categories.</small>
      </label>
      <label className="admin-field">
        <span>Sub-category</span>
        <select
          value={childId}
          required
          onChange={(event) => setChildId(event.target.value)}
          disabled={!parentId || children.length === 0}
        >
          <option value="">Choose a sub-category</option>
          {children.map((item) => (
            <option key={item.id} value={item.id} disabled={!item.isActive && item.id !== defaultCategoryId}>
              {item.name}{item.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
        <small>Manage sub-categories and their visibility in Products → Catalogue structure.</small>
        {parentId && children.length === 0 && <small>No active sub-categories yet. Ask an admin to add one.</small>}
      </label>
      <input type="hidden" name="categoryId" value={categoryId} />
    </div>
  );
}
