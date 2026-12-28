import { useCallback, useEffect, useState } from "react";
import { parseRoute, type Route, routeUrl } from "../route";

export interface Navigation {
  route: Route;
  navigate: (route: Route, options?: { replace?: boolean }) => void;
}

/** Keeps the current page in sync with the URL and the browser history. */
export function useRoute(readInitial: () => Route): Navigation {
  const [route, setRoute] = useState<Route>(readInitial);

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.href));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback<Navigation["navigate"]>((next, options) => {
    const url = routeUrl(window.location.href, next);
    if (options?.replace) window.history.replaceState(null, "", url);
    else if (url !== window.location.href) window.history.pushState(null, "", url);
    setRoute(next);
  }, []);

  return { route, navigate };
}
