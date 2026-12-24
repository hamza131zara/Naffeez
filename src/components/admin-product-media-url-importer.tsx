"use client";

import { useEffect, useState } from "react";

type Props = {
  productId: string;
  productTitle: string;
  variantOptions: { id: string; label: string }[];
  action: (formData: FormData) => void | Promise<void>;
  clearDraft?: boolean;
};

export function AdminProductMediaUrlImporter({ productId, productTitle, variantOptions, action, clearDraft = false }: Props) {
  const draftKey = "naffeez:product-media-url-draft:" + productId;
  const [urls, setUrls] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (clearDraft) {
      window.sessionStorage.removeItem(draftKey);
      const clearTimer = window.setTimeout(() => {
        setUrls("");
        setReady(true);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }
    const restoreTimer = window.setTimeout(() => {
      try {
        setUrls(window.sessionStorage.getItem(draftKey) || "");
      } catch {
        // Continue with an empty field when browser storage is unavailable.
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, [clearDraft, draftKey]);

  useEffect(() => {
    if (!ready || typeof window === "undefined") return;
    try {
      if (urls) window.sessionStorage.setItem(draftKey, urls);
      else window.sessionStorage.removeItem(draftKey);
    } catch {
      // The importer remains usable if session storage is unavailable.
    }
  }, [draftKey, ready, urls]);

  return (
    <form action={action} className="admin-media-upload-card">
      <input type="hidden" name="productId" value={productId} />
      <p className="eyebrow">FROM GOOGLE DRIVE OR PUBLIC URL</p>
      <h3>Import images and videos</h3>
      <label className="admin-field">
        <span>Gallery colour</span>
        <select name="variantId" defaultValue="">
          <option value="">Shared product gallery</option>
          {variantOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <small>Choose a colour to show imported media when customers select that swatch. Shared gallery images appear for every colour.</small>
      </label>
      <label className="admin-field">
        <span>Paste one file or media-page URL per line</span>
        <textarea
          name="urls"
          rows={4}
          required
          value={urls}
          onChange={(event) => setUrls(event.target.value)}
          placeholder={"https://drive.google.com/file/d/…/view\nhttps://cdn.pixabay.com/video/…mp4\nhttps://www.pexels.com/video/…"}
        />
      </label>
      <label className="admin-field">
        <span>Shared media alt text</span>
        <input name="altText" maxLength={240} defaultValue={productTitle} />
      </label>
      <p className="admin-field-help">
        Use direct, publicly downloadable HTTPS image or video files, or individual Google Drive files shared as
        “Anyone with the link” · Viewer. Pixabay/Pexels pages are imported only when they expose a downloadable
        asset. If a provider returns 403, use its direct CDN file URL or download the file and use the device-upload
        form. Drive folders are not supported. Imported media is copied into Naffeez private storage. Maximum 10
        files and 40 MiB per batch.
      </p>
      <button className="button button--secondary" type="submit">Import public media</button>
    </form>
  );
}
