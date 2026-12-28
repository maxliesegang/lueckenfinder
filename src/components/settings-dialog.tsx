import {
  KernDialog,
  KernDialogBody,
  KernDialogHeader,
  KernDialogModal,
  KernDialogTrigger,
  KernSelect,
} from "@kern-ux-annex/kern-react-kit";
import { useI18n } from "../hooks/use-i18n";
import type { Language } from "../i18n";
import { parseThemePreference, type ThemePreference } from "../theme";

interface SettingsDialogProps {
  themePreference: ThemePreference;
  onThemePreferenceChange: (themePreference: ThemePreference) => void;
}

const DIALOG_ID = "settings-dialog";

export function SettingsDialog({
  themePreference,
  onThemePreferenceChange,
}: SettingsDialogProps) {
  const { t, language, setLanguage } = useI18n();
  return (
    <KernDialog id={DIALOG_ID}>
      <KernDialogTrigger
        className="app-header__settings"
        variant="tertiary"
        icon="more-vert"
        label=""
        alt={t("settings.open")}
      />
      <KernDialogModal aria-labelledby={`${DIALOG_ID}-title`}>
        <KernDialogHeader dialogTitle={t("settings.title")} showCloseButton />
        <KernDialogBody className="settings-body">
          <KernSelect
            id="settings-language"
            label={t("language.label")}
            required
            value={language}
            onChange={(event) => setLanguage(event.target.value as Language)}
          >
            <option value="en">English</option>
            <option value="de">Deutsch</option>
          </KernSelect>
          <KernSelect
            id="settings-theme"
            label={t("theme.label")}
            required
            value={themePreference}
            onChange={(event) =>
              onThemePreferenceChange(parseThemePreference(event.target.value))
            }
          >
            <option value="system">{t("theme.system")}</option>
            <option value="light">{t("theme.light")}</option>
            <option value="dark">{t("theme.dark")}</option>
          </KernSelect>
        </KernDialogBody>
      </KernDialogModal>
    </KernDialog>
  );
}
