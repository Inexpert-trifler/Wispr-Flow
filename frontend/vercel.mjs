const configuredOrigin = process.env.MEDIBRIEF_BACKEND_URL;
if (!configuredOrigin) {
  throw new Error('Set MEDIBRIEF_BACKEND_URL in Vercel to the deployed Render origin.');
}
const backend = new URL(configuredOrigin);
if (backend.protocol !== 'https:' || backend.username || backend.password ||
    backend.pathname !== '/' || backend.search || backend.hash) {
  throw new Error('MEDIBRIEF_BACKEND_URL must be an HTTPS origin without a path.');
}

export const config = {
  framework: 'vite',
  rewrites: [
    { source: '/api/v1/:path*', destination: backend.origin + '/api/v1/:path*' },
    { source: '/((?!api/).*)', destination: '/index.html' },
  ],
};
