'use client';

import { useState } from 'react';

export function PrefetchTarget() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount((c) => c + 1)}>Target {count}</button>;
}
