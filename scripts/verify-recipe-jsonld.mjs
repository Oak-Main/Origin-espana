#!/usr/bin/env node
// IMP-12: every published recipe page carries one valid Recipe object that
// says what the page says. Run after `node build.mjs`; this reads the pages in
// dist/, so a missing or stale build fails loudly. `ci.yml` already pins the
// first JSON-LD block to a Recipe with the right ingredient and step counts;
// this adds the rules Google's Recipe guidance states
// (https://developers.google.com/search/docs/appearance/structured-data/recipe)
// and checks every value against the visible page. No dependencies: the
// repository builds with Node alone.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const ORIGIN = 'https://originespana.com';
const es = JSON.parse(readFileSync(join(root, 'recipes.json'), 'utf8'));
const en = JSON.parse(readFileSync(join(root, 'recipes.en.json'), 'utf8'));
const LD_JSON = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g;
// Hours, minutes and seconds in any ISO 8601 combination; no free text.
const ISO_DURATION = /^P(?=T?\d)(?:\d+D)?(?:T(?=\d)(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$/;
// Nothing on the site holds these; publishing one would be a guess.
const NOT_HELD = ['aggregateRating', 'review', 'reviewCount', 'nutrition', 'datePublished'];
// The visible time labels, as build.mjs writes them for each language.
const LABELS = { en: ['Prep', 'Cook', 'Total', 'servings'], es: ['Preparación', 'Cocción', 'Total', 'raciones'] };
const failures = [];
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const decode = (html) => html
  .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const squash = (value) => decode(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const nodesOf = (blocks) => blocks.flatMap((block) => (Array.isArray(block?.['@graph']) ? block['@graph'] : [block]));
const toMinutes = (iso) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(String(iso));
  return m ? (Number(m[1] || 0) * 1440 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : null;
};
const matches = (html, pattern) => [...html.matchAll(pattern)];

/** Every way one recipe page's structured data breaks a rule; empty when it keeps them all. */
function recipeProblems(html, record) {
  const { lang, held } = record;
  let blocks;
  try { blocks = matches(html, LD_JSON).map((m) => JSON.parse(m[1])); } catch (error) { return [`JSON-LD is not valid JSON (${error.message})`]; }
  if (!blocks.length) return ['no JSON-LD'];
  if (blocks[0]?.['@type'] !== 'Recipe') return ['the first JSON-LD block must be the Recipe'];
  const problems = [];
  const fail = (message) => problems.push(message);
  for (const block of blocks) if (block?.['@graph'] && block['@context'] !== 'https://schema.org') fail('@context is not schema.org');
  const found = nodesOf(blocks).filter((node) => node?.['@type'] === 'Recipe');
  if (found.length !== 1) return [`expected exactly one Recipe object, found ${found.length}`];
  const r = found[0];
  const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html)?.[1];
  const h1 = squash(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '');
  const facts = matches(/<div class="facts">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '', /<span class="fact">([\s\S]*?)<\/span>/g).map((m) => squash(m[1]));
  // Required by Google: name and image. No recipe record holds an image, so
  // the image is required only where a record declares one (`image` field).
  if (!text(r.name)) fail('missing required name');
  else if (r.name !== h1) fail(`name must equal the visible h1 (${r.name})`);
  if (held) {
    const first = Array.isArray(r.image) ? r.image[0] : r.image;
    if (typeof first !== 'string' || !first.startsWith(`${ORIGIN}/`)) fail(`missing required image for a recipe that holds one (${first})`);
    else if (!existsSync(join(dist, first.slice(ORIGIN.length)))) fail(`image file is missing from dist/ (${first})`);
  }
  if (r.author?.['@type'] !== 'Organization' || !text(r.author?.name)) fail('author must be the publishing Organization');
  if (r.inLanguage !== lang) fail(`inLanguage must be ${lang} (${r.inLanguage})`);
  if (!text(r.description)) fail('missing description');
  else if (r.description !== decode(/<meta name="description" content="([^"]*)">/.exec(html)?.[1] ?? '')) fail('description must equal the page description');
  if (r.dateModified !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(r.dateModified)) fail(`dateModified must be an ISO 8601 date (${r.dateModified})`);
  // The visible facts: "Prep: 20 min", "Cook: 150 min", "Total: 1h" when the
  // recipe has no advance wait, then the yield. The page shows the total in
  // hours rounded to one decimal, so it is compared to within three minutes.
  const fact = (label) => facts.find((value) => value.startsWith(`${label}:`)) ?? '';
  const minutes = (value) => Number(/:\s*(\d+)\s*min$/.exec(value)?.[1] ?? NaN);
  const shownTotal = fact(LABELS[lang][2]);
  for (const [key, label] of [['prepTime', LABELS[lang][0]], ['cookTime', LABELS[lang][1]]]) {
    if (!ISO_DURATION.test(String(r[key]))) fail(`${key} must be an ISO 8601 duration (${r[key]})`);
    else if (toMinutes(r[key]) !== minutes(fact(label))) fail(`${key} must equal the page's "${label}" fact (${r[key]})`);
  }
  if (shownTotal) {
    const hours = Number(/:\s*([\d.]+)\s*h$/.exec(shownTotal)?.[1] ?? NaN);
    if (!ISO_DURATION.test(String(r.totalTime))) fail(`totalTime must be an ISO 8601 duration (${r.totalTime})`);
    else if (Math.abs(toMinutes(r.totalTime) - hours * 60) > 3) fail(`totalTime must equal the page's "Total" fact (${r.totalTime})`);
  } else if ('totalTime' in r) fail('totalTime is set on a page that states no single total');
  if (!text(r.recipeYield)) fail('missing recipeYield');
  else if (r.recipeYield !== facts[3]) fail(`recipeYield must equal the page's yield fact (${r.recipeYield})`);
  if (!text(r.recipeCuisine)) fail('missing recipeCuisine');
  if (!text(r.recipeCategory)) fail('missing recipeCategory');
  else if (!squash(/<p class="kicker">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '').endsWith(` · ${r.recipeCategory}`)) fail(`recipeCategory must be the visible kicker's category (${r.recipeCategory})`);
  // Google: "Don't use a tag that's actually a recipeCategory or recipeCuisine."
  // A keyword comes only from the recipe's own name in the other language and
  // its tags, and is listed once.
  if (r.keywords !== undefined) {
    const terms = (Array.isArray(r.keywords) ? r.keywords.map(String) : String(r.keywords).split(',')).map((term) => term.trim());
    const lower = (value) => value.trim().toLowerCase();
    const facets = [r.recipeCuisine, r.recipeCategory].map(lower);
    const keys = terms.map(lower);
    if (!terms.some(Boolean)) fail('empty keywords');
    for (const term of terms) {
      if (facets.includes(lower(term))) fail(`a keyword repeats the cuisine or the category (${term})`);
      else if (!record.keywordTerms.includes(term)) fail(`a keyword is not the recipe's own title or tag (${term})`);
    }
    if (new Set(keys).size !== keys.length) fail(`a keyword is listed twice (${r.keywords})`);
  }
  if (!Array.isArray(r.recipeIngredient) || !r.recipeIngredient.length) fail('missing recipeIngredient');
  else {
    const lines = matches(/<ul class="ingredients">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '', /<li>([\s\S]*?)<\/li>/g).map((m) => squash(m[1]));
    if (lines.length !== r.recipeIngredient.length) fail(`recipeIngredient must have the page's ${lines.length} lines, found ${r.recipeIngredient.length}`);
    else r.recipeIngredient.forEach((line, index) => { if (line !== lines[index]) fail(`ingredient ${index + 1} must equal the visible line (${line})`); });
  }
  if (!Array.isArray(r.recipeInstructions) || !r.recipeInstructions.length) fail('missing recipeInstructions');
  else {
    const items = matches(/<ol class="steps">([\s\S]*?)<\/ol>/.exec(html)?.[1] ?? '', /<li><strong>([\s\S]*?)<\/strong> ([\s\S]*?)<\/li>/g).map((m) => [squash(m[1]).replace(/\.$/, ''), squash(m[2])]);
    if (items.length !== r.recipeInstructions.length) fail(`recipeInstructions must have the page's ${items.length} steps, found ${r.recipeInstructions.length}`);
    else r.recipeInstructions.forEach((step, index) => {
      const [name, body] = items[index] ?? [];
      if (step?.['@type'] !== 'HowToStep' || step?.position !== index + 1) fail(`step ${index + 1} must be a HowToStep in position ${index + 1}`);
      else if (step.name !== name || step.text !== body) fail(`step ${index + 1} must equal the visible step (${step.name})`);
    });
  }
  for (const key of NOT_HELD) if (key in r) fail(`${key} is not held as data and must not be published`);
  return problems;
}

const pages = [];
for (const r of es) {
  const overlay = en[r.slug];
  if (!overlay) { failures.push(`recipes.en.json has no entry for ${r.slug}`); continue; }
  for (const [lang, file, own, other, ingredients, steps] of [
    ['en', `recipes/${r.slug}/index.html`, overlay.title, r.title, overlay.ingredients.length, overlay.steps.length],
    ['es', `es/receta/${r.slug}/index.html`, r.title, overlay.title, r.ingredients.length, r.steps.length],
  ]) {
    pages.push({ lang, file, slug: r.slug, own, held: r.image ?? overlay.image, keywordTerms: [other, ...r.tags], ingredients, steps });
  }
}

let ingredientLines = 0, stepItems = 0, withoutImage = 0;
for (const page of pages) {
  const file = join(dist, page.file);
  if (!existsSync(file)) { failures.push(`${page.file}: page is missing from dist/`); continue; }
  const html = readFileSync(file, 'utf8');
  const problems = recipeProblems(html, page);
  const blocks = problems.some((problem) => problem.startsWith('JSON-LD is not valid')) ? [] : matches(html, LD_JSON).map((m) => JSON.parse(m[1]));
  const schema = nodesOf(blocks).find((node) => node?.['@type'] === 'Recipe');
  ingredientLines += schema?.recipeIngredient?.length ?? 0;
  stepItems += schema?.recipeInstructions?.length ?? 0;
  if (schema && !('image' in schema)) withoutImage++;
  for (const problem of problems) failures.push(`${page.file}: ${problem}`);
}

// No other page carries a Recipe object.
const htmlFiles = [];
const walk = (dir) => { for (const entry of readdirSync(dir, { withFileTypes: true })) { const full = join(dir, entry.name); if (entry.isDirectory()) { if (entry.name !== '_aeo_kv') walk(full); } else if (entry.name.endsWith('.html')) htmlFiles.push(full); } };
if (existsSync(dist)) walk(dist); else failures.push('dist/ is missing: run node build.mjs first');
let recipePages = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  if (!html.includes('"@type":"Recipe"')) continue;
  recipePages++;
  const rel = relative(dist, file).split('\\').join('/');
  if (!pages.some((page) => page.file === rel)) failures.push(`${rel}: a page that is not a recipe carries a Recipe object`);
}
if (recipePages !== pages.length) failures.push(`expected ${pages.length} pages with a Recipe object, found ${recipePages}`);

// The checker must be able to fail: break one built page on purpose and
// expect each breakage to be reported.
const sample = pages[0];
const sampleHtml = sample ? readFileSync(join(dist, sample.file), 'utf8') : '';
const rewrite = (html, transform) => html.replace(LD_JSON, (block, json) => (json.includes('"@type":"Recipe"') ? block.replace(json, () => JSON.stringify(transform(JSON.parse(json))).replace(/<\//g, '<\\/')) : block));
const recipeBlock = matches(sampleHtml, LD_JSON)[0]?.[0] ?? '';
const broken = [
  ['invalid JSON', sampleHtml.replace('"@context":"https://schema.org","@type":"Recipe"', '"@context":https://schema.org,"@type":"Recipe"'), /not valid JSON/],
  ['no name', rewrite(sampleHtml, (schema) => { delete schema.name; return schema; }), /missing required name/],
  ['a name the page does not show', rewrite(sampleHtml, (schema) => ({ ...schema, name: 'A Different Dish' })), /visible h1/],
  ['a keyword listed twice', rewrite(sampleHtml, (schema) => ({ ...schema, keywords: [...String(schema.keywords).split(', '), String(schema.keywords).split(',')[0].toLowerCase()].join(', ') })), /listed twice/],
  ['a keyword that repeats the category', rewrite(sampleHtml, (schema) => ({ ...schema, keywords: `${schema.recipeCategory}, test-term` })), /repeats the cuisine or the category/],
  ['a keyword the recipe does not hold', rewrite(sampleHtml, (schema) => ({ ...schema, keywords: 'invented-term' })), /not the recipe's own title or tag/],
  ['a rating', rewrite(sampleHtml, (schema) => ({ ...schema, aggregateRating: { ratingValue: '4.9', ratingCount: '120' } })), /aggregateRating/],
  ['a time that is not ISO 8601', rewrite(sampleHtml, (schema) => ({ ...schema, prepTime: '20 minutes' })), /ISO 8601/],
  ['a time the page does not state', rewrite(sampleHtml, (schema) => ({ ...schema, cookTime: 'PT99M' })), /must equal the page's/],
  ['a second Recipe object', sampleHtml.replace('</head>', `${recipeBlock}</head>`), /exactly one Recipe object/],
];
for (const [label, mutated, expected] of broken) {
  if (!sample) break;
  if (mutated === sampleHtml) failures.push(`the ${label} mutation did not change the page`);
  else if (!expected.test(recipeProblems(mutated, sample).join('\n'))) failures.push(`the checker accepted a page with ${label}`);
}

const cdcChoking = 'https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/choking-hazards.html';
const fdaEgg = 'https://www.fda.gov/food/buy-store-serve-safe-food/what-you-need-to-know-about-egg-safety';
const sources = [
  ['index.md', ['https://www.spain.info/en/calendar/new-years-eve/', 'https://www.spain.info/en/calendar/three-kings-parade/', cdcChoking, ...['tortilla-de-patatas','paella-valenciana','crema-catalana'].map(slug => ORIGIN+'/recipes/'+slug+'/')]],
  ['es.md', ['https://www.spain.info/es/agenda/nochevieja/', 'https://www.spain.info/es/top/navidad-madrid/', 'CDC: prevención de atragantamientos (en inglés) ('+cdcChoking+')', ...['tortilla-de-patatas','paella-valenciana','crema-catalana'].map(slug => ORIGIN+'/es/receta/'+slug+'/')]],
  ['recipes/tortilla-de-patatas.md', [fdaEgg]],
  ['es/receta/tortilla-de-patatas.md', ['FDA: seguridad del huevo (160°F, en inglés) ('+fdaEgg+')', 'https://www.fda.gov/food/buy-store-serve-safe-food/seguridad-con-los-huevos']]
];
for (const [file, expected] of sources) {
  const mdFile = join(dist, file);
  if (!existsSync(mdFile)) { failures.push(file + ': missing public Markdown'); continue; }
  const markdown = readFileSync(mdFile, 'utf8');
  for (const snippet of expected) if (!markdown.includes(snippet)) failures.push(file + ': missing editorial citation or localized menu link ' + snippet);
}
if (!failures.length) console.log('PASS bilingual editorial source links and localized labels in public Markdown');

if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
else {
  const imageNote = withoutImage ? `; the required image is left out on ${withoutImage} of ${pages.length} pages because no recipe record holds one` : '';
  console.log(`PASS Recipe JSON-LD: ${pages.length} recipe pages (${es.length} recipes in English and Spanish) with one valid Recipe object each (required name equal to the visible h1, description, yield, category and cuisine, ${ingredientLines} ingredient lines and ${stepItems} HowToStep items that all equal the visible lists, every stated time equal to the page's own facts, each keyword listed once and taken only from the recipe's own title and tags with none repeating the cuisine or category, no ratings, reviews, nutrition or publish date)${imageNote}; no other page carries a Recipe object; ten deliberate breakages of a built page were each rejected.`);
}
