"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";

/**
 * The server can miss a session that is still valid in this browser, for example
 * right after the app restarts. Reload into the chat instead of asking to sign in.
 */
export function ResumeSession() {
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const resumed = useRef(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || resumed.current) return;
    resumed.current = true;
    router.refresh();
  }, [isLoaded, isSignedIn, router]);

  return null;
}
