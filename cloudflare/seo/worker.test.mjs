import assert from 'node:assert/strict';
import test from 'node:test';
import worker, { canonicalMdPathFor, isMirroredRoute, parseAcceptQuality, prefersMarkdown } from './worker.js';

function createKv(entries) {
  const store = new Map(Object.entries(entries));
  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
  };
}

function withMockFetch(handler, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.fetch = originalFetch;
    });
}

const SAMPLE_KV = createKv({
  'originespana.com/llms.txt': '# Origin España\n\n> Traditional Spanish regional recipes.\n',
  'originespana.com/index.md': '---\ntitle: "Origin España"\n---\n# Origin España\n',
  'originespana.com/aeo/index.md': '---\ntitle: "Origin España"\n---\n# Origin España\n',
  'originespana.com/recipes.md': '---\ntitle: "All recipes"\n---\n# All recipes\n',
  'originespana.com/recipes/paella-valenciana.md': '---\ntitle: "Paella Valenciana"\n---\n# Paella Valenciana\n',
  'originespana.com/es.md': '---\ntitle: "Origin España (ES)"\n---\n# Origin España\n',
  'originespana.com/es/receta/paella-valenciana.md': '---\ntitle: "Paella Valenciana (ES)"\n---\n# Paella Valenciana\n',
});

test('RFC 9110 Accept parser respects quality weights and rejects q=0', () => {
  assert.equal(parseAcceptQuality('text/markdown', 'text/markdown'), 1);
  assert.equal(parseAcceptQuality('text/html, text/markdown;q=0', 'text/markdown'), 0);
  assert.equal(prefersMarkdown('text/markdown'), true);
  assert.equal(prefersMarkdown('text/markdown, text/html;q=0.8'), true);
  assert.equal(prefersMarkdown('text/html;q=0.9, text/markdown;q=0.9'), true);
  assert.equal(prefersMarkdown('text/html, text/markdown;q=0'), false);
  assert.equal(prefersMarkdown('text/html;q=0.9, text/markdown;q=0.5'), false);
  assert.equal(prefersMarkdown('text/html, application/xhtml+xml, */*;q=0.8'), false);
  assert.equal(canonicalMdPathFor('/'), '/index.md');
  assert.equal(canonicalMdPathFor('/es/'), '/es.md');
  assert.equal(canonicalMdPathFor('/recipes/paella-valenciana/'), '/recipes/paella-valenciana.md');
  assert.equal(isMirroredRoute('/'), true);
  assert.equal(isMirroredRoute('/recipes/paella-valenciana/'), true);
  assert.equal(isMirroredRoute('/es/receta/paella-valenciana/'), true);
  assert.equal(isMirroredRoute('/search/'), false);
  assert.equal(isMirroredRoute('/es/buscar/'), false);
  assert.equal(isMirroredRoute('/404.html'), false);
});

test('Legacy /receta/* 301 redirects preserved for live and retired slugs', async () => {
  const liveRes = await worker.fetch(new Request('https://originespana.com/receta/paella-valenciana'), { AEO_MD_KV: SAMPLE_KV });
  assert.equal(liveRes.status, 301);
  assert.equal(liveRes.headers.get('location'), 'https://originespana.com/recipes/paella-valenciana/');

  const deadRes = await worker.fetch(new Request('https://originespana.com/receta/albondigas-en-salsa/'), { AEO_MD_KV: SAMPLE_KV });
  assert.equal(deadRes.status, 301);
  assert.equal(deadRes.headers.get('location'), 'https://originespana.com/recipes/');
});

test('Old Spanish addresses with a live equivalent redirect once', async () => {
  for (const [from, to] of [
    ['/receta/salmorejo', '/recipes/salmorejo-cordobes/'],
    ['/receta/crema-catalana-2', '/recipes/crema-catalana/'],
    ['/receta/alcachofas-guisadas/', '/recipes/alcachofas-guisadas-de-la-abuela/'],
    ['/recetas', '/es/recetas/'],
    ['/recetas/postres', '/es/recetas/'],
    ['/privacidad', '/privacy/'],
    ['/cookies/', '/privacy/'],
    ['/aviso-legal', '/terms/'],
  ]) {
    const res = await worker.fetch(new Request('https://originespana.com' + from), { AEO_MD_KV: SAMPLE_KV });
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get('location'), 'https://originespana.com' + to);
  }
});

test('Strict Zero-Telemetry Mode: /_aeo/attribution returns 405 with no-store and noindex', async () => {
  for (const method of ['POST', 'GET', 'OPTIONS', 'HEAD']) {
    const res = await worker.fetch(
      new Request('https://originespana.com/_aeo/attribution', {
        method,
        ...(method === 'POST' ? { body: JSON.stringify({ source: 'chatgpt', page_path: '/' }) } : {}),
      }),
      { AEO_MD_KV: SAMPLE_KV },
    );
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-robots-tag'), 'noindex');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    if (method === 'HEAD') {
      assert.equal(await res.text(), '');
    }
  }
});

test('Direct GET and HEAD /llms.txt, /index.md, and /aeo/index.md serve text/markdown with noindex', async () => {
  for (const path of ['/llms.txt', '/index.md', '/aeo/index.md', '/es/receta/paella-valenciana.md']) {
    const getRes = await worker.fetch(new Request(`https://originespana.com${path}`), { AEO_MD_KV: SAMPLE_KV });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(getRes.headers.get('x-robots-tag'), 'noindex');
    assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(getRes.headers.get('vary'), 'Accept');
    assert.ok((await getRes.text()).includes('Origin España') || path.includes('paella'));

    const headRes = await worker.fetch(new Request(`https://originespana.com${path}`, { method: 'HEAD' }), { AEO_MD_KV: SAMPLE_KV });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(await headRes.text(), '');
  }

  const missingRes = await worker.fetch(new Request('https://originespana.com/does-not-exist.md'), { AEO_MD_KV: SAMPLE_KV });
  assert.equal(missingRes.status, 404);
  assert.equal(missingRes.headers.get('x-robots-tag'), 'noindex');

  const searchMdRes = await worker.fetch(new Request('https://originespana.com/search.md'), { AEO_MD_KV: SAMPLE_KV });
  assert.equal(searchMdRes.status, 404);

  const postMdRes = await worker.fetch(new Request('https://originespana.com/index.md', { method: 'POST' }), { AEO_MD_KV: SAMPLE_KV });
  assert.equal(postMdRes.status, 405);
  assert.equal(postMdRes.headers.get('allow'), 'GET, HEAD');
});

test('Accept: text/markdown negotiates Markdown, while text/html, text/markdown;q=0 returns HTML', async () => {
  const mdRes = await worker.fetch(
    new Request('https://originespana.com/', { headers: { Accept: 'text/markdown' } }),
    { AEO_MD_KV: SAMPLE_KV },
  );
  assert.equal(mdRes.status, 200);
  assert.equal(mdRes.headers.get('content-type'), 'text/markdown; charset=utf-8');
  assert.equal(mdRes.headers.get('x-robots-tag'), 'noindex');
  assert.match(await mdRes.text(), /^---/);

  await withMockFetch(
    async () =>
      new Response('<!DOCTYPE html><html><head><title>Origin España</title></head><body><h1>Home</h1></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', vary: 'Accept-Encoding' },
      }),
    async () => {
      const q0Res = await worker.fetch(
        new Request('https://originespana.com/', { headers: { Accept: 'text/html, text/markdown;q=0' } }),
        { AEO_MD_KV: SAMPLE_KV },
      );
      assert.equal(q0Res.status, 200);
      assert.match(q0Res.headers.get('content-type'), /text\/html/);
      assert.equal(
        q0Res.headers.get('link'),
        '<https://originespana.com/index.md>; rel="alternate"; type="text/markdown"',
      );
      assert.equal(q0Res.headers.get('vary'), 'Accept-Encoding, Accept');
      assert.match(await q0Res.text(), /<h1>Home<\/h1>/);
    },
  );
});

test('Mirrored HTML routes receive Link + Vary: Accept; non-mirrored /search/ does not emit alternate .md Link', async () => {
  await withMockFetch(
    async () =>
      new Response('<!DOCTYPE html><html><head><title>Search</title></head><body><h1>Search</h1></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', vary: 'Accept-Encoding' },
      }),
    async () => {
      const searchRes = await worker.fetch(new Request('https://originespana.com/search/'), { AEO_MD_KV: SAMPLE_KV });
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.headers.get('link'), null);
      assert.equal(searchRes.headers.get('vary'), 'Accept-Encoding');
    },
  );
});

test('SEO_OVERRIDES preserves intentional EN override on /recipes/paella-valenciana/ and ES override on /es/receta/paella-valenciana/', async () => {
  await withMockFetch(
    async () =>
      new Response(
        '<!DOCTYPE html><html><head><title>Orig</title><meta name="description" content="Orig desc"></head><body><h1>Paella Valenciana</h1></body></html>',
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
      ),
    async () => {
      const enRes = await worker.fetch(new Request('https://originespana.com/recipes/paella-valenciana/'), { AEO_MD_KV: SAMPLE_KV });
      const enBody = await enRes.text();
      assert.match(enBody, /<title>Paella Valenciana Recipe — Traditional Spanish Rice with Chicken and Rabbit<\/title>/);
      assert.match(enBody, /id="gscops-faqpage"/);
      assert.equal(
        enRes.headers.get('link'),
        '<https://originespana.com/recipes/paella-valenciana.md>; rel="alternate"; type="text/markdown"',
      );

      const esRes = await worker.fetch(new Request('https://originespana.com/es/receta/paella-valenciana/'), { AEO_MD_KV: SAMPLE_KV });
      const esBody = await esRes.text();
      assert.match(esBody, /<title>Paella Valenciana — Receta Tradicional \(Arroz, Pollo y Conejo\)<\/title>/);
      assert.match(esBody, /Sin chorizo/);
      assert.equal(
        esRes.headers.get('link'),
        '<https://originespana.com/es/receta/paella-valenciana.md>; rel="alternate"; type="text/markdown"',
      );
    },
  );
});

test('SEO_OVERRIDES does not duplicate FAQPage JSON-LD when origin HTML already includes native FAQPage', async () => {
  await withMockFetch(
    async () =>
      new Response(
        '<!DOCTYPE html><html><head><title>Orig</title><meta name="description" content="Orig desc"><script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[]}</script></head><body><h1>Paella Valenciana</h1></body></html>',
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
      ),
    async () => {
      const res = await worker.fetch(new Request('https://originespana.com/recipes/paella-valenciana/'), { AEO_MD_KV: SAMPLE_KV });
      const body = await res.text();
      assert.match(body, /<title>Paella Valenciana Recipe — Traditional Spanish Rice with Chicken and Rabbit<\/title>/);
      assert.equal((body.match(/"@type":"FAQPage"/g) || []).length, 1);
      assert.equal(body.includes('id="gscops-faqpage"'), false);
    },
  );
});
