import type { Lead, Property, WhatsAppTemplate } from '../types/crm';
import { formatINR } from '../utils/formatters';

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: 'tpl-new-inquiry',
    name: 'New Inquiry Welcome',
    category: 'Inquiry',
    body: 'Hello {Client_Name}, thank you for inquiring with us! Based on your requirement in {Location}, I have shortlisted {Property_Title} ({BHK} at {Price}). When is a good time for a quick call? – {Agent_Name} ({Agent_WhatsApp})',
  },
  {
    id: 'tpl-visit-confirm',
    name: 'Site Visit Confirmation',
    category: 'Site Visit',
    body: 'Hi {Client_Name}, confirming your site visit for {Property_Title} in {Location} on {Visit_Date}. I will share the exact Google Maps pin shortly. Looking forward to meeting you! – {Agent_Name}',
  },
  {
    id: 'tpl-post-visit-hinglish',
    name: 'Post-Visit Follow-Up (Hinglish)',
    category: 'Follow-Up',
    body: 'Namaste {Client_Name} ji, aaj {Property_Title} visit karke kaisa laga? Agar family ke saath second visit ya price discussion karna ho toh batayein. – {Agent_Name}',
  },
  {
    id: 'tpl-brochure-card',
    name: 'Property Brochure / Spec Card Share',
    category: 'Brochure',
    body: [
      '✨ *{Property_Title}*',
      '📍 Location: {Location}',
      '🏷️ Price: {Price}',
      '🛏️ Configuration: {BHK}',
      '📐 Area: {Area}',
      '🌟 Highlights: {Amenities}',
      '',
      'Shared by *{Agent_Name}* ({Agent_WhatsApp}) — Kivex Realty. Reply to schedule a private viewing!',
    ].join('\n'),
  },
];

export interface TemplateFillContext {
  lead?: Lead | null;
  property?: Property | null;
  visitDate?: string;
  agentName?: string;
  agentWhatsApp?: string;
}

export function fillWhatsAppTemplate(
  templateBody: string,
  ctx: TemplateFillContext
): string {
  const clientName = ctx.lead?.fullName || 'Valued Client';
  const propertyTitle = ctx.property?.title || 'our curated luxury residence';
  const location =
    ctx.property?.locality ||
    ctx.lead?.preferredLocations?.[0] ||
    'Prime Location';
  const price = ctx.property
    ? formatINR(ctx.property.price)
    : ctx.lead
      ? formatINR(ctx.lead.budgetMax)
      : 'Price on Request';
  const bhk =
    ctx.property?.configuration ||
    ctx.lead?.bhkRequirement ||
    'Luxury Unit';
  const visitDate =
    ctx.visitDate ||
    ctx.lead?.nextFollowUpDate ||
    'tomorrow';
  const area = ctx.property
    ? `${ctx.property.superBuiltUpArea.toLocaleString('en-IN')} sq.ft (Carpet: ${ctx.property.carpetArea.toLocaleString('en-IN')} sq.ft)`
    : 'Spacious Layout';
  const amenities = ctx.property?.amenities?.length
    ? ctx.property.amenities.slice(0, 4).join(', ')
    : 'Clubhouse, Security, Covered Parking';
  const agentName = ctx.agentName || 'Kivex Advisor';
  const agentWhatsApp = ctx.agentWhatsApp || '+91 98250 00000';

  return templateBody
    .replace(/\{Client_Name\}/g, clientName)
    .replace(/\{Property_Title\}/g, propertyTitle)
    .replace(/\{Location\}/g, location)
    .replace(/\{Price\}/g, price)
    .replace(/\{BHK\}/g, bhk)
    .replace(/\{Visit_Date\}/g, visitDate)
    .replace(/\{Area\}/g, area)
    .replace(/\{Amenities\}/g, amenities)
    .replace(/\{Agent_Name\}/g, agentName)
    .replace(/\{Agent_WhatsApp\}/g, agentWhatsApp);
}
