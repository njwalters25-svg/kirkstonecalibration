// ============================================================
// reference-fix.js — Robust quote reference generation
// ============================================================

(function () {
  function normalisePrefix(value) {
    return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
  }
  function extractRefNumber(ref, prefix) {
    if (!ref) return null;
    const upperRef = String(ref).trim().toUpperCase();
    const upperPrefix = normalisePrefix(prefix);
    if (!upperPrefix) return null;
    const escapedPrefix = upperPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = upperRef.match(new RegExp(`^KC${escapedPrefix}(\\d+)(?:Q|A)?$`));
    return match ? parseInt(match[1], 10) : null;
  }
  window.getNextRefNumber = function getNextRefNumberFixed(prefix, quotes) {
    const upper = normalisePrefix(prefix);
    if (!upper) return 100;
    const used = [];
    (Array.isArray(quotes) ? quotes : []).forEach(q => {
      if (normalisePrefix(q.refPrefix) === upper && Number.isInteger(q.refNumber)) used.push(q.refNumber);
      const parsed = extractRefNumber(q.quoteRef || q.reference || '', upper);
      if (Number.isInteger(parsed)) used.push(parsed);
    });
    if (typeof currentJobs !== 'undefined' && Array.isArray(currentJobs)) {
      currentJobs.forEach(job => {
        [job.quoteRef, job.invoiceNumber].forEach(ref => {
          const parsed = extractRefNumber(ref, upper);
          if (Number.isInteger(parsed)) used.push(parsed);
        });
        const snap = job.quoteSnapshot || {};
        if (normalisePrefix(snap.refPrefix) === upper && Number.isInteger(snap.refNumber)) used.push(snap.refNumber);
      });
    }
    return used.length ? Math.max(...used) + 1 : 100;
  };
  window.updateRefDisplay = function updateRefDisplayFixed(prefix) {
    const displayEl = document.getElementById('refDisplay');
    const numberEl = document.getElementById('refNumber');
    if (!displayEl || !numberEl) return;
    const upper = normalisePrefix(prefix);
    if (!upper) {
      displayEl.textContent = 'Enter a customer code'; displayEl.className = 'ref-display ref-display-empty'; numberEl.value = ''; return;
    }
    const num = window.getNextRefNumber(upper, typeof currentQuotes !== 'undefined' ? currentQuotes : []);
    numberEl.value = num; displayEl.textContent = buildRefCode(upper, num, true); displayEl.className = 'ref-display';
  };
  function refreshReferenceIfNewQuote() {
    if (typeof loadedQuoteId !== 'undefined' && loadedQuoteId) return;
    const prefixEl = document.getElementById('refPrefix');
    if (!prefixEl) return;
    const upper = normalisePrefix(prefixEl.value);
    if (!upper) return;
    prefixEl.value = upper; window.updateRefDisplay(upper);
    if (typeof autoSaveForm === 'function') autoSaveForm();
  }
  document.addEventListener('DOMContentLoaded', () => {
    const prefixEl = document.getElementById('refPrefix');
    if (prefixEl) {
      const handlePrefix = () => {
        if (typeof loadedQuoteId !== 'undefined' && loadedQuoteId) return;
        const upper = normalisePrefix(prefixEl.value); prefixEl.value = upper; window.updateRefDisplay(upper);
        if (typeof autoSaveForm === 'function') autoSaveForm();
      };
      prefixEl.addEventListener('input', handlePrefix); prefixEl.addEventListener('change', handlePrefix);
    }
    const cloudStatus = document.getElementById('cloudStatus');
    if (cloudStatus) {
      const observer = new MutationObserver(() => { if (cloudStatus.classList.contains('cloud-status-ready')) refreshReferenceIfNewQuote(); });
      observer.observe(cloudStatus, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    setTimeout(refreshReferenceIfNewQuote, 1500);
  });

  const pricingScript = document.createElement('script');
  pricingScript.src = 'js/job-pricing-fix.js?v=20261108-daypay-1'; pricingScript.async = false;
  pricingScript.onload = () => {
    const compatScript = document.createElement('script');
    compatScript.src = 'js/part-price-compat.js?v=20260828-4'; compatScript.async = false;
    compatScript.onload = () => {
      const lateScript = document.createElement('script');
      lateScript.src = 'js/job-pricing-late.js?v=20260825-3'; lateScript.async = false;
      lateScript.onload = () => {
        const jobRepairScript = document.createElement('script');
        jobRepairScript.src = 'js/job-repair.js?v=20261110-1'; jobRepairScript.async = false;
        jobRepairScript.onload = () => {
          const customPartsScript = document.createElement('script');
          customPartsScript.src = 'js/job-custom-parts.js?v=20260828-3'; customPartsScript.async = false;
          customPartsScript.onload = () => {
            const closeJobScript = document.createElement('script');
            closeJobScript.src = 'js/job-close.js?v=20261125-quote-archive'; closeJobScript.async = false;
            document.head.appendChild(closeJobScript);
          };
          document.head.appendChild(customPartsScript);
        };
        document.head.appendChild(jobRepairScript);
      };
      document.head.appendChild(lateScript);
    };
    document.head.appendChild(compatScript);
  };
  document.head.appendChild(pricingScript);

  const repairScript = document.createElement('script');
  repairScript.src = 'js/repair-quote.js?v=20261204-mixed';
  repairScript.async = false;
  repairScript.onload = () => {
    const repairCustomerQuoteScript = document.createElement('script');
    repairCustomerQuoteScript.src = 'js/repair-customer-quote.js?v=20261204-mixed';
    repairCustomerQuoteScript.async = false;
    document.head.appendChild(repairCustomerQuoteScript);
  };
  document.head.appendChild(repairScript);

  const liveQuotePricingScript = document.createElement('script');
  liveQuotePricingScript.src = 'js/live-quote-pricing.js?v=20260828-1';
  liveQuotePricingScript.async = false;
  document.head.appendChild(liveQuotePricingScript);

  const dailyPipettePlanScript = document.createElement('script');
  dailyPipettePlanScript.src = 'js/daily-pipette-plan.js?v=20260903-1';
  dailyPipettePlanScript.async = false;
  document.head.appendChild(dailyPipettePlanScript);

  const dayRateOverrideScript = document.createElement('script');
  dayRateOverrideScript.src = 'js/day-rate-override.js?v=20260907-1';
  dayRateOverrideScript.async = false;
  dayRateOverrideScript.onload = () => {
    const plannedDaysOverrideScript = document.createElement('script');
    plannedDaysOverrideScript.src = 'js/planned-days-override.js?v=20261016-2';
    plannedDaysOverrideScript.async = false;
    plannedDaysOverrideScript.onload = () => {
      const conceptRecoveryScript = document.createElement('script');
      conceptRecoveryScript.src = 'js/recover-kcgbocls101.js?v=20261023-1';
      conceptRecoveryScript.async = false;
      document.head.appendChild(conceptRecoveryScript);
    };
    document.head.appendChild(plannedDaysOverrideScript);
  };
  document.head.appendChild(dayRateOverrideScript);

  const invoiceNumberEditScript = document.createElement('script');
  invoiceNumberEditScript.src = 'js/invoice-number-edit.js?v=20261117-reissue-1';
  invoiceNumberEditScript.async = false;
  invoiceNumberEditScript.onload = () => {
    const duplicateJobGuardScript = document.createElement('script');
    duplicateJobGuardScript.src = 'js/duplicate-job-guard.js?v=20260917-1';
    duplicateJobGuardScript.async = false;
    duplicateJobGuardScript.onload = () => {
      const bioscienceReferenceRepairScript = document.createElement('script');
      bioscienceReferenceRepairScript.src = 'js/bioscience-reference-repair.js?v=20261023-1';
      bioscienceReferenceRepairScript.async = false;
      bioscienceReferenceRepairScript.onload = () => {
        const ivpJobRecoveryScript = document.createElement('script');
        ivpJobRecoveryScript.src = 'js/recover-ivp-kcsygdc105-job.js?v=20261023-1';
        ivpJobRecoveryScript.async = false;
        ivpJobRecoveryScript.onload = () => {
          const ivpRenumberScript = document.createElement('script');
          ivpRenumberScript.src = 'js/renumber-ivp-kcsygdc107.js?v=20261023-1';
          ivpRenumberScript.async = false;
          document.head.appendChild(ivpRenumberScript);
        };
        document.head.appendChild(ivpJobRecoveryScript);
      };
      document.head.appendChild(bioscienceReferenceRepairScript);
    };
    document.head.appendChild(duplicateJobGuardScript);
  };
  document.head.appendChild(invoiceNumberEditScript);

  const invoiceStickyScript = document.createElement('script');
  invoiceStickyScript.src = 'js/invoice-spreadsheet-sticky.js?v=20260902-2';
  invoiceStickyScript.async = false;
  document.head.appendChild(invoiceStickyScript);

  const invoicePaidDateSyncScript = document.createElement('script');
  invoicePaidDateSyncScript.src = 'js/invoice-paid-date-sync-2026-27.js?v=20260902-2';
  invoicePaidDateSyncScript.async = false;
  document.head.appendChild(invoicePaidDateSyncScript);

  // Informational wage-allocation columns. These are kept separate from P&L.
  const invoiceWageAllocationScript = document.createElement('script');
  invoiceWageAllocationScript.src = 'js/invoice-wage-allocation.js?v=20260902-1';
  invoiceWageAllocationScript.async = false;
  document.head.appendChild(invoiceWageAllocationScript);

  function loadAnnualCharts() {
    if (window.renderAnnualSummaryCharts || document.querySelector('script[data-annual-charts]')) {
      if (typeof window.renderAnnualSummaryCharts === 'function') window.renderAnnualSummaryCharts();
      return;
    }
    const annualChartsScript = document.createElement('script');
    annualChartsScript.src = 'js/annual-summary-charts.js?v=20260902-3';
    annualChartsScript.async = false;
    annualChartsScript.dataset.annualCharts = 'true';
    annualChartsScript.onload = () => {
      if (typeof window.renderAnnualSummaryCharts === 'function') window.renderAnnualSummaryCharts();
    };
    document.head.appendChild(annualChartsScript);
  }

  if (document.readyState === 'complete') loadAnnualCharts();
  else window.addEventListener('load', loadAnnualCharts, { once: true });
})();
