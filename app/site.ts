import type { Node, Root } from 'fumadocs-core/page-tree';
import type { OpenAPIPageProps_Spec } from 'fumadocs-openapi/ui';
import en from './locales/en/lang';
import es from './locales/es/lang';
import cn from './locales/cn/lang';

export const github = 'https://github.com/worldwide-asset-exchange/docs';
export const origin = 'https://docs.wax.io';
export const locales = { en, es, cn };
export type Locale = keyof typeof locales;
export const language = (path: string): Locale =>
    path.startsWith('/es/') ? 'es' : path.startsWith('/cn/') ? 'cn' : 'en';

interface Section {
    text: string;
    link?: string;
    collapsed?: boolean;
    items?: Section[];
}
function node({ text: name, link, collapsed, items }: Section): Node {
    const index = link ? { type: 'page' as const, name, url: link } : undefined;
    if (!items) {
        if (!index) throw new Error('Missing link for ' + name);
        return index;
    }
    return {
        type: 'folder',
        name,
        index,
        defaultOpen: !collapsed,
        children: items.map(node),
    };
}

export function tree(locale: Locale): Root {
    const { title, themeConfig } = locales[locale];
    return {
        $id: locale,
        name: title,
        children: themeConfig.sidebar.map(node),
    };
}

export interface Endpoint {
    id: string;
    title: string;
    operation: OpenAPIPageProps_Spec;
}

export interface ApiCatalog {
    title: string;
    file: string;
    version?: string;
    description: string;
    groups: { id: string; title: string; endpoints: Endpoint[] }[];
}

export interface Page {
    api?: ApiCatalog;
    apiBookmarks?: Record<string, string>;
    url: string;
    file: string;
    title: string;
    description: string;
    updated?: string;
    translations: Partial<Record<Locale, string>>;
    toc: { title: string; url: string; depth: number }[];
    hero?: {
        name: string;
        tagline: string;
        image: { src: string; alt: string };
        actions: { theme: string; text: string; link: string }[];
    };
    features?: { title: string; details: string }[];
    redirect?: string;
    search?: boolean;
    html: string;
}
