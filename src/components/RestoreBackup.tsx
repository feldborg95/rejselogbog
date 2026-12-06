import { useCallback, useRef, useState } from 'react';
import { ArchiveRestore } from 'lucide-react';
import Modal from './Modal';
import { errorMessage, listPlaces, listTrips } from '../lib/api';
import { plural } from '../lib/format';
import { parseBackup, planRestore, restoreBackup, type Backup, type RestorePlan, type RestoreResult } from '../lib/restore';
import { toast } from '../lib/toast';
import { locale, t } from '../i18n';

/** "Gendan fra backup" under Profil → Dine data */
export default function RestoreBackup({ userId, onDone }: { userId: string; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [withProfile, setWithProfile] = useState(false);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = useCallback(() => {
    if (progress) return; // luk ikke midt i en gendannelse
    setBackup(null);
    setPlan(null);
    setResult(null);
    setError(null);
    if (input.current) input.current.value = '';
  }, [progress]);

  async function choose(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setError(null);
    try {
      const b = await parseBackup(file);
      const [places, trips] = await Promise.all([listPlaces(), listTrips()]);
      setBackup(b);
      setPlan(planRestore(b, places, trips));
    } catch (err) {
      toast(errorMessage(err), 'error');
      if (input.current) input.current.value = '';
    } finally {
      setReading(false);
    }
  }

  async function run() {
    if (!backup || !plan) return;
    setError(null);
    setProgress({ done: 0, total: 1, label: t("Starter…") });
    try {
      const r = await restoreBackup(userId, backup, plan, { profile: withProfile }, (done, total, label) =>
        setProgress({ done, total, label }),
      );
      setResult(r);
      toast(t("{0} er gendannet", { 0: plural(r.places, 'sted', 'steder') }));
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  const exported = backup?.exportedAt ? new Date(backup.exportedAt).toLocaleString(locale(), { dateStyle: 'long', timeStyle: 'short' }) : '';

  return (
    <>
      <div>
        <button className="btn" onClick={() => input.current?.click()} disabled={reading}>
          <ArchiveRestore size={16} aria-hidden="true" /> {reading ? t("Læser backup…") : t("Gendan fra backup")}
        </button>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          hidden
          aria-label={t("Vælg backup-fil")}
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </div>

      {backup && plan && (
        <Modal title={t("Gendan fra backup")} onClose={close}>
          <div className="form">
            {!result ? (
              <>
                <p>
                  {t("Backup fra")} <strong>{exported}</strong> {t("med")} {plural(backup.places.length, 'sted', 'steder')},{' '}
                  {plural(backup.trips.length, 'rejse', 'rejser')} {t("og")} {plural(backup.photoCount, 'billede', 'billeder')}.
                </p>
                <ul className="restore-summary">
                  <li>
                    <strong>{plan.toCreate.length}</strong> {plan.toCreate.length === 1 ? t("sted") : t("steder")} {t("gendannes")}
                    {plan.photos > 0 && t(" med {0}", { 0: plural(Math.min(plan.photos, backup.filesIncluded), 'billede', 'billeder') })}
                  </li>
                  {plan.newTrips.length > 0 && (
                    <li>
                      <strong>{plan.newTrips.length}</strong> {plan.newTrips.length === 1 ? t("rejse") : t("rejser")} {t("oprettes")}
                    </li>
                  )}
                  {plan.duplicates.length > 0 && (
                    <li className="muted">
                      {plural(plan.duplicates.length, 'sted', 'steder')} {t("findes allerede og springes over")}
                    </li>
                  )}
                  {backup.filesIncluded === 0 && backup.photoCount > 0 && (
                    <li className="muted">{t("Backuppen er \"kun data\" – billederne er ikke med")}</li>
                  )}
                </ul>
                {backup.profile && (
                  <label className="checkbox">
                    <input type="checkbox" checked={withProfile} onChange={(e) => setWithProfile(e.target.checked)} />
                    <span>{t("Gendan også navn, hjemland og indstillinger fra backuppen")}</span>
                  </label>
                )}
                {progress && (
                  <div className="import-progress">
                    <strong>{progress.label}</strong>
                    <div className="progress progress--world">
                      <div className="progress__bar" style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }} />
                    </div>
                    <span className="muted small">{t("Luk ikke siden, før gendannelsen er færdig.")}</span>
                  </div>
                )}
                {error && <p className="alert alert--error">{error}</p>}
                <div className="form__actions">
                  <button className="btn" onClick={close} disabled={!!progress}>
                    {t("Annuller")}
                  </button>
                  <button className="btn btn--primary" onClick={run} disabled={!!progress || plan.toCreate.length === 0 && !withProfile}>
                    {progress ? t("Gendanner…") : plan.toCreate.length ? t("Gendan {0}", { 0: plural(plan.toCreate.length, 'sted', 'steder') }) : t("Gendan")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  {t("🎉 Færdig!")} {plural(result.places, 'sted', 'steder')}, {plural(result.trips, 'rejse', 'rejser')} {t("og")}{' '}
                  {plural(result.photos, 'billede', 'billeder')} {t("er gendannet")}
                  {result.journal > 0 && t(' (med {0})', { 0: plural(result.journal, 'dagbogsindlæg', 'dagbogsindlæg') })}
                  {result.skipped > 0 && t(", og {0} fandtes allerede", { 0: plural(result.skipped, 'sted', 'steder') })}.
                </p>
                {result.failed.length > 0 && (
                  <div className="alert alert--error">
                    {t("Noget kunne ikke gendannes:")}
                    <ul>
                      {result.failed.slice(0, 10).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="form__actions">
                  <button className="btn btn--primary" onClick={close}>
                    {t("Færdig")}
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
