import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const localDemoCapability = (): Plugin => ({
  name: 'lab5-local-demo-capability',
  configureServer(server) {
    server.middlewares.use('/__lab5/health', (request, response, next) => {
      if (request.method !== 'GET') return next();
      response.statusCode = 200;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(JSON.stringify({
        service: 'uit-s3t-lab5-vite',
        protocol: 1,
        development: server.config.env.DEV === true,
        features: { syntheticTestEndorsements: server.config.env.VITE_ENABLE_SYNTHETIC_TEST_ENDORSEMENTS === 'true' },
      }));
    });
  },
});

export default defineConfig({ plugins: [react(), localDemoCapability()], server: { port: 5173, strictPort: true } });
