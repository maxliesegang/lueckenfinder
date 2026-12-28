import { useI18n } from "../hooks/use-i18n";
import type { TranslationKey } from "../i18n";
import { RESULT_BUCKET_LIST } from "../result-buckets";
import { BucketDot } from "./bucket-dot";

const STEPS = ["help.step1", "help.step2", "help.step3", "help.step4"] as const;

const TERMS = [
  ["help.term.tag", "help.term.tagText"],
  ["help.term.radius", "help.term.radiusText"],
  ["help.term.id", "help.term.idText"],
  ["help.term.josm", "help.term.josmText"],
  ["help.term.overpass", "help.term.overpassText"],
] as const satisfies readonly (readonly [TranslationKey, TranslationKey])[];

export function HelpPage() {
  const { t } = useI18n();
  return (
    <div className="page page--narrow">
      <h1>{t("nav.help")}</h1>
      <p className="page__lead">{t("help.lead")}</p>

      <section className="card">
        <h2>{t("help.steps")}</h2>
        <ol className="help-steps">
          {STEPS.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2>{t("help.results")}</h2>
        <dl className="help-list">
          {RESULT_BUCKET_LIST.map(({ id, nameKey, meaningKey, todoKey }) => (
            <div key={id}>
              <dt>
                <BucketDot bucket={id} />
                {t(nameKey)}
              </dt>
              <dd>
                {t(meaningKey)} {t(todoKey)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card">
        <h2>{t("help.licence")}</h2>
        <p>{t("help.licenceText")}</p>
      </section>

      <section className="card">
        <h2>{t("help.terms")}</h2>
        <dl className="help-list">
          {TERMS.map(([term, text]) => (
            <div key={term}>
              <dt>{t(term)}</dt>
              <dd>{t(text)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card">
        <h2>{t("help.keys")}</h2>
        <p>
          <kbd>J</kbd> {t("detail.next")}, <kbd>K</kbd> {t("detail.previous")},{" "}
          <kbd>Esc</kbd> {t("detail.back")}
        </p>
      </section>
    </div>
  );
}
