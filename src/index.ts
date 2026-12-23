import { app } from './app';
import { env } from './config/env';

const hostname = process.env.HOST?.trim();
app.listen(hostname ? { port: env.port, hostname } : env.port);
console.log(`Backend listening on http://${hostname || 'localhost'}:${env.port}`);
