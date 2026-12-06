import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';
import { promptInstall, useInstallState } from '../lib/pwa';
import { toast } from '../lib/toast';
import { t } from '../i18n';

/** Installér Rejselogbog som app på hjemmeskærmen */
export default function InstallApp() {
  const state = useInstallState();

  if (state === 'installed') {
    return (
      <p className="install-note">
        <CheckCircle2 size={18} aria-hidden="true" /> {t("Rejselogbog er installeret som app på denne enhed.")}
      </p>
    );
  }

  return (
    <>
      <p>
        {t("Læg Rejselogbog på din hjemmeskærm. Den åbner så i fuld skærm som en almindelig app, og dine senest hentede steder, noter og billeder kan ses, selv når du er uden net på rejsen.")}
      </p>
      {state === 'available' && (
        <div>
          <button
            className="btn btn--primary"
            onClick={async () => {
              if (await promptInstall()) toast(t("Rejselogbog er installeret 🎉"));
            }}
          >
            <Download size={16} aria-hidden="true" /> {t("Installér app")}
          </button>
        </div>
      )}
      {state === 'ios' && (
        <ol className="install-steps">
          <li>
            {t("Tryk på")} <Share size={16} aria-label={t("Del")} /> <strong>{t("Del")}</strong> {t("nederst i Safari")}
          </li>
          <li>
            {t("Vælg")} <strong>{t("Føj til hjemmeskærm")}</strong>
          </li>
          <li>
            {t("Tryk")} <strong>{t("Tilføj")}</strong>
          </li>
        </ol>
      )}
      {state === 'unsupported' && (
        <p className="muted small install-note">
          <Smartphone size={16} aria-hidden="true" /> {t("Åbn siden på din telefon (Safari på iPhone, Chrome på Android) for at installere den – eller brug browserens menu → \"Installér\" på computeren.")}
        </p>
      )}
    </>
  );
}
