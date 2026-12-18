import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { language, origin, type Locale } from '../app/site';
import { files, output, readPage, searchData } from './content';
import { missing, render } from './render';
import { apiAssets } from './openapi';
import type { AdvancedIndex } from 'fumadocs-core/search/server';

const template = readFileSync('dist/index.html', 'utf8');
const indexes: Record<Locale, AdvancedIndex[]> = { en: [], es: [], cn: [] };
const entries: string[] = [];
for (const [url, file] of files) {
    const { page, index } = await readPage(url);
    if (index) indexes[language(url)].push(index);
    if (!page.redirect)
        entries.push('<url><loc>' + origin + url + '</loc></url>');
    const path = 'dist/' + output(file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, render(template, page));
}
for (const [locale, pages] of Object.entries(indexes)) {
    writeFileSync('dist/search-' + locale + '.bin', searchData(pages));
}
for (const [url, content] of apiAssets) {
    mkdirSync(dirname('dist' + url), { recursive: true });
    writeFileSync('dist' + url, content);
}
// GitHub Pages may resolve /apis as the directory containing the viewer redirects.
copyFileSync('dist/apis.html', 'dist/apis/index.html');
writeFileSync('dist/404.html', render(template, missing));
writeFileSync(
    'dist/sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        entries.join('\n') +
        '\n</urlset>',
);
copyFileSync('CNAME', 'dist/CNAME');
console.log(
    'Rendered ' +
        files.size +
        ' pages, including ' +
        (files.size - entries.length) +
        ' redirects.',
);
