import { useCallback, useRef, useState } from 'react';
import { ArchiveRestore } from 'lucide-react';
import Modal from './Modal';
import { errorMessage, listPlaces, listTrips } from '../lib/api';
import { plural } from '../lib/format';
import { parseBackup, planRestore, restoreBackup, type Backup, type RestorePlan, type RestoreResult } from '../lib/restore';
import { toast } from '../lib/toast';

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
    setProgress({ done: 0, total: 1, label: 'Starter…' });
    try {
      const r = await restoreBackup(userId, backup, plan, { profile: withProfile }, (done, total, label) =>
        setProgress({ done, total, label }),
      );
      setResult(r);
      toast(`${plural(r.places, 'sted', 'steder')} er gendannet`);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setProgress(null);
    }
  }

  const exported = backup?.exportedAt ? new Date(backup.exportedAt).toLocaleString('da-DK', { dateStyle: 'long', timeStyle: 'short' }) : '';

  return (
    <>
      <div>
        <button className="btn" onClick={() => input.current?.click()} disabled={reading}>
          <ArchiveRestore size={16} aria-hidden="true" /> {reading ? 'Læser backup…' : 'Gendan fra backup'}
        </button>
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          hidden
          aria-label="Vælg backup-fil"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </div>

      {backup && plan && (
        <Modal title="Gendan fra backup" onClose={close}>
          <div className="form">
            {!result ? (
              <>
                <p>
                  Backup fra <strong>{exported}</strong> med {plural(backup.places.length, 'sted', 'steder')},{' '}
                  {plural(backup.trips.length, 'rejse', 'rejser')} og {plural(backup.photoCount, 'billede', 'billeder')}.
                </p>
                <ul className="restore-summary">
                  <li>
                    <strong>{plan.toCreate.length}</strong> {plan.toCreate.length === 1 ? 'sted' : 'steder'} gendannes
                    {plan.photos > 0 && ` med ${plural(Math.min(plan.photos, backup.filesIncluded), 'billede', 'billeder')}`}
                  </li>
                  {plan.newTrips.length > 0 && (
                    <li>
                      <strong>{plan.newTrips.length}</strong> {plan.newTrips.length === 1 ? 'rejse' : 'rejser'} oprettes
                    </li>
                  )}
                  {plan.duplicates.length > 0 && (
                    <li className="muted">
                      {plural(plan.duplicates.length, 'sted', 'steder')} findes allerede og springes over
                    </li>
                  )}
                  {backup.filesIncluded === 0 && backup.photoCount > 0 && (
                    <li className="muted">Backuppen er "kun data" – billederne er ikke med</li>
                  )}
                </ul>
                {backup.profile && (
                  <label className="checkbox">
                    <input type="checkbox" checked={withProfile} onChange={(e) => setWithProfile(e.target.checked)} />
                    <span>Gendan også navn, hjemland og indstillinger fra backuppen</span>
                  </label>
                )}
                {progress && (
                  <div className="import-progress">
                    <strong>{progress.label}</strong>
                    <div className="progress progress--world">
                      <div className="progress__bar" style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }} />
                    </div>
                    <span className="muted small">Luk ikke siden, før gendannelsen er færdig.</span>
                  </div>
                )}
                {error && <p className="alert alert--error">{error}</p>}
                <div className="form__actions">
                  <button className="btn" onClick={close} disabled={!!progress}>
                    Annuller
                  </button>
                  <button className="btn btn--primary" onClick={run} disabled={!!progress || plan.toCreate.length === 0 && !withProfile}>
                    {progress ? 'Gendanner…' : plan.toCreate.length ? `Gendan ${plural(plan.toCreate.length, 'sted', 'steder')}` : 'Gendan'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  🎉 Færdig! {plural(result.places, 'sted', 'steder')}, {plural(result.trips, 'rejse', 'rejser')} og{' '}
                  {plural(result.photos, 'billede', 'billeder')} er gendannet
                  {result.skipped > 0 && `, og ${plural(result.skipped, 'sted', 'steder')} fandtes allerede`}.
                </p>
                {result.failed.length > 0 && (
                  <div className="alert alert--error">
                    Noget kunne ikke gendannes:
                    <ul>
                      {result.failed.slice(0, 10).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="form__actions">
                  <button className="btn btn--primary" onClick={close}>
                    Færdig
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
