'use client';

import { useState } from 'react';

export function LazyButton() {
  const [message, setMessage] = useState('');
  return (
    <>
      <button
        onClick={async () => {
          const { message } = await import('./lazy-message.js');
          setMessage(message);
        }}
      >
        Load chunk
      </button>
      <p className="lazy-message" data-testid="lazy-message">
        {message}
      </p>
    </>
  );
}
