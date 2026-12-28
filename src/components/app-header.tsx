import type { ReactNode } from "react";
import { useI18n } from "../hooks/use-i18n";
import type { Navigation } from "../hooks/use-route";
import type { Route } from "../route";
import { SITE } from "../site";
import { PageLink } from "./page-link";

interface AppHeaderProps extends Navigation {
  children: ReactNode;
}

export function AppHeader({ route, navigate, children }: AppHeaderProps) {
  const { t } = useI18n();
  const link = (page: Exclude<Route["page"], "dataset">, label: string) => (
    <PageLink
      to={{ page }}
      navigate={navigate}
      className={`app-nav__link app-nav__link--${page}`}
      aria-current={
        route.page === page || (page === "overview" && route.page === "dataset")
          ? "page"
          : undefined
      }
    >
      {label}
    </PageLink>
  );
  return (
    <header className="app-header">
      <PageLink to={{ page: "overview" }} navigate={navigate} className="app-brand">
        {SITE.name}
      </PageLink>
      <nav className="app-nav" aria-label={t("nav.label")}>
        {link("overview", t("nav.overview"))}
        {link("sources", t("nav.sources"))}
        {link("help", t("nav.help"))}
      </nav>
      {children}
    </header>
  );
}
