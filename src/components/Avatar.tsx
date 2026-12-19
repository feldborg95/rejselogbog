import { useEffect, useState } from 'react';
import { useAccount } from '../lib/account';
import { avatarUrl } from '../lib/api';

/** Dit profilbillede: eget billede, hvis du har lagt et op, ellers din emoji */
export default function Avatar({ className }: { className?: string }) {
  const { settings } = useAccount();
  const path = settings.avatarPhoto ?? null;
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    avatarUrl(path)
      .then((u) => {
        if (alive && u) setUrl({ path, url: u });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [path]);

  if (path && url?.path === path) {
    return <img className={`avatar-img ${className ?? ''}`} src={url.url} alt="" crossOrigin="anonymous" draggable={false} />;
  }
  return <>{settings.avatar}</>;
}
