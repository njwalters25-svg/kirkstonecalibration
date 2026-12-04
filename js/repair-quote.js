// ============================================================
// repair-quote.js — Repair line editor and quote pricing
// ============================================================

(function () {
  const originalRenderPipetteLines = window.renderPipetteLines;
  const originalCollectPipetteLinesFromForm = window.collectPipetteLinesFromForm;
  const originalCalculateQuote = window.calculateQuote;
  const originalCollectQuoteInputFromForm = window.collectQuoteInputFromForm;

  function blankRepairLine() {
    return {
      isRepair: true,
      repairDescription: '',
      repairPrice: 0,
      serviceLevelId: '',
      singleChannelCount: 0,
      multiChannel6Count: 0,
      multiChannel8Count: 0,
      multiChannel12Count: 0,
      multiChannel16Count: 0,
    };
  }

  function isRepairLine(line) {
    return !!line?.isRepair || line?.repairDescription !== undefined || line?.repairPrice !== undefined;
  }

  function ensureRepairButton() {
    const addCalibration = document.getElementById('addPipetteLine');
    if (!addCalibration || document.getElementById('addQuoteRepair')) return;
    addCalibration.textContent = '+ Add calibration line';
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'addQuoteRepair';
    button.className = addCalibration.className;
    button.textContent = '+ Add repair item';
    addCalibration.after(button);
    button.addEventListener('click', () => {
      const lines = collectPipetteLinesFromForm();
      lines.push(blankRepairLine());
      renderPipetteLines(lines, getCalculationSettings());
      wirePipetteLineEvents();
      recalculate();
      autoSaveForm();
      document.querySelector('#pipetteLines .pipette-line:last-child .pl-repair-description')?.focus();
    });
  }

  function repairLineMarkup(line, i, removable) {
    return `
      <div class="pipette-line repair-quote-line" data-index="${i}">
        <div class="repair-quote-grid">
          <div class="form-group repair-description-group">
            <label>Repair / work required</label>
            <input type="text" class="pl-repair-description" value="${escapeHtml(line.repairDescription || '')}" placeholder="e.g. Repair Gilson P1000 — replace seal and service">
          </div>
          <div class="form-group repair-price-group">
            <label>Price</label>
            <div class="repair-currency-input"><span class="repair-currency-prefix">£</span><input type="number" class="pl-repair-price" min="0" step="0.01" value="${parseFloat(line.repairPrice) || 0}"></div>
          </div>
          ${removable ? `<button type="button" class="btn-small btn-delete pl-remove" data-index="${i}">Remove</button>` : '<span></span>'}
        </div>
      </div>`;
  }

  window.renderPipetteLines = function (lines, settings) {
    originalRenderPipetteLines(lines, settings);
    const elements = document.querySelectorAll('#pipetteLines .pipette-line');
    lines.forEach((line, index) => {
      if (isRepairLine(line)) elements[index].outerHTML = repairLineMarkup(line, index, lines.length > 1);
    });
  };

  window.collectPipetteLinesFromForm = function () {
    return Array.from(document.querySelectorAll('#pipetteLines .pipette-line'), element => {
      if (!element.classList.contains('repair-quote-line')) {
        return originalCollectPipetteLinesFromForm([element])[0];
      }
      return {
        ...blankRepairLine(),
        repairDescription: element.querySelector('.pl-repair-description').value.trim(),
        repairPrice: parseFloat(element.querySelector('.pl-repair-price').value) || 0,
      };
    });
  };

  function hasRepairDetails(line) {
    return Boolean(String(line.repairDescription || '').trim() || Number(line.repairPrice));
  }

  window.collectQuoteInputFromForm = function () {
    const input = originalCollectQuoteInputFromForm();
    input.pipetteLines = input.pipetteLines.filter(line => !isRepairLine(line) || hasRepairDetails(line));
    return input;
  };

  window.calculateQuote = function (input, settings) {
    const lines = input.pipetteLines || [];
    const repairLines = lines.filter(line => isRepairLine(line) && hasRepairDetails(line));
    if (!lines.some(isRepairLine)) return originalCalculateQuote(input, settings);

    const result = originalCalculateQuote({ ...input, pipetteLines: lines.filter(line => !isRepairLine(line)) }, settings);
    if (!repairLines.length) return result;
    const cleanLines = repairLines.map(line => ({
      description: String(line.repairDescription || '').trim() || 'Repair',
      price: parseFloat(line.repairPrice) || 0,
    }));
    const repairTotal = cleanLines.reduce((sum, line) => sum + line.price, 0);

    result.repairMode = result.totalPipettes === 0;
    result.repairLines = cleanLines;
    result.repairTotal = repairTotal;
    result.pipetteChargesTotal += repairTotal;
    const repairPremium = input.isLondon ? repairTotal * ((settings.londonPremiumPercent || 0) / 100) : 0;
    result.londonPremium += repairPremium;
    result.subtotalBeforeDiscount += repairTotal + repairPremium;
    result.discountAmount = result.subtotalBeforeDiscount * ((result.discountPercent || 0) / 100);
    result.totalQuotePrice = result.subtotalBeforeDiscount - result.discountAmount;
    result.profitAmount = result.totalQuotePrice - result.totalInternalCost;
    result.profitMarginPercent = result.totalQuotePrice > 0 ? (result.profitAmount / result.totalQuotePrice) * 100 : 0;
    result.profitPerDay = result.timePlan.totalDays > 0 ? result.profitAmount / result.timePlan.totalDays : result.profitAmount;
    return result;
  };

  function installStyles() {
    if (document.getElementById('repairQuoteStyles')) return;
    const style = document.createElement('style');
    style.id = 'repairQuoteStyles';
    style.textContent = `
      .repair-quote-grid{display:grid;grid-template-columns:minmax(0,1fr) 160px auto;gap:.75rem;align-items:end}.repair-quote-line{padding:.85rem}.repair-description-group{min-width:0}.repair-price-group{min-width:0}
      .repair-currency-input{display:flex;align-items:center;width:100%;border:1px solid var(--border);border-radius:var(--radius);background:#fff;overflow:hidden}.repair-currency-prefix{flex:0 0 auto;padding:0 .45rem 0 .6rem;color:var(--text-light);font-weight:600;line-height:2.35}.repair-currency-input .pl-repair-price{flex:1 1 auto;min-width:0;width:100%;border:0!important;border-radius:0!important;padding-left:.15rem!important;box-shadow:none!important;background:transparent}.repair-currency-input .pl-repair-price:focus{outline:none;box-shadow:none!important}
      @media(max-width:650px){.repair-quote-grid{grid-template-columns:1fr}.repair-quote-grid .btn-delete{justify-self:start}}
    `;
    document.head.appendChild(style);
  }

  function initialise() {
    installStyles();
    ensureRepairButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise);
  else initialise();
})();
