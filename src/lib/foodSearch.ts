import type { Food, Micros } from './types'

const r1 = (n: number) => Math.round(n * 10) / 10

/* ---------- USDA FoodData Central (generic foods, public domain) ---------- */

interface UsdaNutrient { nutrientNumber?: string; value?: number; unitName?: string }
interface UsdaFood { fdcId: number; description: string; brandOwner?: string; brandName?: string; dataType?: string; servingSize?: number; servingSizeUnit?: string; householdServingFullText?: string; foodNutrients?: UsdaNutrient[] }

function usdaToFood(f: UsdaFood): Food | null {
  const n = (num: string) => f.foodNutrients?.find((x) => x.nutrientNumber === num)?.value
  const p = n('203') ?? 0
  const c = n('205') ?? 0
  const fat = n('204') ?? 0
  let kcal = n('208') ?? n('957') ?? n('958')
  if (kcal === undefined) kcal = p * 4 + c * 4 + fat * 9
  if (!kcal) return null
  // search results are per 100 g; branded items may list a serving size in grams
  const grams = f.servingSize && f.servingSizeUnit?.toLowerCase() === 'g' ? f.servingSize : 100
  const k = grams / 100
  const micros: Micros = { fiber: r1((n('291') ?? 0) * k), sugar: r1((n('269') ?? n('2000') ?? 0) * k), satFat: r1((n('606') ?? 0) * k), sodium: Math.round((n('307') ?? 0) * k) }
  const name = f.description.charAt(0) + f.description.slice(1).toLowerCase()
  return {
    id: `usda_${f.fdcId}`,
    name,
    brand: f.brandName || f.brandOwner,
    serving: grams === 100 ? '100 g' : `${f.householdServingFullText ? f.householdServingFullText + ' · ' : ''}${grams} g`,
    grams,
    kcal: Math.round(kcal * k),
    p: r1(p * k),
    c: r1(c * k),
    f: r1(fat * k),
    micros,
    source: 'usda',
  }
}

export async function searchUsda(q: string, key: string | undefined, signal: AbortSignal): Promise<Food[]> {
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key || 'DEMO_KEY')}&query=${encodeURIComponent(q)}&pageSize=15&dataType=${encodeURIComponent('Foundation,SR Legacy,Survey (FNDDS)')}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(res.status === 429 ? 'USDA hourly limit reached' : `USDA ${res.status}`)
  const j = (await res.json()) as { foods?: UsdaFood[] }
  return (j.foods ?? []).map(usdaToFood).filter((x): x is Food => !!x)
}

/* ---------- Open Food Facts (branded products, crowdsourced, ODbL) ---------- */

interface OffProduct { code?: string; product_name?: string; brands?: string | string[]; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, number> }

function offToFood(p: OffProduct): Food | null {
  const nm = p.nutriments ?? {}
  const kcal100 = nm['energy-kcal_100g'] ?? (nm['energy_100g'] ? nm['energy_100g'] / 4.184 : undefined)
  if (!p.product_name || !kcal100) return null
  const sq = Number(p.serving_quantity)
  const grams = sq > 0 && sq < 2000 ? sq : 100
  const k = grams / 100
  const brandRaw = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0]
  const brand = brandRaw?.replace(/^[a-z]{2}:/, '').trim()
  return {
    id: `off_${p.code ?? p.product_name}`,
    name: p.product_name.trim(),
    brand: brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : undefined,
    serving: grams === 100 ? '100 g' : `${p.serving_size ?? grams + ' g'}`,
    grams,
    kcal: Math.round(kcal100 * k),
    p: r1((nm['proteins_100g'] ?? 0) * k),
    c: r1((nm['carbohydrates_100g'] ?? 0) * k),
    f: r1((nm['fat_100g'] ?? 0) * k),
    micros: {
      fiber: r1((nm['fiber_100g'] ?? 0) * k),
      sugar: r1((nm['sugars_100g'] ?? 0) * k),
      satFat: r1((nm['saturated-fat_100g'] ?? 0) * k),
      sodium: Math.round((nm['sodium_100g'] ?? 0) * 1000 * k),
    },
    source: 'off',
  }
}

export async function searchOff(q: string, signal: AbortSignal): Promise<Food[]> {
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=15&fields=code,product_name,brands,serving_size,serving_quantity,nutriments`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`)
  const j = (await res.json()) as { hits?: OffProduct[] }
  const out: Food[] = []
  const seen = new Set<string>()
  for (const p of j.hits ?? []) {
    const f = offToFood(p)
    if (!f) continue
    const key = (f.brand ?? '') + '|' + f.name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(f)
  }
  return out
}
