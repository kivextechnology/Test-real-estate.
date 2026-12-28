import { useEffect, useState } from 'react';

export const DEFAULT_PROPERTY_CATEGORIES = [
  'Residential Apartment',
  'Villa/Bungalow',
  'Commercial Office/Shop',
  'Plot/Land',
];

export const DEFAULT_TRANSACTION_TYPES = [
  'Sale',
  'Lease',
  'Rent',
  'Resale',
  'Pre-Launch',
  'PG / Co-Living',
];

export const DEFAULT_CONFIGURATIONS = [
  '1BHK',
  '2BHK',
  '3BHK',
  '4BHK',
  '5BHK+',
  'Penthouse',
  'Duplex',
  'Studio',
  'Furnished',
  'Unfurnished',
  'Office Suite',
  'Retail Shop',
  'Plot',
];

export const DEFAULT_AMENITIES = [
  'Clubhouse',
  'Swimming Pool',
  'Gym',
  'EV Charging',
  'Garden Facing',
  '24x7 Security',
  'Power Backup',
  'Covered Parking',
  'Kids Play Area',
  'Lift',
  'Vastu Compliant',
  'Terrace Lounge',
  'Smart Home',
  'CCTV',
  'High-Speed Wi-Fi',
];

export interface PropertyOptionsState {
  categories: string[];
  transactionTypes: string[];
  configurations: string[];
  amenities: string[];
}

const STORAGE_KEY = 'kivex_property_options_v1';
const CHANGE_EVENT = 'kivex:property-options-changed';

export function isRecurringTransaction(tx: string): boolean {
  const lower = String(tx || '').toLowerCase();
  return lower.includes('lease') || lower.includes('rent') || lower.includes('pg');
}

export function loadPropertyOptions(): PropertyOptionsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PropertyOptionsState>;
      return {
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : DEFAULT_PROPERTY_CATEGORIES,
        transactionTypes:
          Array.isArray(parsed.transactionTypes) && parsed.transactionTypes.length > 0
            ? parsed.transactionTypes
            : DEFAULT_TRANSACTION_TYPES,
        configurations:
          Array.isArray(parsed.configurations) && parsed.configurations.length > 0
            ? parsed.configurations
            : DEFAULT_CONFIGURATIONS,
        amenities:
          Array.isArray(parsed.amenities) && parsed.amenities.length > 0
            ? parsed.amenities
            : DEFAULT_AMENITIES,
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return {
    categories: DEFAULT_PROPERTY_CATEGORIES,
    transactionTypes: DEFAULT_TRANSACTION_TYPES,
    configurations: DEFAULT_CONFIGURATIONS,
    amenities: DEFAULT_AMENITIES,
  };
}

export function savePropertyOptions(next: PropertyOptionsState): void {
  const dedup = (arr: string[]) =>
    Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean)));
  const cleaned: PropertyOptionsState = {
    categories: dedup(next.categories),
    transactionTypes: dedup(next.transactionTypes),
    configurations: dedup(next.configurations),
    amenities: dedup(next.amenities),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: cleaned }));
  } catch {
    // ignore
  }
}

export function addPropertyOption(
  group: keyof PropertyOptionsState,
  value: string
): PropertyOptionsState {
  const current = loadPropertyOptions();
  const clean = value.trim();
  if (!clean) return current;
  const next: PropertyOptionsState = {
    ...current,
    [group]: Array.from(new Set([...current[group], clean])),
  };
  savePropertyOptions(next);
  return next;
}

export function resetPropertyOptions(): PropertyOptionsState {
  const defaults: PropertyOptionsState = {
    categories: [...DEFAULT_PROPERTY_CATEGORIES],
    transactionTypes: [...DEFAULT_TRANSACTION_TYPES],
    configurations: [...DEFAULT_CONFIGURATIONS],
    amenities: [...DEFAULT_AMENITIES],
  };
  savePropertyOptions(defaults);
  return defaults;
}

export function usePropertyOptions() {
  const [options, setOptions] = useState<PropertyOptionsState>(() => loadPropertyOptions());

  useEffect(() => {
    const onChange = (ev: Event) => {
      const detail = (ev as CustomEvent<PropertyOptionsState>).detail;
      setOptions(detail ?? loadPropertyOptions());
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, []);

  return {
    options,
    saveOptions: savePropertyOptions,
    addOption: addPropertyOption,
    resetOptions: resetPropertyOptions,
  };
}
