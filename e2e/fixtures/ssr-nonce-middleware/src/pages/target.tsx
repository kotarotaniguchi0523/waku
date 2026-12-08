import { Link } from 'waku/router/client';
import { PrefetchTarget } from '../components/prefetch-target.js';

export default function TargetPage() {
  return (
    <main>
      <PrefetchTarget />
      <Link to="/">Home</Link>
    </main>
  );
}

export const getConfig = async () => ({ render: 'static' }) as const;
