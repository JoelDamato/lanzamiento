const HIGH_REVENUE = new Set([
  'Entre 50.000 y 100.000 USD al mes',
  'Entre 100.000 y 200.000 USD al mes',
  'Entre 200.000 y 500.000 USD al mes',
  'Más de 500.000 USD al mes',
]);

// false = empty, true = confirmed purchase, null = unreadable/unknown.
// A failed optional product check must not disqualify a high-revenue lead.
export function hasPurchasedProduct(contact, fieldId) {
  try {
    if (typeof fieldId !== 'string' || !fieldId.trim()) return null;
    if (!Array.isArray(contact?.customFields)) return null;
    const matches = contact.customFields.filter(field => field?.id === fieldId);
    if (!matches.length) return false; // GHL omits empty custom fields.
    let unknown = false;
    for (const field of matches) {
      const value = field.value;
      const values = Array.isArray(value) ? value : [value];
      for (const item of values) {
        if (typeof item === 'string' && item.trim()) return true;
        if (item != null && typeof item !== 'string') unknown = true;
      }
    }
    return unknown ? null : false;
  } catch {
    return null;
  }
}

export function priorityReservation(contact, config, count) {
  if (config.routingMode !== 'priority_setter_4') return {};
  if (count < 4) throw new Error('PRIORITY_SLOT_NOT_AVAILABLE');
  const fields = Array.isArray(contact?.customFields) ? contact.customFields : [];
  const value = fields.find(field => field?.id === config.revenueFieldId)?.value;
  const revenue = typeof value === 'string' ? value.trim() : '';
  const purchased = config.productCheckUnavailable ? null : config.productAcquiredFieldId ? hasPurchasedProduct(contact, config.productAcquiredFieldId) : false;
  const eligible = HIGH_REVENUE.has(revenue);
  if (eligible && purchased === null) console.warn('WEBINAR_PRODUCT_CHECK_UNKNOWN_PRIORITY_ALLOWED');
  return eligible && purchased !== true ? { prioritySlot: 4 } : { excludedSlot: 4 };
}
