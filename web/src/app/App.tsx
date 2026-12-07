import { Library } from './Library';
import { Reader } from './reader/Reader';
import { useApp } from './store';

export function App() {
  const route = useApp((s) => s.route);
  return route.name === 'reader' ? <Reader key={route.id} id={route.id} startRsvp={route.rsvp} /> : <Library />;
}
