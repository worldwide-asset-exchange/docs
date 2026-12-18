import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parse } from 'yaml';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import container from 'markdown-it-container';
import { load } from 'cheerio';
import { createHighlighter } from 'shiki';
import type { AdvancedIndex } from 'fumadocs-core/search/server';
import { gzipSync } from 'node:zlib';
import { descriptions, catalogs } from './openapi';
import { language, locales, origin, type Page, type Locale } from '../app/site';

// Keep VitePress fragment URLs, including numeric prefixes and accented headings.
function slugify(text: string) {
    return text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f\u0000-\u001f]/g, '')
        .replace(/[\s~\x60!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/^(\d)/, '_$1')
        .toLowerCase();
}

async function renderer() {
    const highlighter = await createHighlighter({
        themes: ['github-light', 'github-dark'],
        langs: [
            'bash',
            'js',
            'json',
            'json5',
            'html',
            'cpp',
            'c',
            'python',
            'ini',
            'nginx',
            'csv',
            'dotenv',
            'md',
            'yaml',
        ],
    });
    const md = new MarkdownIt({ html: true, linkify: true }).use(anchor, {
        slugify,
    });
    md.renderer.rules.fence = (tokens, i) => {
        const { info, content } = tokens[i];
        const lang = info.trim().toLowerCase().split(/[\s{]/)[0];
        const code = highlighter.codeToHtml(content.trimEnd(), {
            lang: highlighter.getLoadedLanguages().includes(lang)
                ? lang
                : 'text',
            themes: { light: 'github-light', dark: 'github-dark' },
        });
        return (
            '<div class="snippet"><button class="copy-code" type="button">Copy</button>' +
            code +
            '</div>'
        );
    };
    for (const kind of ['tip', 'warning', 'danger', 'info', 'details']) {
        md.use(container, kind, {
            render(tokens: ReturnType<typeof md.parse>, i: number) {
                const token = tokens[i];
                const title = md.renderInline(
                    token.info.trim().slice(kind.length).trim() ||
                        kind.toUpperCase(),
                );
                if (kind === 'details')
                    return token.nesting === 1
                        ? '<details><summary>' + title + '</summary>'
                        : '</details>';
                return token.nesting === 1
                    ? '<aside class="callout ' +
                          kind +
                          '"><strong>' +
                          title +
                          '</strong>'
                    : '</aside>';
            },
        });
    }
    return md;
}

function lastUpdates() {
    const dates = new Map<string, string>();
    if (!process.env.GIT_DIR && !readdirSync('.').includes('.git'))
        return dates;
    const history = execFileSync(
        'git',
        ['log', '--format=@%cI', '--name-only', '--', 'docs'],
        { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    );
    let date = '';
    for (const line of history.split('\n')) {
        if (line.startsWith('@')) date = line.slice(1);
        else if (line.endsWith('.md') && !dates.has(line))
            dates.set(line, date);
    }
    return dates;
}

export function output(file: string) {
    return file.replace(/^en\//, '').replace(/\.md$/, '.html');
}
export function route(file: string) {
    return ('/' + output(file))
        .replace(/\/index\.html$/, '/')
        .replace(/\.html$/, '');
}
export const files = new Map<string, string>();
for (const name of readdirSync('docs', { recursive: true, encoding: 'utf8' })) {
    const file = name.replaceAll('\\', '/');
    if (!file.endsWith('.md') || file.startsWith('public/')) continue;
    if (files.has(route(file)))
        throw new Error('Duplicate route ' + route(file));
    files.set(route(file), file);
}
for (const url of catalogs.keys()) {
    if (files.has(url)) throw new Error('Duplicate API route ' + url);
    files.set(url, url.slice(1) + 'index.md');
}
const dates = lastUpdates();
const markdown = renderer();

export async function readPage(url: string) {
    const api = catalogs.get(url);
    const file = api ? 'public' + api.file : files.get(url)!;
    const raw = api
        ? '# ' + api.title + '\n\n' + api.description
        : readFileSync('docs/' + file, 'utf8').replace(/\r\n/g, '\n');
    const header = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    const meta = header ? parse(header[1]) : {};
    const md = await markdown;
    const $ = load(md.render(raw.slice(header?.[0].length ?? 0)), null, false);
    const refresh = $('meta[http-equiv="refresh"]');
    const target =
        refresh.attr('content') ??
        meta.head?.find(
            ([, attrs]: [string, Record<string, string>]) =>
                attrs['http-equiv'] === 'refresh',
        )?.[1].content;
    refresh.remove();
    $('a[href]').each((_, el) => {
        const href = el.attribs.href;
        if (
            /^(?:https?:)?\/\//i.test(href) &&
            new URL(href, origin).origin !== origin
        ) {
            el.attribs.target = '_blank';
            const rel = new Set(el.attribs.rel?.split(/\s+/));
            el.attribs.rel = [...rel.add('noopener').add('noreferrer')].join(
                ' ',
            );
            return;
        }
        if (/^(?:[a-z]+:|\/\/)/i.test(href)) return;
        const path = href.split(/[?#]/, 1)[0];
        // Link directly to directory indexes to avoid a redirect on navigation.
        if (path && !files.has(path) && files.has(path + '/')) {
            el.attribs.href = path + '/' + href.slice(path.length);
        } else {
            el.attribs.href = href.replace(/\.md(?=[?#]|$)/, '');
        }
    });
    // Some older tutorials reference the source directory instead of the public URL.
    $('img[src^="/public/assets/"]').each((_, el) => {
        el.attribs.src = el.attribs.src.slice('/public'.length);
    });
    const title = meta.title || $('h1').first().text().trim();
    if (!title && !target && !meta.hero)
        throw new Error('Missing title in ' + file);
    if (!$('h1').length && !meta.hero && !target)
        $.root().prepend($('<h1>').text(title));
    const toc: Page['toc'] = [];
    const structuredData: AdvancedIndex['structuredData'] = {
        headings: [],
        contents: [],
    };
    let heading: string | undefined;
    $('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id],p,li,td,pre').each((_, el) => {
        if (el.name === 'pre') {
            // Keep code results short and link them to the surrounding section.
            for (const line of $(el).text().split('\n')) {
                const content = line.trim();
                if (/\p{L}/u.test(content))
                    structuredData.contents.push({ heading, content });
            }
            return;
        }
        const content = $(el)
            .clone()
            .children('ul,ol,pre')
            .remove()
            .end()
            .text()
            .trim();
        if (!content) return;
        if (el.name.startsWith('h')) {
            heading = el.attribs.id;
            const depth = Number(el.name[1]);
            if (depth > 1) {
                structuredData.headings.push({ id: heading, content });
                if (meta.aside !== false && depth <= 3)
                    toc.push({ depth, title: content, url: '#' + heading });
            }
            $(el).append(
                $('<a class="anchor" aria-label="Permalink">#</a>').attr(
                    'href',
                    '#' + heading,
                ),
            );
        } else if (el.name !== 'li' || !$(el).children('p').length)
            structuredData.contents.push({ heading, content });
    });
    const translations: Page['translations'] = {};
    for (const code of Object.keys(locales) as Locale[]) {
        const path =
            (code === 'en' ? '' : '/' + code) +
            url.replace(/^\/(es|cn)(?=\/)/, '');
        if (files.has(path)) translations[code] = path;
    }
    if ($('script').length)
        throw new Error('Unexpected inline script in ' + file);
    const groups = api?.groups ?? [];
    for (const group of groups) {
        if (groups.length > 1)
            toc.push({ title: group.title, url: '#' + group.id, depth: 2 });
        for (const { id, title, operation } of group.endpoints) {
            if (groups.length === 1)
                toc.push({ title, url: '#' + id, depth: 2 });
            const item = operation.operations![0];
            structuredData.headings.push({ id, content: title });
            structuredData.contents.push({
                content: [
                    item.method.toUpperCase(),
                    item.path,
                    descriptions.get(id),
                ].join(' '),
                heading: id,
            });
        }
    }
    const page: Page = {
        api,
        url,
        file,
        title: title || locales[language(url)].title,
        html: $.html(),
        toc,
        translations,
        updated: dates.get('docs/' + file),
        description:
            meta.description ||
            $('p').first().text().slice(0, 180) ||
            locales[language(url)].description,
        hero: meta.hero,
        features: meta.features,
        search: meta.search,
        redirect: target?.replace(/^0;\s*url=/i, ''),
    };
    const index: AdvancedIndex | undefined =
        page.redirect || page.search === false
            ? undefined
            : {
                  id: url,
                  url,
                  title,
                  description: meta.description,
                  structuredData,
              };
    return { page, index };
}

export function searchData(indexes: AdvancedIndex[]) {
    // Ship the searchable text once, without a second copy in a serialized database.
    return gzipSync(JSON.stringify(indexes), { level: 9 });
}
