import { FrameworkProvider } from 'fumadocs-core/framework';
import { RootProvider } from 'fumadocs-ui/provider/base';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import {
    DocsBody,
    DocsPage,
    EditOnGitHub,
    PageLastUpdate,
} from 'fumadocs-ui/layouts/docs/page';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { ArrowUpRight, BookOpen, CodeXml, Palette, Server } from 'lucide-react';
import {
    github,
    language,
    locales,
    tree,
    type Page,
    type Locale,
} from './site';
import { lazy, useLayoutEffect } from 'react';
import { ApiReference } from './api-reference';
import { LoadBoundary } from './load-boundary';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import type { SharedProps } from 'fumadocs-ui/contexts/search';

const Dialog = lazy(() => import('./search'));

function SearchUnavailable({ onOpenChange }: SharedProps) {
    const { locale } = useI18n();
    const [message, close, reload] = {
        en: ['Search could not load.', 'Close', 'Reload page'],
        es: ['No se pudo cargar la búsqueda.', 'Cerrar', 'Recargar página'],
        cn: ['无法加载搜索。', '关闭', '重新加载页面'],
    }[locale === 'es' || locale === 'cn' ? locale : 'en'];
    return (
        <dialog
            ref={(dialog) => dialog?.showModal()}
            onClose={() => onOpenChange(false)}
            aria-labelledby="search-error"
            className="m-auto rounded-xl border bg-fd-background p-6 text-fd-foreground backdrop:bg-black/40"
        >
            <p id="search-error">{message}</p>
            <div className="mt-4 flex justify-end gap-4 text-sm">
                <button type="button" onClick={() => onOpenChange(false)}>
                    {close}
                </button>
                <button
                    type="button"
                    className="font-medium text-fd-primary"
                    onClick={() => location.reload()}
                >
                    {reload}
                </button>
            </div>
        </dialog>
    );
}

function Search(props: SharedProps) {
    return props.open ? (
        <LoadBoundary fallback={<SearchUnavailable {...props} />}>
            <Dialog {...props} />
        </LoadBoundary>
    ) : null;
}

const languages = [
    { locale: 'en', name: 'English' },
    { locale: 'es', name: 'Español' },
    { locale: 'cn', name: '简体中文' },
];
const translations = {
    'Search(search trigger)': ['Buscar', '搜索'],
    'Search(search dialog)': ['Buscar', '搜索'],
    'No results found(search dialog)': ['Sin resultados', '未找到结果'],
    'On this page(table of contents)': ['En esta página', '本页内容'],
    'Next Page(pagination)': ['Siguiente', '下一页'],
    'Previous Page(pagination)': ['Anterior', '上一页'],
    'Edit on GitHub(edit page)': ['Editar en GitHub', '在 GitHub 上编辑'],
    'Last updated on(page footer)': ['Actualizado el', '最后更新于'],
};

function Home({ hero, features, html, url }: Page) {
    const { themeConfig } = locales[language(url)];
    if (!hero)
        return (
            <div className="hero">
                <div>
                    <h1>Page not found</h1>
                    <a href="/">Return to WAX Docs →</a>
                </div>
            </div>
        );
    return (
        <div className="home">
            <section className="hero">
                <div>
                    <h1>{hero.name}</h1>
                    <p>{hero.tagline}</p>
                </div>
                <img src={hero.image.src} alt={hero.image.alt} />
            </section>
            <nav className="actions">
                {hero.actions.map(({ text, link, theme }, i) => {
                    const Icon =
                        [BookOpen, CodeXml, Palette, Server][i] ?? BookOpen;
                    return (
                        <a key={link} href={link} className={theme}>
                            <Icon />
                            {text.replace(' →', '')}
                            <ArrowUpRight />
                        </a>
                    );
                })}
            </nav>
            <div className="features">
                {features?.map((item) => (
                    <section key={item.title}>
                        <h2>{item.title}</h2>
                        <p>{item.details}</p>
                    </section>
                ))}
            </div>
            <div
                id="content"
                className="prose"
                dangerouslySetInnerHTML={{ __html: html }}
            />
            <footer>
                {themeConfig.footer.navigation.map((group) => (
                    <section key={group.title}>
                        <h3>{group.title}</h3>
                        {group.items.map((item) => (
                            <a key={item.href} href={item.href}>
                                {item.text}
                            </a>
                        ))}
                    </section>
                ))}
            </footer>
        </div>
    );
}

export function App({ page }: { page: Page }) {
    const { url, html, updated, file, toc, apiBookmarks } = page;
    // The former combined API page is also reachable through client navigation,
    // where the browser never executes inline scripts from the fetched HTML.
    useLayoutEffect(() => {
        if (!apiBookmarks) return;
        function followBookmark() {
            const target = new URL(location.href);
            const key =
                target.searchParams.get('endpoint') || target.hash.slice(1);
            if (apiBookmarks && Object.hasOwn(apiBookmarks, key)) {
                target.pathname = apiBookmarks[key];
                location.replace(target);
            }
        }
        followBookmark();
        window.addEventListener('hashchange', followBookmark);
        return () => window.removeEventListener('hashchange', followBookmark);
    }, [apiBookmarks]);
    const locale = language(url);
    const { themeConfig } = locales[locale];
    const layout = {
        nav: {
            title: (
                <>
                    <img
                        src="/assets/images/logo.png"
                        className="wax-logo dark:hidden"
                        alt="WAX"
                    />
                    <img
                        src="/assets/images/logo.svg"
                        className="wax-logo hidden dark:block"
                        alt="WAX"
                    />{' '}
                    Docs
                </>
            ),
            url: themeConfig.nav[0].link,
        },
        githubUrl: github,
        links: [
            {
                type: 'icon' as const,
                icon: (
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                        <path d="M18.9 2H22l-7.5 8.6L23.3 22h-6.9L11 14.9 4.8 22H1.6l7.9-9L1 2h7.1l4.9 6.5L18.9 2Zm-1.1 18h1.9L7 3.9H5Z" />
                    </svg>
                ),
                text: 'WAX on X',
                url: 'https://x.com/WAX_io',
                external: true,
            },
        ],
    };
    return (
        <FrameworkProvider
            usePathname={() => url}
            useParams={() => ({})}
            useRouter={() => ({
                push: (href) => {
                    // A search result on this page only needs a fragment jump,
                    // even when a schema has added its own query parameters.
                    if (page.api && href.startsWith(url + '#'))
                        window.location.hash = href.slice(url.length);
                    else window.location.assign(href);
                },
                refresh: () => window.location.reload(),
            })}
        >
            <RootProvider
                search={{ SearchDialog: Search }}
                i18n={{
                    locale,
                    locales: languages,
                    translations:
                        locale === 'en'
                            ? {}
                            : Object.fromEntries(
                                  Object.entries(translations).map(
                                      ([key, values]) => [
                                          key,
                                          values[locale === 'es' ? 0 : 1],
                                      ],
                                  ),
                              ),
                    onLocaleChange: (code) =>
                        window.location.assign(
                            page.translations[code as Locale] ??
                                (code === 'en' ? '/' : '/' + code + '/'),
                        ),
                }}
            >
                {page.hero || !file ? (
                    <HomeLayout {...layout}>
                        <Home {...page} />
                    </HomeLayout>
                ) : (
                    <DocsLayout {...layout} tree={tree(locale)}>
                        <DocsPage key={url} toc={toc}>
                            <DocsBody
                                id="content"
                                dangerouslySetInnerHTML={{ __html: html }}
                            />
                            {page.api && <ApiReference api={page.api} />}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <EditOnGitHub
                                    href={github + '/edit/main/docs/' + file}
                                />
                                {updated && (
                                    <PageLastUpdate date={new Date(updated)} />
                                )}
                            </div>
                        </DocsPage>
                    </DocsLayout>
                )}
            </RootProvider>
        </FrameworkProvider>
    );
}
