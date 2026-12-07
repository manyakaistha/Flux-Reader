import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/literata/index.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/index.css';
import { initPlatform } from './lib/platform';
initPlatform();

createRoot(document.getElementById('root')!).render(<App />);
