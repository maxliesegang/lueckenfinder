import type { AnchorHTMLAttributes, MouseEvent } from "react";
import type { Navigation } from "../hooks/use-route";
import { type Route, routeUrl } from "../route";

interface PageLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: Route;
  navigate: Navigation["navigate"];
}

/** A real link, so opening in a new tab works, that navigates without a reload. */
export function PageLink({ to, navigate, children, ...props }: PageLinkProps) {
  function handleClick(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }
  return (
    <a {...props} href={routeUrl(window.location.href, to)} onClick={handleClick}>
      {children}
    </a>
  );
}
