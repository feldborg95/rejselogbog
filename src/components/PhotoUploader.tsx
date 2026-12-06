import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { errorMessage, uploadPhoto, type UploadedPhoto } from '../lib/api';
import { t } from '../i18n';

interface Props {
  userId: string;
  placeId: string;
  onUploaded: (photo: UploadedPhoto) => void;
}

export default function PhotoUploader({ userId, placeId, onUploaded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);

  async function handleFiles(list: FileList | null) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    if (files.length === 0) return;
    setErrors([]);
    setProgress({ done: 0, total: files.length });
    const errs: string[] = [];
    // Én ad gangen: skånsomt for mobilens hukommelse og giver pæn fremdrift
    for (let i = 0; i < files.length; i++) {
      try {
        onUploaded(await uploadPhoto(userId, placeId, files[i]));
      } catch (err) {
        errs.push(`${files[i].name}: ${errorMessage(err)}`);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setErrors(errs);
    setProgress(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (!progress) handleFiles(e.dataTransfer.files);
  }

  return (
    <div>
      <div
        className={`dropzone${dragOver ? ' dropzone--over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => !progress && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
      >
        {progress ? (
          <>
            <div className="progress">
              <div className="progress__bar" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <span>
              {t("Uploader")} {Math.min(progress.done + 1, progress.total)} {t("af")} {progress.total}…
            </span>
          </>
        ) : (
          <>
            <span className="dropzone__icon">
              <ImagePlus size={30} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <strong>{t("Tilføj billeder")}</strong>
            <span className="muted small">{t("Træk billeder hertil eller klik for at vælge")}</span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>
      {errors.length > 0 && (
        <div className="alert alert--error">
          {t("Nogle billeder kunne ikke uploades:")}
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
