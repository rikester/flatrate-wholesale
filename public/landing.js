const simTag = document.getElementById('simTag');
const simQty = document.getElementById('simQty');
const simOutput = document.getElementById('simOutput');

async function evaluateSim() {
  const tag = simTag.value;
  const qty = Math.max(1, Number(simQty.value) || 1);
  const res = await fetch('/api/cart/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerTags: tag === 'retail' ? [] : [tag],
      items: [{ title: 'Artisan Coffee Beans (2lb)', qty, retailPrice: 40 }],
    }),
  });
  const data = await res.json();
  if (!data.ok) return;

  if (!data.matchedTier) {
    simOutput.className = 'pill-warn';
    simOutput.innerHTML = `<strong>Retail Pricing:</strong> $${data.retailSubtotal.toFixed(2)} (${qty} × $40.00). No wholesale discount applied.`;
    return;
  }

  if (data.blockers?.length) {
    simOutput.className = 'pill-warn';
    simOutput.innerHTML = `<strong>${data.matchedTier.name}:</strong> $${data.wholesaleSubtotal.toFixed(2)} (saved $${data.totalSavings.toFixed(2)}), but blocked:<br>${data.blockers.join('<br>')}`;
  } else {
    simOutput.className = 'pill-ok';
    simOutput.innerHTML = `<strong>${data.matchedTier.name} Unlocked ✓</strong><br>Wholesale Total: <strong>$${data.wholesaleSubtotal.toFixed(2)}</strong> (Retail $${data.retailSubtotal.toFixed(2)} — saved $${data.totalSavings.toFixed(2)})<br>Net Terms Eligible: <strong>${data.matchedTier.netTerms}</strong>`;
  }
}

simTag.addEventListener('change', evaluateSim);
simQty.addEventListener('input', evaluateSim);
evaluateSim();

const curFeeSlider = document.getElementById('curFeeSlider');
const curFeeVal = document.getElementById('curFeeVal');
const annualSavings = document.getElementById('annualSavings');

function updateSavings() {
  const cur = Number(curFeeSlider.value);
  curFeeVal.textContent = `$${cur}`;
  const saved = Math.max(0, cur - 49) * 12;
  annualSavings.textContent = `$${saved.toLocaleString()}/yr saved`;
}
curFeeSlider.addEventListener('input', updateSavings);
updateSavings();

fetch('/api/config/public')
  .then((r) => r.json())
  .then((cfg) => {
    if (cfg.stripeGrowthUrl) {
      const b = document.getElementById('btnGrowth');
      b.href = cfg.stripeGrowthUrl;
      b.target = '_blank';
    }
    if (cfg.stripeProUrl) {
      const b = document.getElementById('btnPro');
      b.href = cfg.stripeProUrl;
      b.target = '_blank';
    }
  })
  .catch(() => {});
