import { useEffect, useState } from 'react';

export function useCountdown(expiresAt: number | null, onExpire?: () => void) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    if (!expiresAt) return 0;
    return Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(0);
      return;
    }

    const update = () => {
      const rem = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSeconds(rem);
      if (rem <= 0 && onExpire) {
        onExpire();
      }
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpire]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return {
    remainingSeconds,
    formatted,
    isExpired: expiresAt !== null && remainingSeconds <= 0,
  };
}
