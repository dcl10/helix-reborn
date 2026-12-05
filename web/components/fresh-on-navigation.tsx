"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Starts its children fresh on every link click, `router.push` or `router.replace` into the page, while browser
 * back/forward still restores them as the user left them.
 *
 * With `cacheComponents` on, Next.js hides the pages you navigate away from (React `<Activity>`) instead of
 * unmounting them, so form input, validation errors and open dialogs would otherwise still be there when you come
 * back. Keying on `useRouter().bfcacheId` remounts the subtree whenever the page's segment is freshly navigated to.
 * It reads the closest route segment, so render it inside a page, not a layout.
 * @param children - the page content that holds input state
 * @returns the children, keyed on the navigation
 */
export function FreshOnNavigation({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
