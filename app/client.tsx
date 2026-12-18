import { hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { App } from './app';
import type { Page } from './site';

function readPage(doc: Document): Page {
    const data = doc.querySelector('script#page[type="application/json"]');
    if (!data) throw new Error('Missing docs page data');
    return {
        ...JSON.parse(data.textContent!),
        html: doc.getElementById('content')?.innerHTML ?? '',
    };
}

const root = hydrateRoot(
    document.getElementById('root')!,
    <App page={readPage(document)} />,
);

// Reuse the static HTML for navigation. Browsers without the Navigation API
// continue to follow normal links, as do downloads and legacy API redirects.
window.navigation?.addEventListener('navigate', (event) => {
    const url = new URL(event.destination.url);
    if (
        !event.canIntercept ||
        event.navigationType === 'reload' ||
        // The schema viewer restores each field path once per document.
        (url.searchParams.has('endpoint') && url.searchParams.has('path')) ||
        (event.destination.sameDocument &&
            url.pathname === location.pathname) ||
        event.downloadRequest !== null ||
        event.formData ||
        url.origin !== location.origin ||
        (/\.[^/]+$/.test(url.pathname) && !url.pathname.endsWith('.html'))
    )
        return;

    event.intercept({
        async handler() {
            const { signal } = event;
            try {
                const response = await fetch(url, { signal });
                if (!response.ok || response.redirected)
                    return location.reload();
                const doc = new DOMParser().parseFromString(
                    await response.text(),
                    'text/html',
                );
                if (signal.aborted) return;
                const page = readPage(doc);
                if (page.redirect) return location.replace(page.redirect);

                const metadata =
                    'title, meta[name="description"], meta[name="robots"], meta[property^="og:"], link[rel="canonical"], link[rel="alternate"], #page';
                document.head
                    .querySelectorAll(metadata)
                    .forEach((el) => el.remove());
                document.head.append(...doc.head.querySelectorAll(metadata));
                document.documentElement.lang = doc.documentElement.lang;
                // Commit before the browser restores scroll or follows a fragment.
                flushSync(() => root.render(<App page={page} />));
            } catch {
                if (!signal.aborted) location.reload();
            }
        },
    });
});

document.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(
        '.copy-code',
    );
    if (!button) return;
    const code = button.parentElement!.querySelector('code')!;
    try {
        await navigator.clipboard.writeText(code.textContent!);
        button.textContent = '✓';
    } catch {
        window.getSelection()?.selectAllChildren(code);
    }
    setTimeout(() => (button.textContent = 'Copy'), 1800);
});
