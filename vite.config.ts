import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
    publicDir: 'docs/public',
    server: { watch: { ignored: ['**/.cache/**'] } },
    appType: 'mpa',
    build: {
        rolldownOptions: {
            // The client bundle has no React Server Component boundary.
            onwarn(warning, warn) {
                if (
                    warning.code === 'MODULE_LEVEL_DIRECTIVE' &&
                    warning.message.includes('use client')
                )
                    return;
                warn(warning);
            },
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: 'react',
                            test: /node_modules[\\/]react(-dom)?[\\/]/,
                        },
                    ],
                },
            },
        },
    },
    plugins: [
        tailwind(),
        {
            name: 'wax-docs',
            configureServer(server) {
                server.watcher.on('all', (event, path) => {
                    if (
                        path
                            .replaceAll('\\', '/')
                            .startsWith(
                                server.config.root + '/docs/public/openapi/',
                            )
                    ) {
                        void server.restart();
                        return;
                    }
                    if (
                        !path.endsWith('.md') ||
                        !path
                            .replaceAll('\\', '/')
                            .startsWith(server.config.root + '/docs/')
                    )
                        return;
                    if (event === 'change')
                        server.ws.send({ type: 'full-reload' });
                    else void server.restart();
                });
                server.middlewares.use(async (req, res, next) => {
                    const path = new URL(req.url!, 'http://localhost').pathname;
                    const search = path.match(/^\/search-(en|es|cn)\.bin$/);
                    if (
                        /^\/(apis|openapi|build\/api-reference\/(chain|atomic))\//.test(
                            path,
                        )
                    ) {
                        const { apiAssets } = await server.ssrLoadModule(
                            '/scripts/openapi.ts',
                        );
                        const asset = path.endsWith('/')
                            ? path + 'index.html'
                            : apiAssets.has(path)
                              ? path
                              : path + '.html';
                        if (apiAssets.has(asset)) {
                            res.setHeader(
                                'Content-Type',
                                path.endsWith('.json')
                                    ? 'application/json'
                                    : 'text/html; charset=utf-8',
                            );
                            return res.end(apiAssets.get(asset));
                        }
                    }
                    if (
                        !search &&
                        path !== '/' &&
                        /\.[^/]+$/.test(path) &&
                        !path.endsWith('.html')
                    )
                        return next();
                    const { language } =
                        await server.ssrLoadModule('/app/site.ts');
                    const { files, readPage, searchData } =
                        (await server.ssrLoadModule(
                            '/scripts/content.ts',
                        )) as typeof import('./scripts/content');
                    if (search) {
                        const indexes = [];
                        for (const url of files.keys()) {
                            if (language(url) !== search[1]) continue;
                            const { index } = await readPage(url);
                            if (index) indexes.push(index);
                        }
                        res.setHeader(
                            'Content-Type',
                            'application/octet-stream',
                        );
                        return res.end(searchData(indexes));
                    }
                    const url =
                        path === '/apis/'
                            ? '/apis'
                            : path
                                  .replace(/\/index\.html$/, '/')
                                  .replace(/\.html$/, '');
                    if (!files.has(url)) {
                        if (files.has(url + '/')) {
                            res.writeHead(301, { Location: url + '/' });
                            return res.end();
                        }
                        return next();
                    }
                    const { render } = await server.ssrLoadModule(
                        '/scripts/render.tsx',
                    );
                    const template = await server.transformIndexHtml(
                        path,
                        readFileSync('index.html', 'utf8'),
                    );
                    res.setHeader('Content-Type', 'text/html');
                    res.end(render(template, (await readPage(url)).page));
                });
            },
        },
    ],
});
