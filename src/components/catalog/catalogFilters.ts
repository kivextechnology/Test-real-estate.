import type {
  Property,
  PropertyCategory,
  PropertyStatus,
  TransactionType,
} from '../../types/crm';

export type CatalogSortBy = 'newest' | 'price_asc' | 'price_desc' | 'area_desc';

export interface CatalogFilterState {
  query: string;
  city: string; // 'All' or city name
  area: string; // 'All' or locality/area name
  transactionType: 'All' | TransactionType;
  category: 'All' | PropertyCategory;
  configuration: string; // 'All' or config string
  status: 'All' | PropertyStatus;
  priceMin: number | null;
  priceMax: number | null;
  superAreaMin: number | null;
  superAreaMax: number | null;
  carpetAreaMin: number | null;
  carpetAreaMax: number | null;
  amenities: string[];
  sortBy: CatalogSortBy;
}

export const INITIAL_CATALOG_FILTERS: CatalogFilterState = {
  query: '',
  city: 'All',
  area: 'All',
  transactionType: 'All',
  category: 'All',
  configuration: 'All',
  status: 'All',
  priceMin: null,
  priceMax: null,
  superAreaMin: null,
  superAreaMax: null,
  carpetAreaMin: null,
  carpetAreaMax: null,
  amenities: [],
  sortBy: 'newest',
};

export const PROPERTY_CATEGORIES: PropertyCategory[] = [
  'Residential Apartment',
  'Villa/Bungalow',
  'Commercial Office/Shop',
  'Plot/Land',
];

export const PROPERTY_STATUSES: PropertyStatus[] = [
  'Available',
  'On Hold',
  'Sold/Rented',
];

export const DEFAULT_CITIES: string[] = [
  'Ahmedabad',
  'Surat',
  'Gandhinagar',
  'Vadodara',
  'Rajkot',
  'Dubai',
];

export const DEFAULT_CONFIGURATIONS: string[] = [
  '1BHK',
  '2BHK',
  '3BHK',
  '4BHK+',
  'Furnished',
  'Unfurnished',
];

export const SALE_BUDGET_PRESETS: Array<{ label: string; min: number | null; max: number | null }> = [
  { label: 'Any Budget', min: null, max: null },
  { label: 'Under ₹1 Cr', min: null, max: 10000000 },
  { label: '₹1 Cr – ₹2.5 Cr', min: 10000000, max: 25000000 },
  { label: '₹2.5 Cr – ₹5 Cr', min: 25000000, max: 50000000 },
  { label: '₹5 Cr+', min: 50000000, max: null },
];

export const LEASE_BUDGET_PRESETS: Array<{ label: string; min: number | null; max: number | null }> = [
  { label: 'Any Rent', min: null, max: null },
  { label: 'Under ₹50K', min: null, max: 50000 },
  { label: '₹50K – ₹1.5 L', min: 50000, max: 150000 },
  { label: '₹1.5 L+', min: 150000, max: null },
];

export const CUSTOM_AREAS_STORAGE_KEY = 'kivex_catalog_custom_areas_v1';

export interface CustomAreaEntry {
  city: string;
  area?: string;
}

export function loadCustomAreas(): CustomAreaEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_AREAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomAreas(entries: CustomAreaEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_AREAS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Splits a locality like "Sindhu Bhavan Road, Ahmedabad" into { area, city }.
 * Single-part values like "Downtown Dubai / Creek Harbour" map city cleanly.
 */
export function parseLocality(locality: string): { area: string; city: string } {
  const trimmed = locality.trim();
  if (!trimmed) return { area: 'General', city: 'Other' };
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return {
      area: parts.slice(0, -1).join(', '),
      city: parts[parts.length - 1],
    };
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('dubai')) return { area: trimmed, city: 'Dubai' };
  for (const preset of DEFAULT_CITIES) {
    if (lower.includes(preset.toLowerCase())) {
      return { area: trimmed, city: preset };
    }
  }
  return { area: trimmed, city: trimmed };
}

export interface LocationFacets {
  cities: string[];
  areasByCity: Record<string, string[]>;
  allAreas: string[];
}

export function extractLocationFacets(
  properties: Property[],
  customAreas: CustomAreaEntry[] = []
): LocationFacets {
  const citySet = new Set<string>(DEFAULT_CITIES);
  const areaMap = new Map<string, Set<string>>();
  const allAreaSet = new Set<string>();

  const register = (city: string, area?: string) => {
    const cleanCity = city.trim();
    if (!cleanCity) return;
    citySet.add(cleanCity);
    if (!areaMap.has(cleanCity)) areaMap.set(cleanCity, new Set<string>());
    if (area && area.trim()) {
      const cleanArea = area.trim();
      areaMap.get(cleanCity)!.add(cleanArea);
      allAreaSet.add(cleanArea);
    }
  };

  for (const prop of properties) {
    const { area, city } = parseLocality(prop.locality);
    register(city, area);
  }
  for (const entry of customAreas) {
    register(entry.city, entry.area);
  }

  const areasByCity: Record<string, string[]> = {};
  for (const [city, areas] of areaMap.entries()) {
    areasByCity[city] = Array.from(areas).sort((a, b) => a.localeCompare(b));
  }

  return {
    cities: Array.from(citySet).sort((a, b) => a.localeCompare(b)),
    areasByCity,
    allAreas: Array.from(allAreaSet).sort((a, b) => a.localeCompare(b)),
  };
}

export interface CatalogFacets {
  categories: string[];
  transactionTypes: string[];
  configurations: string[];
  amenities: string[];
  priceRange: { min: number; max: number };
  superAreaRange: { min: number; max: number };
  carpetAreaRange: { min: number; max: number };
}

export function extractCatalogFacets(
  properties: Property[],
  configured?: {
    categories?: string[];
    transactionTypes?: string[];
    configurations?: string[];
  }
): CatalogFacets {
  const cats = new Set<string>(configured?.categories ?? PROPERTY_CATEGORIES);
  const txs = new Set<string>(configured?.transactionTypes ?? ['Sale', 'Lease']);
  const configs = new Set<string>(configured?.configurations ?? DEFAULT_CONFIGURATIONS);
  const amenities = new Set<string>();

  let minPrice = Infinity;
  let maxPrice = 0;
  let minSuper = Infinity;
  let maxSuper = 0;
  let minCarpet = Infinity;
  let maxCarpet = 0;

  for (const p of properties) {
    if (p.category?.trim()) cats.add(p.category.trim());
    if (p.transactionType?.trim()) txs.add(p.transactionType.trim());
    if (p.configuration?.trim()) configs.add(p.configuration.trim());
    for (const a of p.amenities || []) {
      if (a.trim()) amenities.add(a.trim());
    }
    if (p.price > 0) {
      minPrice = Math.min(minPrice, p.price);
      maxPrice = Math.max(maxPrice, p.price);
    }
    if (p.superBuiltUpArea > 0) {
      minSuper = Math.min(minSuper, p.superBuiltUpArea);
      maxSuper = Math.max(maxSuper, p.superBuiltUpArea);
    }
    if (p.carpetArea > 0) {
      minCarpet = Math.min(minCarpet, p.carpetArea);
      maxCarpet = Math.max(maxCarpet, p.carpetArea);
    }
  }

  return {
    categories: Array.from(cats),
    transactionTypes: Array.from(txs),
    configurations: Array.from(configs),
    amenities: Array.from(amenities).sort((a, b) => a.localeCompare(b)),
    priceRange: {
      min: Number.isFinite(minPrice) ? minPrice : 0,
      max: maxPrice,
    },
    superAreaRange: {
      min: Number.isFinite(minSuper) ? minSuper : 0,
      max: maxSuper,
    },
    carpetAreaRange: {
      min: Number.isFinite(minCarpet) ? minCarpet : 0,
      max: maxCarpet,
    },
  };
}

export function filterAndSortProperties(
  properties: Property[],
  filters: CatalogFilterState
): Property[] {
  const q = filters.query.trim().toLowerCase();
  const cityLower = filters.city.toLowerCase();
  const areaLower = filters.area.toLowerCase();
  const configLower = filters.configuration.toLowerCase();

  const filtered = properties.filter((prop) => {
    if (filters.transactionType !== 'All' && prop.transactionType !== filters.transactionType) {
      return false;
    }
    if (filters.category !== 'All' && prop.category !== filters.category) {
      return false;
    }
    if (filters.status !== 'All' && prop.status !== filters.status) {
      return false;
    }
    if (filters.city !== 'All') {
      const parsed = parseLocality(prop.locality);
      const propLocLower = prop.locality.toLowerCase();
      if (parsed.city.toLowerCase() !== cityLower && !propLocLower.includes(cityLower)) {
        return false;
      }
    }
    if (filters.area !== 'All') {
      const parsed = parseLocality(prop.locality);
      const propLocLower = prop.locality.toLowerCase();
      if (parsed.area.toLowerCase() !== areaLower && !propLocLower.includes(areaLower)) {
        return false;
      }
    }
    if (filters.configuration !== 'All') {
      const propCfg = (prop.configuration || '').toLowerCase();
      if (!propCfg.includes(configLower) && propCfg !== configLower) {
        return false;
      }
    }
    if (filters.priceMin !== null && prop.price < filters.priceMin) {
      return false;
    }
    if (filters.priceMax !== null && prop.price > filters.priceMax) {
      return false;
    }
    if (filters.superAreaMin !== null && prop.superBuiltUpArea < filters.superAreaMin) {
      return false;
    }
    if (filters.superAreaMax !== null && prop.superBuiltUpArea > filters.superAreaMax) {
      return false;
    }
    if (filters.carpetAreaMin !== null && prop.carpetArea < filters.carpetAreaMin) {
      return false;
    }
    if (filters.carpetAreaMax !== null && prop.carpetArea > filters.carpetAreaMax) {
      return false;
    }
    if (filters.amenities.length > 0) {
      const propAmenitiesLower = (prop.amenities || []).map((a) => a.toLowerCase());
      const hasAll = filters.amenities.every((selected) =>
        propAmenitiesLower.some((pa) => pa.includes(selected.toLowerCase()))
      );
      if (!hasAll) return false;
    }
    if (q) {
      const haystack = [
        prop.title,
        prop.projectName,
        prop.locality,
        prop.configuration,
        prop.category,
        prop.description,
        ...(prop.amenities || []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'price_asc':
        return a.price - b.price;
      case 'price_desc':
        return b.price - a.price;
      case 'area_desc':
        return b.superBuiltUpArea - a.superBuiltUpArea;
      case 'newest':
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });
}

export function countActiveFilters(filters: CatalogFilterState): number {
  let count = 0;
  if (filters.city !== 'All') count += 1;
  if (filters.area !== 'All') count += 1;
  if (filters.transactionType !== 'All') count += 1;
  if (filters.category !== 'All') count += 1;
  if (filters.configuration !== 'All') count += 1;
  if (filters.status !== 'All') count += 1;
  if (filters.priceMin !== null || filters.priceMax !== null) count += 1;
  if (filters.superAreaMin !== null || filters.superAreaMax !== null) count += 1;
  if (filters.carpetAreaMin !== null || filters.carpetAreaMax !== null) count += 1;
  if (filters.amenities.length > 0) count += filters.amenities.length;
  return count;
}
