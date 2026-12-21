# IMP-12 words: Recipe structured data on originespana.com

HOLD: owner word approval. Nothing on this sheet is live.

Branch `zc/imp-12-recipe-schema`, cut from `main` (`c269c92`) on 2026-12-19. Draft pull request only.

This sheet lists every changed line that a visitor or a search result could read. **No visible word on any page changes.** On all 27 built HTML pages the markup outside the JSON-LD `<script>` elements is byte-identical to `main`. The only change is inside the Recipe JSON-LD on 11 recipe pages. The Markdown mirrors, `llms.txt`, `sitemap.xml` and `robots.txt` are byte-identical to `main`.

## 1. Recipe `keywords` (structured data on 11 recipe pages)

**Template.** `build.mjs` builds each Recipe's `keywords` from the recipe's own data as:

```
"keywords": "{recipe title in the other language}, {tag 1}, {tag 2}, …"
```

The terms are the Spanish title on an English page and the English title on a Spanish page, followed by the recipe's `tags` from `recipes.json`. Nothing is added.

**Change.** On 11 pages the tags repeat the title in lower case, so the same term was listed twice ("Paella Valenciana, paella valenciana, …"). `build.mjs` now keeps each term once. The same rule drops a term that repeats the recipe's cuisine or category and leaves the property out when nothing else is held; neither happens on today's recipes. On the other 9 recipe pages the keywords are unchanged.

**Fact and source, for every row below.** The removed term is an exact repeat, apart from letter case, of the term before it, which is the recipe's own title in the other language (`recipes.json` and `recipes.en.json`). That repeat is the whole reason for the removal. The second half of the rule, dropping a keyword that repeats the cuisine or the category, rests on Google's Recipe structured data guidance, opened 2026-12-19: "Don't use a tag that's actually a `recipeCategory` or `recipeCuisine`" (https://developers.google.com/search/docs/appearance/structured-data/recipe); it removes nothing on today's recipes.

| file | where it shows | old words | new words | the fact and source it rests on |
| --- | --- | --- | --- | --- |
| `dist/recipes/paella-valenciana/index.html` | Recipe JSON-LD, `keywords` | `Paella Valenciana, paella valenciana, arroz, receta tradicional valenciana` | `Paella Valenciana, arroz, receta tradicional valenciana` | `paella valenciana` repeats the first term, the Spanish title |
| `dist/es/receta/paella-valenciana/index.html` | Recipe JSON-LD, `keywords` | `Paella Valenciana, paella valenciana, arroz, receta tradicional valenciana` | `Paella Valenciana, arroz, receta tradicional valenciana` | `paella valenciana` repeats the first term, the English title |
| `dist/recipes/tortilla-de-patatas/index.html` | Recipe JSON-LD, `keywords` | `Tortilla de Patatas, tortilla de patatas, tortilla española, receta con cebolla` | `Tortilla de Patatas, tortilla española, receta con cebolla` | `tortilla de patatas` repeats the first term, the Spanish title |
| `dist/recipes/gazpacho-andaluz/index.html` | Recipe JSON-LD, `keywords` | `Gazpacho Andaluz, gazpacho andaluz, sopa fría, receta de verano` | `Gazpacho Andaluz, sopa fría, receta de verano` | `gazpacho andaluz` repeats the first term, the Spanish title |
| `dist/recipes/fabada-asturiana/index.html` | Recipe JSON-LD, `keywords` | `Fabada Asturiana, fabada asturiana, fabes, cocido, guiso de invierno` | `Fabada Asturiana, fabes, cocido, guiso de invierno` | `fabada asturiana` repeats the first term, the Spanish title |
| `dist/recipes/salmorejo-cordobes/index.html` | Recipe JSON-LD, `keywords` | `Salmorejo Cordobés, salmorejo cordobés, crema de tomate, receta de córdoba` | `Salmorejo Cordobés, crema de tomate, receta de córdoba` | `salmorejo cordobés` repeats the first term, the Spanish title |
| `dist/recipes/pisto-manchego/index.html` | Recipe JSON-LD, `keywords` | `Pisto Manchego, pisto manchego, verdura, receta manchega` | `Pisto Manchego, verdura, receta manchega` | `pisto manchego` repeats the first term, the Spanish title |
| `dist/es/receta/pisto-manchego/index.html` | Recipe JSON-LD, `keywords` | `Pisto Manchego, pisto manchego, verdura, receta manchega` | `Pisto Manchego, verdura, receta manchega` | `pisto manchego` repeats the first term, the English title |
| `dist/recipes/caldo-gallego/index.html` | Recipe JSON-LD, `keywords` | `Caldo Gallego, caldo gallego, grelos, sopa tradicional` | `Caldo Gallego, grelos, sopa tradicional` | `caldo gallego` repeats the first term, the Spanish title |
| `dist/recipes/crema-catalana/index.html` | Recipe JSON-LD, `keywords` | `Crema Catalana, crema catalana, postre tradicional, crema quemada` | `Crema Catalana, postre tradicional, crema quemada` | `crema catalana` repeats the first term, the Spanish title |
| `dist/es/receta/crema-catalana/index.html` | Recipe JSON-LD, `keywords` | `Crema Catalana, crema catalana, postre tradicional, crema quemada` | `Crema Catalana, postre tradicional, crema quemada` | `crema catalana` repeats the first term, the English title |

**Five rendered examples of the template, before and after**

| page | template rendered on `main` | on this branch |
| --- | --- | --- |
| Paella Valenciana (English) | `Paella Valenciana, paella valenciana, arroz, receta tradicional valenciana` | `Paella Valenciana, arroz, receta tradicional valenciana` |
| Tortilla de Patatas (English) | `Tortilla de Patatas, tortilla de patatas, tortilla española, receta con cebolla` | `Tortilla de Patatas, tortilla española, receta con cebolla` |
| Fabada Asturiana (English) | `Fabada Asturiana, fabada asturiana, fabes, cocido, guiso de invierno` | `Fabada Asturiana, fabes, cocido, guiso de invierno` |
| Pisto Manchego (Spanish) | `Pisto Manchego, pisto manchego, verdura, receta manchega` | `Pisto Manchego, verdura, receta manchega` |
| Fabada Asturiana (Spanish), no repeat in the tags | `Asturian Fabada, fabada asturiana, fabes, cocido, guiso de invierno` | unchanged |

## 2. What does not change

On all 20 recipe pages these properties are identical to `main`: `name` (equals the visible `h1`), `description` (equals the page's meta description), `inLanguage`, `dateModified` (2026-12-14, the date of the site-wide "Last updated" stamp the page shows), `recipeCuisine`, `recipeCategory` (equals the category in the visible kicker), `author` and `publisher` (Organization), `prepTime` (20 pages), `cookTime` (20), `totalTime` (12), `recipeYield` (equals the visible yield), `recipeIngredient` (154 lines, each equal to a visible list line), `recipeInstructions` (92 HowToStep items, each equal to a visible step), and `keywords` on the 9 pages that had no repeat. One Recipe object per page, valid JSON, no duplicate blocks; no other page carries a Recipe object.

## 3. Left out for lack of data

| property | why it is left out |
| --- | --- |
| `image` (**required by Google**) | the repository holds no image of any kind: no recipe record names one and no image file is tracked. A Recipe without an image is not eligible for Google's recipe rich results. Supplying images is a content decision for the owner; nothing is invented here. The test reports the count on every run. |
| `datePublished` | UNKNOWN. No publish date is recorded for any recipe. |
| `nutrition` | the site holds no nutrition analysis |
| `aggregateRating`, `review` | the site holds no ratings or reviews |
| `totalTime` on 8 pages | the recipe has an overnight or minimum wait (4 recipes, 2 languages); the page states prep and cook only and shows no total |

## 4. For the owner to decide (not changed here)

1. **Images.** Adding a recipe image means adding the file and a field to the recipe record. The test already requires the image on any recipe whose record declares one, as an absolute site URL whose file exists in `dist/`.
2. **Edge rewrites.** The zone worker `originespana-seo` (`cloudflare/seo/worker.js`) replaces the `<title>` and the description meta tags on four live recipe URLs (paella valenciana in both languages, tortilla de patatas and gazpacho andaluz in English). The Recipe JSON-LD is built by `build.mjs` and the worker does not touch it, so on those four live URLs the Recipe `description` differs from the live meta description. Not changed: the worker is deployed code.
3. **Time forms.** `cookTime` is `PT00M` on the two no-cook recipes (the page states "Cook: 0 min") and long times are written in minutes (`PT150M`). Both are valid ISO 8601 and equal the page; they are left as they are.
4. **Total shown in rounded hours.** The visible "Total" fact is written in hours rounded to one decimal ("Total: 0.8h" for 15 + 30 minutes), while `totalTime` states the exact minutes (`PT45M`). The JSON-LD equals the page's own prep and cook amounts; the rounded display is a reader-facing wording and is not changed.
