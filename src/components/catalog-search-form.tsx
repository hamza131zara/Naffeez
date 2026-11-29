"use client";

import { useEffect, useRef } from "react";

export function CatalogSearchForm({
  value,
  category,
  autoFocus = false
}: {
  value: string;
  category?: string;
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [autoFocus]);

  return (
    <form className="catalog-search" action="/shop" method="get" role="search">
      {category && <input type="hidden" name="category" value={category} />}
      <label className="sr-only" htmlFor="catalog-search">Search products</label>
      <input
        ref={inputRef}
        className="input"
        id="catalog-search"
        name="q"
        defaultValue={value}
        placeholder="Search the collection"
        autoComplete="off"
        required
      />
      <button className="button button--secondary catalog-search__button" type="submit">Search</button>
    </form>
  );
}
