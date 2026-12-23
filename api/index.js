import { createApp } from '../server/app.js';

// Vercel Serverless Function entry point (serves all /api/* routes)
const app = createApp({ enableSse: false });

export default app;
