/* MealMind business module: recipe cards + nutrition summary + smart shopping list (BYOK).
   Flow: snap a recipe photo or paste a link -> with your own key build a recipe card
   (ingredients / steps / per-serving nutrition) -> merge ingredients into a smart
   shopping list -> tick items off -> export Markdown or CSV. All saved locally.
   v1 does not place orders or connect to a delivery service, does not push reminders,
   and does not give medical or dietary advice.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }.
   Limits are soft (localStorage, resettable by clearing storage). */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'mealmind',
  title: 'Recipes',
  order: 70,
  async init(ctx) {
    const api = makeMealMind(ctx.config, ctx);
    ctx.mealmind = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

export function makeMealMind(config, ctx) {
  const cfg = config || {};
  const rLimit = makeLimit({ prefix: cfg.rLimitPrefix || 'mealmind_recipe_', max: cfg.recipeMax || 3 });
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'mealmind_ai_', max: 15 });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function nowIso() { return new Date().toISOString(); }
  function ts(v) { const n = Number(v); return isFinite(n) ? n : (Date.parse(String(v || '')) || 0); }
  function money(v) { return '$' + (Math.round((Number(v) || 0) * 100) / 100).toFixed(2); }

  /* ---------- recipes ---------- */

  async function listRecipes() {
    const rows = await ctx.db.getAll('recipes');
    return rows.sort((a, b) => ts(b.updatedAt) - ts(a.updatedAt));
  }

  async function saveRecipe(rec) {
    const title = String(rec.title || '').trim();
    if (!title) return { ok: false, error: 'Enter a recipe title.' };
    const row = {
      title,
      source: String(rec.source || 'manual'),
      url: String(rec.url || ''),
      servings: Number(rec.servings) || 1,
      prepMinutes: Number(rec.prepMinutes) || 0,
      ingredients: normalizeIngredients(rec.ingredients),
      steps: normalizeSteps(rec.steps),
      nutrition: normalizeNutrition(rec.nutrition),
      tags: normalizeTags(rec.tags),
      ingredientCount: normalizeIngredients(rec.ingredients).length,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    const id = await ctx.db.add('recipes', row);
    rLimit.recordUsage();
    return { ok: true, id };
  }

  async function updateRecipe(id, changes) {
    const cur = await ctx.db.get('recipes', id);
    if (!cur) return { ok: false, error: 'Recipe not found.' };
    const c = Object.assign({}, changes || {});
    if (c.ingredients) c.ingredientCount = c.ingredients.length;
    c.updatedAt = nowIso();
    const next = await ctx.db.update('recipes', id, c);
    if (!next) return { ok: false, error: 'Recipe not found.' };
    return { ok: true };
  }

  async function removeRecipe(id) { return ctx.db.remove('recipes', id); }

  function normalizeIngredients(raw) {
    const arr = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.ingredients) ? raw.ingredients : []);
    return arr.map((i) => ({
      item: String(i.item || ''),
      qty: Number(i.qty) || 0,
      unit: String(i.unit || '')
    })).filter((i) => i.item);
  }

  function normalizeSteps(raw) {
    const arr = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.steps) ? raw.steps : []);
    return arr.map((s) => String(s || '')).filter(Boolean);
  }

  function normalizeNutrition(raw) {
    const n = raw || {};
    return {
      calories: Number(n.calories) || 0,
      protein: Number(n.protein) || 0,
      carbs: Number(n.carbs) || 0,
      fat: Number(n.fat) || 0,
      fiber: Number(n.fiber) || 0,
      sodium: Number(n.sodium) || 0
    };
  }

  function normalizeTags(raw) {
    const arr = Array.isArray(raw) ? raw : (Array.isArray(raw && raw.tags) ? raw.tags : []);
    return arr.map((t) => String(t || '')).filter(Boolean);
  }

  /* ---------- shopping list ---------- */

  async function listItems() {
    const rows = await ctx.db.getAll('lists');
    return rows.sort((a, b) => (a.item || '').localeCompare(b.item || ''));
  }

  async function setItem(rec, checked) {
    const cur = await ctx.db.get('lists', rec.id);
    if (!cur) return { ok: false, error: 'Item not found.' };
    await ctx.db.update('lists', rec.id, { checked: !!checked, updatedAt: nowIso() });
    return { ok: true };
  }

  async function removeItem(id) { return ctx.db.remove('lists', id); }

  async function clearList() {
    const rows = await ctx.db.getAll('lists');
    for (const r of rows) await ctx.db.remove('lists', r.id);
    return rows.length;
  }

  /* Merge ingredients across recipes: same item+unit sums quantities. */
  function mergeIngredients(recipes) {
    const map = {};
    for (const r of recipes) {
      for (const ing of (r.ingredients || [])) {
        const key = (String(ing.item || '').toLowerCase() + '|' + String(ing.unit || '').toLowerCase());
        if (!map[key]) map[key] = { item: ing.item, unit: ing.unit, qty: 0 };
        map[key].qty += Number(ing.qty) || 0;
      }
    }
    return Object.keys(map).map((k) => {
      const v = map[k];
      return { item: v.item, qty: Math.round(v.qty * 100) / 100, unit: v.unit };
    }).sort((a, b) => (a.item || '').localeCompare(b.item || ''));
  }

  async function addMerged(recipeIds) {
    const all = await listRecipes();
    const picked = all.filter((r) => recipeIds.indexOf(Number(r.id)) >= 0);
    const merged = mergeIngredients(picked);
    let added = 0;
    for (const m of merged) {
      await ctx.db.add('lists', { item: m.item, qty: m.qty, unit: m.unit, checked: false, recipeId: null, createdAt: nowIso(), updatedAt: nowIso() });
      added++;
    }
    return { ok: true, added };
  }

  /* ---------- BYOK recipe reading ---------- */

  async function readPhotoFile(file) {
    if (!ctx.settings || !ctx.gemini) return { ok: false, error: 'AI is not configured.' };
    const key = ctx.settings.getKey() || '';
    if (!key) return { ok: false, error: 'No API key. Add your key in Settings first.' };
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    const dataUrl = await fileToDataUrl(file);
    const b64 = String(dataUrl).split(',')[1] || '';
    const mime = (String(file.type || 'image/png').match(/^image\/(png|jpeg|webp)$/) || ['', 'image/png'])[1];
    const parts = [
      { text: (cfg.aiPrompt || 'Read this recipe photo and return the recipe card as JSON.') },
      { inlineData: { mimeType: mime, data: b64 } }
    ];
    const r = await ctx.gemini.extract({}, { apiKey: key, provider: 'gemini', toParts: parts });
    if (!r.ok) return r;
    if (!normalizeIngredients(r.data).length) return { ok: false, error: 'No ingredients recognised. Try a clearer photo.' };
    aiLimit.recordUsage();
    return { ok: true, data: r.data };
  }

  async function buildFromText(text) {
    if (!ctx.settings || !ctx.gemini) return { ok: false, error: 'AI is not configured.' };
    const key = ctx.settings.getKey() || '';
    if (!key) return { ok: false, error: 'No API key. Add your key in Settings first.' };
    if (!ctx.pro.isPro() && !aiLimit.canUse()) {
      return { ok: false, error: 'AI limit reached for this month (up to ' + aiLimit.max + '). Pro removes the limit.' };
    }
    const r = await ctx.gemini.extract(text, { apiKey: key, provider: 'gemini' });
    if (!r.ok) return r;
    if (!normalizeIngredients(r.data).length) return { ok: false, error: 'No ingredients recognised. Check the pasted text and try again.' };
    aiLimit.recordUsage();
    return { ok: true, data: r.data };
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(file);
    });
  }

  function mockCard() {
    return {
      title: 'One-pan lemon chicken',
      servings: 4,
      prepMinutes: 35,
      ingredients: [
        { item: 'chicken thighs', qty: 6, unit: 'pieces' },
        { item: 'lemon', qty: 1, unit: 'whole' },
        { item: 'garlic', qty: 3, unit: 'cloves' },
        { item: 'broccoli', qty: 2, unit: 'cups' }
      ],
      steps: ['Season the chicken and sear in a hot pan.', 'Add lemon, garlic and broccoli.', 'Cover and roast until cooked through.'],
      nutrition: { calories: 380, protein: 32, carbs: 12, fat: 22, fiber: 4, sodium: 420 },
      tags: ['dinner', 'one-pan']
    };
  }

  /* ---------- exports ---------- */

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildMarkdown(r) {
    const lines = [];
    lines.push('# ' + (r.title || 'Recipe'));
    lines.push('');
    lines.push('**Servings:** ' + (r.servings || 1) + (r.prepMinutes ? ' \u00b7 **Prep:** ' + r.prepMinutes + ' min' : ''));
    if (r.url) lines.push('**Source:** ' + r.url);
    lines.push('');
    lines.push('## Ingredients');
    for (const i of (r.ingredients || [])) lines.push('- ' + (i.qty ? i.qty : '') + (i.unit ? ' ' + i.unit : '') + (i.item ? ' ' + i.item : '').trim());
    lines.push('');
    lines.push('## Method');
    (r.steps || []).forEach((s, i) => lines.push((i + 1) + '. ' + s));
    lines.push('');
    lines.push('## Nutrition (per serving)');
    const n = r.nutrition || {};
    lines.push('- Calories: ' + (n.calories || 0) + ' kcal');
    lines.push('- Protein: ' + (n.protein || 0) + ' g \u00b7 Carbs: ' + (n.carbs || 0) + ' g \u00b7 Fat: ' + (n.fat || 0) + ' g');
    lines.push('- Fiber: ' + (n.fiber || 0) + ' g \u00b7 Sodium: ' + (n.sodium || 0) + ' mg');
    return lines.join('\n');
  }

  async function exportMarkdown() {
    const rows = await listRecipes();
    if (!rows.length) return 0;
    const doc = rows.reduce((acc, r) => acc + (acc ? '\n\n---\n\n' : '') + buildMarkdown(r), '');
    download('mealmind-recipes.md', doc, 'text/markdown');
    return rows.length;
  }

  async function exportListCsv() {
    const rows = await listItems();
    if (!rows.length) return 0;
    const header = 'item,qty,unit,checked';
    const body = rows.map((r) => [r.item, r.qty, r.unit, r.checked ? 'yes' : 'no'].join(',')).join('\n');
    download('mealmind-shopping-list.csv', header + '\n' + body, 'text/csv');
    return rows.length;
  }

  /* ---------- UI ---------- */

  function renderLimits(el) {
    const node = el.querySelector('[data-x="limits"]');
    if (node) node.textContent = 'Free limits this month \u2014 recipes: ' + rLimit.remaining() + '/' + rLimit.max +
      ' \u00b7 AI: ' + aiLimit.remaining() + '/' + aiLimit.max + '.';
  }

  async function renderRecipes(el) {
    const rows = await listRecipes();
    const box = el.querySelector('[data-x="recipes"]');
    if (!rows.length) {
      box.innerHTML = '<p class="empty">No recipes yet. Snap a photo, paste a link, or enter one by hand.</p>';
      return;
    }
    box.innerHTML = rows.map((r) => {
      const n = r.nutrition || {};
      return '<div class="add-form" data-r="' + r.id + '">' +
        '<div class="row between"><h3>' + esc(r.title) + '</h3><span class="muted small">' + (r.servings || 1) + ' servings \u00b7 ' + (n.calories || 0) + ' kcal/serving</span></div>' +
        '<p class="muted small">' + (r.ingredients || []).length + ' ingredients' + (r.tags && r.tags.length ? ' \u00b7 ' + r.tags.map((t) => '<span class="chip">' + esc(t) + '</span>').join(' ') : '') + '</p>' +
        '<div class="row"><button class="ghost" data-addl="' + r.id + '">Add to list</button>' +
        '<button class="ghost" data-md="' + r.id + '">Markdown</button>' +
        '<button class="ghost" data-del="' + r.id + '">Delete</button></div>' +
      '</div>';
    }).join('');
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Delete this recipe?')) return;
      await removeRecipe(Number(b.dataset.del));
      renderRecipes(el);
    }));
    box.querySelectorAll('[data-addl]').forEach((b) => b.addEventListener('click', async () => {
      const res = await addMerged([Number(b.dataset.addl)]);
      const status = el.querySelector('[data-x="status"]');
      if (status) status.textContent = res.ok ? ('Added ' + res.added + ' ingredient' + (res.added === 1 ? '' : 's') + ' to the shopping list.') : res.error;
      renderList(el);
    }));
    box.querySelectorAll('[data-md]').forEach((b) => b.addEventListener('click', async () => {
      const all = await listRecipes();
      const r = all.find((x) => Number(x.id) === Number(b.dataset.md));
      if (r) download('mealmind-' + (r.title || 'recipe').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.md', buildMarkdown(r), 'text/markdown');
    }));
  }

  async function renderList(el) {
    const rows = await listItems();
    const box = el.querySelector('[data-x="list"]');
    if (!rows.length) {
      box.innerHTML = '<p class="empty">No shopping list items. Add ingredients from a recipe.</p>';
      return;
    }
    box.innerHTML = rows.map((r) =>
      '<div class="row between item" data-li="' + r.id + '">' +
        '<label class="inline"><input type="checkbox" data-chk="' + r.id + '"' + (r.checked ? ' checked' : '') + ' /> ' +
        '<span class="' + (r.checked ? 'strike' : '') + '">' + esc(r.item) + (r.qty ? ' \u00b7 ' + r.qty + (r.unit ? ' ' + esc(r.unit) : '') : '') + '</span></label>' +
        '<button class="ghost tiny" data-ldel="' + r.id + '">x</button>' +
      '</div>').join('');
    box.querySelectorAll('[data-chk]').forEach((c) => c.addEventListener('change', async () => {
      await setItem({ id: Number(c.dataset.chk) }, c.checked);
      renderList(el);
    }));
    box.querySelectorAll('[data-ldel]').forEach((b) => b.addEventListener('click', async () => {
      await removeItem(Number(b.dataset.ldel));
      renderList(el);
    }));
  }

  function render(el) {
    el.innerHTML =
      '<div class="panel narrow">' +
        '<h2>Recipes</h2>' +
        '<div class="row between"><p class="muted small" data-x="limits"></p>' +
        '<button class="ghost" data-x="upgrade">Upgrade to Pro ($14.99)</button></div>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>New recipe</h3>' +
        '<div class="grid2">' +
          '<label><span>Title</span><input data-x="title" placeholder="One-pan lemon chicken" /></label>' +
          '<label><span>Servings</span><input data-x="servings" type="number" min="1" value="4" /></label>' +
        '</div>' +
        '<div class="row wrap">' +
          '<label class="file"><span>Photo</span><input data-x="photo" type="file" accept="image/*" /></label>' +
          '<label class="file"><span>Paste link</span><input data-x="link" placeholder="https://\u2026 (you paste the page text)" /></label>' +
          '<label class="inline"><input data-x="mock" type="checkbox" /> Use mock (offline test)</label>' +
        '</div>' +
        '<label><span>Or paste recipe text</span><textarea data-x="text" rows="4" placeholder="Paste the recipe title, ingredients and method\u2026"></textarea></label>' +
        '<div class="row"><button class="primary" data-x="gen">Generate card</button>' +
        '<button class="ghost" data-x="export">Export all (Markdown)</button></div>' +
        '<p class="muted small" data-x="status"></p>' +
      '</div>' +
      '<div class="panel narrow add-form">' +
        '<h3>Shopping list</h3>' +
        '<div class="row"><button class="ghost" data-x="exportlist">Export CSV</button>' +
        '<button class="ghost" data-x="clearlist">Clear checked</button></div>' +
        '<div data-x="list"></div>' +
      '</div>' +
      '<div class="panel narrow"><h3>Recipe library</h3><div data-x="recipes"></div></div>';

    const q = (x) => el.querySelector('[data-x="' + x + '"]');
    const upgradeBtn = el.querySelector('[data-x="upgrade"]');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => ctx.pro && ctx.pro.openCheckout());

    async function finishCard(data, source, url) {
      const title = String(data.title || '').trim();
      if (!title) { q('status').textContent = 'Enter a recipe title.'; return; }
      const res = await saveRecipe(Object.assign({}, data, { source, url }));
      if (!res.ok) { q('status').textContent = res.error; return; }
      q('text').value = ''; q('link').value = '';
      q('status').textContent = 'Recipe card created: ' + title;
      renderLimits(el);
      renderRecipes(el);
    }

    q('gen').addEventListener('click', async () => {
      const mock = !!q('mock').checked;
      const link = String(q('link').value || '').trim();
      const text = String(q('text').value || '').trim();
      if (mock) { await finishCard(mockCard(), 'mock', link); return; }
      if (!text && !link) { q('status').textContent = 'Paste recipe text or a link first.'; return; }
      const input = (text || link) + (link && text ? '\n\n' + text : '');
      q('status').textContent = 'Reading recipe\u2026';
      const r = await buildFromText(input);
      if (!r.ok) { q('status').textContent = r.error; return; }
      await finishCard(r.data, 'text', link);
    });

    q('photo').addEventListener('change', async () => {
      const file = q('photo').files[0];
      q('status').textContent = 'Reading photo\u2026';
      const r = await readPhotoFile(file);
      if (!r.ok) { q('status').textContent = r.error; q('photo').value = ''; return; }
      await finishCard(r.data, 'photo', '');
      q('photo').value = '';
    });

    q('export').addEventListener('click', async () => {
      const n = await exportMarkdown();
      q('status').textContent = n ? ('Exported ' + n + ' recipe' + (n === 1 ? '' : 's') + ' as Markdown.') : 'No recipes to export.';
    });

    q('exportlist').addEventListener('click', async () => {
      const n = await exportListCsv();
      q('status').textContent = n ? ('Exported ' + n + ' list item' + (n === 1 ? '' : 's') + ' as CSV.') : 'No items to export.';
    });

    q('clearlist').addEventListener('click', async () => {
      if (!confirm('Clear checked items?')) return;
      const rows = await listItems();
      const checked = rows.filter((r) => r.checked);
      for (const r of checked) await removeItem(r.id);
      renderList(el);
    });

    renderLimits(el);
    renderRecipes(el);
    renderList(el);
  }

  return {
    normalizeIngredients, normalizeSteps, normalizeNutrition, normalizeTags,
    mergeIngredients, buildMarkdown,
    listRecipes, saveRecipe, updateRecipe, removeRecipe,
    listItems, setItem, removeItem, clearList, addMerged,
    readPhotoFile, buildFromText, exportMarkdown, exportListCsv, render
  };
}
