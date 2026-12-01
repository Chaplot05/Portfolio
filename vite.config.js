import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Lightweight Vite dev middleware to persist Admin Studio edits
 * and uploaded PDFs directly to public/ during local development.
 */
function productAdminPlugin() {
    const dataFile = path.resolve(__dirname, 'public/product-data.json');
    const uploadsDir = path.resolve(__dirname, 'public/uploads');

    return {
        name: 'product-admin-persist',
        configureServer(server) {
            server.middlewares.use('/api/products', (req, res, next) => {
                if (req.method !== 'POST') return next();

                let body = '';
                req.on('data', chunk => {
                    body += chunk;
                });
                req.on('end', () => {
                    try {
                        const parsed = JSON.parse(body);
                        if (!parsed || !Array.isArray(parsed.items)) {
                            res.statusCode = 400;
                            res.end(JSON.stringify({ error: 'Invalid payload: items array required' }));
                            return;
                        }
                        fs.mkdirSync(path.dirname(dataFile), { recursive: true });
                        fs.writeFileSync(dataFile, JSON.stringify(parsed, null, 2), 'utf-8');
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ ok: true }));
                    } catch (err) {
                        res.statusCode = 500;
                        res.end(JSON.stringify({ error: err.message }));
                    }
                });
            });

            server.middlewares.use('/api/upload', (req, res, next) => {
                if (req.method !== 'POST') return next();

                let body = '';
                req.on('data', chunk => {
                    body += chunk;
                    if (body.length > 25 * 1024 * 1024) {
                        res.statusCode = 413;
                        res.end(JSON.stringify({ error: 'File too large (max 15MB)' }));
                        req.destroy();
                    }
                });
                req.on('end', () => {
                    try {
                        const { filename, base64 } = JSON.parse(body);
                        if (!filename || !base64) {
                            res.statusCode = 400;
                            res.end(JSON.stringify({ error: 'Missing filename or data' }));
                            return;
                        }
                        const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '-');
                        const target = path.resolve(uploadsDir, safeName);
                        if (!target.startsWith(uploadsDir + path.sep)) {
                            res.statusCode = 400;
                            res.end(JSON.stringify({ error: 'Invalid filename' }));
                            return;
                        }
                        fs.mkdirSync(uploadsDir, { recursive: true });
                        fs.writeFileSync(target, Buffer.from(base64, 'base64'));
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ ok: true, url: `./uploads/${safeName}` }));
                    } catch (err) {
                        res.statusCode = 500;
                        res.end(JSON.stringify({ error: err.message }));
                    }
                });
            });
        }
    };
}

export default defineConfig({
    plugins: [productAdminPlugin()],
    build: {
        rollupOptions: {
            input: {
                main: path.resolve(__dirname, 'index.html'),
                product: path.resolve(__dirname, 'product.html')
            }
        }
    }
});
