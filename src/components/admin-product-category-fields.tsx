"use client";

import { useMemo, useState } from "react";

type CategoryOption = {
  id: string;
  name: string;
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
  const roots = useMemo(() => categories.filter((item) => !item.parentId), [categories]);
  const selected = categories.find((item) => item.id === defaultCategoryId);
  const [parentId, setParentId] = useState(selected?.parentId || selected?.id || "");
  const [childId, setChildId] = useState(selected?.parentId ? selected.id : "");
  const children = categories.filter((item) => item.parentId === parentId);
  const categoryId = childId || parentId;

  function changeParent(value: string) {
    setParentId(value);
    setChildId("");
  }

  return (
    <div className="admin-form-grid admin-product-category-fields">
      <label className="admin-field">
        <span>Category</span>
        <select value={parentId} onChange={(event) => changeParent(event.target.value)}>
          <option value="">Choose a category</option>
          {roots.map((item) => (
            <option key={item.id} value={item.id} disabled={!item.isActive}>
              {item.name}{item.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
        <small>Example: Bottom, Tops or Accessories.</small>
      </label>
      <label className="admin-field">
        <span>Sub-category</span>
        <select
          value={childId}
          onChange={(event) => setChildId(event.target.value)}
          disabled={!parentId || children.length === 0}
        >
          <option value="">{children.length ? "Use the category itself" : "No sub-categories yet"}</option>
          {children.map((item) => (
            <option key={item.id} value={item.id} disabled={!item.isActive}>
              {item.name}{item.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
        <small>Example: Trousers under Bottom.</small>
      </label>
      <input type="hidden" name="categoryId" value={categoryId} />
    </div>
  );
}
