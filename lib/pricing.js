/**
 * Pure wholesale pricing, MOQ enforcement, and flat-rate savings calculations.
 */

export function evaluateWholesaleCart({ customerTags = [], items = [], tiers = [] } = {}) {
  const normalizedTags = new Set(
    (Array.isArray(customerTags) ? customerTags : String(customerTags || '').split(','))
      .map((t) => String(t).trim().toLowerCase())
      .filter(Boolean)
  );

  const sortedTiers = [...tiers].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const matchedTier = sortedTiers.find((t) => normalizedTags.has(String(t.tag || '').toLowerCase())) || null;

  let retailSubtotal = 0;
  let wholesaleSubtotal = 0;
  let totalQty = 0;

  const evaluatedItems = items.map((item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const retailPrice = Math.max(0, Number(item.retailPrice) || 0);
    let wholesalePrice = retailPrice;

    if (matchedTier) {
      if (matchedTier.discountType === 'fixed') {
        wholesalePrice = Math.max(0, retailPrice - Number(matchedTier.discountValue || 0));
      } else {
        const pct = Math.min(100, Math.max(0, Number(matchedTier.discountValue || 0)));
        wholesalePrice = retailPrice * (1 - pct / 100);
      }
    }

    wholesalePrice = Math.round(wholesalePrice * 100) / 100;
    const lineRetail = Math.round(retailPrice * qty * 100) / 100;
    const lineWholesale = Math.round(wholesalePrice * qty * 100) / 100;

    retailSubtotal += lineRetail;
    wholesaleSubtotal += lineWholesale;
    totalQty += qty;

    return {
      title: String(item.title || 'SKU'),
      qty,
      retailPrice,
      wholesalePrice,
      lineRetail,
      lineWholesale,
    };
  });

  retailSubtotal = Math.round(retailSubtotal * 100) / 100;
  wholesaleSubtotal = Math.round(wholesaleSubtotal * 100) / 100;
  const totalSavings = Math.round((retailSubtotal - wholesaleSubtotal) * 100) / 100;

  const minOrderQty = matchedTier ? Number(matchedTier.minOrderQty || 1) : 1;
  const minOrderAmount = matchedTier ? Number(matchedTier.minOrderAmount || 0) : 0;

  const moqMet = !matchedTier || totalQty >= minOrderQty;
  const minAmountMet = !matchedTier || wholesaleSubtotal >= minOrderAmount;
  const canCheckoutNetTerms = Boolean(matchedTier && moqMet && minAmountMet);

  const blockers = [];
  if (matchedTier && !moqMet) {
    blockers.push(`Minimum order quantity is ${minOrderQty} units (currently ${totalQty}).`);
  }
  if (matchedTier && !minAmountMet) {
    blockers.push(`Minimum wholesale order is $${minOrderAmount.toFixed(2)} (currently $${wholesaleSubtotal.toFixed(2)}).`);
  }

  return {
    matchedTier,
    totalQty,
    retailSubtotal,
    wholesaleSubtotal,
    totalSavings,
    moqMet,
    minAmountMet,
    canCheckoutNetTerms,
    blockers,
    items: evaluatedItems,
  };
}

export function calculateBillingSavings({ monthlyRetailOrders = 500, currentAppFee = 199 } = {}) {
  const flatFee = 49;
  const monthlySavings = Math.max(0, Number(currentAppFee) - flatFee);
  return {
    monthlyRetailOrders: Number(monthlyRetailOrders) || 0,
    currentAppFee: Number(currentAppFee) || 0,
    flatFee,
    monthlySavings,
    annualSavings: monthlySavings * 12,
  };
}
