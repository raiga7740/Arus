"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function SessionRestore({
  children,
  restoringLabel,
}: {
  children: ReactNode;
  restoringLabel: string;
}) {
  const privateContent = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    function hideCachedContent(event: PageTransitionEvent) {
      if (event.persisted && privateContent.current && status.current) {
        privateContent.current.hidden = true;
        status.current.hidden = false;
      }
    }

    function verifyRestoredSession(event: PageTransitionEvent) {
      if (event.persisted) {
        hideCachedContent(event);
        window.location.reload();
      }
    }

    window.addEventListener("pagehide", hideCachedContent);
    window.addEventListener("pageshow", verifyRestoredSession);
    return () => {
      window.removeEventListener("pagehide", hideCachedContent);
      window.removeEventListener("pageshow", verifyRestoredSession);
    };
  }, []);

  return (
    <>
      <p ref={status} role="status" hidden>{restoringLabel}</p>
      <div ref={privateContent}>{children}</div>
    </>
  );
}
