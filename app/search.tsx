import { useMemo, useCallback } from 'react';
import { experimental_useSearch as useSearch } from 'fumadocs-core/search/client';
import { initAdvancedSearch } from 'fumadocs-core/search/server';
import { useI18n } from 'fumadocs-ui/contexts/i18n';
import type { SharedProps } from 'fumadocs-ui/contexts/search';
import {
    SearchDialog,
    SearchDialogOverlay,
    SearchDialogHeader,
    SearchDialogContent,
    SearchDialogIcon,
    SearchDialogInput,
    SearchDialogClose,
    SearchDialogList,
} from 'fumadocs-ui/components/dialog/search';

async function loadSearch(locale: string) {
    const response = await fetch('/search-' + locale + '.bin');
    if (!response.ok || !response.body) throw new Error('Search unavailable');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return initAdvancedSearch({ indexes: await new Response(stream).json() });
}

const databases = new Map<string, ReturnType<typeof loadSearch>>();

export default function Search(props: SharedProps) {
    const { locale } = useI18n();
    const run = useCallback(
        async (query: string) => {
            const key = locale ?? 'en';
            const db = databases.get(key) ?? loadSearch(key);
            databases.set(key, db);
            try {
                const results = await (await db).search(query);
                // Enter selects the parent page first. Open a matching endpoint
                // directly instead of stopping at the start of the reference.
                const match = results.find(
                    (item) =>
                        item.type === 'heading' &&
                        item.url.startsWith('/build/api-reference/') &&
                        item.content.toLowerCase() ===
                            query.trim().toLowerCase(),
                );
                if (!match) return results;
                return results.map((item) =>
                    item.type === 'page' && item.url === match.url.split('#')[0]
                        ? { ...item, content: match.content, url: match.url }
                        : item,
                );
            } catch (error) {
                databases.delete(key);
                throw error;
            }
        },
        [locale],
    );
    const search = useSearch(run);
    // An exact title should outrank a cross-reference with the same wording.
    const items = useMemo(() => {
        const data = search.data;
        if (!data) return;
        const start = data.items.findIndex(
            (item) =>
                item.type === 'page' &&
                item.content.toLowerCase() === data.query.trim().toLowerCase(),
        );
        if (start < 1) return data.items;
        const next = data.items.findIndex(
            (item, i) => i > start && item.type === 'page',
        );
        const end = next < 0 ? data.items.length : next;
        return [
            ...data.items.slice(start, end),
            ...data.items.slice(0, start),
            ...data.items.slice(end),
        ];
    }, [search.data]);
    return (
        <SearchDialog {...search} {...props}>
            <SearchDialogOverlay />
            <SearchDialogContent>
                <SearchDialogHeader>
                    <SearchDialogIcon />
                    <SearchDialogInput />
                    <SearchDialogClose />
                </SearchDialogHeader>
                <SearchDialogList items={items} />
            </SearchDialogContent>
        </SearchDialog>
    );
}
