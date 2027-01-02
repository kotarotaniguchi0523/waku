'use client';

import { useRouter } from 'waku';

export function SkipNavToBButton() {
  const router = useRouter();
  return (
    <div>
      <button
        data-testid="skip-prefetch-b"
        onClick={() => router.prefetch('/skip/b')}
        type="button"
      >
        Prefetch skip/b
      </button>
      <button data-testid="skip-go-b" onClick={() => router.push('/skip/b')} type="button">
        Go skip/b
      </button>
    </div>
  );
}
