import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function createInitialState() {
  const now = new Date().toISOString();
  return {
    shops: [],
    tiers: [
      {
        id: 'tier_silver',
        name: 'Wholesale Silver',
        tag: 'wholesale-silver',
        discountType: 'percent',
        discountValue: 20,
        minOrderQty: 6,
        minOrderAmount: 150,
        netTerms: 'NET_15',
        priority: 10,
        createdAt: now,
      },
      {
        id: 'tier_gold',
        name: 'Wholesale Gold (VIP)',
        tag: 'wholesale-gold',
        discountType: 'percent',
        discountValue: 35,
        minOrderQty: 12,
        minOrderAmount: 400,
        netTerms: 'NET_30',
        priority: 20,
        createdAt: now,
      },
    ],
    invoices: [
      {
        id: 'inv_demo_1001',
        invoiceNumber: 'INV-1001',
        buyerName: 'Northside Boutique LLC',
        buyerEmail: 'purchasing@northside.example',
        netTerms: 'NET_30',
        total: 840.0,
        status: 'open',
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        items: [{ title: 'Artisan Coffee Beans (2lb Bag)', qty: 24, unitPrice: 35.0 }],
        createdAt: now,
      },
    ],
  };
}

export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'state.json');
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(this.filePath)) {
      this._write(createInitialState());
    }
    this.state = this._read();
  }

  _read() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        shops: Array.isArray(parsed.shops) ? parsed.shops : [],
        tiers: Array.isArray(parsed.tiers) ? parsed.tiers : [],
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      };
    } catch {
      return createInitialState();
    }
  }

  _write(nextState) {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(nextState, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  save() {
    this._write(this.state);
  }

  upsertShop({ shop, accessToken = '', scope = '' }) {
    const existing = this.state.shops.find((s) => s.shop === shop);
    if (existing) {
      existing.accessToken = accessToken || existing.accessToken;
      existing.scope = scope || existing.scope;
      existing.installed = true;
      existing.updatedAt = new Date().toISOString();
      this.save();
      return existing;
    }
    const record = {
      shop,
      accessToken,
      scope,
      installed: true,
      installedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.state.shops.push(record);
    this.save();
    return record;
  }

  uninstallShop(shop) {
    const existing = this.state.shops.find((s) => s.shop === shop);
    if (existing) {
      existing.installed = false;
      existing.accessToken = '';
      existing.uninstalledAt = new Date().toISOString();
      this.save();
    }
  }

  listTiers() {
    return [...this.state.tiers].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }

  createTier({ name, tag, discountType = 'percent', discountValue = 20, minOrderQty = 1, minOrderAmount = 0, netTerms = 'NET_30', priority = 15 }) {
    const tier = {
      id: `tier_${crypto.randomUUID().slice(0, 8)}`,
      name: String(name || tag || 'Wholesale Tier').trim(),
      tag: String(tag || 'wholesale').trim().toLowerCase(),
      discountType: discountType === 'fixed' ? 'fixed' : 'percent',
      discountValue: Math.max(0, Number(discountValue) || 0),
      minOrderQty: Math.max(1, Number(minOrderQty) || 1),
      minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
      netTerms: String(netTerms || 'NET_30').trim().toUpperCase(),
      priority: Number(priority) || 15,
      createdAt: new Date().toISOString(),
    };
    this.state.tiers.push(tier);
    this.save();
    return tier;
  }

  deleteTier(id) {
    const before = this.state.tiers.length;
    this.state.tiers = this.state.tiers.filter((t) => t.id !== id);
    if (this.state.tiers.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  listInvoices() {
    return this.state.invoices;
  }

  createInvoice({ buyerName, buyerEmail = '', netTerms = 'NET_30', items = [], total = 0 }) {
    const days = netTerms === 'NET_15' ? 15 : netTerms === 'NET_60' ? 60 : 30;
    const dueDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const computedTotal =
      Number(total) > 0
        ? Number(total)
        : items.reduce((sum, it) => sum + (Number(it.qty) || 1) * (Number(it.unitPrice) || 0), 0);

    const inv = {
      id: `inv_${crypto.randomUUID().slice(0, 8)}`,
      invoiceNumber: `INV-${1000 + this.state.invoices.length + 1}`,
      buyerName: String(buyerName || 'Wholesale Buyer').trim(),
      buyerEmail: String(buyerEmail || '').trim(),
      netTerms,
      total: Math.round(computedTotal * 100) / 100,
      status: 'open',
      dueDate,
      items,
      createdAt: new Date().toISOString(),
    };
    this.state.invoices.unshift(inv);
    this.save();
    return inv;
  }

  markInvoicePaid(id) {
    const inv = this.state.invoices.find((i) => i.id === id);
    if (!inv) return null;
    inv.status = 'paid';
    inv.paidAt = new Date().toISOString();
    this.save();
    return inv;
  }

  getCounts() {
    return {
      shops: this.state.shops.filter((s) => s.installed).length,
      tiers: this.state.tiers.length,
      invoices: this.state.invoices.length,
      openInvoices: this.state.invoices.filter((i) => i.status === 'open').length,
    };
  }
}
