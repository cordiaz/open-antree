"use client";

import { useState } from "react";
import { Button } from "../../../ui";

export function PosterActions({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is printed on the poster too.
    }
  }

  return (
    <div className="flex gap-2">
      <Button onClick={copy}>{copied ? "Tersalin" : "Salin link"}</Button>
      <Button variant="primary" onClick={() => window.print()}>
        Cetak poster
      </Button>
    </div>
  );
}
