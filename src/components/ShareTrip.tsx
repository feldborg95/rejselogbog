// Del en rejse via et hemmeligt link – og stop delingen igen, når du vil.
import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Link2, Share2, Trash2 } from 'lucide-react';
import Modal from './Modal';
import { errorMessage } from '../lib/api';
import { createShare, deleteShare, getShare, shareUrl, updateShare, type TripShare } from '../lib/share';
import { toast } from '../lib/toast';
import { t } from '../i18n';

interface Props {
  tripId: string;
  tripName: string;
  onClose: () => void;
  onChange: (share: TripShare | null) => void;
}

export default function ShareTrip({ tripId, tripName, onClose, onChange }: Props) {
  const [share, setShare] = useState<TripShare | null | undefined>(undefined);
  const [showJournal, setShowJournal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getShare(tripId)
      .then((s) => {
        setShare(s);
        if (s) setShowJournal(s.show_journal);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [tripId]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      const s = await createShare(tripId, showJournal);
      setShare(s);
      onChange(s);
    });

  const toggleJournal = (value: boolean) => {
    setShowJournal(value);
    if (share)
      void run(async () => {
        const s = await updateShare(tripId, value);
        setShare(s);
        onChange(s);
      });
  };

  const stop = () => {
    if (!confirm(t('Stop delingen? Linket holder op med at virke med det samme.'))) return;
    void run(async () => {
      await deleteShare(tripId);
      setShare(null);
      onChange(null);
      toast(t('Delingen er stoppet'));
    });
  };

  const url = share ? shareUrl(share.token) : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast(t('Linket er kopieret'));
    } catch {
      setError(t('Linket kunne ikke kopieres – markér det og kopiér selv.'));
    }
  };
  const nativeShare = () => navigator.share?.({ title: tripName, url }).catch(() => undefined);

  return (
    <Modal title={t('Del rejsen')} onClose={onClose}>
      <div className="share-trip">
        <p className="muted">
          {t('Alle med linket kan se rejsens steder, kort, billeder og rejsefilm – uden at logge ind. Dine andre rejser og steder forbliver private.')}
        </p>

        <label className="toggle">
          <span className="toggle__text">
            <strong>{t('Vis noter og dagbog')}</strong>
            <span className="muted small">{t('Slå fra, hvis kun billeder og ruten skal deles.')}</span>
          </span>
          <input type="checkbox" role="switch" checked={showJournal} onChange={(e) => toggleJournal(e.target.checked)} disabled={busy} />
          <span className="toggle__switch" aria-hidden="true" />
        </label>

        {error && <p className="alert alert--error">{error}</p>}

        {share === undefined && !error && <p className="muted small">{t('Henter…')}</p>}

        {share === null && (
          <button className="btn btn--primary" onClick={create} disabled={busy}>
            <Link2 size={16} aria-hidden="true" /> {busy ? t('Opretter…') : t('Opret link')}
          </button>
        )}

        {share && (
          <>
            <label className="share-trip__link">
              <span className="sr-only">{t('Link til den delte rejse')}</span>
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
            <div className="share-trip__actions">
              <button className="btn btn--primary" onClick={copy}>
                <Copy size={16} aria-hidden="true" /> {t('Kopiér link')}
              </button>
              {typeof navigator.share === 'function' && (
                <button className="btn" onClick={nativeShare}>
                  <Share2 size={16} aria-hidden="true" /> {t('Del…')}
                </button>
              )}
              <a className="btn" href={url} target="_blank" rel="noreferrer">
                <ExternalLink size={16} aria-hidden="true" /> {t('Åbn')}
              </a>
            </div>
            <button className="btn btn--danger btn--small share-trip__stop" onClick={stop} disabled={busy}>
              <Trash2 size={15} aria-hidden="true" /> {t('Stop deling')}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
