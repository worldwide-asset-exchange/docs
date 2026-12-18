import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import { App } from '../app/app';
import { origin, language, locales, type Page } from '../app/site';
import { combinedLinks, referenceUrl } from './openapi';

export const missing: Page = {
    url: '/404',
    file: '',
    title: 'Page not found',
    description: 'WAX Docs',
    html: '',
    translations: {},
    toc: [],
};

export function render(template: string, page: Page) {
    const { html, ...data } = page;
    const { url, title, description, translations, redirect } = data;
    const locale = locales[language(url)];
    const canonical = new URL(redirect ?? url, origin).href;
    const metadata = renderToStaticMarkup(
        <>
            <title>
                {title === locale.title ? title : title + ' | ' + locale.title}
            </title>
            <meta name="description" content={description} />
            <meta property="og:title" content={title} />
            <meta property="og:description" content={description} />
            <meta
                property="og:image"
                content={origin + '/assets/images/header-default.png'}
            />
            <meta property="og:url" content={canonical} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:creator" content="@wax_io" />
            <link rel="canonical" href={canonical} />
            {Object.entries(translations).map(([key, path]) => (
                <link
                    key={key}
                    rel="alternate"
                    hrefLang={key === 'cn' ? 'zh' : key}
                    href={origin + path}
                />
            ))}
            {(redirect || !page.file) && (
                <meta name="robots" content="noindex" />
            )}
            {redirect && (
                <meta httpEquiv="refresh" content={'0; url=' + redirect} />
            )}
        </>,
    );
    // Bookmarks from the combined reference can include a schema field as well
    // as the selected endpoint. Keep both when moving to the API's own page.
    const bookmarks =
        url === referenceUrl
            ? `<script>
{
    const routes = ${JSON.stringify(combinedLinks).replaceAll('<', '\\u003c')};
    const url = new URL(location.href);
    const key = url.searchParams.get('endpoint') || url.hash.slice(1);
    if (Object.hasOwn(routes, key)) {
        url.pathname = routes[key];
        location.replace(url);
    }
}
</script>`
            : '';
    const props =
        '<script id="page" type="application/json">' +
        JSON.stringify(data).replaceAll('<', '\\u003c') +
        '</script>';
    return template
        .replace(
            'lang="en"',
            'lang="' + (url.startsWith('/de/') ? 'de' : locale.lang) + '"',
        )
        .replace('<!--metadata-->', () => metadata + bookmarks + props)
        .replace('<!--app-->', () => renderToString(<App page={page} />));
}
