import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { DocsBody } from 'fumadocs-ui/layouts/docs/page';
import type { ApiCatalog, Endpoint } from './site';
import { LoadBoundary } from './load-boundary';

const Reference = lazy(() => import('./reference'));

function EndpointRow({
    endpoint: { id, title, operation },
    file,
    open,
    toggle,
}: {
    endpoint: Endpoint;
    file: string;
    open: boolean;
    toggle: () => void;
}) {
    const item = operation.operations![0];

    return (
        <div className="endpoint" id={id}>
            <button
                type="button"
                className="endpoint-toggle"
                aria-expanded={open}
                onClick={toggle}
            >
                <span className="endpoint-method" data-method={item.method}>
                    {item.method.toUpperCase()}
                </span>
                <span className="min-w-0">
                    <code>{item.path}</code>
                    {title !== item.path.slice(1) && (
                        <span className="mt-1 block text-fd-muted-foreground">
                            {title}
                        </span>
                    )}
                </span>
                <ChevronDown size={16} aria-hidden />
            </button>
            {open && (
                <DocsBody className="min-w-0 py-4">
                    <LoadBoundary
                        fallback={
                            <p role="alert">
                                The interactive reference could not load.{' '}
                                <a className="underline" href={file}>
                                    View the OpenAPI specification
                                </a>
                            </p>
                        }
                    >
                        <Suspense
                            fallback={<p role="status">Loading schema…</p>}
                        >
                            <Reference {...operation} />
                        </Suspense>
                    </LoadBoundary>
                </DocsBody>
            )}
        </div>
    );
}

// Fumadocs uses the fragment for links into request and response schemas.
// Keep the endpoint in the query so those links still identify their operation.
function setEndpoint(url: URL, id: string) {
    url.searchParams.delete('path');
    url.searchParams.delete('s-highlight');
    if (id) url.searchParams.set('endpoint', id);
    else url.searchParams.delete('endpoint');
}

export function ApiReference({ api }: { api: ApiCatalog }) {
    const [active, setActive] = useState('');
    useLayoutEffect(() => {
        function followUrl(event?: Event) {
            const url = new URL(location.href);
            // A Back/Forward traversal between inline methods stays in this
            // document. Fumadocs only restores a given schema root once.
            const selected = url.searchParams.get('endpoint');
            if (
                event?.type === 'popstate' &&
                selected &&
                url.searchParams.has('path') &&
                !document
                    .getElementById(selected)
                    ?.querySelector('.endpoint-toggle[aria-expanded="true"]')
            ) {
                location.reload();
                return;
            }
            const anchor = url.hash.slice(1);
            const target = anchor && document.getElementById(anchor);
            // Search links use heading fragments. Normalize them to the same
            // URL as clicking an endpoint, and clear it on section jumps.
            if (
                target &&
                target.matches('.endpoint, [data-api-group], #content [id]')
            ) {
                const endpoint = target.matches('.endpoint');
                setEndpoint(url, endpoint ? anchor : '');
                if (endpoint) url.hash = '';
                if (url.href !== location.href)
                    history.replaceState(history.state, '', url);
            }
            setActive(url.searchParams.get('endpoint') ?? '');
        }
        followUrl();
        window.addEventListener('popstate', followUrl);
        window.addEventListener('hashchange', followUrl);
        return () => {
            window.removeEventListener('popstate', followUrl);
            window.removeEventListener('hashchange', followUrl);
        };
    }, [api]);
    // Wait for the browser to restore scroll on Back and for the old panel to close.
    useLayoutEffect(() => {
        const id = active || location.hash.slice(1);
        if (!id) return;
        const frame = requestAnimationFrame(() =>
            document.getElementById(id)?.scrollIntoView(),
        );
        return () => cancelAnimationFrame(frame);
    }, [active]);

    function toggle(id: string) {
        const url = new URL(location.href);
        // Undo opening a method from the index. Replacing that entry with
        // another copy of the index would make Back appear to do nothing.
        if (active === id && history.state?.fromApiIndex) {
            history.back();
            return;
        }
        const fromApiIndex = !active && !url.hash;
        url.hash = '';
        const next = active === id ? '' : id;
        setEndpoint(url, next);
        if (next) history.pushState({ fromApiIndex }, '', url);
        else history.replaceState(history.state, '', url);
        setActive(next);
    }

    const { file, version, groups } = api;
    return (
        <section className="api-section">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-fd-muted-foreground">
                <span>
                    Expand a method to see its parameters and try a request.
                </span>
                <a
                    className="flex items-center gap-2 hover:text-fd-foreground"
                    href={file}
                    download
                >
                    <Download size={15} /> OpenAPI {version}
                </a>
            </div>
            {groups.map((group) => (
                <div key={group.id}>
                    <h2
                        data-api-group=""
                        id={group.id}
                        className={
                            groups.length === 1
                                ? 'sr-only'
                                : 'mt-7 text-lg font-semibold'
                        }
                    >
                        {group.title}
                    </h2>
                    <div className="mt-3 divide-y divide-fd-border border-y">
                        {group.endpoints.map((endpoint) => (
                            <EndpointRow
                                key={endpoint.id}
                                endpoint={endpoint}
                                file={file}
                                open={active === endpoint.id}
                                toggle={() => toggle(endpoint.id)}
                            />
                        ))}
                    </div>
                </div>
            ))}
        </section>
    );
}
