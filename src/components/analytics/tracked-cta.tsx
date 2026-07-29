"use client";

import Link from "next/link";

import { recordPublicAnalyticsAction } from "@/features/analytics/actions";

export function TrackedCta({
  children,
  className,
  placement,
}: {
  children: React.ReactNode;
  className: string;
  placement: "hero" | "footer";
}) {
  function track() {
    void recordPublicAnalyticsAction({
      eventName: "landing_cta_selected",
      placement,
    });
  }
  return (
    <Link className={className} href="/signup" onClick={track}>
      {children}
    </Link>
  );
}
