import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Life Planner', short_name: 'Life Planner', start_url: '/', display: 'standalone',
    background_color: '#FBF7EF', theme_color: '#1F2A44', description: 'Personal life, work and NPD management — offline-first.',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
