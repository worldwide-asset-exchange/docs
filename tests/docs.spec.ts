import { test, expect } from '@playwright/test';
import bookmarks from './legacy-api.json' with { type: 'json' };

test('pages are styled before hydration and navigation preserves the sidebar', async ({
    page,
}) => {
    const requests: string[] = [];
    page.on('request', (request) => {
        if (request.resourceType() === 'document') requests.push(request.url());
    });
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => {
        resume = resolve;
    });
    await page.route('**/assets/*.js', async (route) => {
        await blocked;
        await route.continue();
    });
    await page.goto('/build/core-concepts/', { waitUntil: 'commit' });
    const sidebar = page.locator('#nd-sidebar');
    const learn = sidebar.getByRole('button', { name: 'Learn', exact: true });
    await expect(learn).toHaveCSS('font-weight', '700');
    await expect(
        sidebar.getByRole('link', { name: 'Improve These Docs' }),
    ).toHaveCSS('font-weight', '700');
    await expect(page.locator('#content h1')).toContainText('Core Concepts');
    await expect(
        sidebar.getByRole('link', { name: 'Overview' }).first(),
    ).toHaveCSS('font-weight', '400');
    resume();
    await page.waitForLoadState('load');
    await sidebar.evaluate((el) =>
        el.setAttribute('data-test-mounted', 'true'),
    );
    await page
        .locator('#content')
        .getByRole('link', { name: 'Accounts', exact: true })
        .click();
    await expect(page).toHaveTitle(/^Accounts /);
    await expect(sidebar).toHaveAttribute('data-test-mounted', 'true');
    await expect(sidebar.locator('[aria-current=page]')).toHaveText('Accounts');
    await page.goBack();
    await expect(page).toHaveTitle(/^Core Concepts /);
    await page.goForward();
    await expect(page).toHaveTitle(/^Accounts /);
    expect(requests).toHaveLength(1);
});

test('mobile menu opens translated guides and closes on navigation', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/es/learn/');
    await page.getByRole('button', { name: 'Open Sidebar' }).click();
    const drawer = page.locator('#nd-sidebar-mobile');
    await expect(
        drawer.getByRole('link', { name: 'Crear', exact: true }),
    ).toHaveCSS('font-weight', '700');
    await drawer.locator('a[href="/es/operate/"]').click();
    await expect(page.locator('#content h1')).toContainText('Operar');
    await expect(drawer).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES');
});

test('a missing search bundle leaves the article usable', async ({ page }) => {
    await page.route('**/assets/search-*.js', (route) =>
        route.fulfill({ status: 404 }),
    );
    await page.goto('/build/core-concepts/');
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search could not load.' });
    await expect(
        dialog.getByRole('button', { name: 'Reload page' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await page
        .locator('#content')
        .getByRole('link', { name: 'Accounts', exact: true })
        .click();
    await expect(page).toHaveTitle(/^Accounts /);
});

test('search includes code samples and opens the matching guide', async ({
    page,
}) => {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await dialog.locator('input').fill('eosio_assert');
    await expect(dialog).toContainText('eosio_assert(', { timeout: 15000 });
    await dialog.locator('input').fill('wallet-plugin-anchor');
    await expect(dialog).toContainText('wallet-plugin-anchor');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/wharfkit\/howto_react/);
});

test('article links, headings and dark logo retain their presentation', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/es/learn/about-wax/why-wax');
    await expect(
        page.getByRole('heading', { name: /¿Por qué WAX/ }),
    ).toHaveCount(1);
    const external = page.locator('#content a[href^="https://"]').first();
    await expect(external).toHaveAttribute('target', '_blank');
    await expect(external).toHaveAttribute('rel', /noopener.*noreferrer/);
    await expect(page.locator('#nd-sidebar .wax-logo:visible')).toHaveAttribute(
        'src',
        '/assets/images/logo.svg',
    );
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('#nd-sidebar .wax-logo:visible')).toHaveAttribute(
        'src',
        '/assets/images/logo.png',
    );
});

for (const [locale, path, query, result] of [
    ['en', '/', 'get_account', 'get_account'],
    ['es', '/es/', 'Prerrequisitos', 'Contrato'],
    ['cn', '/cn/', 'WAX', '质押'],
]) {
    test('local search in ' + locale, async ({ page }) => {
        const requests: string[] = [];
        page.on('request', (request) => {
            if (
                request.url().includes('/search-') &&
                request.url().endsWith('.bin')
            )
                requests.push(new URL(request.url()).pathname);
        });
        await page.goto(path);
        expect(requests).toHaveLength(0);
        await page.keyboard.press('Control+k');
        const dialog = page.getByRole('dialog');
        await dialog.locator('input').fill(query);
        await expect(dialog).toContainText(result, { timeout: 15000 });
        expect(requests).toEqual(['/search-' + locale + '.bin']);
        if (locale === 'en') {
            await page.keyboard.press('Enter');
            await expect(page).toHaveURL(
                /\/api-reference\/chain\/\?endpoint=get_account$/,
            );
            await expect(
                page.getByRole('button', { name: 'Try in Playground' }),
            ).toBeVisible();
            await page.keyboard.press('Control+k');
            await dialog.locator('input').fill('get_info');
            await expect(
                dialog.getByText('get_info', { exact: true }).first(),
            ).toBeVisible();
            await page.keyboard.press('Enter');
            await expect(
                page.locator('#get_info .endpoint-toggle'),
            ).toHaveAttribute('aria-expanded', 'true');
            await expect(
                page.locator('#get_account .endpoint-toggle'),
            ).toHaveAttribute('aria-expanded', 'false');
            expect(requests).toHaveLength(1);
        }
    });
}

for (const path of ['/api-examples', '/markdown-examples']) {
    test(
        'retired ' + path + ' redirects to contributions',
        async ({ page }) => {
            await page.goto(path, { waitUntil: 'commit' });
            await expect(page).toHaveURL(/\/docs\/$/);
            await expect(page.locator('#content h1')).toContainText(
                'Help Improve',
            );
        },
    );
}

test('Chain API legacy bookmark and interactive request schema', async ({
    page,
}) => {
    await page.goto('/apis/chain-api.htm#operation/get_account', {
        waitUntil: 'commit',
    });
    await expect(page).toHaveURL(
        /\/api-reference\/chain\/\?endpoint=get_account$/,
    );
    await expect(page.locator('article')).toContainText('account_name');
    await page.getByRole('button', { name: 'Try in Playground' }).click();
    await expect(page.getByRole('dialog')).toContainText('account_name');
});

test('AtomicAssets legacy bookmark and playground response', async ({
    page,
}) => {
    await page.route('https://wax-atomic-api.eosphere.io/**', (route) =>
        route.fulfill({
            json: { success: true, data: { contract: 'test_contract' } },
        }),
    );
    await page.goto(
        '/apis/atomic-api.htm#tag/config/paths/~1atomicassets~1v1~1config/get',
        { waitUntil: 'commit' },
    );
    await expect(page).toHaveURL(
        /\/api-reference\/atomic\/\?endpoint=atomicassets-v1-config-get$/,
    );
    await page.getByRole('button', { name: 'Try in Playground' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /^Send/ }).click();
    await expect(dialog).toContainText('test_contract');
});

test('legacy Cloud Wallet route still reaches its destination', async ({
    page,
}) => {
    await page.goto('/build/cloud-wallet/sdks/unity/', { waitUntil: 'commit' });
    await expect(page).toHaveURL(/\/build\/developing-apps\/sdks\/unity\/$/);
});

const reference = '/build/api-reference/';
test('following schema headings keeps the selected method open', async ({
    page,
}) => {
    for (const [api, endpoint, id] of [
        ['chain', 'get_account', 'request-body'],
        ['chain', 'get_account', 'response-body'],
        ['atomic', 'atomicassets-v1-assets-asset_id-get', 'parameters-path'],
    ]) {
        const url = reference + api + '/?endpoint=' + endpoint;
        await page.goto(url);
        await page.locator('#' + id + ' a[href="#' + id + '"]').click();
        await expect(page).toHaveURL(url + '#' + id);
        await expect(
            page.locator('#' + endpoint + ' .endpoint-toggle'),
        ).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#' + id)).toBeInViewport();
    }
});

test('closing a method does not add a duplicate history entry', async ({
    page,
}) => {
    await page.goto('/build/core-concepts/');
    await page.goto(reference + 'chain/');
    const method = page.locator('#get_account .endpoint-toggle');
    for (let i = 0; i < 2; i++) {
        await method.click();
        await expect(method).toHaveAttribute('aria-expanded', 'true');
        await method.click();
        await expect(method).toHaveAttribute('aria-expanded', 'false');
    }
    await page.goBack();
    await expect(page).toHaveURL('/build/core-concepts/');
});

test('in-app navigation follows combined API bookmarks', async ({ page }) => {
    await page.goto('/build/core-concepts/');
    await page.evaluate(
        (href) => location.assign(href),
        reference + '?endpoint=get_account',
    );
    await expect(page).toHaveURL(reference + 'chain/?endpoint=get_account');
    await expect(page.locator('#get_account .endpoint-toggle')).toHaveAttribute(
        'aria-expanded',
        'true',
    );
    await page.evaluate((href) => location.assign(href), reference + '#assets');
    await expect(page).toHaveURL(reference + 'atomic/#assets');
    await expect(page.locator('#assets')).toBeInViewport();
});

test('schema links restore field highlights across methods and history', async ({
    page,
}) => {
    const deepLink = (endpoint: string, field: string) =>
        reference +
        'chain/?endpoint=' +
        endpoint +
        '&s-highlight=' +
        field +
        '&path=body%00__root#request-body.applicationjson.body';
    const highlighted = page.locator('.endpoint span.bg-fd-primary');
    await page.goto(deepLink('get_account', 'account_name'));
    await expect(highlighted).toHaveText('account_name');
    await page.evaluate(
        (href) => location.assign(href),
        deepLink('get_block', 'block_num_or_id'),
    );
    await expect(highlighted).toHaveText('block_num_or_id');
    await page.goBack();
    await expect(highlighted).toHaveText('account_name');
    await page.goForward();
    await expect(highlighted).toHaveText('block_num_or_id');
    await page.locator('#get_info .endpoint-toggle').click();
    await expect(page.locator('#get_info .endpoint-toggle')).toHaveAttribute(
        'aria-expanded',
        'true',
    );
    await page.goBack();
    await expect(highlighted).toHaveText('block_num_or_id');
});

for (const id of ['chain', 'atomic'] as const) {
    const base = reference + id + '/';
    const section = id === 'chain' ? 'chain-api' : 'atomicassets-api';
    test(
        'legacy ' + id + ' bookmarks and individual pages',
        async ({ page }) => {
            test.setTimeout(90000);
            for (const [hash, oldUrl] of Object.entries(bookmarks[id])) {
                const viewer = '/apis/' + id + '-api.htm';
                const path = hash ? viewer + '#' + encodeURI(hash) : viewer;
                const slug = oldUrl.slice(base.length);
                const anchor =
                    slug.replace(/^#/, '').replaceAll('/', '-') || section;
                const target =
                    !slug || slug.startsWith('#')
                        ? base + slug
                        : base + '?endpoint=' + anchor;
                for (const source of [path, oldUrl]) {
                    await page.goto(source, { waitUntil: 'commit' });
                    await page.waitForURL(target, {
                        waitUntil: 'commit',
                        timeout: 5000,
                    });
                    await expect(page.locator('#' + anchor)).toHaveCount(1);
                }
            }
        },
    );

    test(
        id + ' combined reference links still open the selected method',
        async ({ page }) => {
            const endpoint =
                id === 'chain' ? 'get_account' : 'atomicassets-v1-config-get';
            await page.goto(reference + '?endpoint=' + endpoint, {
                waitUntil: 'commit',
            });
            await expect(page).toHaveURL(base + '?endpoint=' + endpoint);
            await expect(
                page.locator('#' + endpoint + ' .endpoint-toggle'),
            ).toHaveAttribute('aria-expanded', 'true');
            await page.goto(reference + '#' + section, { waitUntil: 'commit' });
            await expect(page).toHaveURL(base + '#' + section);
        },
    );

    test(
        id + ' methods expand inline without document loads',
        async ({ page }) => {
            test.setTimeout(90000);
            const errors: string[] = [];
            const documents: string[] = [];
            const schemas: string[] = [];
            page.on('pageerror', (e) => errors.push(e.message));
            page.on('request', (req) => {
                const path = new URL(req.url()).pathname;
                if (req.resourceType() === 'document') documents.push(path);
                if (path.startsWith('/openapi/')) schemas.push(path);
            });
            await page.goto(base);
            expect(schemas).toEqual([]);
            const rows = page.locator('.endpoint');
            await expect(rows).toHaveCount(id === 'chain' ? 29 : 69);
            for (const row of await rows.all()) {
                const endpoint = await row.getAttribute('id');
                await row.locator('.endpoint-toggle').click();
                await expect(page).toHaveURL(base + '?endpoint=' + endpoint);
                await expect(
                    row.getByRole('button', { name: 'Try in Playground' }),
                    endpoint!,
                ).toBeVisible();
            }
            expect(documents).toEqual([base]);
            expect(schemas).toEqual(['/openapi/' + id + '.json']);
            expect(errors).toEqual([]);
        },
    );
}

test('copied schema links reopen the right endpoint and field', async ({
    page,
    context,
}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(reference + 'chain/?endpoint=get_account');
    await page
        .getByRole('button', { name: 'Copy Link', exact: true })
        .first()
        .click();
    const copied = new URL(
        await page.evaluate(() => navigator.clipboard.readText()),
    );
    expect(copied.searchParams.get('endpoint')).toBe('get_account');
    expect(copied.searchParams.get('s-highlight')).toBe('account_name');
    const other = await context.newPage();
    await other.goto(copied.href);
    await expect(
        other.locator('#get_account .endpoint-toggle'),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(
        other
            .locator('#get_account span.bg-fd-primary')
            .filter({ hasText: 'account_name' }),
    ).toBeVisible();
});

test('mobile endpoint selection, history and collapse', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const base = reference + 'chain/';
    await page.goto(base);
    const account = page.locator('#get_account .endpoint-toggle');
    const info = page.locator('#get_info .endpoint-toggle');
    await account.click();
    await expect(
        page.getByRole('button', { name: 'Try in Playground' }),
    ).toBeVisible();
    await info.click();
    await expect(info).toHaveAttribute('aria-expanded', 'true');
    await expect(info).toBeInViewport();
    await expect(
        page.getByRole('button', { name: 'Try in Playground' }),
    ).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.goBack();
    await expect(account).toHaveAttribute('aria-expanded', 'true');
    await expect(account).toBeInViewport();
    await account.click();
    await expect(page).toHaveURL(base);
    await expect(
        page.locator('.endpoint-toggle[aria-expanded=true]'),
    ).toHaveCount(0);
});
