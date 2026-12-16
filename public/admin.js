function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function refresh() {
  const [tiersRes, invRes] = await Promise.all([fetch('/api/tiers'), fetch('/api/invoices')]);
  const tiersData = await tiersRes.json();
  const invData = await invRes.json();

  document.getElementById('tiersBody').innerHTML = (tiersData.tiers || [])
    .map(
      (t) => `
      <tr>
        <td><strong>${esc(t.name)}</strong></td>
        <td><code>${esc(t.tag)}</code></td>
        <td>${t.discountType === 'fixed' ? '$' + t.discountValue + ' off' : t.discountValue + '% off'}</td>
        <td>${t.minOrderQty}</td>
        <td>$${t.minOrderAmount}</td>
        <td>${esc(t.netTerms)}</td>
        <td><button class="btn btn-sec" style="padding:4px 9px;font-size:0.76rem;" onclick="delTier('${esc(t.id)}')">Delete</button></td>
      </tr>`
    )
    .join('');

  document.getElementById('invoicesBody').innerHTML = (invData.invoices || [])
    .map(
      (inv) => `
      <tr>
        <td><strong>${esc(inv.invoiceNumber)}</strong></td>
        <td>${esc(inv.buyerName)}</td>
        <td>${esc(inv.netTerms)}</td>
        <td>$${Number(inv.total).toFixed(2)}</td>
        <td>${esc(inv.dueDate)}</td>
        <td><span class="badge">${esc(inv.status)}</span></td>
        <td>${
          inv.status === 'open'
            ? `<button class="btn btn-green" style="padding:4px 9px;font-size:0.76rem;" onclick="markPaid('${esc(inv.id)}')">Mark Paid</button>`
            : 'Paid ✓'
        }</td>
      </tr>`
    )
    .join('');
}

window.delTier = async (id) => {
  await fetch(`/api/tiers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  refresh();
};

window.markPaid = async (id) => {
  await fetch(`/api/invoices/${encodeURIComponent(id)}/mark-paid`, { method: 'POST' });
  refresh();
};

document.getElementById('tierForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/tiers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: document.getElementById('tName').value,
      tag: document.getElementById('tTag').value,
      discountType: document.getElementById('tType').value,
      discountValue: Number(document.getElementById('tVal').value),
      minOrderQty: Number(document.getElementById('tMoq').value),
      minOrderAmount: Number(document.getElementById('tMinAmt').value),
      netTerms: document.getElementById('tTerms').value,
    }),
  });
  e.target.reset();
  refresh();
});

document.getElementById('invForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  await fetch('/api/invoices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      buyerName: document.getElementById('iBuyer').value,
      buyerEmail: document.getElementById('iEmail').value,
      total: Number(document.getElementById('iTotal').value),
      netTerms: document.getElementById('iTerms').value,
    }),
  });
  e.target.reset();
  refresh();
});

refresh();
