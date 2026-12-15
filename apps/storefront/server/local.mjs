// Runs the production build locally, without nginx or Docker.
process.env.NODE_ENV ??= 'production';
process.env.SERVE_ALL = '1';
process.env.HOST ??= '127.0.0.1';
process.env.PORT ??= '5175';
await import('./server.mjs');
