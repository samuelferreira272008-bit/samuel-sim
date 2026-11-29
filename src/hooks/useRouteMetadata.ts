import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyDocumentMetadata, resolveRouteMetadata } from "@/lib/seo";

/**
 * Automatically updates document title, canonical link, meta description,
 * robots directives, OpenGraph, and Twitter tags whenever the route changes.
 * Page-level `useSEO` calls refine this baseline once dynamic data loads.
 */
export function useRouteMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const metadata = resolveRouteMetadata(pathname);
    applyDocumentMetadata(metadata);
  }, [pathname]);
}
