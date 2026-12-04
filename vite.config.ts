import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // heic2any (~1,3 MB) hentes kun, når nogen uploader et HEIC-billede fra en iPhone
    chunkSizeWarningLimit: 1500,
  },
});
