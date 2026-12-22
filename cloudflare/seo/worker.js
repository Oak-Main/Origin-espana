// originespana-seo — zone worker for originespana.com (GscOps + Wave 3 Master AEO Edge AX).
//
// Responsibilities:
//   1. Strict Zero-Telemetry Mode: /_aeo/attribution returns HTTP 405 Method Not Allowed
//      with Cache-Control: no-store and X-Robots-Tag: noindex (zero D1 / zero AEO_DB).
//   2. Dead legacy /receta/<slug> URLs from the pre-rebuild site -> 301 to live equivalents
//      (/recipes/<slug>/ for the 10 live recipes, /recipes/ for all other slugs).
//   3. Native Edge AX Markdown mirrors from AEO_MD_KV:
//      - Direct GET/HEAD /llms.txt, /*.md, /aeo/*.md (404 on unknown .md)
//      - RFC 9110 quality-aware Accept: text/markdown negotiation (mdQ > 0 && mdQ >= htmlQ)
//      - Link alternate text/markdown + Vary: Accept preservation on HTTP 200 HTML mirrored routes
//   4. Preserved SEO_OVERRIDES on live money pages (with EN override on /recipes/paella-valenciana/
//      and ES override on /es/receta/paella-valenciana/).

const CANONICAL_ORIGIN = 'https://originespana.com';
const CANONICAL_HOST = 'originespana.com';
const SAFE_MD_PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

const LIVE_SLUGS = new Set([
  'alcachofas-guisadas-de-la-abuela', 'paella-valenciana', 'tortilla-de-patatas',
  'gazpacho-andaluz', 'fabada-asturiana', 'salmorejo-cordobes', 'pisto-manchego',
  'caldo-gallego', 'escalivada-catalana', 'crema-catalana',
]);

// Old short or duplicate slugs whose dish is still published under another slug.
const RENAMED_SLUGS = new Map([
  ['alcachofas-guisadas', 'alcachofas-guisadas-de-la-abuela'],
  ['crema-catalana-2', 'crema-catalana'],
  ['salmorejo', 'salmorejo-cordobes'],
]);

// Old Spanish section pages that Google still lists as 404 and that have a live equivalent.
// Pages with no equivalent (/estandares, /sobre-nosotros, /contacto, /regiones/*) stay 404.
const LEGACY_PAGES = new Map([
  ['/recetas', '/es/recetas/'],
  ['/privacidad', '/privacy/'],
  ['/cookies', '/privacy/'],
  ['/aviso-legal', '/terms/'],
]);

function legacyPage(cleanPath) {
  if (/^\/recetas\/[^/]+$/.test(cleanPath)) return '/es/recetas/';
  return LEGACY_PAGES.get(cleanPath) || null;
}

const SEO_OVERRIDES = {
  '/es/receta/paella-valenciana/': {
    title: 'Paella Valenciana — Receta Tradicional (Arroz, Pollo y Conejo)',
    desc: 'La paella valenciana original: arroz bomba, pollo y conejo, judía verde y garrofón, azafrán y aceite. Receta tradicional paso a paso.',
    answer: 'La paella valenciana es el arroz original de Valencia: arroz bomba con pollo y conejo sofrito, judía verde plana y garrofón, azafrán y aceite de oliva, cocinado en paella hasta que el fondo se tuesta en el socarrat. Sin chorizo — la receta tradicional lo excluye.',
    faqs: [
      { q: '¿Qué lleva la paella valenciana de verdad?', a: 'Arroz, pollo, conejo, judía verde plana, garrofón, tomate, azafrán, aceite de oliva, pimentón y caldo del propio sofrito. El chorizo no forma parte de la receta tradicional.' },
      { q: '¿Qué arroz se usa para paella?', a: 'Variedades redondas que absorben caldo sin romperse — arroz bomba o senia son las tradicionales de Valencia.' },
      { q: '¿Qué es el socarrat?', a: 'La capa tostada de arroz que se forma en el fondo de la paella cuando el caldo se acaba justo al final de la cocción: la firma de una paella bien hecha.' },
    ],
  },
  '/recipes/paella-valenciana/': {
    title: 'Paella Valenciana Recipe — Traditional Spanish Rice with Chicken and Rabbit',
    desc: 'Traditional paella valenciana: bomba rice with chicken and rabbit, flat green beans and garrofón, saffron and olive oil to a toasted socarrat. Step by step.',
    answer: 'Paella valenciana is the original rice dish of Valencia: bomba rice with seared chicken and rabbit, flat green beans and butter beans (garrofón), saffron and olive oil, cooked wide and fast in the pan until the bottom toasts into the socarrat. No chorizo — the traditional recipe excludes it.',
    faqs: [
      { q: 'What goes in authentic paella valenciana?', a: 'Rice, chicken, rabbit, flat green beans, garrofón lima beans, tomato, saffron, olive oil, paprika and a broth from the same sofrito. Chorizo is not part of the traditional recipe.' },
      { q: 'What rice is used for paella?', a: 'Short-grain rounds that absorb broth without breaking — bomba or senia, the traditional Valencia varieties.' },
      { q: 'What is socarrat?', a: 'The toasted layer of rice that forms on the pan bottom as the broth finishes — the signature of a properly made paella.' },
    ],
  },
  '/recipes/tortilla-de-patatas/': {
    title: 'Tortilla de Patatas — Receta Tradicional Española',
    desc: 'La tortilla de patatas tradicional: patatas confitadas en aceite, cebolla, huevos y la vuelta perfecta. Jugosa por dentro, dorada por fuera.',
    answer: 'La tortilla de patatas es el plato más universal de la cocina española: patatas confitadas lentamente en aceite de oliva, mezcladas con huevo (y cebolla en la receta tradicional) y cuajadas en la sartén hasta quedar dorada por fuera y jugosa por dentro.',
    faqs: [
      { q: '¿Lleva cebolla la tortilla de patatas?', a: 'La receta tradicional con cebolla es la mayoritaria en España — la dulzura de la cebolla confitada con la patata es la combinación clásica.' },
      { q: '¿Cómo se consigue una tortilla jugosa?', a: 'Confitando las patatas a fuego suave en abundante aceite y cuajando la tortilla poco: el centro debe quedar apenas cuajado.' },
    ],
  },
  '/recipes/gazpacho-andaluz/': {
    title: 'Gazpacho Andaluz — Receta Tradicional Fría',
    desc: 'El gazpacho andaluz tradicional: tomate maduro, pan, pepino, pimiento, ajo y aceite de oliva, batidos en frío. La sopa fría de Andalucía.',
    answer: 'El gazpacho andaluz es la sopa fría de Andalucía: tomate maduro, pan remojado, pepino, pimiento verde, ajo, aceite de oliva, vinagre y sal, batidos hasta una crema ligera y servido bien frío.',
    faqs: [
      { q: '¿Qué es el gazpacho?', a: 'Una sopa fría de tomate de origen andaluz: verduras crudas, pan y aceite de oliva batidos. No lleva cocción.' },
      { q: '¿Qué diferencia hay entre gazpacho y salmorejo?', a: 'El salmorejo es cordobés, más denso (solo tomate, pan, aceite y ajo) y se sirve con huevo y jamón; el gazpacho lleva más verduras y es más ligero.' },
    ],
  },
};

function escAttr(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function escText(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function seoInjection(o) {
  const faq = '<section id="gscops-faq" style="margin:2rem 0 0;max-width:46rem">'
    + '<h2 style="font-size:1.35rem;font-weight:600;margin:0 0 1rem">Preguntas / Questions</h2>'
    + o.faqs.map((f) => '<div style="margin:0 0 1.1rem"><h3 style="font-size:1.05rem;font-weight:600;margin:0 0 .3rem">' + escText(f.q) + '</h3><p style="margin:0;line-height:1.6">' + escText(f.a) + '</p></div>').join('')
    + '</section>';
  return '<div id="gscops-answer" style="margin:1.1rem 0 0;max-width:46rem"><p style="line-height:1.65">' + escText(o.answer) + '</p></div>' + faq;
}

function faqJsonLd(o) {
  return '<script type="application/ld+json" id="gscops-faqpage">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: o.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }).replace(/<\//g, '<\\/') + '</script>';
}

function applySeo(html, o) {
  html = html.replace(/<title>[^<]*<\/title>/, '<title>' + escAttr(o.title) + '<\/title>');
  html = html.replace(/(<meta\s+name=["']description["'][^>]*?content=["'])[^"']*(["'])/i, '$1' + escAttr(o.desc) + '$2');
  html = html.replace(/(<meta\s+property=["']og:description["'][^>]*?content=["'])[^"']*(["'])/i, '$1' + escAttr(o.desc) + '$2');
  html = html.replace(/(<meta\s+name=["']twitter:description["'][^>]*?content=["'])[^"']*(["'])/i, '$1' + escAttr(o.desc) + '$2');
  const hasFaq = /"@type"\s*:\s*"FAQPage"/i.test(html) || html.includes('id="gscops-faqpage"');
  if (!hasFaq) {
    const h1 = html.match(/<h1[^>]*>[\s\S]*?<\/h1>/);
    if (h1 && !html.includes('id="gscops-answer"')) {
      html = html.replace(h1[0], h1[0] + seoInjection(o));
    }
    html = html.replace(/<\/head>/i, faqJsonLd(o) + '</head>');
  }
  return html;
}

export function canonicalMdPathFor(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') return '/index.md';
  if (clean.endsWith('.md')) return clean;
  return `${clean}.md`;
}

export function isMirroredRoute(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/recipes' || clean === '/es' || clean === '/es/recetas') {
    return true;
  }
  const enMatch = clean.match(/^\/recipes\/([^/]+)$/);
  if (enMatch) return LIVE_SLUGS.has(enMatch[1]);
  const esMatch = clean.match(/^\/es\/receta\/([^/]+)$/);
  if (esMatch) return LIVE_SLUGS.has(esMatch[1]);
  return false;
}

export function parseAcceptQuality(acceptHeader, targetType) {
  if (!acceptHeader) return null;
  const target = targetType.toLowerCase();
  let best = null;
  for (const rawPart of acceptHeader.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const [mediaRaw, ...params] = part.split(';').map((s) => s.trim());
    if (mediaRaw.toLowerCase() !== target) continue;
    let q = 1;
    for (const param of params) {
      const m = /^q\s*=\s*([0-9.]+)$/i.exec(param);
      if (m) {
        const parsed = Number(m[1]);
        q = Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 0;
        break;
      }
    }
    if (best === null || q > best) best = q;
  }
  return best;
}

export function prefersMarkdown(acceptHeader) {
  const mdQ = parseAcceptQuality(acceptHeader, 'text/markdown');
  if (mdQ === null || mdQ <= 0) return false;
  const htmlQ = parseAcceptQuality(acceptHeader, 'text/html') ?? 0;
  return mdQ >= htmlQ;
}

function appendVaryAccept(headers) {
  const existing = headers.get('vary');
  if (!existing) {
    headers.set('vary', 'Accept');
    return;
  }
  const tokens = existing.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tokens.includes('*') || tokens.includes('accept')) return;
  headers.set('vary', `${existing}, Accept`);
}

function noStoreHeaders(extra = {}) {
  return {
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex',
    'x-content-type-options': 'nosniff',
    ...extra,
  };
}

function markdownResponse(request, body) {
  const sensitive = request.headers.has('cookie') || request.headers.has('authorization');
  return new Response(request.method === 'HEAD' ? null : body, {
    status: 200,
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'x-robots-tag': 'noindex',
      'x-content-type-options': 'nosniff',
      'vary': 'Accept',
      'cache-control': sensitive ? 'no-store' : 'public, max-age=300',
    },
  });
}

async function lookupKvMarkdown(env, hostname, lookupPath) {
  const kv = env?.AEO_MD_KV;
  if (!kv || typeof kv.get !== 'function') return null;
  const normalizedPath = lookupPath.startsWith('/') ? lookupPath : `/${lookupPath}`;
  if (normalizedPath.includes('..')) return null;

  const lowerHost = (hostname || CANONICAL_HOST).toLowerCase();
  const apexHost = lowerHost.replace(/^www\./, '');
  const hosts = new Set([CANONICAL_HOST, lowerHost, apexHost]);

  for (const h of hosts) {
    const val = await kv.get(`${h}${normalizedPath}`);
    if (typeof val === 'string') return val;
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const cleanPath = p.replace(/\/+$/, '') || '/';

    // 1) Strict Zero-Telemetry Mode: disable /_aeo/attribution with HTTP 405 (zero D1 / AEO_DB).
    if (cleanPath === '/_aeo/attribution') {
      return new Response(
        request.method === 'HEAD' ? null : JSON.stringify({ error: 'Method Not Allowed', telemetry: 'disabled' }),
        {
          status: 405,
          headers: noStoreHeaders({
            'content-type': 'application/json; charset=utf-8',
            'allow': '',
          }),
        },
      );
    }

    // 2) Dead /receta/* URLs from the pre-rebuild site: 301 to live equivalents.
    const m = p.match(/^\/receta\/([^/]+)\/?$/);
    if (m) {
      const slug = RENAMED_SLUGS.get(m[1]) || m[1];
      const dest = LIVE_SLUGS.has(slug) ? '/recipes/' + slug + '/' : '/recipes/';
      return Response.redirect(new URL(dest, url.origin).toString(), 301);
    }
    const legacyDest = legacyPage(cleanPath);
    if (legacyDest) {
      return Response.redirect(new URL(legacyDest, url.origin).toString(), 301);
    }

    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const isLlms = p === '/llms.txt';
    const isMdRoute = p.endsWith('.md') && p.length > 3;

    // 3) Direct Agent Experience (AX) routes: /llms.txt, /*.md, /aeo/*.md served from AEO_MD_KV.
    if (isLlms || isMdRoute) {
      if (!isRead) {
        return new Response(null, {
          status: 405,
          headers: noStoreHeaders({ 'allow': 'GET, HEAD' }),
        });
      }
      if (isMdRoute && !SAFE_MD_PATH.test(p)) {
        return new Response(request.method === 'HEAD' ? null : 'Markdown mirror not found.\n', {
          status: 404,
          headers: noStoreHeaders({ 'content-type': 'text/plain; charset=utf-8', 'vary': 'Accept' }),
        });
      }
      const md = await lookupKvMarkdown(env, url.hostname, p);
      if (md !== null) {
        return markdownResponse(request, md);
      }
      return new Response(request.method === 'HEAD' ? null : 'Markdown mirror not found.\n', {
        status: 404,
        headers: noStoreHeaders({ 'content-type': 'text/plain; charset=utf-8', 'vary': 'Accept' }),
      });
    }

    // 4) RFC 9110 Accept: text/markdown content negotiation on compiled mirrored routes.
    const mdPath = canonicalMdPathFor(p);
    if (isRead && prefersMarkdown(request.headers.get('accept'))) {
      if (SAFE_MD_PATH.test(mdPath)) {
        const negotiated = await lookupKvMarkdown(env, url.hostname, mdPath);
        if (negotiated !== null) {
          return markdownResponse(request, negotiated);
        }
      }
    }

    // 5) Proxy to origin, apply preserved SEO_OVERRIDES, and append Link + Vary: Accept on mirrored HTML.
    const res = await fetch(request);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html')) return res;

    const headers = new Headers(res.headers);
    if (res.status === 200) {
      let hasMirror = isMirroredRoute(p);
      if (hasMirror && env?.AEO_MD_KV && typeof env.AEO_MD_KV.get === 'function') {
        hasMirror = (await lookupKvMarkdown(env, url.hostname, mdPath)) !== null;
      }
      if (hasMirror) {
        const altLink = `<${CANONICAL_ORIGIN}${mdPath}>; rel="alternate"; type="text/markdown"`;
        const existingLink = headers.get('link') || '';
        if (!existingLink.includes(altLink)) {
          headers.append('link', altLink);
        }
        appendVaryAccept(headers);
      }
    }

    const o = SEO_OVERRIDES[p];
    if (!o) {
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }

    const html = await res.text();
    headers.delete('content-length');
    headers.delete('etag');
    return new Response(applySeo(html, o), { status: res.status, statusText: res.statusText, headers });
  },
};
