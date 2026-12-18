import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { load } from 'cheerio';
import {
    locales,
    origin,
    tree,
    language,
    type Page,
    type Locale,
} from '../app/site';
import type { Node } from 'fumadocs-core/page-tree';

const files = new Set(
    readdirSync('dist', { recursive: true, encoding: 'utf8' }).map((f) =>
        f.replaceAll('\\', '/'),
    ),
);
const errors = new Map<string, string>();
const ids = new Map<string, Set<string>>();
const redirects = new Map<string, string>();
const links = new Map<string, string>();
const articles = new Map<string, string[]>();
const reachable = new Set<string>();
const operations = new Set<string>();
const indexed = new Set<string>();
const excluded = new Set<string>();
const read = (file: string) => readFileSync('dist/' + file, 'utf8');

function addLink(file: string, href: string) {
    const url = new URL(href, new URL('/' + file, origin));
    if (url.origin === origin)
        links.set(decodeURIComponent(url.pathname + url.hash), file);
}

for (const file of files) {
    if (!/\.html?$/.test(file)) continue;
    const $ = load(read(file), { scriptingEnabled: false });
    ids.set(
        file,
        new Set(
            $('[id]')
                .map((_, el) => el.attribs.id)
                .get(),
        ),
    );
    const target = $('meta[http-equiv="refresh"]')
        .attr('content')
        ?.replace(/^0;\s*url=/i, '');
    if (target) {
        redirects.set(file, target);
        addLink(file, target);
    }
    if (file.endsWith('.html') && !target && !$('#page').length)
        errors.set(file, 'Missing page data');
    if ($('#page').length) {
        const {
            url,
            file: source,
            redirect,
            hero,
            api,
            search,
        }: Page = JSON.parse($('#page').text());
        if (source && !redirect) {
            if (search === false) excluded.add(url);
            if (hero) reachable.add(url);
            const outgoing: string[] = [];
            $('#content a[href],.home a[href]').each((_, el) => {
                const link = new URL(el.attribs.href, new URL(url, origin));
                if (link.origin === origin)
                    outgoing.push(link.pathname.replace(/\.html$/, ''));
            });
            articles.set(url, outgoing);
            for (const group of api?.groups ?? []) {
                for (const { id, operation } of group.endpoints) {
                    const item = operation.operations![0];
                    operations.add(
                        operation.document +
                            ' ' +
                            item.method +
                            ' ' +
                            item.path,
                    );
                    if (!ids.get(file)!.has(id))
                        errors.set(id, 'Missing endpoint anchor');
                }
            }
        }
    }
    $('a[href],img[src],script[src],link[rel="stylesheet"]').each((_, el) => {
        addLink(file, el.attribs.href ?? el.attribs.src);
    });
}

// Collapsed navigation branches are not always present in the server HTML.
function visit(node: Node) {
    if (node.type === 'page') {
        addLink('sidebar', node.url);
        reachable.add(node.url.split('#')[0]);
    }
    if (node.type === 'folder') {
        if (node.index) visit(node.index);
        node.children.forEach(visit);
    }
}
for (const locale of Object.keys(locales) as Locale[]) {
    tree(locale).children.forEach(visit);
    const data = readFileSync('dist/search-' + locale + '.bin');
    const pages = JSON.parse(gunzipSync(data).toString());
    for (const { url } of pages) {
        if (language(url) !== locale || !articles.has(url) || excluded.has(url))
            errors.set(url, 'Unexpected search result in ' + locale);
        indexed.add(url);
    }
    console.log(
        locale +
            ' search: ' +
            pages.length +
            ' pages, ' +
            data.length +
            ' bytes',
    );
}

// Follow links from the home pages and sidebar, excluding search and the sitemap.
for (const url of reachable) {
    for (const target of articles.get(url) ?? []) reachable.add(target);
}
for (const url of articles.keys()) {
    if (!reachable.has(url)) errors.set(url, 'No navigation path to page');
    if (!excluded.has(url) && !indexed.has(url))
        errors.set(url, 'Missing from search');
}

for (const [link, source] of links) {
    const [path, hash] = link.slice(1).split('#');
    const file = [
        path,
        path + '.html',
        path.replace(/\/?$/, '/index.html').replace(/^\//, ''),
    ].find((f) => ids.has(f));
    if (!file && !files.has(path))
        errors.set(link, 'Missing target from ' + source);
    if (hash && file?.endsWith('.html') && !ids.get(file)?.has(hash))
        errors.set(link, 'Missing anchor from ' + source);
}

const legacy = readFileSync('scripts/legacy-paths.txt', 'utf8')
    .trim()
    .split(/\r?\n/);
for (const line of legacy) {
    const [file, target] = line.split(' ');
    if (!files.has(file)) errors.set(file, 'Lost published path');
    if (redirects.get(file) !== target)
        errors.set(
            file,
            'Unexpected redirect, expected ' + (target ?? 'a page'),
        );
}
for (const api of ['atomic', 'chain']) {
    const spec = 'openapi/' + api + '-openapi.json';
    const { paths, servers } = JSON.parse(read(spec));
    if (
        !read('apis/' + api + '-api.htm').includes(
            '/build/api-reference/' + api + '/',
        ) ||
        !paths ||
        !Object.keys(paths).length ||
        !servers?.length ||
        servers.some(
            (server: { url?: string }) =>
                !server.url || !URL.canParse(server.url),
        )
    )
        errors.set(spec, 'Broken API reference');
    const bundled = JSON.parse(read('openapi/' + api + '.json'));
    for (const path of Object.keys(paths)) {
        for (const method of Object.keys(paths[path])) {
            if (
                !/^(get|post|put|patch|delete|options|head|trace)$/.test(method)
            )
                continue;
            const key = api + ' ' + method + ' ' + path;
            if (!operations.has(key) || !bundled.paths[path]?.[method])
                errors.set(key, 'Missing API operation');
        }
    }
}
if (errors.size) {
    for (const [url, error] of errors) console.error(error, url);
    process.exitCode = 1;
} else
    console.log(
        'Verified ' +
            legacy.length +
            ' published paths, ' +
            redirects.size +
            ' redirects and ' +
            links.size +
            ' local URLs.',
    );
