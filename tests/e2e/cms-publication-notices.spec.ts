import { expect, test, type BrowserContext, type WebSocketRoute } from '@playwright/test';
import { publishedBannerRows } from './mock-published-banners';

test('remote CMS notices refresh only the published resource with one channel per browser', async ({ browser, baseURL }) => {
  test.skip(process.env.VITE_CMS_PUBLICATION_NOTICES !== 'true', 'Requires the isolated CMS notice fixture build');
  const contexts: BrowserContext[] = [];
  let incorrectBusinessCmsReads = 0;
  let bannerRevision = 0;
  let logoRevision = 0;
  let heading = 'Published from the CMS';
  let logoPath = 'logos/04d6e79e-ab94-4303-97b7-0faa0d945362.jpg';
  try {
    const fixtures = await Promise.all([0, 1].map(async () => {
      const context = await browser.newContext();
      contexts.push(context);
      let bannerReads = 0;
      let logoReads = 0;
      let cursorReads = 0;
      const sockets: Array<{ route: WebSocketRoute; topic: string }> = [];
      await context.route('https://gmuhitmaynfhipcvbvkh.supabase.co/**', route => {
        if (/taxpay_site_banners|taxpay_site_logo|taxpay_cms_publication_notices/.test(route.request().url())) incorrectBusinessCmsReads++;
        return route.fulfill({ status: 404, json: {} });
      });
      await context.route('https://eyqhoavnitkrajvyqvxn.supabase.co/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/taxpay_site_banners')) {
          bannerReads++;
          return route.fulfill({ json: publishedBannerRows.map((banner, index) => index === 0
            ? { ...banner, heading_en: heading, mobile_heading_en: heading }
            : banner) });
        }
        if (path.endsWith('/taxpay_site_logo')) {
          logoReads++;
          return route.fulfill({ json: { image_path: logoPath, version: 18 + logoRevision } });
        }
        if (path.endsWith('/taxpay_cms_publication_notices')) {
          cursorReads++;
          return route.fulfill({ json: [
            { resource: 'banner', revision: bannerRevision },
            { resource: 'logo', revision: logoRevision },
          ] });
        }
        if (path.endsWith('/00000000-0000-0000-0000-000000000001.png')) {
          return route.fulfill({ contentType: 'image/png', body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGZkAAAAASUVORK5CYII=',
            'base64',
          ) });
        }
        return route.fulfill({ status: 404, json: {} });
      });
      await context.routeWebSocket('wss://eyqhoavnitkrajvyqvxn.supabase.co/realtime/v1/websocket**', route => {
        route.onMessage(message => {
          const [joinRef, ref, topic, event, payload] = JSON.parse(String(message));
          if (event === 'phx_join') {
            sockets.push({ route, topic });
            route.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {
              postgres_changes: payload.config.postgres_changes.map((filter: object) => ({ ...filter, id: 1 })),
            } }]));
          } else if (event === 'heartbeat' || event === 'phx_leave') {
            route.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
          }
        });
      });
      const page = await context.newPage();
      await page.goto(baseURL + '/?action=landing');
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect.poll(() => cursorReads).toBe(1);
      return { context, page, sockets, counts: () => ({ bannerReads, logoReads, cursorReads }) };
    }));
    const anotherTab = await fixtures[0].context.newPage();
    await anotherTab.goto(baseURL + '/?action=landing');
    await expect(anotherTab.getByRole('heading', { name: heading })).toBeVisible();
    expect(fixtures.map(fixture => fixture.sockets.length)).toEqual([1, 1]);

    function send(resource: 'banner' | 'logo', revision: number) {
      for (const { sockets } of fixtures) for (const { route, topic } of sockets) {
        route.send(JSON.stringify([null, null, topic, 'postgres_changes', {
          ids: [1],
          data: { schema: 'public', table: 'taxpay_cms_publication_notices', type: 'UPDATE',
            columns: [{ name: 'resource', type: 'text' }, { name: 'revision', type: 'int8' }],
            record: { resource, revision: String(revision) },
          },
        }]));
      }
    }
    for (const { page } of fixtures) {
      await page.evaluate(() => {
        for (let count = 0; count < 200; count++) {
          dispatchEvent(new Event('focus'));
          dispatchEvent(new Event('online'));
          document.dispatchEvent(new Event('visibilitychange'));
        }
      });
    }
    await expect.poll(fixtures[0].counts).toEqual({ bannerReads: 2, logoReads: 2, cursorReads: 1 });
    await expect.poll(fixtures[1].counts).toEqual({ bannerReads: 1, logoReads: 1, cursorReads: 1 });

    heading = 'Remote publication received';
    bannerRevision = 2;
    send('banner', 2);
    send('banner', 2);
    send('banner', 1);
    for (const page of [...fixtures.map(fixture => fixture.page), anotherTab]) {
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    }
    expect(fixtures[0].counts()).toEqual({ bannerReads: 4, logoReads: 2, cursorReads: 1 });
    expect(fixtures[1].counts()).toEqual({ bannerReads: 2, logoReads: 1, cursorReads: 1 });

    logoPath = 'logos/00000000-0000-0000-0000-000000000001.png';
    logoRevision = 1;
    send('logo', logoRevision);
    for (const page of [...fixtures.map(fixture => fixture.page), anotherTab]) {
      await expect(page.getByTestId('home2-sohojkor-logo')).toHaveAttribute('src', /000000000001\.png/);
    }
    expect(fixtures[0].counts()).toEqual({ bannerReads: 4, logoReads: 4, cursorReads: 1 });
    expect(fixtures[1].counts()).toEqual({ bannerReads: 2, logoReads: 2, cursorReads: 1 });
    expect(fixtures.map(fixture => fixture.sockets.length)).toEqual([1, 1]);
    expect(incorrectBusinessCmsReads).toBe(0);
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
});
