#!/usr/bin/env node
// Origin España — deterministic bilingual static site builder.
// English is the default arrival language (owner directive 2026-09-21); the
// full Spanish experience lives at /es/ with hreflang alternates and a header
// toggle on every page. Zero external dependencies and no analytics in the repo (the zone adds GA4 via Zaraz and Cloudflare Web Analytics),
// deterministic HTML + CITABLE Markdown mirrors + llms.txt output in dist/.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://originespana.com';
const SITE_NAME = 'Origin España';
const SITE_DESC_LLMS = 'Bilingual EN/ES archive of 10 traditional Spanish regional recipes across Valencia, Andalusia, Asturias, Galicia, Catalonia, La Mancha, and Castilla with USDA FSIS safety targets.';
const OPERATOR = 'Oak and Main Developers LLC';
const USDA_TEMP_URL = 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart';
const FDA_ALLERGEN_URL = 'https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/food-allergies';
const UNESCO_MED_URL = 'https://ich.unesco.org/en/RL/mediterranean-diet-00884';

// Pin the publication date so unchanged sources rebuild byte-for-byte on later days.
// Advance this default with a material source release; BUILD_DATE supports reviewed snapshots.
const TODAY = process.env.BUILD_DATE ?? '2026-12-28';
const buildDate = new Date(`${TODAY}T00:00:00Z`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY) || !Number.isFinite(buildDate.getTime()) || buildDate.toISOString().slice(0, 10) !== TODAY) {
  throw new Error('BUILD_DATE must be a valid YYYY-MM-DD calendar date');
}

const es = JSON.parse(readFileSync(new URL('./recipes.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('./recipes.en.json', import.meta.url), 'utf8'));
for (const r of es) {
  r.en = en[r.slug];
  if (!Array.isArray(r.en?.ingredients) || r.en.ingredients.length !== r.ingredients.length || r.en.ingredients.some((line) => !line.trim())) {
    throw new Error('Incomplete English ingredients for ' + r.slug);
  }
}

const REGIONS = [...new Set(es.map((r) => r.region))];

const advanceNotes = {
  'fabada-asturiana': {
    en: 'Soak the beans for 12 hours beforehand and rest the finished stew for at least 30 minutes.',
    es: 'Deja las fabes en remojo 12 horas antes y el guiso en reposo al menos 30 minutos al final.',
  },
  'caldo-gallego': {
    en: 'Soak the beans the night before.',
    es: 'Pon las alubias en remojo la víspera.',
  },
  'crema-catalana': {
    en: 'Chill the custards for at least 3 hours before finishing.',
    es: 'Enfría la crema al menos 3 horas antes de terminarla.',
  },
  'gazpacho-andaluz': {
    en: 'Allow at least 2 hours for chilling before serving.',
    es: 'Deja enfriar el gazpacho al menos 2 horas antes de servir.',
  },
};

const RECIPE_AEO = {
  'alcachofas-guisadas-de-la-abuela': {
    en: {
      staple: 'Fresh trimmed artichoke hearts, sweet smoked pimentón de la Vera, sliced garlic, and diced serrano ham in extra-virgin olive oil.',
      benchmark: 'Pull the clay pot off the heat before stirring in pimentón and flour so the paprika never scorches; simmer covered 35–40 min and rest 10 min.',
      safety: 'Heat braised artichokes and chicken-broth leftovers to 165°F / 74°C before serving; refrigerate leftovers at or below 40°F / 4°C within 2 hours.',
      allergens: 'Check packaged chicken broth, wheat flour, and cured serrano ham labels for wheat/gluten, soy, or sulfite disclosures.',
      faqs: [
        { q: 'Why do you soak trimmed artichokes in lemon water before braising?', a: 'Acidulated lemon water slows enzymatic browning on cut artichoke hearts while you trim the remaining stems and prepare the garlic and jamón sofrito.' },
        { q: 'Why remove the clay pot from the heat before adding pimentón de la Vera?', a: 'Pimentón de la Vera burns within seconds over direct heat and turns bitter; lifting the pot off the burner lets the spice bloom smoothly in warm oil with the flour.' },
        { q: 'What temperature should leftover braised artichokes reach when reheated?', a: 'Reheat leftover braised artichokes and broth to an internal temperature of 165°F (74°C) per USDA FSIS guidelines and chill leftovers at 40°F (4°C) or below within 2 hours.' },
      ],
    },
    es: {
      staple: 'Corazones de alcachofa fresca, pimentón de la Vera dulce, ajo laminado y jamón serrano en aceite de oliva virgen extra.',
      benchmark: 'Aparta la cazuela del fuego antes de añadir el pimentón y la harina para evitar que amarguen; cuece tapado 35–40 min y reposa 10 min.',
      safety: 'Recalienta el guiso y el caldo de pollo a 165°F / 74°C (USDA FSIS); refrigera las sobras a 40°F / 4°C o menos antes de 2 horas.',
      allergens: 'Revisa las etiquetas del caldo comercial, la harina de trigo y el jamón curado por gluten, soja o aditivos declarados.',
      faqs: [
        { q: '¿Por qué se sumergen las alcachofas limpias en agua con limón?', a: 'El agua con limón frena la oxidación de los corazones recién cortados mientras terminas de limpiar el resto y preparas el sofrito de ajo y jamón.' },
        { q: '¿Por qué se aparta la cazuela antes de añadir el pimentón de la Vera?', a: 'El pimentón se quema en segundos al fuego directo y amarga el guiso; retirar la cazuela permite disolverlo junto a la harina en el aceite templado.' },
        { q: '¿A qué temperatura se deben recalentar las alcachofas guisadas?', a: 'Recalienta los guisos y caldos sobrantes hasta alcanzar 165°F (74°C) en el centro según la guía USDA FSIS y guarda las sobras a 40°F (4°C) o menos.' },
      ],
    },
  },
  'paella-valenciana': {
    en: {
      staple: '400 g Bomba (or Senia) short-grain rice, 600 g chicken, 400 g rabbit, garrofón butter beans, flat green beans (ferraura), toasted saffron, and zero chorizo.',
      benchmark: 'Brown poultry and rabbit thoroughly, simmer broth 15 min, spread rice in a cross without stirring (8 min high, 10 min low), then flash 30–60 s for toasted socarrat.',
      safety: 'Cook chicken and rabbit pieces to a USDA FSIS minimum internal temperature of 165°F / 74°C; reheat leftovers to 165°F / 74°C and chill within 2 hours.',
      allergens: 'Traditional Paella Valenciana contains no dairy, eggs, wheat, or shellfish; confirm salt-cured seasoning or stock packets if not using plain water.',
      faqs: [
        { q: 'What goes in authentic Paella Valenciana?', a: 'Authentic Valencia paella uses Bomba or Senia short-grain rice, seared chicken and rabbit, flat green beans (ferraura), garrofón beans, grated tomato, sweet paprika, saffron, olive oil, water, and rosemary—never chorizo.' },
        { q: 'What rice is used for traditional Spanish paella?', a: 'Valencia cooks use absorbent short-grain round varieties—Bomba or Senia—that drink roughly three times their volume in sofrito broth without splitting or turning mushy.' },
        { q: 'What is socarrat and what internal temperature must paella chicken reach?', a: 'Socarrat is the lightly caramelized toasted rice crust formed in the final 30–60 seconds on high heat; verify chicken pieces reach 165°F (74°C) per USDA FSIS before resting.' },
      ],
    },
    es: {
      staple: '400 g de arroz bomba (o senia), 600 g de pollo, 400 g de conejo, garrofón, judía verde plana (ferraura), azafrán tostado y sin chorizo.',
      benchmark: 'Dora bien el pollo y el conejo, hierve el caldo 15 min, reparte el arroz sin remover (8 min fuerte, 10 min suave) y tuesta el socarrat 30–60 s.',
      safety: 'Cocina el pollo y el conejo hasta un mínimo interno de 165°F / 74°C (USDA FSIS); recalienta las sobras a 165°F / 74°C y refrigera antes de 2 horas.',
      allergens: 'La paella valenciana tradicional no lleva lácteos, huevo, gluten ni marisco; revisa siempre la etiqueta si empleas caldos preparados en lugar de agua.',
      faqs: [
        { q: '¿Qué lleva la paella valenciana de verdad?', a: 'Arroz bomba o senia, pollo, conejo, judía verde plana, garrofón, tomate rallado, azafrán, aceite de oliva, pimentón dulce, agua y romero. El chorizo no forma parte de la receta tradicional.' },
        { q: '¿Qué arroz se usa para la paella valenciana?', a: 'Variedades redondas de grano corto como arroz bomba o senia, capaces de absorber cerca del triple de caldo sin pasarse ni abrirse.' },
        { q: '¿Qué es el socarrat y qué temperatura interna debe alcanzar el pollo?', a: 'El socarrat es la fina capa tostada de arroz que se forma en el fondo los últimos 30–60 segundos; comprueba que el pollo alcance 165°F (74°C) según USDA FSIS.' },
      ],
    },
  },
  'tortilla-de-patatas': {
    en: {
      staple: '700 g frying potatoes, 1 medium onion, 5 large eggs, mild or virgin olive oil, and coarse salt.',
      benchmark: 'Confit thinly sliced potatoes and onion slowly in olive oil for 20–25 min without browning, rest 10 min in beaten salted eggs, then set and flip once; verify the center reaches 160°F (71°C).',
      safety: 'The default is a center measured at 160°F (71°C). For the traditional softer, undercooked preparation, use pasteurized shell eggs or pasteurized egg products; pasteurization reduces risk but does not eliminate it. Fully cook for higher-risk diners.',
      allergens: 'Contains eggs; naturally gluten-free and dairy-free when cooked in pure olive oil.',
      faqs: [
        { q: 'Does traditional Spanish tortilla de patatas include onion?', a: 'Both versions exist across Spain, and Origin España documents the widely preferred Castilian home style with slowly confited onion for balanced sweetness.' },
        { q: 'Why rest the hot potatoes in beaten egg for 10 minutes before cooking?', a: 'Resting the drained confited potatoes and onion in salted beaten eggs lets the starch absorb egg evenly so the tortilla holds a cohesive slice after flipping.' },
        { q: 'How do you handle egg safety in a juicy Spanish potato tortilla?', a: 'The default is a center measured at 160°F (71°C). For the traditional softer, undercooked preparation, use pasteurized shell eggs or pasteurized egg products; pasteurization reduces risk but does not eliminate it. Fully cook for higher-risk diners.' },
      ],
    },
    es: {
      staple: '700 g de patatas para freír, 1 cebolla mediana, 5 huevos grandes, aceite de oliva suave o virgen y sal gorda.',
      benchmark: 'Confita patata y cebolla en aceite a fuego medio-bajo 20–25 min sin dorar, reposa 10 min en huevo batido y cuaja dando una vuelta limpia con plato y comprueba que el centro alcance 71°C (160°F).',
      safety: 'La preparación por defecto alcanza 71°C (160°F) en el centro, medidos con termómetro. Para la versión tradicional más jugosa y poco cuajada, utiliza huevos con cáscara pasteurizados u ovoproductos pasteurizados; la pasteurización reduce el riesgo, pero no lo elimina. Cocina completamente para personas de mayor riesgo.',
      allergens: 'Contiene huevo; receta naturalmente sin gluten ni lácteos al emplear solo aceite de oliva.',
      faqs: [
        { q: '¿Lleva cebolla la tortilla de patatas tradicional?', a: 'Existen versiones con y sin cebolla en toda España; en Origin España recogemos la receta clásica casera con cebolla confitada lentamente junto a la patata.' },
        { q: '¿Por qué conviene reposar la mezcla de patata y huevo 10 minutos?', a: 'El reposo permite que la patata tibia absorba el huevo batido y ligue mejor la tortilla antes de entrar en la sartén.' },
        { q: '¿Qué precaución alimentaria requiere el huevo en una tortilla jugosa?', a: 'La preparación por defecto alcanza 71°C (160°F) en el centro, medidos con termómetro. Para la versión tradicional más jugosa y poco cuajada, utiliza huevos con cáscara pasteurizados u ovoproductos pasteurizados; la pasteurización reduce el riesgo, pero no lo elimina. Cocina completamente para personas de mayor riesgo.' },
      ],
    },
  },
  'gazpacho-andaluz': {
    en: {
      staple: '1 kg very ripe summer tomatoes, cucumber, Italian green pepper, 100 g crustless day-old bread, 100 ml extra-virgin olive oil, wine vinegar, and optional garlic.',
      benchmark: 'Blend raw vegetables, soaked bread, vinegar, and salt 2–3 min until smooth, drizzle olive oil in while running to emulsify, strain fine, and chill at least 2 hours.',
      safety: 'No cooking step: wash all raw produce thoroughly under running water and keep finished gazpacho refrigerated at or below 40°F / 4°C.',
      allergens: 'Contains wheat/gluten from day-old bread (omit bread or verify certified gluten-free bread if required) and wine vinegar sulfites.',
      faqs: [
        { q: 'What distinguishes Andalusian Gazpacho from Cordoban Salmorejo?', a: 'Andalusian gazpacho blends tomatoes with cucumber, green pepper, water-soaked bread, vinegar, and olive oil into a lighter chilled soup; salmorejo omits cucumber and pepper and uses double the bread.' },
        { q: 'Why drizzle the extra-virgin olive oil at the end of blending?', a: 'Streaming olive oil slowly into the running blender forms a stable glossy emulsion that suspends tomato juices and prevents separation in the refrigerator.' },
        { q: 'How cold should gazpacho be stored since it is uncooked?', a: 'Wash raw tomatoes, cucumber, and pepper under running water before chopping, chill gazpacho at 40°F (4°C) or below for at least 2 hours, and avoid leaving it above 40°F past 2 hours.' },
      ],
    },
    es: {
      staple: '1 kg de tomates muy maduros, pepino, pimiento verde italiano, 100 g de miga de pan del día anterior, 100 ml de aceite de oliva virgen extra y vinagre de vino.',
      benchmark: 'Tritura verdura, pan remojado, sal y vinagre 2–3 min, emulsiona con aceite en hilo fino, pasa por colador fino y refrigera al menos 2 horas.',
      safety: 'Sin cocción: lava bien toda la verdura bajo el grifo antes de cortar y conserva el gazpacho refrigerado a 40°F / 4°C o menos.',
      allergens: 'Contiene trigo/gluten por la miga de pan y posibles sulfitos del vinagre de vino; revisa etiquetas si adaptas la receta.',
      faqs: [
        { q: '¿Qué diferencia hay entre el gazpacho andaluz y el salmorejo cordobés?', a: 'El gazpacho lleva pepino, pimiento verde y menos pan para una textura más ligera; el salmorejo es cordobés, más espeso y solo usa tomate, pan, aceite, vinagre y sal.' },
        { q: '¿Por qué se añade el aceite de oliva al final con la batidora en marcha?', a: 'Añadir el aceite en hilo fino emulsiona la sopa fría, aporta brillo y evita que el agua del tomate se separe al enfriar.' },
        { q: '¿Cómo conservar con seguridad el gazpacho al ser una sopa cruda?', a: 'Lava tomate, pepino y pimiento bajo agua corriente antes de triturar y mantén el gazpacho siempre refrigerado a 40°F (4°C) o menos.' },
      ],
    },
  },
  'fabada-asturiana': {
    en: {
      staple: '500 g large white Asturian fabes, compango (2 Asturian chorizos, 2 morcillas blood sausages, 300 g lacón cured pork shoulder), onion, garlic, and bay leaf.',
      benchmark: 'Soak fabes 12 hours in cold water, simmer gently 2–2.5 hours shaking the pot instead of stirring, add cold-water splashes (asustar), and rest 30 min.',
      safety: 'Cook ground sausages (chorizo/morcilla) to 160°F / 71°C and whole pork cuts (lacón) to 145°F / 63°C + 3 min rest; reheat leftover fabada to 165°F / 74°C.',
      allergens: 'Inspect packaged chorizo, morcilla, and cured pork labels carefully for dairy/milk proteins, soy, gluten binders, or sulfite preservatives.',
      faqs: [
        { q: 'Why should you shake the pot instead of stirring Asturian Fabada with a spoon?', a: 'Thin-skinned Asturian fabes split easily against a spoon; gently swirling the pot by its handles keeps the beans whole while starch thickens the compango broth.' },
        { q: 'What is "asustar las fabes" during a two-hour simmer?', a: 'Adding small splashes of cold water briefly interrupts the boil (shocking the beans), which keeps the skins intact and promotes creamy interiors.' },
        { q: 'What USDA FSIS temperatures apply to fabada compango and next-day leftovers?', a: 'Verify pork sausages reach 160°F (71°C) and whole pork shoulder reaches 145°F (63°C) with a 3-minute rest; bring refrigerated next-day fabada to 165°F (74°C).' },
      ],
    },
    es: {
      staple: '500 g de fabes asturianas, compango (2 chorizos asturianos, 2 morcillas asturianas y 300 g de lacón), cebolla, ajo y laurel.',
      benchmark: 'Remoja las fabes 12 horas en agua fría, cuece 2–2,5 horas a fuego mínimo meneando la cazuela sin cuchara, asusta con agua fría y reposa 30 min.',
      safety: 'Cocina embutidos picados (chorizo y morcilla) a 160°F / 71°C y piezas de cerdo (lacón) a 145°F / 63°C + 3 min de reposo; recalienta sobras a 165°F / 74°C.',
      allergens: 'Revisa las etiquetas de chorizo, morcilla y lacón envasados por trazas de leche, soja, gluten o sulfitos.',
      faqs: [
        { q: '¿Por qué no se remueve la fabada asturiana con cuchara?', a: 'La piel fina de la faba asturiana se rompe fácilmente con la cuchara; mover la cazuela en vaivén por las asas mantiene las fabes enteras y liga el caldo.' },
        { q: '¿Para qué sirve "asustar" las fabes con agua fría?', a: 'Añadir pequeños chorros de agua fría corta brevemente el hervor y ayuda a que las fabes queden mantecosas sin despellejarse.' },
        { q: '¿Qué temperaturas USDA FSIS aplican al compango y a la fabada recalentada?', a: 'Comprueba 160°F (71°C) en embutidos picados, 145°F (63°C) más 3 minutos de reposo en cerdo entero y 165°F (74°C) al recalentar la fabada al día siguiente.' },
      ],
    },
  },
  'salmorejo-cordobes': {
    en: {
      staple: '800 g ripe plum tomatoes, 200 g telera or day-old bread crumb, 120 ml extra-virgin olive oil, Montilla or wine vinegar, topped with serrano ham and hard-boiled egg.',
      benchmark: 'Blend tomatoes smooth, soak bread 10 min in the puree, blend thick, then stream in olive oil until pale and spoon-standing before chilling thoroughly.',
      safety: 'Keep uncooked tomato-bread cream at or below 40°F / 4°C; ensure topping eggs are fully hard-boiled (160°F / 71°C yolk set) and chilled promptly.',
      allergens: 'Contains wheat/gluten (bread) and egg (topping); inspect cured serrano ham and Montilla vinegar labels for sulfites or cross-contact.',
      faqs: [
        { q: 'How thick should authentic Cordoban Salmorejo be?', a: 'Traditional Cordoban salmorejo uses 200 g bread per 800 g plum tomatoes and 120 ml extra-virgin olive oil so the emulsified cream holds a spoon upright.' },
        { q: 'Why does Salmorejo exclude cucumber and green pepper?', a: 'Unlike Andalusian gazpacho, Cordoban salmorejo relies strictly on ripe plum tomato, bread, olive oil, vinegar, and salt so the emulsion stays dense and velvety.' },
        { q: 'What food-safety steps apply to Salmorejo and its toppings?', a: 'Wash plum tomatoes under running water before blending, cook garnish eggs completely hard-boiled (160°F / 71°C), and store salmorejo at 40°F (4°C) or below.' },
      ],
    },
    es: {
      staple: '800 g de tomates pera muy maduros, 200 g de pan de telera o miga del día anterior, 120 ml de aceite de oliva virgen extra, vinagre de Montilla, jamón serrano y huevo duro.',
      benchmark: 'Tritura el tomate, empapa el pan 10 min, bate hasta crema densa y añade el aceite en hilo fino hasta aclarar el tono y sostener la cuchara.',
      safety: 'Conserva la crema fría a 40°F / 4°C o menos; cuece el huevo duro completamente (160°F / 71°C) y refrigera rápido.',
      allergens: 'Contiene trigo/gluten (pan) y huevo (guarnición); comprueba etiquetas de jamón curado y vinagre de Montilla.',
      faqs: [
        { q: '¿Qué espesor debe tener el salmorejo cordobés auténtico?', a: 'Con 200 g de pan por cada 800 g de tomate pera y 120 ml de aceite de oliva virgen extra, el salmorejo emulsionado debe sostener una cuchara de pie.' },
        { q: '¿Por qué el salmorejo no lleva pepino ni pimiento?', a: 'A diferencia del gazpacho andaluz, el salmorejo cordobés prescinde de pepino y pimiento para mantener una crema densa coronada con jamón y huevo duro.' },
        { q: '¿Qué medidas de seguridad alimentaria requiere el salmorejo?', a: 'Lava bien los tomates antes de triturar, cuece completamente el huevo duro de la guarnición (160°F / 71°C) y guarda el salmorejo a 40°F (4°C) o menos.' },
      ],
    },
  },
  'pisto-manchego': {
    en: {
      staple: 'Evenly small-diced onion, green peppers, zucchini, and 4 grated ripe tomatoes cooked slowly in extra-virgin olive oil and topped with fried eggs.',
      benchmark: 'Sweat each vegetable sequentially (onion 8 min, green pepper 10 min, zucchini 10 min), then reduce grated tomato uncovered 25–30 min until concentrated.',
      safety: 'USDA FSIS sets 160°F / 71°C for cooked egg dishes and 165°F / 74°C for reheating cooked vegetable stews; chill leftover pisto at or below 40°F / 4°C.',
      allergens: 'Naturally dairy-free and gluten-free without bread; contains egg when served with traditional fried eggs on top.',
      faqs: [
        { q: 'Why are vegetables added sequentially in Pisto Manchego instead of all at once?', a: 'Onions, green peppers, zucchini, and grated tomato release water at different rates; staggering them prevents steaming and builds deep, sweet pan-cooked body.' },
        { q: 'Why cook the grated tomato uncovered for 25–30 minutes?', a: 'Simmering uncovered evaporates excess tomato water so the pisto concentrates into a rich sauce that holds cleanly beneath a fried egg or over bread.' },
        { q: 'Can Pisto Manchego be refrigerated and reheated the next day?', a: 'Yes—cool cooked pisto into shallow containers at 40°F (4°C) or below within 2 hours and reheat leftovers to 165°F (74°C) before topping with freshly cooked eggs.' },
      ],
    },
    es: {
      staple: 'Cebolla, pimientos verdes y calabacín cortados en dados pequeños iguales con 4 tomates maduros rallados en aceite de oliva virgen extra y huevos fritos.',
      benchmark: 'Pocha las verduras por orden (cebolla 8 min, pimiento 10 min, calabacín 10 min) y reduce el tomate rallado destapado 25–30 min hasta evaporar el agua.',
      safety: 'USDA FSIS fija 160°F / 71°C para huevos cocinados y 165°F / 74°C al recalentar guisos; refrigera las sobras a 40°F / 4°C o menos.',
      allergens: 'Sin lácteos ni gluten si se sirve sin pan; contiene huevo cuando se acompaña de huevos fritos.',
      faqs: [
        { q: '¿Por qué se añaden las verduras por orden en el pisto manchego?', a: 'Cada verdura tiene un punto distinto de cocción y humedad; escalonarlas evita que cuezan al vapor y concentra el sabor del sofrito.' },
        { q: '¿Por qué debe cocerse el tomate rallado sin tapa?', a: 'Cocer destapado 25–30 minutos evapora el agua del tomate y deja un pisto meloso con cuerpo, perfecto para acompañar con huevo frito.' },
        { q: '¿Se puede guardar el pisto manchego para el día siguiente?', a: 'Sí: refrigéralo a 40°F (4°C) o menos antes de 2 horas y recaliéntalo a 165°F (74°C) según USDA FSIS antes de servir.' },
      ],
    },
  },
  'caldo-gallego': {
    en: {
      staple: '300 g soaked white beans, ham bone or pork mask, 150 g Galician unto pork fat, turnip greens (grelos or nabizas), 3 hand-cracked potatoes, and optional cooking chorizo.',
      benchmark: 'Soak beans overnight, simmer base 90 min on low with cold-water shocks, then add hand-cracked potatoes (chascadas) and grelos for 25 min to naturally thicken the broth.',
      safety: 'Cook pork cuts to 145°F / 63°C + 3 min rest, optional ground chorizo to 160°F / 71°C, and bring reheated soup to 165°F / 74°C per USDA FSIS.',
      allergens: 'Check packaged ham bone, unto, and cooking chorizo labels for milk proteins, soy, gluten binders, or sulfites; naturally gluten-free without bread.',
      faqs: [
        { q: 'Why are potatoes cracked (chascadas) instead of cleanly sliced in Caldo Gallego?', a: 'Tearing the potato partway through a knife cut exposes rough starchy surfaces that dissolve into the simmering bean broth and thicken it naturally.' },
        { q: 'What is Galician unto and what role does it play in Caldo Gallego?', a: 'Unto is aged, lightly cured pork leaf lard traditional to Galicia that infuses the bean and turnip-green broth with deep savory aroma before being removed at service.' },
        { q: 'What temperature should reheated Caldo Gallego reach?', a: 'Bring refrigerated Caldo Gallego to a rolling simmer reaching 165°F (74°C) per USDA FSIS food-safety guidelines and chill leftovers at 40°F (4°C) or below within 2 hours.' },
      ],
    },
    es: {
      staple: '300 g de alubias blancas remojadas, hueso de jamón o careta, 150 g de unto gallego, grelos o nabizas, 3 patatas cascadas y chorizo opcional.',
      benchmark: 'Remoja las alubias la víspera, cuece la base 90 min a fuego lento y añade las patatas cascadas y los grelos 25 min para espesar el caldo.',
      safety: 'Cocina piezas de cerdo a 145°F / 63°C + 3 min de reposo, chorizo picado a 160°F / 71°C y recalienta el caldo a 165°F / 74°C (USDA FSIS).',
      allergens: 'Comprueba las etiquetas del hueso salado, unto y chorizo envasado por leche, soja, gluten o sulfitos.',
      faqs: [
        { q: '¿Por qué se cascan las patatas en vez de cortarlas limpias en el caldo gallego?', a: 'Al cascar la patata la superficie irregular libera almidón durante los últimos 25 minutos y espesa el caldo sin añadir harinas.' },
        { q: '¿Qué aporta el unto gallego al caldo tradicional?', a: 'El unto es manteca de cerdo curada típica de Galicia que perfuma las alubias y los grelos durante la cocción lenta y se retira antes de servir.' },
        { q: '¿A qué temperatura se recalienta el caldo gallego sobrante?', a: 'Recalienta el caldo gallego hasta alcanzar 165°F (74°C) según la guía USDA FSIS y conserva las sobras a 40°F (4°C) o menos.' },
      ],
    },
  },
  'escalivada-catalana': {
    en: {
      staple: '3 whole red roasting peppers, 2 eggplants, 2 onions, and 2 ripe tomatoes roasted at 220°C and dressed solely with extra-virgin olive oil and salt.',
      benchmark: 'Roast whole vegetables until blistered (peppers/eggplant 35–40 min, onions/tomatoes last 20 min), sweat covered 15 min, and peel dry by hand—never under tap water.',
      safety: 'Refrigerate roasted vegetables dressed in olive oil at or below 40°F / 4°C within 2 hours; never hold oil-coated roasted vegetables at room temperature overnight.',
      allergens: 'Naturally vegan, gluten-free, dairy-free, and egg-free unless garnished optionally with anchovies (fish allergen).',
      faqs: [
        { q: 'Why should you never rinse Catalan Escalivada under tap water while peeling?', a: 'Running water washes away the smoky roasted juices and sweet charred sugars concentrated under the blistered skins; sweating covered for 15 minutes loosens the peel dry.' },
        { q: 'Why do onions and tomatoes enter the 220°C oven after the peppers and eggplants?', a: 'Whole red peppers and eggplants need 35–40 minutes to turn silky inside, while onions and ripe tomatoes soften in the final 20 minutes without collapsing.' },
        { q: 'How should leftover olive-oil dressed Escalivada be stored safely?', a: 'Cool and refrigerate roasted vegetables dressed in olive oil at 40°F (4°C) or below within 2 hours and consume within 3–4 days per USDA cold-storage safety rules.' },
      ],
    },
    es: {
      staple: '3 pimientos rojos de asar, 2 berenjenas, 2 cebollas y 2 tomates maduros asados enteros a 220°C y aliñados solo con aceite de oliva virgen extra y sal.',
      benchmark: 'Asa entero a 220°C (pimientos y berenjenas 35–40 min; cebollas y tomates últimos 20 min), suda tapado 15 min y pela a mano sin agua del grifo.',
      safety: 'Refrigera las verduras asadas con aceite de oliva a 40°F / 4°C o menos antes de 2 horas; nunca las dejes fuera de la nevera toda la noche.',
      allergens: 'Receta sin gluten, lácteos ni huevo; si añades anchoas al servir, ten en cuenta el alérgeno de pescado.',
      faqs: [
        { q: '¿Por qué nunca se pela la escalivada catalana bajo el grifo?', a: 'El agua corriente arrastra los jugos dulces y el aroma tostado del asado; dejar sudar las verduras tapadas 15 minutos basta para pelarlas en seco.' },
        { q: '¿Por qué entran más tarde las cebollas y los tomates al horno a 220°C?', a: 'Pimientos y berenjenas necesitan 35–40 minutos para quedar tiernos, mientras cebollas y tomates se asan en los últimos 20 minutos sin deshacerse.' },
        { q: '¿Cómo conservar la escalivada aliñada con aceite de oliva?', a: 'Guárdala refrigerada a 40°F (4°C) o menos antes de que pasen 2 horas tras el templado para mantenerla segura durante 3–4 días.' },
      ],
    },
  },
  'crema-catalana': {
    en: {
      staple: '1 litre whole milk infused with cinnamon stick and lemon zest, thickened with 6 egg yolks, 150 g sugar, and 40 g cornstarch, finished with burnt sugar crust.',
      benchmark: 'Steep hot spiced milk 10 min, temper into yolks and cornstarch, cook 5–7 min stirring constantly without boiling, chill at least 3 hours, and caramelize sugar just before serving.',
      safety: 'Cook egg-yolk custard to a USDA FSIS minimum internal temperature of 160°F / 71°C without curdling, then refrigerate promptly at or below 40°F / 4°C.',
      allergens: 'Contains milk/dairy and eggs; uses pure cornstarch (naturally wheat-free—verify certified gluten-free cornstarch if required).',
      faqs: [
        { q: 'How does Catalan Crema Catalana differ from French Crème Brûlée?', a: 'Crema Catalana cooks on the stovetop with whole milk, cinnamon, lemon peel, egg yolks, and cornstarch—never heavy cream baked in a water bath—for a lighter, clean-slicing custard.' },
        { q: 'Why does Crema Catalana use cornstarch instead of flour or gelatin?', a: 'Cornstarch sets with egg yolks over gentle stovetop heat so the chilled custard slices cleanly without a rubbery bounce or floury aftertaste.' },
        { q: 'What internal temperature makes stovetop Crema Catalana safe without scrambling the yolks?', a: 'Stir continuously over medium heat until the custard thickens and reaches 160°F (71°C) per USDA FSIS egg-dish guidance without boiling, then chill at 40°F (4°C) or below for at least 3 hours.' },
      ],
    },
    es: {
      staple: '1 litro de leche entera infusionada con rama de canela y piel de limón, ligada con 6 yemas, 150 g de azúcar y 40 g de maicena, con costra de azúcar quemado.',
      benchmark: 'Infusiona la leche 10 min, mezcla con yemas y maicena, espesa 5–7 min sin hervir, enfría al menos 3 horas y quema el azúcar al momento de servir.',
      safety: 'Cocina la crema de yemas hasta alcanzar 160°F / 71°C (USDA FSIS) sin que hierva ni corte, y refrigera de inmediato a 40°F / 4°C o menos.',
      allergens: 'Contiene leche/lácteos y huevo; emplea maicena de maíz (comprueba certificación sin gluten si es necesario).',
      faqs: [
        { q: '¿En qué se diferencia la crema catalana de la crème brûlée francesa?', a: 'La crema catalana se cuece al fuego con leche entera, canela, piel de limón, yemas y maicena, sin nata ni baño María al horno.' },
        { q: '¿Por qué lleva maicena en vez de harina o gelatina?', a: 'La maicena y las yemas dan una textura fina que se corta limpia con la cuchara, sin sabor a harina ni elasticidad de gelatina.' },
        { q: '¿A qué temperatura interna es segura la crema catalana sin cuajar las yemas?', a: 'Remueve sin parar a fuego medio hasta espesar y alcanzar 160°F (71°C) según la guía USDA FSIS sin llegar a hervir, y enfría a 40°F (4°C) o menos al menos 3 horas.' },
      ],
    },
  },
};

const HUB_FAQS = {
  en: [
    {
      q: 'Why does authentic Valencia Paella Valenciana exclude chorizo?',
      a: 'Traditional Valencia paella builds flavor from seared chicken and rabbit, garrofón butter beans, flat green beans, grated tomato, sweet paprika, saffron, and Bomba or Senia rice cooked over a single pan sofrito—smoked pork chorizo overwhelms the saffron and belongs to northern Spanish stews like Asturian fabada.',
    },
    {
      q: 'What is the difference between Andalusian Gazpacho and Cordoban Salmorejo?',
      a: 'Andalusian gazpacho blends ripe tomatoes with cucumber, green pepper, water-soaked bread, vinegar, and extra-virgin olive oil into a pourable chilled soup, whereas Cordoban salmorejo omits cucumber and pepper and doubles the bread to create a spoon-standing emulsion topped with serrano ham and hard-boiled egg.',
    },
    {
      q: 'Which USDA FSIS internal temperatures apply to Spanish meat, egg, and leftover dishes?',
      a: 'Verify poultry in paella and all reheated Spanish stews reach 165°F (74°C), egg dishes like tortilla de patatas or crema catalana and ground sausages like chorizo reach 160°F (71°C), and whole pork cuts such as lacón reach 145°F (63°C) with a 3-minute rest.',
    },
  ],
  es: [
    {
      q: '¿Por qué la paella valenciana auténtica no lleva chorizo?',
      a: 'La paella valenciana construye su sabor con pollo y conejo bien dorados, garrofón, judía verde plana, tomate rallado, pimentón dulce, azafrán y arroz bomba o senia; el chorizo ahumado tapa el azafrán y pertenece a guisos del norte como la fabada asturiana.',
    },
    {
      q: '¿Qué diferencia hay entre el gazpacho andaluz y el salmorejo cordobés?',
      a: 'El gazpacho andaluz combina tomate maduro, pepino, pimiento verde, pan remojado, vinagre y aceite de oliva en una sopa fría ligera, mientras el salmorejo cordobés prescinde de pepino y pimiento y usa más pan para lograr una crema densa servida con jamón serrano y huevo duro.',
    },
    {
      q: '¿Qué temperaturas internas USDA FSIS aplican a carnes, huevos y sobras españolas?',
      a: 'Comprueba 165°F (74°C) en aves y recalentado de guisos, 160°F (71°C) en platos con huevo como tortilla o crema catalana y en embutidos picados como el chorizo, y 145°F (63°C) más 3 minutos de reposo en piezas enteras de cerdo como el lacón.',
    },
  ],
};

function timeSummary(L, r) {
  const note = advanceNotes[r.slug]?.[L.lang];
  if (!note) return `${num(total(r) / 60)}${L.hours}`;
  return L.lang === 'en'
    ? `${total(r)} min prep + cook. ${note}`
    : `${total(r)} min de preparación y cocción. ${note}`;
}

const T = {
  en: {
    lang: 'en', site: 'Origin España',
    tag: "Traditional Spanish cooking, from grandma's recipe to your table",
    kicker: 'Recipes of a lifetime', home: 'Home', recipes: 'Recipes', all: 'All recipes',
    regions: 'Regions', ingredients: 'Ingredients', method: 'Method', grandma: "Grandma's note",
    prep: 'Prep', cook: 'Cook', total: 'Total', servings: 'servings', hours: 'h',
    search: 'Search recipes', searchNav: 'Search',
    searchBody: 'Filter all 10 published traditional Spanish recipes locally in your browser by keyword, region, or category. Your search text stays in your browser.',
    goIndex: 'Go to the index →',
    nf: '404 — This page got burnt',
    nfBody: 'Like a clove of garlic left too long on the fire. Head back to the home page or the recipe index.',
    fundamentals: 'Essential recipes', byRegion: 'By region',
    count: (n, rg) => `${n} traditional recipes from ${rg} regions`,
    switch: 'Español', locale: 'en_EN', cuisine: 'Spanish',
    descHome: 'Authentic recipes from all over Spain: rice dishes, stews, tortillas and desserts, explained step by step.',
    descList: 'Complete index of traditional Spanish recipes: by region, category and cooking time.',
    descSearch: 'Search traditional Spanish recipes by region, category, or pantry ingredient.',
  },
  es: {
    lang: 'es', site: 'Origin España',
    tag: 'Cocina tradicional española, de la receta de la abuela a tu mesa',
    kicker: 'Recetas de toda la vida', home: 'Inicio', recipes: 'Recetas', all: 'Todas las recetas',
    regions: 'Regiones', ingredients: 'Ingredientes', method: 'Elaboración', grandma: 'Nota de la abuela',
    prep: 'Preparación', cook: 'Cocción', total: 'Total', servings: 'raciones', hours: ' h',
    search: 'Buscar recetas', searchNav: 'Buscar',
    searchBody: 'Filtra las 10 recetas tradicionales españolas publicadas directamente en tu navegador por ingrediente, región o categoría. El texto de tu búsqueda se queda en tu navegador.',
    goIndex: 'Ir al índice →',
    nf: '404 — Esta página se nos ha quemado',
    nfBody: 'Como un ajo pasado de fuego. Vuelve al inicio o al índice de recetas.',
    fundamentals: 'Recetas fundamentales', byRegion: 'Por región',
    count: (n, rg) => `${n} recetas tradicionales, de ${rg} regiones`,
    switch: 'English', locale: 'es_ES', cuisine: 'Española',
    descHome: 'Recetas auténticas de toda España: arroces, guisos, tortillas y postres, explicados paso a paso.',
    descList: 'Índice completo de recetas tradicionales españolas: por región, categoría y tiempo de cocción.',
    descSearch: 'Buscador local de recetas tradicionales españolas por región, categoría o ingrediente.',
  },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = (m) => `PT${String(m).padStart(2, '0')}M`;
const total = (r) => r.prepMinutes + r.cookMinutes;
const num = (n) => Math.round(n * 10) / 10;
// Google's Recipe guidance: "Don't use a tag that's actually a recipeCategory
// or recipeCuisine." The keyword list is the recipe's name in the other
// language plus its tags. A term that repeats the cuisine or the category is
// dropped, a term that appears twice is kept once, and the property is left
// out when nothing else is held.
const recipeKeywords = (terms, facets) => {
  const seen = new Set(facets.map((facet) => String(facet).trim().toLowerCase()));
  const kept = [];
  for (const term of terms) {
    const key = String(term).trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(String(term).trim());
  }
  return kept.length ? { keywords: kept.join(', ') } : {};
};
const jsonLdTag = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/<\//g, '<\\/')}</script>`;

const CSS = `:root{--ink:#2b2118;--cream:#faf6ef;--paper:#fff;--terra:#a34a2a;--olive:#5c6b3f;--line:#e7ddcd;--soft:#6f6353}*{margin:0;padding:0;box-sizing:border-box}body{font:17px/1.65 Georgia,'Iowan Old Style','Times New Roman',serif;color:var(--ink);background:var(--cream)}a{color:var(--terra);text-decoration:none}a:hover{text-decoration:underline}.wrap{max-width:880px;margin:0 auto;padding:0 20px}header.site{border-bottom:2px solid var(--ink);background:var(--paper)}.site .wrap{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:16px 20px}.brand{font-size:1.4rem;font-weight:700;color:var(--ink)}.brand em{color:var(--terra);font-style:normal}nav.main a{margin-left:20px;font-size:.95rem;color:var(--soft)}nav.main a:hover{color:var(--terra);text-decoration:none}.lang{font-size:.85rem;border:1.5px solid var(--terra);color:var(--terra);border-radius:999px;padding:3px 14px;margin-left:20px;font-family:system-ui}.lang:hover{background:var(--terra);color:#fff;text-decoration:none}.hero{padding:52px 0 36px}.hero h1{font-size:2.2rem;line-height:1.2;max-width:660px}.hero p{margin-top:14px;max-width:680px;color:var(--soft);font-size:1.05rem}.kicker{display:inline-block;font-size:.78rem;letter-spacing:.14em;text-transform:uppercase;color:var(--olive);border:1px solid var(--olive);border-radius:999px;padding:3px 12px;margin-bottom:18px}section{padding:32px 0}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}.card{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:20px 20px 16px;transition:box-shadow .15s;display:block;color:var(--ink)}.card:hover{box-shadow:0 4px 18px rgba(43,33,24,.08);text-decoration:none}.card h3{font-size:1.1rem;line-height:1.3}.card .sub{font-size:.85rem;color:var(--soft);margin-top:4px}.card .meta{margin-top:8px;font-size:.8rem;color:var(--soft)}.card .region{color:var(--olive)}h2.section-title{font-size:1.5rem;margin-bottom:16px}.recipe h1{font-size:2rem;line-height:1.25;max-width:700px}.recipe .lede{margin:16px 0 6px;font-size:1.06rem;color:var(--soft);max-width:640px}.facts{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 26px}.fact{font-size:.85rem;background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:6px 12px}.cols{display:grid;grid-template-columns:290px 1fr;gap:36px}.cols h2{font-size:1.15rem;margin-bottom:12px}ul.ingredients{list-style:none}.ingredients li{padding:7px 0;border-bottom:1px dashed var(--line);font-size:.98rem}ol.steps{counter-reset:step;list-style:none}.steps li{counter-increment:step;position:relative;padding:0 0 18px 44px}.steps li::before{content:counter(step);position:absolute;left:0;top:1px;width:28px;height:28px;border-radius:50%;background:var(--terra);color:#fff;font-size:.9rem;display:flex;align-items:center;justify-content:center;font-family:system-ui}.steps li::after{content:'';position:absolute;left:13px;top:32px;bottom:2px;width:1px;background:var(--line)}.steps li:last-child::after{display:none}.note{margin-top:26px;padding:14px 18px;background:#f3efe4;border-left:3px solid var(--olive);font-size:.95rem;border-radius:0 8px 8px 0}footer.site{margin-top:60px;border-top:2px solid var(--ink);background:var(--paper);padding:24px 0;font-size:.88rem;color:var(--soft)}footer .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px}.skip-link{position:absolute;left:16px;top:-80px;z-index:10;background:var(--ink);color:var(--cream);padding:8px 14px;border-radius:4px}.skip-link:focus{top:12px}a:focus-visible,.skip-link:focus-visible{outline:3px solid var(--olive);outline-offset:3px}.aeo-freshness{margin-top:12px;font-size:.86rem;color:var(--soft);font-family:system-ui,-apple-system,sans-serif}.aeo-bluf{margin-top:14px;padding:14px 18px;background:var(--paper);border:1px solid var(--line);border-left:3px solid var(--terra);border-radius:0 8px 8px 0;color:var(--ink);font-size:.98rem;max-width:none}.aeo-key-facts{margin:18px 0 24px;padding:16px 20px;background:var(--paper);border:1px solid var(--line);border-radius:10px}.aeo-kf-title{font-size:1rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--olive);margin-bottom:10px;font-family:system-ui,-apple-system,sans-serif}.aeo-key-facts ul{margin-left:18px}.aeo-key-facts li{margin:6px 0;font-size:.94rem;color:var(--ink)}.aeo-lead{margin-bottom:16px;color:var(--soft);font-size:.99rem}.aeo-table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin-top:14px;border:1px solid var(--line);border-radius:10px;background:var(--paper)}.aeo-table{width:100%;border-collapse:collapse;font-size:.9rem;min-width:620px}.aeo-table caption{text-align:left;padding:12px 14px;font-weight:700;color:var(--ink);border-bottom:1px solid var(--line);background:#f7f2e8}.aeo-table th,.aeo-table td{padding:10px 14px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}.aeo-table th{font-family:system-ui,-apple-system,sans-serif;font-size:.82rem;text-transform:uppercase;letter-spacing:.04em;color:var(--olive);background:#fbf8f2}.aeo-table tbody tr:last-child td{border-bottom:none}.aeo-faq-item{margin:16px 0;padding:14px 18px;background:var(--paper);border:1px solid var(--line);border-radius:10px}.aeo-faq-item h3{font-size:1.05rem;margin-bottom:6px;color:var(--ink)}.aeo-faq-item p{font-size:.95rem;color:var(--soft)}.aeo-search-form{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:10px;padding:16px;background:var(--paper);border:1px solid var(--line);border-radius:10px;margin:12px 0 18px;align-items:end}.aeo-field{display:flex;flex-direction:column;gap:4px;font-size:.84rem;color:var(--soft);font-family:system-ui,-apple-system,sans-serif}.aeo-field input,.aeo-field select{font:15px/1.4 system-ui,-apple-system,sans-serif;padding:8px 10px;border:1px solid var(--line);border-radius:6px;background:var(--cream);color:var(--ink)}.aeo-btn{font:600 15px/1.4 system-ui,-apple-system,sans-serif;padding:9px 16px;border:none;border-radius:6px;background:var(--terra);color:#fff;cursor:pointer}.aeo-btn:hover{opacity:.92}.aeo-status{font-size:.9rem;color:var(--soft);margin:8px 0 16px;font-family:system-ui,-apple-system,sans-serif}@media(max-width:720px){.cols{grid-template-columns:1fr}.hero h1{font-size:1.7rem}.aeo-search-form{grid-template-columns:1fr}}`;

// Routes: EN default at /, full ES mirror at /es/. Same recipe slugs.
const routes = {
  en: { home: '/', list: '/recipes/', recipe: (s) => `/recipes/${s}/`, search: '/search/' },
  es: { home: '/es/', list: '/es/recetas/', recipe: (s) => `/es/receta/${s}/`, search: '/es/buscar/' },
};
const alt = { en: 'es', es: 'en' };

function mdRelForRoute(route) {
  if (route === '/') return 'index.md';
  return `${route.replace(/^\/+|\/+$/g, '')}.md`;
}

function orgJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: OPERATOR,
    alternateName: SITE_NAME,
    url: ORIGIN,
    email: 'admin@oakandmain.dev',
  };
}

function itemListJsonLd(L) {
  const isEn = L.lang === 'en';
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: isEn ? 'Origin España — 10 Traditional Spanish Regional Recipes' : 'Origin España — 10 Recetas Tradicionales Españolas',
    numberOfItems: es.length,
    itemListElement: es.map((r, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: isEn ? r.en.title : r.title,
      url: `${ORIGIN}${routes[L.lang].recipe(r.slug)}`,
    })),
  };
}

function faqPageJsonLd(faqs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

function head(L, { title, desc, path, altPath, mdRel, jsonLd = [] }) {
  return `<!DOCTYPE html>
<html lang="${L.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}${path}">
${altPath ? `<link rel="alternate" hreflang="${alt[L.lang]}" href="${ORIGIN}${altPath}">\n<link rel="alternate" hreflang="${L.lang}" href="${ORIGIN}${path}">\n<link rel="alternate" hreflang="x-default" href="${ORIGIN}${routes.en.home}">` : ''}
${mdRel ? `<link rel="alternate" type="text/markdown" href="${ORIGIN}/${mdRel}">` : ''}
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${L.site}">
<meta property="og:locale" content="${L.locale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${ORIGIN}${path}">
<meta name="twitter:card" content="summary">
<style>${CSS}</style>
${jsonLd.map(jsonLdTag).join('\n')}
</head>
<body>
<a class="skip-link" href="#main-content">${L.lang === 'es' ? 'Saltar al contenido principal' : 'Skip to main content'}</a>`;
}

const header = (L, altHref) => `<header class="site"><div class="wrap"><a class="brand" href="${routes[L.lang].home}">Origin <em>España</em></a><span style="display:flex;align-items:baseline"><nav class="main"><a href="${routes[L.lang].list}">${L.recipes}</a><a href="${routes[L.lang].search}">${L.searchNav}</a></nav><a class="lang" href="${altHref || routes[alt[L.lang]].home}">${L.switch}</a></span></div></header>`;

const footer = (L) => `<footer class="site"><div class="wrap"><span>© ${TODAY.slice(0, 4)} Origin España · ${OPERATOR}</span><span>${L.lang === 'es' ? 'Recetas de la abuela, cocinadas sin prisa' : "Grandma's recipes, cooked without hurry"} · <a href="${routes[alt[L.lang]].home}">${L.switch}</a> · <a href="/privacy/" hreflang="en">Privacy</a> · <a href="/terms/" hreflang="en">Terms</a></span></div></footer>`;

function freshnessStamp(L) {
  return L.lang === 'en'
    ? `<p class="aeo-freshness"><strong>Last updated: ${TODAY}</strong> — Tortilla egg-safety guidance reconciled in both languages; seasonal menu note added. Other recipe methods remain unchanged.</p>`
    : `<p class="aeo-freshness"><strong>Última actualización (Last updated: ${TODAY})</strong> — Guía de seguridad del huevo en la tortilla revisada en ambos idiomas; añadida una nota de menú festivo. Las demás recetas no cambian.</p>`;
}

function keyFactsAside(L) {
  if (L.lang === 'en') {
    return `<aside class="aeo-key-facts" aria-label="Key facts">
      <div class="aeo-kf-title" aria-hidden="true">Key Facts</div>
      <ul>
        <li>Origin España publishes 10 traditional Spanish recipes in complete bilingual English and Spanish pairs (20 recipe pages across ${REGIONS.length} regions) with zero fabricated ratings in the <a href="${ORIGIN}/recipes/">Origin España Recipe Index</a>.</li>
        <li>Regional methods preserve traditional ingredient rules—Valencia Paella Valenciana with Bomba or Senia rice, chicken, rabbit, and zero chorizo; Andalusian Gazpacho and Cordoban Salmorejo; Asturian Fabada; Galician Caldo; and Catalan classics—reflecting Spain's <a href="${UNESCO_MED_URL}">UNESCO Mediterranean Diet heritage</a>.</li>
        <li>Meat, egg, and reheated stew benchmarks align with the <a href="${USDA_TEMP_URL}">USDA FSIS Safe Minimum Internal Temperature Chart</a> (165°F / 74°C poultry and reheating, 160°F / 71°C egg dishes and ground sausage, 145°F / 63°C plus 3-minute rest for whole pork) and <a href="${FDA_ALLERGEN_URL}">FDA food allergen labeling guidance</a>.</li>
        <li>Origin España (originespana.com) is published by ${OPERATOR} with zero affiliate links, visit measurement by Google Analytics 4 and Cloudflare Web Analytics only, and public disclosures at <a href="${ORIGIN}/privacy/">Privacy Policy</a>.</li>
      </ul>
    </aside>`;
  }
  return `<aside class="aeo-key-facts" aria-label="Datos clave">
    <div class="aeo-kf-title" aria-hidden="true">Datos clave</div>
    <ul>
      <li>Origin España publica 10 recetas tradicionales españolas en pares bilingües español e inglés (20 páginas de recetas de ${REGIONS.length} regiones) sin valoraciones inventadas en el <a href="${ORIGIN}/es/recetas/">Índice de recetas de Origin España</a>.</li>
      <li>Las elaboraciones respetan los ingredientes originales: Paella Valenciana con arroz bomba o senia, pollo, conejo y sin chorizo; gazpacho andaluz y salmorejo cordobés; fabada asturiana; caldo gallego y clásicos catalanes dentro de la <a href="${UNESCO_MED_URL}">Dieta Mediterránea (UNESCO)</a>.</li>
      <li>Las temperaturas de cocinado y conservación siguen la <a href="${USDA_TEMP_URL}">guía USDA FSIS de temperaturas seguras</a> (165°F / 74°C aves y recalentado, 160°F / 71°C platos con huevo y embutidos picados, 145°F / 63°C más 3 minutos de reposo en cerdo entero) y la <a href="${FDA_ALLERGEN_URL}">guía FDA de alérgenos</a>.</li>
      <li>Origin España (originespana.com) es publicado por ${OPERATOR} sin enlaces de afiliados, con medición de visitas solo mediante Google Analytics 4 y Cloudflare Web Analytics, y con políticas públicas en <a href="${ORIGIN}/privacy/">Privacy Policy</a>.</li>
    </ul>
  </aside>`;
}

function regionalSafetyHubSection(L) {
  if (L.lang === 'en') {
    return `<section id="spanish-regional-dishes-rice-and-safety">
      <h2 class="section-title">Spanish Regional Dishes, Pantry Staples, and Food Safety</h2>
      <p class="aeo-lead">Traditional Spanish regional cooking relies on geographically rooted pantry staples—Bomba and Senia short-grain rice in Valencia, smoked pimentón de la Vera in La Mancha, wine and Montilla or sherry-style vinegar with extra-virgin olive oil in Andalusia, slow sofrito in Catalonia, and soaked legumes across Asturias and Galicia. Origin España pairs those authentic techniques with USDA FSIS safe minimum internal temperatures so home cooks preserve regional fidelity without compromising kitchen safety.</p>
      <div class="aeo-table-wrap">
        <table class="aeo-table">
          <caption>Spanish regional traditions on Origin España: pantry staples, technique, and USDA FSIS safety targets</caption>
          <thead>
            <tr><th>Region</th><th>Traditional Dish</th><th>Signature Technique &amp; Staples</th><th>USDA FSIS Safe Temp / Handling</th></tr>
          </thead>
          <tbody>
            <tr><td>Valencia</td><td>Paella Valenciana</td><td>Bomba/Senia rice, chicken &amp; rabbit sofrito, garrofón, saffron, socarrat, zero chorizo</td><td>165°F / 74°C poultry &amp; reheating</td></tr>
            <tr><td>Andalucía</td><td>Gazpacho Andaluz</td><td>No-cook ripe tomato, cucumber, green pepper, bread, EVOO, wine vinegar emulsion</td><td>Chill &le;40°F / 4°C; wash raw produce</td></tr>
            <tr><td>Córdoba</td><td>Salmorejo Cordobés</td><td>Dense plum tomato, telera bread, EVOO, Montilla vinegar, serrano ham &amp; egg</td><td>Chill &le;40°F / 4°C; hard-boiled egg 160°F / 71°C</td></tr>
            <tr><td>Asturias</td><td>Fabada Asturiana</td><td>12 h soaked fabes with chorizo, morcilla &amp; lacón; shake pot, never stir</td><td>160°F / 71°C sausage; 145°F / 63°C + 3 min pork</td></tr>
            <tr><td>Galicia</td><td>Caldo Gallego</td><td>Soaked white beans, ham bone, unto pork fat, grelos greens &amp; cracked potatoes</td><td>145°F / 63°C + 3 min pork; 165°F / 74°C reheat</td></tr>
            <tr><td>Cataluña</td><td>Escalivada Catalana</td><td>Whole peppers, eggplant, onion &amp; tomato roasted at 220°C; peeled dry with EVOO</td><td>Refrigerate &le;40°F / 4°C within 2 h</td></tr>
            <tr><td>Cataluña</td><td>Crema Catalana</td><td>Cinnamon-lemon whole milk custard thickened with yolks &amp; cornstarch; burnt sugar</td><td>160°F / 71°C egg custard; chill &le;40°F / 4°C</td></tr>
            <tr><td>La Mancha &amp; Castilla</td><td>Pisto, Alcachofas &amp; Tortilla</td><td>Sequential vegetable sofrito, pimentón de la Vera braise, olive-oil confit potato omelet</td><td>160°F / 71°C egg dishes; 165°F / 74°C reheat</td></tr>
          </tbody>
        </table>
      </div>
    </section>`;
  }
  return `<section id="spanish-regional-dishes-rice-and-safety">
    <h2 class="section-title">Cocina regional española, despensa y seguridad alimentaria</h2>
    <p class="aeo-lead">La cocina tradicional española se apoya en productos de despensa ligados al territorio: arroz bomba y senia en Valencia, pimentón de la Vera en La Mancha, aceite de oliva virgen extra y vinagres de vino o Montilla en Andalucía, asados y sofritos lentos en Cataluña, y legumbres remojadas en Asturias y Galicia. Origin España une estas técnicas fieles a cada región con las temperaturas internas seguras USDA FSIS para cocinar con rigor en casa.</p>
    <div class="aeo-table-wrap">
      <table class="aeo-table">
        <caption>Tradiciones regionales en Origin España: despensa, técnica y temperaturas seguras USDA FSIS</caption>
        <thead>
          <tr><th>Región</th><th>Plato tradicional</th><th>Técnica y despensa clave</th><th>Temperatura segura USDA FSIS</th></tr>
        </thead>
        <tbody>
          <tr><td>Valencia</td><td>Paella Valenciana</td><td>Arroz bomba/senia, sofrito de pollo y conejo, garrofón, azafrán, socarrat, sin chorizo</td><td>165°F / 74°C aves y recalentado</td></tr>
          <tr><td>Andalucía</td><td>Gazpacho Andaluz</td><td>Emulsión fría sin cocción de tomate maduro, pepino, pimiento, pan, AOVE y vinagre</td><td>Refrigerar &le;40°F / 4°C; lavar verdura</td></tr>
          <tr><td>Córdoba</td><td>Salmorejo Cordobés</td><td>Crema densa de tomate pera, pan de telera, AOVE y vinagre de Montilla con jamón y huevo</td><td>Refrigerar &le;40°F / 4°C; huevo duro 160°F / 71°C</td></tr>
          <tr><td>Asturias</td><td>Fabada Asturiana</td><td>Fabes remojadas 12 h con chorizo, morcilla y lacón; menear la olla sin cuchara</td><td>160°F / 71°C embutidos; 145°F / 63°C + 3 min cerdo</td></tr>
          <tr><td>Galicia</td><td>Caldo Gallego</td><td>Alubias blancas, hueso de jamón, unto gallego, grelos y patatas cascadas</td><td>145°F / 63°C + 3 min cerdo; 165°F / 74°C recalentar</td></tr>
          <tr><td>Cataluña</td><td>Escalivada Catalana</td><td>Pimientos, berenjenas, cebollas y tomates asados a 220°C; pelado en seco con AOVE</td><td>Refrigerar &le;40°F / 4°C antes de 2 h</td></tr>
          <tr><td>Cataluña</td><td>Crema Catalana</td><td>Crema de leche con canela y limón ligada con yemas y maicena; azúcar quemado</td><td>160°F / 71°C crema de huevo; frío &le;40°F / 4°C</td></tr>
          <tr><td>La Mancha y Castilla</td><td>Pisto, Alcachofas y Tortilla</td><td>Sofrito escalonado, guiso con pimentón de la Vera y patata confitada en aceite con huevo</td><td>160°F / 71°C platos de huevo; 165°F / 74°C recalentar</td></tr>
        </tbody>
      </table>
    </div>
  </section>`;
}

function recipeSafetySection(L, r) {
  const isEn = L.lang === 'en';
  const title = isEn ? r.en.title : r.title;
  const info = RECIPE_AEO[r.slug][L.lang];
  if (isEn) {
    return `<section id="spanish-regional-dishes-rice-and-safety">
      <h2 class="section-title">${esc(title)}: Regional Technique and USDA FSIS Safety</h2>
      <p class="aeo-lead">Origin España documents ${esc(title)} from ${esc(r.region)} using authentic Spanish pantry proportions, step-by-step heat control, and zero invented star ratings or guessed nutrition facts. Pair the traditional home method above with the regional staple checkpoints and USDA FSIS safe minimum internal temperatures below (165°F / 74°C poultry and reheating, 160°F / 71°C egg dishes and ground sausage, 145°F / 63°C plus 3-minute rest for whole pork).</p>
      <div class="aeo-table-wrap">
        <table class="aeo-table">
          <caption>${esc(title)} (${esc(r.region)}): authentic pantry rule, technique checkpoint, and USDA FSIS safety</caption>
          <thead>
            <tr><th>Checkpoint</th><th>Guidance for ${esc(title)}</th></tr>
          </thead>
          <tbody>
            <tr><td>Regional Pantry Staple</td><td>${esc(info.staple)}</td></tr>
            <tr><td>Technique Benchmark</td><td>${esc(info.benchmark)}</td></tr>
            <tr><td>USDA FSIS Temp / Storage</td><td>${esc(info.safety)}</td></tr>
            <tr><td>Allergen &amp; Label Check</td><td>${esc(info.allergens)}</td></tr>
          </tbody>
        </table>
      </div>
    </section>`;
  }
  return `<section id="spanish-regional-dishes-rice-and-safety">
    <h2 class="section-title">${esc(title)}: técnica regional y seguridad USDA FSIS</h2>
    <p class="aeo-lead">Origin España documenta ${esc(title)} de ${esc(r.region)} con proporciones tradicionales de la despensa española, control de fuego paso a paso y sin puntuaciones inventadas ni nutrición estimada. Combina el método casero anterior con los puntos de control de ingredientes, temperaturas mínimas internas USDA FSIS (165°F / 74°C aves y recalentado, 160°F / 71°C platos de huevo y embutidos picados, 145°F / 63°C más 3 min en cerdo entero) y revisión de alérgenos.</p>
    <div class="aeo-table-wrap">
      <table class="aeo-table">
        <caption>${esc(title)} (${esc(r.region)}): despensa regional, técnica clave y seguridad USDA FSIS</caption>
        <thead>
          <tr><th>Control</th><th>Referencia para ${esc(title)}</th></tr>
        </thead>
        <tbody>
          <tr><td>Despensa regional</td><td>${esc(info.staple)}</td></tr>
          <tr><td>Punto técnico clave</td><td>${esc(info.benchmark)}</td></tr>
          <tr><td>Temperatura / conservación</td><td>${esc(info.safety)}</td></tr>
          <tr><td>Alérgenos y etiquetas</td><td>${esc(info.allergens)}</td></tr>
        </tbody>
      </table>
    </div>
  </section>`;
}

function whenToUseSection(L) {
  if (L.lang === 'en') {
    return `<section id="when-to-use-origin-espana">
      <h2 class="section-title">When to Use Origin España</h2>
      <p class="aeo-lead">Use Origin España (originespana.com) if you want authentic, step-by-step traditional Spanish recipes across Valencia, Andalusia, Asturias, Galicia, Catalonia, La Mancha, and Castilla written in bilingual English and Spanish with metric weights, regional pantry fidelity, and zero fabricated ratings. Confirm packaged chorizo, blood-sausage (morcilla), cured pork, and commercial broth allergen labels and check USDA FSIS core temperatures (165°F / 74°C poultry and reheating, 160°F / 71°C egg dishes and ground meats, 145°F / 63°C plus 3-minute rest for whole pork) with an instant-read thermometer if cooking for higher-risk diners or managing food allergies.</p>
    </section>`;
  }
  return `<section id="when-to-use-origin-espana">
    <h2 class="section-title">Cuándo usar Origin España</h2>
    <p class="aeo-lead">Usa Origin España (originespana.com) si buscas recetas tradicionales españolas auténticas paso a paso de Valencia, Andalucía, Asturias, Galicia, Cataluña, La Mancha y Castilla en español e inglés, con pesos métricos, fidelidad regional y cero valoraciones inventadas. Confirma las etiquetas de alérgenos de chorizo, morcilla, cerdo curado o caldos envasados y comprueba las temperaturas internas USDA FSIS (165°F / 74°C aves y recalentado, 160°F / 71°C platos de huevo y embutidos picados, 145°F / 63°C más 3 minutos de reposo en cerdo entero) con un termómetro digital si cocinas para personas vulnerables o con alergias.</p>
  </section>`;
}

function faqSection(L, sectionId, title, lead, faqs) {
  return `<section id="${sectionId}">
    <h2 class="section-title">${esc(title)}</h2>
    <p class="aeo-lead">${esc(lead)}</p>
    ${faqs.map((f) => `<div class="aeo-faq-item"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('\n    ')}
  </section>`;
}

function recipeSearchWidget(L, targetGridId) {
  const isEn = L.lang === 'en';
  const categories = [...new Set(es.map((r) => (isEn ? r.en.category : r.category)))];
  const catalog = es.map((r) => ({
    slug: r.slug,
    title: isEn ? r.en.title : r.title,
    subtitle: isEn ? r.en.subtitle : r.subtitle,
    region: r.region,
    category: isEn ? r.en.category : r.category,
    prepMinutes: r.prepMinutes,
    cookMinutes: r.cookMinutes,
    servings: r.servings,
    timeLabel: timeSummary(L, r),
    url: routes[L.lang].recipe(r.slug),
    searchText: [
      r.slug, r.title, r.en.title, r.subtitle, r.en.subtitle, r.region, r.category, r.en.category,
      ...r.tags,
      ...(isEn ? r.en.ingredients : r.ingredients.map((i) => `${i.qty} ${i.item}`)),
    ].join(' ').toLowerCase(),
  }));
  const formTitle = isEn
    ? 'Search and filter Origin Espana traditional Spanish regional recipes locally by keyword, Spanish region, or dish category without transmitting personal data.'
    : 'Busca y filtra las 10 recetas tradicionales espanolas de Origin Espana localmente por palabra clave, region o categoria.';

  return `<form id="recipe-search-form" class="aeo-search-form" role="search" toolname="search_spanish_regional_recipes" tooldescription="${esc(formTitle)}">
    <div class="aeo-field">
      <label for="recipe-query">${isEn ? 'Keyword or ingredient' : 'Palabra clave o ingrediente'}</label>
      <input id="recipe-query" name="q" type="search" placeholder="${isEn ? 'e.g. bomba rice, saffron, fabes, tomato' : 'ej. arroz bomba, azafrán, fabes, tomate'}" toolparamdescription="${isEn ? 'Optional keyword matching dish title, Spanish region, or ingredient (e.g. bomba rice, saffron, fabes, tomato, chorizo)' : 'Palabra clave opcional sobre plato, región española o ingrediente (ej. arroz bomba, azafrán, fabes, tomate)'}">
    </div>
    <div class="aeo-field">
      <label for="recipe-region">${isEn ? 'Region' : 'Región'}</label>
      <select id="recipe-region" name="region" toolparamdescription="${isEn ? 'Optional Spanish region filter (Valencia, Andalucía, Córdoba, Asturias, Galicia, Cataluña, La Mancha, Castilla)' : 'Filtro opcional por región española (Valencia, Andalucía, Córdoba, Asturias, Galicia, Cataluña, La Mancha, Castilla)'}">
        <option value="">${isEn ? 'All regions' : 'Todas las regiones'}</option>
        ${REGIONS.map((rg) => `<option value="${esc(rg)}">${esc(rg)}</option>`).join('')}
      </select>
    </div>
    <div class="aeo-field">
      <label for="recipe-category">${isEn ? 'Category' : 'Categoría'}</label>
      <select id="recipe-category" name="category" toolparamdescription="${isEn ? 'Optional Spanish dish category filter (Rice dishes, Stews, Cold soups, Tortillas, Vegetables, Soups, Desserts)' : 'Filtro opcional por categoría culinaria (Arroces, Guisos, Sopas frías, Tortillas, Verduras, Sopas, Postres)'}">
        <option value="">${isEn ? 'All categories' : 'Todas las categorías'}</option>
        ${categories.map((cat) => `<option value="${esc(cat)}">${esc(cat)}</option>`).join('')}
      </select>
    </div>
    <button type="submit" class="aeo-btn">${isEn ? 'Search' : 'Buscar'}</button>
  </form>
  <p id="recipe-search-status" class="aeo-status" aria-live="polite">${isEn ? `Showing all ${es.length} published Spanish recipes.` : `Mostrando las ${es.length} recetas españolas publicadas.`}</p>
  <script>
  (() => {
    const RECIPES = ${JSON.stringify(catalog).replace(/<\//g, '<\\/')};
    const LANG = ${JSON.stringify(L.lang)};
    const form = document.getElementById('recipe-search-form');
    const grid = document.getElementById(${JSON.stringify(targetGridId)});
    const status = document.getElementById('recipe-search-status');
    if (!form || !grid || !status) return;
    const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function runFilter(q, region, category) {
      const term = (q || '').trim().toLowerCase();
      const matches = RECIPES.filter((r) => {
        if (region && r.region !== region) return false;
        if (category && r.category !== category) return false;
        if (term && !r.searchText.includes(term)) return false;
        return true;
      });
      grid.innerHTML = matches.length
        ? matches.map((r) => '<a class="card" href="' + escHtml(r.url) + '"><h3>' + escHtml(r.title) + '</h3><p class="sub">' + escHtml(r.subtitle) + '</p><p class="meta"><span class="region">' + escHtml(r.region) + '</span> · ' + escHtml(r.timeLabel) + '</p></a>').join('')
        : '<p class="aeo-lead">' + (LANG === 'es' ? 'No se encontraron recetas con ese filtro. Prueba otra región o limpia la búsqueda.' : 'No recipes matched that filter. Try another region or clear the search.') + '</p>';
      status.textContent = LANG === 'es'
        ? matches.length + ' de ' + RECIPES.length + ' recetas españolas coinciden.'
        : matches.length + ' of ' + RECIPES.length + ' Spanish recipes matched.';
      return {
        site: 'Origin España',
        origin: 'https://originespana.com',
        language: LANG,
        query: (q || '').trim(),
        region: region || 'all',
        category: category || 'all',
        total_matches: matches.length,
        recipes: matches.map((r) => ({
          slug: r.slug,
          title: r.title,
          region: r.region,
          category: r.category,
          prep_minutes: r.prepMinutes,
          cook_minutes: r.cookMinutes,
          servings: r.servings,
          url: 'https://originespana.com' + r.url,
        })),
      };
    }
    const params = new URLSearchParams(window.location.search);
    const initQ = params.get('q') || '';
    const initRegion = params.get('region') || '';
    const initCategory = params.get('category') || '';
    if (initQ || initRegion || initCategory) {
      form.elements.q.value = initQ;
      form.elements.region.value = initRegion;
      form.elements.category.value = initCategory;
      runFilter(initQ, initRegion, initCategory);
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = runFilter(form.elements.q.value, form.elements.region.value, form.elements.category.value);
      if (event.agentInvoked && typeof event.respondWith === 'function') {
        event.respondWith(Promise.resolve(result));
      }
    });
  })();
  </script>`;
}

const card = (L, r) => {
  const isEn = L.lang === 'en';
  const t = isEn ? r.en.title : r.title;
  const s = isEn ? r.en.subtitle : r.subtitle;
  return `<a class="card" href="${routes[L.lang].recipe(r.slug)}"><h3>${esc(t)}</h3><p class="sub">${esc(s)}</p><p class="meta"><span class="region">${esc(r.region)}</span> · ${esc(timeSummary(L, r))}</p></a>`;
};

function recipePage(L, r) {
  const isEn = L.lang === 'en';
  const title = isEn ? r.en.title : r.title;
  const sub = isEn ? r.en.subtitle : r.subtitle;
  const desc = isEn ? r.en.description : r.description;
  const steps = isEn ? r.en.steps : r.steps;
  const ingredients = isEn ? r.en.ingredients : r.ingredients.map((i) => [i.qty, i.item].filter(Boolean).join(' '));
  const note = isEn ? r.en.note : r.note;
  const cat = isEn ? r.en.category : r.category;
  const path = routes[L.lang].recipe(r.slug);
  const altPath = routes[alt[L.lang]].recipe(r.slug);
  const mdRel = mdRelForRoute(path);
  const faqs = RECIPE_AEO[r.slug][L.lang].faqs;

  // IMPORTANT: Recipe JSON-LD MUST remain the FIRST ld+json script for CI schema verification.
  // Strictly ZERO aggregateRating and ZERO guessed NutritionInformation.
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: title,
    description: desc,
    inLanguage: L.lang,
    dateModified: TODAY,
    recipeCuisine: L.cuisine,
    recipeCategory: cat,
    ...recipeKeywords([...(isEn ? [r.title] : [r.en.title]), ...r.tags], [L.cuisine, cat]),
    author: { '@type': 'Organization', name: OPERATOR, alternateName: SITE_NAME, url: ORIGIN },
    publisher: { '@type': 'Organization', name: OPERATOR, url: ORIGIN },
    // Overnight or minimum waits have no single elapsed duration. The steps and ingredients retain the wait instructions.
    prepTime: iso(r.prepMinutes),
    cookTime: iso(r.cookMinutes),
    ...(advanceNotes[r.slug] ? {} : { totalTime: iso(total(r)) }),
    recipeYield: `${r.servings} ${L.servings}`,
    recipeIngredient: ingredients,
    recipeInstructions: steps.map((s, n) => ({ '@type': 'HowToStep', position: n + 1, name: s.name, text: s.text })),
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.home, item: `${ORIGIN}${routes[L.lang].home}` },
      { '@type': 'ListItem', position: 2, name: L.recipes, item: `${ORIGIN}${routes[L.lang].list}` },
      { '@type': 'ListItem', position: 3, name: title, item: `${ORIGIN}${path}` },
    ],
  };

  const bluf = isEn
    ? `Origin España (originespana.com) presents ${title}, a traditional ${r.region} recipe (${cat}) serving ${r.servings} with ${r.prepMinutes} minutes prep and ${r.cookMinutes} minutes active cooking. ${desc} Every ingredient quantity follows traditional Spanish home proportions without fabricated ratings or unverified nutrition estimates.`
    : `Origin España (originespana.com) presenta ${title}, una receta tradicional de ${r.region} (${cat}) para ${r.servings} raciones con ${r.prepMinutes} minutos de preparación y ${r.cookMinutes} minutos de cocción activa. ${desc} Cada proporción respeta la cocina casera española sin valoraciones inventadas ni nutrición estimada.`;

  const faqLead = isEn
    ? `Home cooks preparing ${title} from ${r.region} commonly verify authentic ingredient rules, texture cues, and USDA FSIS cooking or refrigeration temperatures. Origin España answers the three core technique and safety questions below in full alignment with this recipe's structured FAQ schema.`
    : `Quienes preparan ${title} de ${r.region} en casa suelen comprobar los ingredientes auténticos, los puntos de cocción y las temperaturas seguras USDA FSIS. Origin España responde a continuación las tres preguntas clave sincronizadas con los datos estructurados de esta receta.`;

  return `${head(L, {
    title: `${title} — ${isEn ? 'Traditional Spanish Recipe' : 'Receta Tradicional'} | Origin España`,
    desc,
    path,
    altPath,
    mdRel,
    jsonLd: [ld, crumbs, faqPageJsonLd(faqs)],
  })}
${header(L, altPath)}
<main id="main-content" tabindex="-1" class="wrap recipe">
<article id="${isEn ? `recipe-${r.slug}` : `receta-${r.slug}`}">
  <header>
    <p class="kicker">${esc(r.region)} · ${esc(cat)}</p>
    <h1>${esc(title)}</h1>
    <p class="lede">${esc(sub)}</p>
    ${freshnessStamp(L)}
    <p class="aeo-bluf">${esc(bluf)}</p>
    <div class="facts"><span class="fact">${L.prep}: ${r.prepMinutes} min</span><span class="fact">${L.cook}: ${r.cookMinutes} min</span><span class="fact">${advanceNotes[r.slug] ? '' : L.total + ': '}${esc(timeSummary(L, r))}</span><span class="fact">${r.servings} ${L.servings}</span></div>
    ${keyFactsAside(L)}
  </header>
  <div class="cols">
    <div><h2>${L.ingredients}</h2><ul class="ingredients">${ingredients.map((line) => `<li>${esc(line)}</li>`).join('')}</ul></div>
    <div><h2>${L.method}</h2><ol class="steps">${steps.map((s) => `<li><strong>${esc(s.name)}.</strong> ${esc(s.text)}</li>`).join('')}</ol>${note ? `<div class="note"><strong>${L.grandma}.</strong> ${esc(note)}</div>` : ''}</div>
  </div>
  ${recipeSafetySection(L, r)}
${r.slug === 'tortilla-de-patatas' ? `<ul data-geo-provenance><li><a href="https://www.fda.gov/food/buy-store-serve-safe-food/what-you-need-to-know-about-egg-safety">${isEn ? 'FDA egg safety guidance' : 'FDA: seguridad del huevo (160°F, en inglés)'}</a></li>${isEn ? '' : '<li><a href="https://www.fda.gov/food/buy-store-serve-safe-food/seguridad-con-los-huevos">FDA: huevos pasteurizados (en español)</a></li>'}</ul>` : ''}
  ${faqSection(L, 'recipe-faq', isEn ? `${title} — Frequently Asked Questions` : `${title} — Preguntas frecuentes`, faqLead, faqs)}
  ${whenToUseSection(L)}
</article>
</main>
${footer(L)}
</body></html>`;
}

function homePage(L) {
  const isEn = L.lang === 'en';
  const path = routes[L.lang].home;
  const altPath = routes[alt[L.lang]].home;
  const mdRel = mdRelForRoute(path);
  const faqs = HUB_FAQS[L.lang];

  const webSite = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: ORIGIN,
    inLanguage: L.lang,
    publisher: { '@type': 'Organization', name: OPERATOR, url: ORIGIN },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${ORIGIN}${routes[L.lang].search}?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const bluf = isEn
    ? `Origin España (originespana.com) is a bilingual English and Spanish archive published by ${OPERATOR} documenting ${es.length} traditional Spanish recipes across ${REGIONS.length} regions—from Valencia Paella Valenciana without chorizo and Andalusian cold soups to Asturian Fabada, Galician Caldo, Catalan Escalivada, and Crema Catalana—with metric quantities, USDA FSIS safe temperatures, and zero fabricated ratings.`
    : `Origin España (originespana.com) es un archivo bilingüe en español e inglés publicado por ${OPERATOR} que reúne ${es.length} recetas tradicionales españolas de ${REGIONS.length} regiones —desde la Paella Valenciana sin chorizo y las sopas frías andaluzas hasta la Fabada Asturiana, el Caldo Gallego, la Escalivada y la Crema Catalana— con pesos métricos, temperaturas seguras USDA FSIS y cero valoraciones inventadas.`;

  const cardsLead = isEn
    ? `Origin España currently publishes ${es.length} complete regional Spanish recipes in synchronized English and Spanish editions (${es.length * 2} recipe pages total), covering rice dishes, slow bean stews, cold tomato emulsions, olive-oil potato tortillas, roasted vegetables, and stovetop custard with honest prep times and explicit overnight soaking or chilling notes.`
    : `Origin España publica actualmente ${es.length} recetas regionales españolas completas en ediciones sincronizadas de español e inglés (${es.length * 2} páginas en total), abarcando arroces, guisos de legumbre, sopas frías emulsionadas, tortilla de patatas, verduras asadas y postres tradicionales con tiempos reales y notas de remojo o reposo.`;

  const regionsLead = isEn
    ? `The Origin España catalog spans ${REGIONS.length} Spanish culinary territories—${REGIONS.join(', ')}—showing how local climates, olive oils, legumes, short-grain rice, and smoked paprika create distinct regional traditions across northern Atlantic stews, central Castilian and Manchego braises, and Mediterranean rice and vegetable plates.`
    : `El catálogo de Origin España recorre ${REGIONS.length} territorios culinarios de España —${REGIONS.join(', ')}— mostrando cómo el clima, el aceite de oliva, las legumbres, el arroz de grano corto y el pimentón de la Vera definen tradiciones distintas del norte atlántico a la meseta y el Mediterráneo.`;

  const faqLead = isEn
    ? 'Readers cooking traditional Spanish regional dishes frequently compare Valencia paella rules without chorizo, Andalusian cold soup textures across gazpacho and salmorejo, and USDA FSIS meat or egg cooking temperatures. Origin España summarizes the three primary culinary and food-safety answers below alongside synchronized FAQPage structured data.'
    : 'Quienes cocinan platos regionales españoles suelen contrastar las reglas de la paella valenciana sin chorizo, la textura de las sopas frías andaluzas entre gazpacho y salmorejo, y las temperaturas seguras USDA FSIS para carne y huevo. Origin España resume estas tres respuestas clave en sincronía con los datos estructurados FAQPage.';

  return `${head(L, {
    title: `Origin España — ${isEn ? 'Traditional Spanish Cooking' : 'Cocina Tradicional Española y Catalana'}`,
    desc: L.descHome,
    path,
    altPath,
    mdRel,
    jsonLd: [webSite, orgJsonLd(), itemListJsonLd(L), faqPageJsonLd(faqs)],
  })}
${header(L, altPath)}
<main id="main-content" tabindex="-1" class="wrap">
<article id="${isEn ? 'origin-espana-home' : 'origin-espana-inicio'}">
  <header class="hero">
    <span class="kicker">${L.kicker}</span>
    <h1>${esc(L.tag)}</h1>
    <p>${esc(L.descHome)}</p>
    ${freshnessStamp(L)}
    <p class="aeo-bluf">${esc(bluf)}</p>
    ${keyFactsAside(L)}
  </header>
  <section id="${isEn ? 'essential-recipes' : 'recetas-fundamentales'}">
    <h2 class="section-title">${L.fundamentals}</h2>
    <p class="aeo-lead">${esc(cardsLead)}</p>
    <div class="cards">${es.map((r) => card(L, r)).join('')}</div>
  </section>
  <section id="holiday-menu">
    <h2 class="section-title">${isEn ? 'Spanish holiday table' : 'Mesa festiva española'}</h2>
    <p class="aeo-lead">${isEn ? 'Madrid marks Preuvas on December 30 and the twelve-grape tradition on December 31; Three Kings’ Day follows on January 6. Plan a relaxed meal with our existing regional recipes. For young children, avoid whole grapes and rushed eating; offer age-appropriate pieces under supervision instead.' : 'Madrid celebra las Preuvas el 30 de diciembre y la tradición de las doce uvas el 31; el Día de Reyes llega el 6 de enero. Prepara una comida tranquila con nuestras recetas regionales. Para los niños pequeños, evita las uvas enteras y comer deprisa; ofrece trozos adecuados a su edad bajo supervisión.'}</p>
    <p>${isEn ? 'Menu ideas:' : 'Ideas para el menú:'}</p>
    <ul>
      <li><a href="${ORIGIN}${routes[L.lang].recipe('tortilla-de-patatas')}">${isEn ? 'Spanish Potato Tortilla' : 'Tortilla de Patatas'}</a></li>
      <li><a href="${ORIGIN}${routes[L.lang].recipe('paella-valenciana')}">Paella Valenciana</a></li>
      <li><a href="${ORIGIN}${routes[L.lang].recipe('crema-catalana')}">Crema Catalana</a></li>
      <li><a data-geo-provenance href="${isEn ? 'https://www.spain.info/en/calendar/new-years-eve/' : 'https://www.spain.info/es/agenda/nochevieja/'}">${isEn ? 'Spain tourism: New Year’s Eve' : 'Turismo de España: Nochevieja'}</a></li>
      <li><a data-geo-provenance href="${isEn ? 'https://www.spain.info/en/calendar/three-kings-parade/' : 'https://www.spain.info/es/top/navidad-madrid/'}">${isEn ? 'Three Kings’ Day' : 'Día de Reyes'}</a></li>
      <li><a data-geo-provenance href="https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/choking-hazards.html">${isEn ? 'CDC choking prevention' : 'CDC: prevención de atragantamientos (en inglés)'}</a></li>
    </ul>
  </section>
  <section id="${isEn ? 'regions' : 'regiones'}">
    <h2 class="section-title">${L.byRegion}</h2>
    <p class="aeo-lead">${esc(regionsLead)}</p>
    <p>${REGIONS.map((rg) => `<a href="${routes[L.lang].list}">${esc(rg)}</a>`).join(' · ')}</p>
  </section>
  ${regionalSafetyHubSection(L)}
  ${faqSection(L, 'spanish-cooking-faq', isEn ? 'Spanish Regional Cooking FAQ' : 'Preguntas frecuentes de cocina española', faqLead, faqs)}
  ${whenToUseSection(L)}
</article>
</main>
${footer(L)}
</body></html>`;
}

function listPage(L) {
  const isEn = L.lang === 'en';
  const path = routes[L.lang].list;
  const altPath = routes[alt[L.lang]].list;
  const mdRel = mdRelForRoute(path);
  const faqs = HUB_FAQS[L.lang];

  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${L.all} | Origin España`,
    description: L.descList,
    url: `${ORIGIN}${path}`,
    inLanguage: L.lang,
    mainEntity: itemListJsonLd(L),
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.home, item: `${ORIGIN}${routes[L.lang].home}` },
      { '@type': 'ListItem', position: 2, name: L.all, item: `${ORIGIN}${path}` },
    ],
  };

  const bluf = isEn
    ? `Origin España (originespana.com) indexes all ${es.length} published traditional Spanish recipes in complete bilingual English and Spanish pairs across ${REGIONS.length} regions—Valencia, Andalucía, Córdoba, Asturias, Galicia, Cataluña, La Mancha, and Castilla—paired with regional pantry rules, USDA FSIS safe minimum internal temperatures, and a recipe filter that runs in your browser.`
    : `Origin España (originespana.com) reúne las ${es.length} recetas tradicionales españolas publicadas en pares bilingües español e inglés de ${REGIONS.length} regiones —Valencia, Andalucía, Córdoba, Asturias, Galicia, Cataluña, La Mancha y Castilla— junto a reglas de despensa regional, temperaturas seguras USDA FSIS y un filtro de recetas que funciona en tu navegador.`;

  const catalogLead = isEn
    ? `Browse every published dish in the Origin España collection below or narrow the list locally by keyword, Spanish region, or course category. Each recipe card links to full metric ingredients, numbered stovetop or oven steps, advance soaking or chilling notes, and synchronized bilingual Spanish and English editions.`
    : `Explora todas las recetas publicadas de Origin España o filtra el índice localmente por ingrediente, región española o categoría culinaria. Cada ficha enlaza a ingredientes métricos completos, elaboración numerada paso a paso, notas de remojo o enfriado y ediciones bilingües español e inglés.`;

  const faqLead = isEn
    ? 'Before selecting a traditional Spanish regional dish from this Origin España recipe index, review the authentic ingredient distinctions—such as Bomba rice without chorizo in Valencia paella and chilled emulsions in Andalusia—alongside the USDA FSIS cooking, egg, and cold-storage temperatures synchronized with this page’s structured FAQ schema.'
    : 'Antes de elegir un plato regional español tradicional en este índice de Origin España, consulta las diferencias de ingredientes auténticos —como el arroz bomba sin chorizo en la paella valenciana o las emulsiones frías andaluzas— junto a las temperaturas USDA FSIS de cocción y refrigeración sincronizadas con los datos estructurados FAQ.';

  return `${head(L, {
    title: `${L.all} | Origin España`,
    desc: L.descList,
    path,
    altPath,
    mdRel,
    jsonLd: [collection, orgJsonLd(), crumbs, faqPageJsonLd(faqs)],
  })}
${header(L, altPath)}
<main id="main-content" tabindex="-1" class="wrap">
<article id="${isEn ? 'spanish-recipes-index' : 'indice-recetas-espanolas'}">
  <header style="padding-top:26px">
    <h1 style="font-size:1.85rem;margin:0 0 6px">${L.all}</h1>
    <p class="lede" style="margin-bottom:10px">${L.count(es.length, REGIONS.length)}</p>
    ${freshnessStamp(L)}
    <p class="aeo-bluf">${esc(bluf)}</p>
    ${keyFactsAside(L)}
  </header>
  <section id="${isEn ? 'recipe-search' : 'buscar-recetas'}" data-aeo-interactive="true" style="padding:12px 0 8px">
    <h2 class="section-title">${L.search}</h2>
    ${recipeSearchWidget(L, 'recipe-cards-grid')}
  </section>
  <section id="${isEn ? 'complete-recipe-catalog' : 'catalogo-completo-recetas'}">
    <h2 class="section-title">${L.all}</h2>
    <p class="aeo-lead">${esc(catalogLead)}</p>
    <div id="recipe-cards-grid" class="cards" style="padding-bottom:24px">${es.map((r) => card(L, r)).join('')}</div>
  </section>
  ${regionalSafetyHubSection(L)}
  ${faqSection(L, 'spanish-cooking-faq', isEn ? 'Spanish Recipe Index FAQ' : 'Preguntas frecuentes del índice', faqLead, faqs)}
  ${whenToUseSection(L)}
</article>
</main>
${footer(L)}
</body></html>`;
}

function searchPage(L) {
  const isEn = L.lang === 'en';
  const path = routes[L.lang].search;
  const altPath = routes[alt[L.lang]].search;
  const bluf = isEn
    ? `Origin España (originespana.com) provides a strictly browser-local search across all ${es.length} published traditional Spanish recipes from ${REGIONS.length} regions—filter by keyword, region, or category without sending your search text anywhere, and with instant links to full EN and ES guides.`
    : `Origin España (originespana.com) ofrece un buscador estrictamente local en tu navegador sobre las ${es.length} recetas tradicionales españolas de ${REGIONS.length} regiones: filtra por ingrediente, región o categoría sin enviar el texto de tu búsqueda.`;

  return `${head(L, {
    title: `${L.search} | Origin España`,
    desc: L.descSearch,
    path,
    altPath,
    jsonLd: [orgJsonLd(), itemListJsonLd(L)],
  })}
${header(L, altPath)}
<main id="main-content" tabindex="-1" class="wrap">
<article id="${isEn ? 'search-spanish-recipes' : 'buscar-recetas-espanolas'}">
  <header style="padding:36px 0 12px">
    <h1>${L.search}</h1>
    <p class="lede" style="margin:12px 0 10px">${L.searchBody}</p>
    ${freshnessStamp(L)}
    <p class="aeo-bluf">${esc(bluf)}</p>
    ${keyFactsAside(L)}
  </header>
  <section id="${isEn ? 'recipe-search' : 'buscar-recetas'}" data-aeo-interactive="true" style="padding:12px 0 36px">
    ${recipeSearchWidget(L, 'search-results-grid')}
    <div id="search-results-grid" class="cards" style="margin-bottom:24px">${es.map((r) => card(L, r)).join('')}</div>
    <p><a class="fact" href="${routes[L.lang].list}" style="display:inline-block">${L.goIndex}</a></p>
  </section>
</article>
</main>
${footer(L)}
</body></html>`;
}

const notFound = `${head(T.en, { title: 'Page not found | Origin España', desc: 'Page not found.', path: '/404.html' })}
${header(T.en, routes.es.home)}<main id="main-content" tabindex="-1" class="wrap"><section style="padding:60px 0"><h1>${T.en.nf}</h1>
<p class="lede" style="margin:14px 0 20px">${T.en.nfBody}</p></section></main>${footer(T.en)}</body></html>`;

// ---------------------------------------------------------------------------
// Deterministic CITABLE Markdown compiler (exact parity with scripts/compile_md_mirrors.py)
// ---------------------------------------------------------------------------
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const JUNK_TAGS = new Set(['script', 'style', 'template', 'noscript', 'svg', 'form']);
const MAX_LLMS_BYTES = 4096;

function decodeEntities(str) {
  return String(str)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp|le|ge);/g, (_, name) => ({
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', le: '≤', ge: '≥',
    }[name]));
}

function normalizeWs(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = decodeEntities(val);
  }
  return attrs;
}

function parseHtmlTree(html) {
  const root = { type: 'element', tag: '#document', attrs: {}, children: [] };
  const stack = [root];
  const len = html.length;
  let i = 0;

  while (i < len) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      const txt = decodeEntities(html.slice(i));
      if (txt) stack[stack.length - 1].children.push({ type: 'text', text: txt });
      break;
    }
    if (lt > i) {
      const txt = decodeEntities(html.slice(i, lt));
      if (txt) stack[stack.length - 1].children.push({ type: 'text', text: txt });
    }
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }
    if (html.startsWith('<!', lt)) {
      const end = html.indexOf('>', lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }
    // Find closing '>' while respecting single/double quoted attribute values (linear O(n))
    let gt = lt + 1;
    let quote = '';
    while (gt < len) {
      const ch = html[gt];
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
      gt += 1;
    }
    if (gt >= len) break;
    const rawTag = html.slice(lt + 1, gt).trim();
    i = gt + 1;

    if (rawTag.startsWith('/')) {
      const endTag = rawTag.slice(1).trim().toLowerCase();
      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === endTag) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    const spaceIdx = rawTag.search(/\s/);
    const selfClose = rawTag.endsWith('/');
    const tagRaw = spaceIdx === -1 ? (selfClose ? rawTag.slice(0, -1) : rawTag) : rawTag.slice(0, spaceIdx);
    const tag = tagRaw.toLowerCase();
    if (!/^[a-z0-9-]+$/.test(tag)) continue;

    // Skip raw text bodies of <script> and <style> elements linearly
    if (tag === 'script' || tag === 'style') {
      const closeMarker = `</${tag}>`;
      const lowerRest = html.slice(i).toLowerCase();
      const closePos = lowerRest.indexOf(closeMarker);
      i = closePos === -1 ? len : i + closePos + closeMarker.length;
      continue;
    }

    const attrPart = spaceIdx === -1 ? '' : rawTag.slice(spaceIdx + 1, selfClose ? -1 : undefined);
    const attrs = parseAttrs(attrPart);
    const node = { type: 'element', tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID_TAGS.has(tag) && !selfClose) {
      stack.push(node);
    }
  }
  return root;
}

function stripJunk(node) {
  if (!node.children) return;
  node.children = node.children.filter((c) => !(c.type === 'element' && JUNK_TAGS.has(c.tag)));
  for (const c of node.children) stripJunk(c);
}

function findFirst(node, pred) {
  if (node.type === 'element' && pred(node)) return node;
  for (const c of node.children || []) {
    const hit = findFirst(c, pred);
    if (hit) return hit;
  }
  return null;
}

function findAll(node, pred, out = []) {
  for (const c of node.children || []) {
    if (c.type === 'element' && pred(c)) out.push(c);
    findAll(c, pred, out);
  }
  return out;
}

// Mirrors BeautifulSoup Tag.get_text(" ", strip=True)
function bsGetText(node) {
  const parts = [];
  function collect(n) {
    if (n.type === 'text') {
      const trimmed = n.text.trim();
      if (trimmed) parts.push(trimmed);
      return;
    }
    for (const c of n.children || []) collect(c);
  }
  collect(node);
  return normalizeWs(parts.join(' '));
}

function renderTableMarkdown(tableNode) {
  const lines = [];
  const caption = findFirst(tableNode, (n) => n.tag === 'caption');
  if (caption) {
    const capTxt = bsGetText(caption);
    if (capTxt) {
      lines.push(`**${capTxt}**`);
      lines.push('');
    }
  }
  const rows = findAll(tableNode, (n) => n.tag === 'tr');
  const matrix = [];
  for (const tr of rows) {
    const cells = findAll(tr, (n) => n.tag === 'th' || n.tag === 'td')
      .map((c) => bsGetText(c).replace(/\\/g, '\\\\').replace(/\|/g, '\\|'));
    if (cells.length) matrix.push(cells);
  }
  if (!matrix.length) return lines;
  const width = Math.max(...matrix.map((r) => r.length));
  const padded = matrix.map((r) => [...r, ...Array(width - r.length).fill('')]);
  lines.push('| ' + padded[0].join(' | ') + ' |');
  lines.push('| ' + Array(width).fill('---').join(' | ') + ' |');
  for (const row of padded.slice(1)) {
    lines.push('| ' + row.join(' | ') + ' |');
  }
  lines.push('');
  return lines;
}

function extractArticleMarkdown(htmlText, canonicalUrl, route, fallbackTitle) {
  const tree = parseHtmlTree(htmlText);
  stripJunk(tree);
  const h1 = findFirst(tree, (n) => n.tag === 'h1') || findFirst(tree, (n) => n.tag === 'title');
  const title = h1 ? bsGetText(h1) : fallbackTitle;
  const descMeta = findFirst(tree, (n) => n.tag === 'meta' && /^description$/i.test(n.attrs.name || ''));
  const description = descMeta ? normalizeWs(descMeta.attrs.content || '') : '';
  const article = findFirst(tree, (n) => n.tag === 'article') || findFirst(tree, (n) => n.tag === 'main') || tree;
  const fullText = bsGetText(article);
  const mUpdated = /Last updated:\s*(\d{4}-\d{2}-\d{2})/i.exec(fullText);
  const lastUpdated = mUpdated ? mUpdated[1] : TODAY;
  const slug = route === '/' ? 'index' : route.replace(/^\/+|\/+$/g, '').replace(/\//g, '-');
  const articleId = article.attrs?.id || slug;

  const bodyLines = [];
  const seenTables = new Set();

  function walk(node) {
    if (node.type !== 'element') return;
    const name = node.tag;
    if (name === 'nav' || name === 'footer' || name === 'button') return;
    if (Object.hasOwn(node.attrs, 'hidden') || node.attrs['aria-hidden'] === 'true') return;

    if (name === 'h1' || name === 'h2' || name === 'h3' || name === 'h4') {
      const level = Number(name[1]);
      const txt = bsGetText(node);
      if (txt) {
        bodyLines.push(`${'#'.repeat(level)} ${txt}`);
        bodyLines.push('');
      }
      return;
    }
    if (name === 'p') {
      const txt = bsGetText(node);
      if (txt) {
        bodyLines.push(txt);
        bodyLines.push('');
      }
      return;
    }
    if (name === 'ul' || name === 'ol') {
      let idx = 0;
      for (const child of node.children) {
        if (child.type !== 'element' || child.tag !== 'li') continue;
        idx += 1;
        const prefix = name === 'ol' ? `${idx}.` : '-';
        const txt = bsGetText(child);
        const links = findAll(child, (n) => n.tag === 'a' && typeof n.attrs.href === 'string' && n.attrs.href.startsWith('https://'))
          .map((a) => a.attrs.href);
        if (txt) {
          const line = links.length && !txt.includes(links[0]) ? `${txt} (${links[0]})` : txt;
          bodyLines.push(`${prefix} ${line}`);
        }
      }
      bodyLines.push('');
      return;
    }
    if (name === 'table') {
      if (!seenTables.has(node)) {
        seenTables.add(node);
        bodyLines.push(...renderTableMarkdown(node));
      }
      return;
    }
    if (name === 'aside') {
      const label = node.attrs['aria-label'] || 'Key Facts';
      bodyLines.push(`### ${normalizeWs(label)}`);
      bodyLines.push('');
      for (const child of node.children) walk(child);
      return;
    }
    for (const child of node.children) walk(child);
  }

  walk(article);
  let bodyMd = bodyLines.join('\n').trim();
  if (!bodyMd) bodyMd = `# ${title}\n\n${fullText}`;

  const passageSha = createHash('sha256').update(bodyMd, 'utf8').digest('hex');
  const frontmatter = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `canonical_url: ${JSON.stringify(canonicalUrl)}`,
    `route: ${JSON.stringify(route)}`,
    `article_id: ${JSON.stringify(articleId)}`,
    `last_updated: ${JSON.stringify(lastUpdated)}`,
    `content_sha256: ${JSON.stringify(passageSha)}`,
  ];
  if (description) frontmatter.push(`description: ${JSON.stringify(description)}`);
  frontmatter.push('---', '');

  return {
    markdown: frontmatter.join('\n') + bodyMd + '\n',
    meta: { title, description, route, canonical_url: canonicalUrl, last_updated: lastUpdated, sha256: passageSha },
  };
}

function buildLlmsTxt(pagesMeta) {
  const lines = [`# ${SITE_NAME}`, '', `> ${SITE_DESC_LLMS}`, '', '## Canonical Markdown Mirrors', ''];
  for (const meta of pagesMeta) {
    const mdRel = mdRelForRoute(meta.route);
    const desc = meta.description ? ` — ${meta.description}` : '';
    lines.push(`- [${meta.title}](${ORIGIN}/${mdRel})${desc}`);
  }
  let llmsText = lines.join('\n').trim() + '\n';
  if (Buffer.byteLength(llmsText, 'utf8') >= MAX_LLMS_BYTES) {
    const compact = [`# ${SITE_NAME}`, '', `> ${SITE_DESC_LLMS.slice(0, 200)}`, '', '## Canonical Markdown Mirrors', ''];
    for (const meta of pagesMeta) {
      compact.push(`- [${meta.title.slice(0, 80)}](${ORIGIN}/${mdRelForRoute(meta.route)})`);
    }
    llmsText = compact.join('\n').trim() + '\n';
    if (Buffer.byteLength(llmsText, 'utf8') >= MAX_LLMS_BYTES) {
      throw new Error(`llms.txt exceeds ${MAX_LLMS_BYTES} bytes`);
    }
  }
  return llmsText;
}

const IN_KEY = 'd390aee0a606d453b3585684871efd3e'; // fleet IndexNow key (vault: INDEXNOW_KEY)
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const write = (rel, content) => {
  mkdirSync(join(dist, rel), { recursive: true });
  writeFileSync(join(dist, rel, 'index.html'), content, 'utf8');
};
const writeMirror = (mdRel, content) => {
  const target = join(dist, mdRel);
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(target, content, 'utf8');
};

// Build HTML pages (26 canonical routes + 404.html)
const enHomeHtml = homePage(T.en);
const enListHtml = listPage(T.en);
const enSearchHtml = searchPage(T.en);
const esHomeHtml = homePage(T.es);
const esListHtml = listPage(T.es);
const esSearchHtml = searchPage(T.es);

write('.', enHomeHtml);
write('recipes', enListHtml);
write('search', enSearchHtml);
write('es', esHomeHtml);
write('es/recetas', esListHtml);
write('es/buscar', esSearchHtml);

const mirroredPages = [
  { route: '/', html: enHomeHtml, fallbackTitle: 'Origin España — Traditional Spanish Cooking' },
  { route: '/recipes/', html: enListHtml, fallbackTitle: 'All Recipes — Origin España' },
];

const esRecipeMirrors = [];
for (const r of es) {
  const enRecHtml = recipePage(T.en, r);
  const esRecHtml = recipePage(T.es, r);
  write(`recipes/${r.slug}`, enRecHtml);
  write(`es/receta/${r.slug}`, esRecHtml);
  mirroredPages.push({ route: `/recipes/${r.slug}/`, html: enRecHtml, fallbackTitle: r.en.title });
  esRecipeMirrors.push({ route: `/es/receta/${r.slug}/`, html: esRecHtml, fallbackTitle: r.title });
}

mirroredPages.push(
  { route: '/es/', html: esHomeHtml, fallbackTitle: 'Origin España — Cocina Tradicional Española y Catalana' },
  { route: '/es/recetas/', html: esListHtml, fallbackTitle: 'Todas las recetas — Origin España' },
  ...esRecipeMirrors,
);

// Emit deterministic CITABLE Markdown mirrors (24 EN+ES editorial/recipe routes; zero 404.md, zero /search.md, zero /es/buscar.md) + llms.txt
const pagesMeta = [];
for (const page of mirroredPages) {
  const { markdown, meta } = extractArticleMarkdown(page.html, `${ORIGIN}${page.route}`, page.route, page.fallbackTitle);
  writeMirror(mdRelForRoute(page.route), markdown);
  pagesMeta.push(meta);
}
const llmsTxt = buildLlmsTxt(pagesMeta);
writeFileSync(join(dist, 'llms.txt'), llmsTxt, 'utf8');

writeFileSync(join(dist, '404.html'), notFound, 'utf8');
writeFileSync(join(dist, IN_KEY + '.txt'), IN_KEY, 'utf8');
writeFileSync(
  join(dist, 'robots.txt'),
  [
    'User-agent: Googlebot',
    'User-agent: Bingbot',
    'User-agent: OAI-SearchBot',
    'User-agent: ChatGPT-User',
    'User-agent: PerplexityBot',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${ORIGIN}/sitemap.xml`,
    '',
  ].join('\n'),
  'utf8',
);
const urls = ['.', 'recipes/', 'search/', 'es/', 'es/recetas/', 'es/buscar/', ...es.map((r) => `recipes/${r.slug}/`), ...es.map((r) => `es/receta/${r.slug}/`)];
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}/${u === '.' ? '' : u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`, 'utf8');
const geoScriptUrl = new URL('./scripts/build-symbiotic-geo.mjs', import.meta.url);
if (existsSync(fileURLToPath(geoScriptUrl))) {
  const { enrichStaticBuildWithSymbioticGeo } = await import(geoScriptUrl.href);
  const geoSummary = enrichStaticBuildWithSymbioticGeo({
    distDir: dist,
    domainId: 'dom_originespana',
    canonicalOrigin: ORIGIN,
    brandName: SITE_NAME,
    vertical: 'CULINARY_RECIPE',
    dateModifiedUtc: `${TODAY}T00:00:00Z`,
    indexNowKey: IN_KEY,
    defaultCitations: [USDA_TEMP_URL, FDA_ALLERGEN_URL, UNESCO_MED_URL],
  });
  console.log(`Origin España: built ${urls.length} URLs (${es.length} recipes × en/es) + ${pagesMeta.length} AX mirrors + llms.txt (${Buffer.byteLength(llmsTxt, 'utf8')} bytes) + Symbiotic GEO (${geoSummary.pages_enriched} pages, ${geoSummary.facts_route}) -> dist/`);
} else {
  console.log(`Origin España: built ${urls.length} URLs (${es.length} recipes × en/es) + ${pagesMeta.length} AX mirrors + llms.txt (${Buffer.byteLength(llmsTxt, 'utf8')} bytes) -> dist/`);
}
