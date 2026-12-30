import React, { useCallback, useEffect, useState } from "react";

/**
 * Minimal hash router for the admin console.
 * Routes:
 *   #/agents            list
 *   #/agents/:id        agent detail page
 *   #/knowledge         list
 *   #/knowledge/:id     knowledge base detail page
 *   #/avatars           list
 *   #/avatars/:id       avatar detail page
 *   #/providers         models & voice
 */
export type RouteSection = "agents" | "knowledge" | "avatars" | "providers";

export interface Route {
  section: RouteSection;
  /** Entity id when on a detail page. */
  id: string | null;
}

function parse(hash: string): Route {
  const clean = hash.replace(/^#\/?/, "").replace(/\/+$/, "");
  const [sectionRaw, id] = clean.split("/");
  const section: RouteSection =
    sectionRaw === "knowledge" || sectionRaw === "avatars" || sectionRaw === "providers" ? sectionRaw : "agents";
  return { section, id: id ? decodeURIComponent(id) : null };
}

export function useHashRoute(): { route: Route; navigate: (path: string) => void; back: () => void } {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parse(location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((path: string) => {
    const target = `#/${path.replace(/^#?\/?/, "")}`;
    if (location.hash === target) {
      setRoute(parse(target));
      return;
    }
    location.hash = target;
  }, []);

  const back = useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else location.hash = "#/";
  }, []);

  return { route, navigate, back };
}
