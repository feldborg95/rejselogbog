import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // heic2any (~1,3 MB) hentes kun, når nogen uploader et HEIC-billede fra en iPhone
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        // Biblioteker i egne filer: de ændrer sig sjældent, så browseren kan
        // genbruge dem fra sin cache, når appen opdateres
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'leaflet', test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/ },
          ],
        },
      },
    },
  },
});
