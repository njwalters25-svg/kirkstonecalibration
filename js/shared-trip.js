// Owner-only comparison using saved quotes and an editable travel itinerary.
(() => {
  const planner = document.getElementById('sharedTripPlanner');
  if (!planner) return;

  const form = planner.querySelector('form');
  const inputs = planner.querySelector('[data-trip-inputs]');
  const status = planner.querySelector('[data-trip-status]');
  const results = planner.querySelector('[data-trip-results]');
  const first = form.elements.first;
  const second = form.elements.second;
  let visits = [];
  let routeRequest = 0;
  const number = (name) => Number(form.elements.namedItem(name).value);
  const sum = (items, getValue) => items.reduce((total, item, index) => total + getValue(item, index), 0);

  function field(name, label, value, min = 0, step = '0.01') {
    return `<label class="form-group">${label}<input name="${name}" type="number"
      min="${min}" step="${step}" value="${value}" required></label>`;
  }

  function quoteVisit(quote) {
    const settings = getSettingsForQuote(quote);
    const calculation = calculateQuote(quote, settings);
    const modern = quote.teamCostingVersion === 1;
    const shelleyLead = modern && quote.assignedPerson === 'shelley';
    const dan = !shelleyLead || (calculation.secondPerson && calculation.secondPersonName === 'Dan');
    const shelley = shelleyLead || (modern && calculation.secondPerson &&
      calculation.secondPersonName === 'Shelley' && calculation.shelleyAttendanceDays !== 0);
    const shelleyHours = calculation.shelleyAttendanceDays == null
      ? calculation.timePlan.jobMins / 60
      : calculation.shelleyAttendanceDays * settings.workingHoursPerDay;
    return {
      quote, settings, calculation, dan, shelley,
      shelleyHours: shelley ? shelleyHours.toFixed(2) : 0,
      reference: buildRefCode(quote.refPrefix, quote.refNumber, true),
    };
  }

  function refreshOptions() {
    for (const select of [first, second]) {
      const previous = select.value;
      select.replaceChildren(new Option('Choose a saved quote', ''));
      for (const quote of currentQuotes) {
        const reference = buildRefCode(quote.refPrefix, quote.refNumber, true);
        select.add(new Option([reference, quote.customerName].filter(Boolean).join(' · '), quote.id));
      }
      select.value = currentQuotes.some(quote => quote.id === previous) ? previous : '';
    }
  }

  function renderPlan() {
    routeRequest += 1;
    status.textContent = '';
    results.replaceChildren();
    const quotes = [first.value, second.value].map(id => currentQuotes.find(quote => quote.id === id));
    inputs.hidden = true;
    inputs.replaceChildren();
    visits = [];
    if (quotes.some(quote => !quote)) return;
    if (quotes[0].id === quotes[1].id) {
      status.textContent = 'Choose two different quotes.';
      return;
    }

    visits = quotes.map(quoteVisit);
    const danVisits = visits.filter(visit => visit.dan);
    const shelleyVisits = visits.filter(visit => visit.shelley);
    const rooms = Math.max(...visits.map(visit => visit.calculation.nights || 0));
    const options = [
      { name: 'dan', label: 'Dan', stops: danVisits, home: danVisits.find(visit => visit.quote.assignedPerson !== 'shelley')?.quote.travelOriginPostcode || currentSettings.homePostcode, rate: currentSettings.labourRatePerHour },
      { name: 'shelley', label: 'Shelley', stops: shelleyVisits,
        home: shelleyVisits[0]?.quote.shelleyHomePostcode || currentSettings.shelleyHomePostcode || 'NE32 5QA',
        rate: shelleyVisits[0]?.calculation.shelleyHourlyRate },
    ];
    inputs.innerHTML = `
      <p>${visits.map(visit => escapeHtml(visit.reference || visit.quote.customerName) +
        ' · ' + escapeHtml(visit.quote.destinationPostcode || 'No postcode') +
        ' · ' + [visit.dan && 'Dan', visit.shelley && 'Shelley'].filter(Boolean).join(' and ')).join(' → ')}</p>
      ${options.filter(person => person.stops.length).map(person => `
        <fieldset><legend>${person.label}’s travel</legend>
          <div class="form-row">
            <label class="form-group">Starting postcode
              <input name="${person.name}Home" value="${escapeHtml(person.home || '')}">
            </label>
            ${field(person.name + 'Miles', 'Total vehicle miles', '')}
            ${field(person.name + 'Minutes', 'Total travel minutes', '')}
            ${field(person.name + 'Rate', 'Travel pay (£/hour)', person.rate)}
          </div>
        </fieldset>`).join('')}
      <button type="button" class="btn-small" data-trip-routes>Calculate routes</button>
      <p class="field-hint">Routes cover home → assigned visits → home. Add hotel commutes or extra journeys to the totals. For car sharing, count the mileage once and include each person’s paid travel time.</p>
      ${visits.map((visit, index) => visit.shelley ? field('shelleyWork' + index,
        'Shelley’s paid on-site hours · ' + escapeHtml(visit.reference), visit.shelleyHours) : '').join('')}
      <div class="form-row">
        ${field('days', 'Trip days including travel', '', 1, '1')}
        ${field('rooms', 'Total hotel room nights', rooms, 0, '1')}
        ${field('hotel', 'Average hotel cost (£/room night)', currentSettings.hotelBudgetDefault)}
        ${field('food', 'Total food and subsistence (£)', '')}
        ${field('other', 'Other trip expenses (£)', 0)}
      </div>
      <p class="field-hint">Enter combined room nights and subsistence for everyone. Calibration time and staffing come from the saved quotes.</p>`;
    inputs.hidden = false;
  }

  async function getTripRoute(home, stops) {
    const postcodes = [home, ...stops.map(visit => visit.quote.destinationPostcode), home];
    if (postcodes.some(postcode => !postcode?.trim())) {
      throw new Error('Enter a starting postcode and check both quotes have a destination postcode.');
    }
    const points = postcodes.map(postcode => postcode.replace(/\s/g, '').toUpperCase());
    const legs = await Promise.all(points.slice(1).map((to, index) =>
      to === points[index] ? { distanceMiles: 0, durationMinutes: 0 } : calculateRoute(points[index], to)));
    return {
      miles: sum(legs, leg => leg.distanceMiles).toFixed(1),
      minutes: sum(legs, leg => leg.durationMinutes),
    };
  }

  async function calculateRoutes() {
    const request = ++routeRequest;
    status.textContent = 'Calculating routes…';
    try {
      const pending = ['dan', 'shelley'].filter(person => form.elements.namedItem(person + 'Home'));
      const routes = await Promise.all(pending.map(person => getTripRoute(
        form.elements.namedItem(person + 'Home').value, visits.filter(visit => visit[person]))));
      if (request !== routeRequest) return;
      pending.forEach((person, index) => {
        form.elements.namedItem(person + 'Miles').value = routes[index].miles;
        form.elements.namedItem(person + 'Minutes').value = routes[index].minutes;
      });
      status.textContent = 'Routes calculated. Check the totals against your itinerary.';
      updateResults();
    } catch (error) {
      if (request !== routeRequest) return;
      status.textContent = `${error.message}. You can enter the mileage and travel time manually.`;
    }
  }

  function updateResults() {
    results.replaceChildren();
    if (!visits.length || Array.from(form.elements).some(element => !element.validity.valid)) return;
    const revenue = sum(visits, visit => visit.calculation.totalQuotePrice);
    const separateProfit = sum(visits, visit => visit.calculation.profitAmount);
    const work = sum(visits, ({ quote, shelley, calculation }, index) =>
      calculation.costPipettesTotal + calculation.costLabourCalibration +
      (quote.teamCostingVersion === 1 ? calculation.costPhil : calculation.costSecondPerson) +
      (shelley ? number('shelleyWork' + index) * calculation.shelleyHourlyRate : 0));
    const drivers = ['dan', 'shelley'].filter(person => form.elements.namedItem(person + 'Miles'));
    const mileage = sum(drivers, person => number(person + 'Miles')) * currentSettings.mileageRatePence / 100;
    const travelPay = sum(drivers, person => number(person + 'Minutes') / 60 * number(person + 'Rate'));
    const hotel = number('rooms') * number('hotel');
    const tripProfit = revenue - work - mileage - travelPay - hotel - number('food') - number('other');
    const rows = [
      ['Combined quote revenue', revenue],
      ['Calibration, supplies and on-site pay', work],
      ['Mileage', mileage],
      ['Travel pay', travelPay],
      ['Hotel', hotel],
      ['Food and subsistence', number('food')],
      ['Other trip expenses', number('other')],
      ['Profit on separate trips', separateProfit],
      ['Profit on one trip', tripProfit],
      ['Improvement from combining', tripProfit - separateProfit],
      ['Combined profit per day away', tripProfit / number('days')],
    ];
    results.innerHTML = rows.map(([label, amount]) =>
      `<div class="summary-row"><span>${label}</span><strong>${formatCurrency(amount)}</strong></div>`).join('');
  }

  function refreshPlanQuotes() {
    if (!planner.open) return;
    refreshOptions();
    if (visits.some((visit, index) => visit.quote !== currentQuotes.find(
      quote => quote.id === [first.value, second.value][index]
    ))) renderPlan();
  }

  planner.addEventListener('toggle', refreshPlanQuotes);
  new MutationObserver(refreshPlanQuotes).observe(document.getElementById('quoteHistory'), { childList: true });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('click', event => {
    if (event.target.matches('[data-trip-routes]')) calculateRoutes();
  });
  form.addEventListener('input', event => {
    if (event.target === first || event.target === second) {
      renderPlan();
      return;
    }
    if (/(Home|Miles|Minutes)$/.test(event.target.name)) {
      routeRequest += 1;
      status.textContent = '';
      if (event.target.name.endsWith('Home')) {
        const person = event.target.name.slice(0, -4);
        form.elements.namedItem(person + 'Miles').value = '';
        form.elements.namedItem(person + 'Minutes').value = '';
      }
    }
    updateResults();
  });
})();
