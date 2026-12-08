import { Link } from 'waku/router/client';
import { LazyButton } from '../components/lazy-button.js';
export default function HomePage() {
  return (
    <main>
      <Link to="/target" unstable_prefetchOnEnter={{}}>
        Target
      </Link>
      <h1 data-testid="title">Nonce Middleware Test</h1>
      <p data-testid="message">Hello from SSR with nonce via middleware!</p>
      <LazyButton />
    </main>
  );
}

export const getConfig = async () => {
  return {
    render: 'dynamic',
  } as const;
};
