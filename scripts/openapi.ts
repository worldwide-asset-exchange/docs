import { createOpenAPI } from 'fumadocs-openapi/server';
import type { ApiCatalog } from '../app/site';

export const referenceUrl = '/build/api-reference/';
export const catalogs = new Map<string, ApiCatalog>();
export const combinedLinks: Record<string, string> = {};
export const descriptions = new Map<string, string>();
export const apiAssets = new Map<string, string>();

// The old ReDoc viewers used fragments.
// Resolve them before leaving the old URL, including encoded path parameters.
function redirect(target: string, anchors?: Record<string, string>) {
    const refresh = `<meta http-equiv="refresh" content="0; url=${target}">`;
    const script = anchors
        ? `
const targets = ${JSON.stringify(anchors).replaceAll('<', '\\u003c')};
let key = location.hash.slice(1);
try { key = decodeURIComponent(key) } catch {}
location.replace(Object.hasOwn(targets, key) ? targets[key] : "${target}");`
        : `
const url = new URL("${target}", location.href);
const params = new URLSearchParams(location.search);
for (const name of ['path', 's-highlight'])
    if (params.has(name)) url.searchParams.set(name, params.get(name));
if (params.has('path')) url.hash = location.hash;
location.replace(url);`;
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>WAX API Reference</title>
<meta name="robots" content="noindex">
<script>${script}</script>
<noscript>${refresh}</noscript>
</head><body><a href="${target}">WAX API Reference</a></body></html>`;
}

for (const id of ['chain', 'atomic']) {
    const file = `/openapi/${id}-openapi.json`;
    const api = createOpenAPI({
        input: { [id]: './docs/public' + file },
        includeDocument: false,
    });
    const { bundled } = await api.getSchema(id);
    apiAssets.set(`/openapi/${id}.json`, JSON.stringify(bundled));
    if (!bundled.info?.title) throw new Error('Missing API title in ' + file);
    const { title, description, version } = bundled.info;
    const section = id === 'chain' ? 'chain-api' : 'atomicassets-api';
    const base = referenceUrl + id + '/';
    combinedLinks[section] = base;
    const bookmarks: Record<string, string> = {};
    const groups = new Map<string, ApiCatalog['groups'][number]>();
    const source = await api.staticSource({ per: 'operation' });
    for (const entry of source.files) {
        if (entry.type !== 'page') continue;
        const props = entry.data.getOpenAPIPageProps();
        const op = props.operations![0];
        const path = entry.path.replace(/\.mdx$/, '');
        const anchor = path.replaceAll('/', '-');
        const url = base + '?endpoint=' + anchor;
        combinedLinks[anchor] = base;
        if (descriptions.has(anchor))
            throw new Error('Duplicate endpoint ' + url);
        descriptions.set(anchor, entry.data.description ?? '');
        const tag: string =
            ('tags' in op && Array.isArray(op.tags) && op.tags[0]) ||
            'operations';
        if (!groups.has(tag)) {
            const label = tag.replaceAll('_', ' ');
            const slug = tag.replaceAll('_', '-');
            combinedLinks[slug] = base;
            bookmarks['tag/' + tag] = base + '#' + slug;
            groups.set(tag, {
                id: slug,
                title: label[0].toUpperCase() + label.slice(1),
                endpoints: [],
            });
        }
        groups.get(tag)!.endpoints.push({
            id: anchor,
            title:
                id === 'chain'
                    ? op.path.slice(1)
                    : (entry.data.title ?? op.path).replace(/\.$/, ''),
            operation: { ...props, showDescription: true },
        });
        const legacy =
            id === 'chain'
                ? 'operation/' + op.path.slice(1)
                : `tag/${tag}/paths/${op.path.replaceAll('/', '~1')}/${op.method}`;
        bookmarks[legacy] = url;
        apiAssets.set(base + path + '.html', redirect(url));
    }
    catalogs.set(base, {
        title,
        file,
        version,
        description: description ?? '',
        groups: [...groups.values()],
    });
    apiAssets.set(`/apis/${id}-api.htm`, redirect(base, bookmarks));
}
