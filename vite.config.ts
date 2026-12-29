import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this project from https://<user>.github.io/gravity-chess/.
// Dev and tests stay at "/" so local URLs and the screenshot script keep working.
const REPO_NAME = 'gravity-chess';

export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : `/${REPO_NAME}/`,
  plugins: [react()],
}));
