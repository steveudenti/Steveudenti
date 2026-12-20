import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  applyThemeToDocument,
  readStoredThemeSettings,
} from './utils/colorSchemes';

try {
  applyThemeToDocument(readStoredThemeSettings());
} catch {
  document.documentElement.dataset.colorScheme = 'default';
  document.documentElement.dataset.themeTone = 'light';
}

createRoot(document.getElementById('root')!).render(<App />);
