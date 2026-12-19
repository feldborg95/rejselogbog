// En venlig påmindelse om at hente en backup af dine data – højst hver 30. dag.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HardDriveDownload } from 'lucide-react';
import { useAccount } from '../lib/account';
import { backupDue, isSnoozed, snooze } from '../lib/backup';
import { t } from '../i18n';

export default function BackupReminder({ placeCount }: { placeCount: number }) {
  const { settings, profile, loaded } = useAccount();
  const [hidden, setHidden] = useState(isSnoozed);
  const days = loaded ? backupDue(settings.lastBackupAt, profile?.created_at, placeCount) : null;
  if (hidden || days === null) return null;

  return (
    <section className="backup-reminder" aria-labelledby="backup-reminder-title">
      <HardDriveDownload size={22} aria-hidden="true" />
      <div>
        <strong id="backup-reminder-title">
          {settings.lastBackupAt ? t('Det er {0} dage siden din sidste backup', { 0: days }) : t('Du har ikke taget en backup endnu')}
        </strong>
        <span className="small block">{t('Hent en kopi af dine steder, billeder og dagbog, så de også er sikre uden for appen.')}</span>
        <span className="backup-reminder__actions">
          <Link to="/profil/indstillinger#data" className="btn btn--primary btn--small">
            {t('Tag backup nu')}
          </Link>
          <button
            className="btn btn--small"
            onClick={() => {
              snooze();
              setHidden(true);
            }}
          >
            {t('Mind mig om det senere')}
          </button>
        </span>
      </div>
    </section>
  );
}
