import type { Lead, Property } from '../types/crm';

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0';
  if (amount >= 10000000) {
    const cr = amount / 10000000;
    return `₹${cr.toFixed(cr >= 10 ? 1 : 2)} Cr`;
  }
  if (amount >= 100000) {
    const lk = amount / 100000;
    return `₹${lk.toFixed(lk >= 10 ? 1 : 2)} L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatPricePerSqFt(price: number, area: number): string {
  if (!area || area <= 0) return '—';
  const rate = Math.round(price / area);
  return `₹${rate.toLocaleString('en-IN')}/sq.ft`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 10) {
    const last10 = digits.slice(-10);
    return `+91 ${last10.slice(0, 2)}XXX-XXXXX`;
  }
  return '+91 98XXX-XXXXX';
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizePhoneForWhatsApp(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatPropertyWhatsAppCard(property: Property): string {
  return [
    `✨ *${property.title}*`,
    `🏢 Project: ${property.projectName}`,
    `📍 Location: ${property.locality}`,
    `🏷️ Price: ${formatINR(property.price)} (${property.transactionType})`,
    `📐 Area: ${property.superBuiltUpArea.toLocaleString('en-IN')} sq.ft Super Built-up | ${property.carpetArea.toLocaleString('en-IN')} sq.ft Carpet`,
    `🛏️ Config: ${property.configuration} (${property.category})`,
    property.amenities.length > 0
      ? `🌟 Highlights: ${property.amenities.slice(0, 4).join(', ')}`
      : '',
    '',
    'Shared via *Kivex Realty CRM* — Would you like to schedule a private site visit?',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface PropertyMatchResult {
  property: Property;
  score: number;
  reasons: string[];
}

export function computeSmartMatch(lead: Lead, properties: Property[]): PropertyMatchResult[] {
  const results: PropertyMatchResult[] = [];

  for (const prop of properties) {
    if (prop.status !== 'Available') continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Transaction / LookingFor alignment (25 pts)
    const isCommercialLead = lead.lookingFor === 'Commercial';
    const isCommercialProp = prop.category.toLowerCase().includes('commercial');
    const txLower = prop.transactionType.toLowerCase();
    const isRentalTx = txLower.includes('lease') || txLower.includes('rent') || txLower.includes('pg');
    if (isCommercialLead && isCommercialProp) {
      score += 25;
      reasons.push('Commercial match');
    } else if (!isCommercialLead && !isCommercialProp) {
      if (
        (lead.lookingFor === 'Buy' && !isRentalTx) ||
        (lead.lookingFor === 'Rent' && isRentalTx)
      ) {
        score += 25;
        reasons.push(`${prop.transactionType} match`);
      }
    } else {
      // Mismatch between commercial and residential
      continue;
    }

    // 2. Budget ±15% (40 pts)
    const minTolerance = lead.budgetMin * 0.85;
    const maxTolerance = lead.budgetMax * 1.15;
    if (prop.price >= lead.budgetMin && prop.price <= lead.budgetMax) {
      score += 40;
      reasons.push('Exact budget fit');
    } else if (prop.price >= minTolerance && prop.price <= maxTolerance) {
      score += 26;
      reasons.push('Within ±15% budget');
    }

    // 3. Location match (25 pts)
    const propLoc = prop.locality.toLowerCase();
    const matchedLoc = lead.preferredLocations.find((loc) =>
      propLoc.includes(loc.toLowerCase()) || loc.toLowerCase().includes(propLoc)
    );
    if (matchedLoc) {
      score += 25;
      reasons.push(`Located in ${prop.locality}`);
    }

    // 4. Configuration / BHK match (10 pts)
    const req = lead.bhkRequirement.toLowerCase();
    const cfg = prop.configuration.toLowerCase();
    if (req && cfg && (cfg.includes(req) || req.includes(cfg))) {
      score += 10;
      reasons.push(`${prop.configuration} match`);
    }

    if (score >= 45) {
      results.push({ property: prop, score: Math.min(score, 100), reasons });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRelativeISO(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function exportLeadsCSV(leads: Lead[]): void {
  const headers = [
    'ID',
    'Full Name',
    'Phone',
    'Source',
    'Looking For',
    'Budget Min (INR)',
    'Budget Max (INR)',
    'Preferred Locations',
    'BHK/Size',
    'Priority',
    'Stage',
    'Next Follow-Up',
  ];
  const rows = leads.map((l) => [
    l.id,
    `"${l.fullName.replace(/"/g, '""')}"`,
    l.phone,
    l.source,
    l.lookingFor,
    l.budgetMin,
    l.budgetMax,
    `"${l.preferredLocations.join('; ')}"`,
    `"${l.bhkRequirement}"`,
    l.priority,
    l.stage,
    `${l.nextFollowUpDate} ${l.nextFollowUpTime}`,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kivex-leads-export-${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
