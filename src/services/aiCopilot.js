import porticosData from '../data/porticosSantiago.json';
import { formatCLP } from '../utils/format';

const GEMINI_MODEL = 'gemini-2.5-flash-lite';
const ALL_PORTICOS = porticosData.rutas.flatMap((r) => r.porticos);

export const SAMPLE_INVOICE_TEXT = `10/12/2026 08:18 | Costanera Norte | P3 Puente Lo Saldes – Vivaceta (Saturación) | $2.097
10/12/2026 08:25 | Costanera Norte | P5 Vivaceta – Carrascal (Hora Punta) | $1.378
10/12/2026 08:34 | Costanera Norte | P9 Américo Vespucio Poniente – Ruta 68 (Hora Punta) | $1.030
10/12/2026 08:47 | Ruta 68 | Troncal Lo Prado Free Flow (Tarifa Punta) | $4.000`;

/**
 * Generates a realistic 6-trip Santiago week (tagged isDemo: true) strictly for
 * local AI Copilot preview without mutating real history or firing analytics.
 * - 4 trips on Costanera Norte (Mon-Thu ~08:30, Saturación / Punta)
 * - 2 trips on Ruta 68 (Fri 18:30, Punta: Troncal Lo Prado + Troncal Zapata)
 */
export function buildDemoWeekTrips(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();

  const cnRoute = porticosData.rutas.find((r) => r.id === 'costanera-norte-op');
  const r68Op = porticosData.rutas.find((r) => r.id === 'ruta-68-op');
  const r68Po = porticosData.rutas.find((r) => r.id === 'ruta-68-po');

  const cnPorticos = (cnRoute?.porticos || []).filter((p) =>
    ['P2.2', 'P3', 'P5', 'P6.2'].includes(p.codigo)
  );
  const r68OpTroncales = (r68Op?.porticos || []).filter((p) =>
    ['T-LP', 'T-ZAP'].includes(p.codigo)
  );
  const r68PoTroncales = (r68Po?.porticos || []).filter((p) =>
    ['T-ZAP', 'T-LP'].includes(p.codigo)
  );

  // Pick recent calendar days inside the current month for Mon-Fri cadence
  const makeDate = (daysAgo, hour, minute) => {
    const day = Math.max(1, today - daysAgo);
    return new Date(year, month, day, hour, minute);
  };

  const makeTrip = (id, route, porticos, horario, startDate) => {
    let cursor = new Date(startDate);
    let totalCost = 0;
    let totalDistanceKm = 0;
    let durationMin = 0;

    const crossings = porticos.map((p) => {
      const costo = p.tarifas?.[horario] || 0;
      totalCost += costo;
      totalDistanceKm += p.distanciaKm || 0;
      durationMin += p.duracionMin || 4;
      cursor = new Date(cursor.getTime() + (p.duracionMin || 4) * 60000);
      return {
        ...p,
        costo,
        crossedAt: cursor.toISOString(),
      };
    });

    return {
      id,
      isDemo: true,
      routeId: route?.id || 'demo-route',
      routeName: route?.nombre || 'Autopista Santiago',
      horario,
      mode: 'gps',
      startedAt: startDate.toISOString(),
      endedAt: cursor.toISOString(),
      totalCost,
      totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
      durationMin,
      porticos: crossings,
    };
  };

  return [
    makeTrip('demo-cn-mon', cnRoute, cnPorticos, 'saturacion', makeDate(5, 8, 25)),
    makeTrip('demo-cn-tue', cnRoute, cnPorticos, 'saturacion', makeDate(4, 8, 30)),
    makeTrip('demo-cn-wed', cnRoute, cnPorticos, 'punta', makeDate(3, 8, 28)),
    makeTrip('demo-cn-thu', cnRoute, cnPorticos, 'punta', makeDate(2, 8, 32)),
    makeTrip('demo-r68-fri-out', r68Op, r68OpTroncales, 'punta', makeDate(1, 18, 30)),
    makeTrip('demo-r68-fri-back', r68Po, r68PoTroncales, 'punta', makeDate(1, 20, 5)),
  ];
}

function estimateTokens(inputObj, outputObj) {
  const inputChars =
    typeof inputObj === 'string' ? inputObj.length : JSON.stringify(inputObj).length;
  const outputChars =
    typeof outputObj === 'string' ? outputObj.length : JSON.stringify(outputObj).length;
  const input = Math.max(180, Math.round(inputChars / 3.8));
  const output = Math.max(140, Math.round(outputChars / 3.8));
  return {
    input,
    output,
    total: input + output,
  };
}

/**
 * Optional live Gemini 2.5 Flash-Lite call when VITE_GEMINI_API_KEY is present.
 * Returns null gracefully if no key is configured or on any network/API issue.
 */
async function tryGeminiJson(systemInstruction, userPrompt) {
  const apiKey = import.meta.env?.VITE_GEMINI_API_KEY;
  if (!apiKey || typeof fetch !== 'function') {
    return null;
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 512,
        },
      }),
    });

    if (!response.ok) return null;

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText);
    const usage = data?.usageMetadata;
    const tokensUsed = usage
      ? {
          input: usage.promptTokenCount || 240,
          output: usage.candidatesTokenCount || 210,
          total:
            usage.totalTokenCount ||
            (usage.promptTokenCount || 240) + (usage.candidatesTokenCount || 210),
        }
      : null;

    return { parsed, tokensUsed };
  } catch {
    return null;
  }
}

function countCalendarSplit(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let elapsedWeekdays = 0;
  let elapsedWeekend = 0;
  let remainingWeekdays = 0;
  let remainingWeekend = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month, d).getDay();
    const isWeekend = dow === 0 || dow === 6;
    if (d <= today) {
      if (isWeekend) elapsedWeekend += 1;
      else elapsedWeekdays += 1;
    } else {
      if (isWeekend) remainingWeekend += 1;
      else remainingWeekdays += 1;
    }
  }

  return {
    today,
    daysInMonth,
    elapsedWeekdays: Math.max(1, elapsedWeekdays),
    elapsedWeekend: Math.max(1, elapsedWeekend),
    remainingWeekdays,
    remainingWeekend,
  };
}

/**
 * Analyzes driver spending patterns across recorded trips and predicts
 * weighted month-end TAG spend with actionable savings recommendations.
 */
export async function analyzeSpendingPattern({
  trips = [],
  monthlyBudget = 60000,
  profile = 'particular',
}) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const safeBudget = Math.max(5000, Number(monthlyBudget) || 60000);

  const monthTrips = trips.filter((t) => {
    const dt = new Date(t.endedAt || t.startedAt);
    return dt.getFullYear() === currentYear && dt.getMonth() === currentMonth;
  });

  const cal = countCalendarSplit(now);

  let monthlySpent = 0;
  let weekdaySpent = 0;
  let weekendSpent = 0;
  let fueraPuntaSpent = 0;
  let puntaSpent = 0;
  let saturacionSpent = 0;
  let peakPotentialSavings = 0;
  let totalPorticos = 0;

  const axisTotals = new Map();
  const porticoFreq = new Map();
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

  monthTrips.forEach((trip) => {
    const cost = Number(trip.totalCost) || 0;
    const dt = new Date(trip.endedAt || trip.startedAt);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;

    monthlySpent += cost;
    weekdayCounts[dow] += 1;
    if (isWeekend) weekendSpent += cost;
    else weekdaySpent += cost;

    if (trip.horario === 'fuera_punta') fueraPuntaSpent += cost;
    else if (trip.horario === 'saturacion') saturacionSpent += cost;
    else puntaSpent += cost;

    const porticos = Array.isArray(trip.porticos) ? trip.porticos : [];
    totalPorticos += porticos.length;

    porticos.forEach((p) => {
      const pCost = Number(p.costo) || 0;
      const axis = p.autopista || trip.routeName || 'Autopista urbana';
      axisTotals.set(axis, (axisTotals.get(axis) || 0) + pCost);

      const pKey = p.nombre || p.codigo || p.id;
      const existing = porticoFreq.get(pKey) || {
        nombre: pKey,
        autopista: axis,
        count: 0,
        total: 0,
      };
      existing.count += 1;
      existing.total += pCost;
      porticoFreq.set(pKey, existing);

      // Estimate saving if peak/saturation crossing had occurred in fuera_punta
      const baseTariff = p.tarifas?.fuera_punta;
      if (
        trip.horario !== 'fuera_punta' &&
        Number.isFinite(baseTariff) &&
        pCost > baseTariff
      ) {
        peakPotentialSavings += pCost - baseTariff;
      }
    });
  });

  const peakCombinedSpent = puntaSpent + saturacionSpent;
  const peakSharePct =
    monthlySpent > 0 ? Math.round((peakCombinedSpent / monthlySpent) * 100) : 0;
  const offPeakSharePct = monthlySpent > 0 ? 100 - peakSharePct : 0;

  // Weighted projection considering weekday vs weekend driving cadence
  let projectedMonthEnd = 0;
  if (monthlySpent > 0) {
    const avgWeekday = weekdaySpent / cal.elapsedWeekdays;
    const avgWeekend = weekendSpent / cal.elapsedWeekend;
    const weightedFuture =
      avgWeekday * cal.remainingWeekdays + avgWeekend * cal.remainingWeekend;

    // Blend weighted weekday/weekend pace with linear pace for stability early in the month
    const linearProjected = (monthlySpent / cal.today) * cal.daysInMonth;
    const weightedProjected = monthlySpent + weightedFuture;
    projectedMonthEnd = Math.round(weightedProjected * 0.7 + linearProjected * 0.3);
  }

  const projectedRatio = projectedMonthEnd / safeBudget;
  let riskLevel = 'bajo';
  if (projectedRatio > 0.95) riskLevel = 'alto';
  else if (projectedRatio >= 0.75) riskLevel = 'medio';

  const sortedAxes = [...axisTotals.entries()].sort((a, b) => b[1] - a[1]);
  const topAxis = sortedAxes[0]
    ? {
        name: sortedAxes[0][0],
        spent: sortedAxes[0][1],
        sharePct:
          monthlySpent > 0
            ? Math.round((sortedAxes[0][1] / monthlySpent) * 100)
            : 0,
      }
    : null;

  const sortedPorticos = [...porticoFreq.values()].sort(
    (a, b) => b.count - a.count || b.total - a.total
  );
  const topPortico = sortedPorticos[0] || null;

  const profileLabels = {
    particular: 'conductor particular',
    conductor_app: 'conductor de app',
    comercial: 'uso comercial',
  };
  const profileText = profileLabels[profile] || 'conductor';

  // Local hybrid analytical insights
  let insights = [];
  if (monthTrips.length === 0) {
    insights = [
      `Tu meta mensual como ${profileText} está en ${formatCLP(
        safeBudget
      )}. Registra tu primer trayecto por GPS o simulación para calcular tu proyección ponderada por días hábiles.`,
      `Desplazar cruces de Hora Punta o Saturación hacia Fuera de Punta reduce hasta un 50% el valor por pórtico en las 8 autopistas de la RM.`,
      `También puedes pegar tu última cartola en la pestaña "Conciliar Boleta TAG" para auditar recargos de inmediato.`,
    ];
  } else {
    if (peakSharePct >= 45 && peakPotentialSavings > 0) {
      const monthlySavingsEstimate = Math.round(
        (peakPotentialSavings / Math.max(1, cal.today)) * cal.daysInMonth * 0.5
      );
      insights.push(
        `El ${peakSharePct}% de tu gasto (${formatCLP(
          peakCombinedSpent
        )}) ocurre en Hora Punta o Saturación. Adelantar tu salida 20 minutos para salir de bloque punta te ahorraría cerca de ${formatCLP(
          Math.max(peakPotentialSavings, monthlySavingsEstimate)
        )} al mes.`
      );
    } else {
      insights.push(
        `Buen equilibrio horario: el ${offPeakSharePct}% de tu gasto actual está en tarifa base Fuera de Punta, manteniendo controlado el costo por kilómetro.`
      );
    }

    if (topAxis) {
      insights.push(
        `${topAxis.name} concentra el ${topAxis.sharePct}% de tu gasto mensual (${formatCLP(
          topAxis.spent
        )})${
          topPortico
            ? `, liderado por ${topPortico.nombre} (${topPortico.count} ${
                topPortico.count === 1 ? 'cruce' : 'cruces'
              })`
            : ''
        }.`
      );
    }

    if (riskLevel === 'alto') {
      const overBy = Math.max(0, projectedMonthEnd - safeBudget);
      insights.push(
        `Alerta de cierre: al ritmo actual de días hábiles (${cal.remainingWeekdays} restantes) superarías tu presupuesto por ${formatCLP(
          overBy
        )}. Evalúa rutas alternativas sin saturación.`
      );
    } else if (riskLevel === 'medio') {
      insights.push(
        `Ritmo moderado-alto: proyectas cerrar en ${formatCLP(
          projectedMonthEnd
        )} (${Math.round(projectedRatio * 100)}% de tu meta) con ${
          cal.remainingWeekdays
        } días hábiles restantes.`
      );
    } else {
      insights.push(
        `Presupuesto saludable: proyectas cerrar en ${formatCLP(
          projectedMonthEnd
        )}, dejando un margen estimado de ${formatCLP(
          Math.max(0, safeBudget - projectedMonthEnd)
        )} antes del cierre mensual.`
      );
    }
  }

  let engine = 'motor-hibrido-local';
  let tokensUsed = estimateTokens(
    {
      profile,
      monthlyBudget: safeBudget,
      monthlySpent,
      monthTripsCount: monthTrips.length,
      peakSharePct,
      topAxis,
      topPortico,
      cal,
    },
    { projectedMonthEnd, riskLevel, insights }
  );

  // Optional live Gemini 2.5 Flash-Lite enhancement if API key is configured
  const geminiResult = await tryGeminiJson(
    'Eres el Copiloto IA de TAG Control en Santiago de Chile. Responde estrictamente en JSON con {"insights": string[]} (2 a 3 recomendaciones concisas, accionables, en español chileno, con montos en CLP formato $1.250).',
    JSON.stringify({
      profile: profileText,
      monthlyBudget: safeBudget,
      monthlySpent,
      projectedMonthEnd,
      riskLevel,
      peakSharePct,
      offPeakSharePct,
      peakPotentialSavings,
      topAxis,
      topPortico,
      remainingWeekdays: cal.remainingWeekdays,
      remainingWeekend: cal.remainingWeekend,
    })
  );

  if (
    geminiResult?.parsed?.insights &&
    Array.isArray(geminiResult.parsed.insights) &&
    geminiResult.parsed.insights.length >= 2
  ) {
    insights = geminiResult.parsed.insights.slice(0, 3);
    engine = GEMINI_MODEL;
    if (geminiResult.tokensUsed) {
      tokensUsed = geminiResult.tokensUsed;
    }
  }

  return {
    monthlySpent,
    monthlyBudget: safeBudget,
    tripsAnalyzed: monthTrips.length,
    totalPorticos,
    projectedMonthEnd,
    riskLevel,
    breakdown: {
      fueraPuntaSpent,
      puntaSpent,
      saturacionSpent,
      peakCombinedSpent,
      peakSharePct,
      offPeakSharePct,
    },
    calendar: cal,
    topAxis,
    topPortico,
    insights,
    tokensUsed,
    engine,
    model: GEMINI_MODEL,
  };
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseInvoiceLines(invoiceText) {
  const lines = String(invoiceText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  for (const line of lines) {
    // Match CLP amount like $2.097, $4.000, $950, or trailing 1.378
    const amountMatch =
      line.match(/\$\s*([\d.]+)/) || line.match(/(\d{1,3}(?:\.\d{3})+|\b\d{3,5}\b)\s*$/);
    if (!amountMatch) continue;

    const amount = parseInt(amountMatch[1].replace(/\./g, ''), 10);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const parts = line.split('|').map((p) => p.trim());
    const datePart = parts.length >= 3 ? parts[0] : '';
    const highwayPart = parts.length >= 4 ? parts[1] : '';
    const labelPart =
      parts.length >= 4
        ? parts[2]
        : parts.length === 3
        ? parts[1]
        : line.replace(/\$\s*[\d.]+/, '').trim();

    items.push({
      rawLine: line,
      datePart,
      highwayPart,
      label: labelPart || 'Cruce TAG',
      billedAmount: amount,
    });
  }
  return items;
}

function findMatchingCatalogPortico(item) {
  const hay = normalizeText(`${item.highwayPart} ${item.label}`);
  let best = null;
  let bestScore = 0;

  for (const p of ALL_PORTICOS) {
    let score = 0;
    const codeNorm = normalizeText(p.codigo);
    const nameNorm = normalizeText(p.nombre);
    const hwNorm = normalizeText(p.autopista);

    if (codeNorm && new RegExp(`\\b${codeNorm.replace('.', '\\.')}\\b`, 'i').test(hay)) {
      score += 4;
    }
    const keywords = nameNorm
      .replace(/portico|troncal|lateral|free|flow|puente|enlace/g, '')
      .split(/[\s–\-\/]+/)
      .filter((w) => w.length >= 4);

    for (const kw of keywords) {
      if (hay.includes(kw)) score += 2;
    }
    if (hwNorm.includes('costanera') && hay.includes('costanera')) score += 2;
    if (hwNorm.includes('ruta 68') && hay.includes('68')) score += 2;
    if (hwNorm.includes('vespucio norte') && hay.includes('vespucio norte')) score += 2;
    if (hwNorm.includes('vespucio sur') && hay.includes('vespucio sur')) score += 2;
    if (hwNorm.includes('central') && hay.includes('central')) score += 2;
    if (hwNorm.includes('avo') && hay.includes('avo')) score += 2;
    if (hwNorm.includes('nororiente') && hay.includes('nororiente')) score += 2;
    if (hwNorm.includes('ruta 78') && hay.includes('78')) score += 2;

    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return bestScore >= 3 ? best : null;
}

/**
 * Reconciles pasted TAG invoice/cartola text against recorded GPS trips
 * and official 2026 tariff tables, highlighting discrepancies and peak surcharges.
 */
export async function reconcileInvoiceText({ invoiceText = '', trips = [] }) {
  const parsedItems = parseInvoiceLines(invoiceText);

  // Flatten all GPS/recorded portico crossings from localStorage trips
  const recordedCrossings = trips.flatMap((trip) =>
    (trip.porticos || []).map((p) => ({
      tripId: trip.id,
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      autopista: p.autopista,
      costo: Number(p.costo) || 0,
      horario: trip.horario,
      used: false,
    }))
  );

  const totalGpsDetected = trips.reduce(
    (sum, t) => sum + (Number(t.totalCost) || 0),
    0
  );
  const totalBilled = parsedItems.reduce((sum, i) => sum + i.billedAmount, 0);

  let matchedCount = 0;
  let peakSurchargeCount = 0;
  let unrecognizedCount = 0;
  let estimatedPeakExtra = 0;

  const auditedItems = parsedItems.map((item, idx) => {
    const catalogPortico = findMatchingCatalogPortico(item);
    const normLabel = normalizeText(item.rawLine);

    // Try matching against a recorded crossing in localStorage
    const gpsMatch = recordedCrossings.find((rc) => {
      if (rc.used) return false;
      if (catalogPortico && rc.codigo === catalogPortico.codigo) return true;
      const rcNorm = normalizeText(`${rc.codigo || ''} ${rc.nombre || ''}`);
      return (
        rcNorm.length > 3 &&
        (normLabel.includes(normalizeText(rc.codigo || '___')) ||
          normLabel.includes(normalizeText(rc.nombre || '___')))
      );
    });

    if (gpsMatch) {
      gpsMatch.used = true;
    }

    const baseTariff = catalogPortico?.tarifas?.fuera_punta ?? null;
    const peakTariff = catalogPortico?.tarifas?.punta ?? null;
    const satTariff = catalogPortico?.tarifas?.saturacion ?? null;

    const mentionsPeakOrSat = /saturaci[oó]n|punta/i.test(item.rawLine);
    const isAboveBase =
      baseTariff !== null && item.billedAmount > baseTariff * 1.15;
    const isPeakSurcharge = mentionsPeakOrSat || isAboveBase;

    if (isPeakSurcharge && baseTariff !== null && item.billedAmount > baseTariff) {
      estimatedPeakExtra += item.billedAmount - baseTariff;
    }

    let status = 'coincide';
    let note = 'Tarifa validada con cuadro oficial 2026.';

    if (gpsMatch) {
      matchedCount += 1;
      const diff = item.billedAmount - gpsMatch.costo;
      if (Math.abs(diff) <= 50) {
        status = 'coincide';
        note = `Coincide con tu registro en TAG Control (${formatCLP(
          gpsMatch.costo
        )}).`;
      } else {
        status = 'recargo_punta';
        peakSurchargeCount += 1;
        note = `Diferencia de ${formatCLP(diff)} respecto a tu registro GPS (${formatCLP(
          gpsMatch.costo
        )}). Posible aplicación de tarifa punta/saturación.`;
      }
    } else if (catalogPortico) {
      if (
        satTariff !== null &&
        item.billedAmount >= satTariff - 15 &&
        baseTariff !== null &&
        satTariff > baseTariff
      ) {
        status = 'recargo_punta';
        peakSurchargeCount += 1;
        note = `Cobro en bloque Saturación/Punta (+${formatCLP(
          item.billedAmount - baseTariff
        )} sobre tarifa base ${formatCLP(
          baseTariff
        )}) sin registro GPS local asociado.`;
      } else if (
        peakTariff !== null &&
        item.billedAmount >= peakTariff - 15 &&
        baseTariff !== null &&
        peakTariff > baseTariff
      ) {
        status = 'recargo_punta';
        peakSurchargeCount += 1;
        note = `Recargo horario Punta detectado (+${formatCLP(
          item.billedAmount - baseTariff
        )} vs. Fuera de Punta ${formatCLP(baseTariff)}).`;
      } else {
        status = 'no_reconocido';
        unrecognizedCount += 1;
        note =
          'Pórtico válido en red RM, pero no figura en tus recorridos GPS guardados en este equipo.';
      }
    } else {
      status = 'no_reconocido';
      unrecognizedCount += 1;
      note =
        'Cobro no reconocido contra tu historial GPS ni en el tarifario oficial 2026.';
    }

    return {
      key: `${idx}-${item.billedAmount}`,
      datePart: item.datePart,
      highwayPart: item.highwayPart || catalogPortico?.autopista || 'Autopista',
      label: item.label,
      billedAmount: item.billedAmount,
      expectedBase: baseTariff,
      status,
      note,
    };
  });

  const alerts = [];
  if (parsedItems.length === 0) {
    alerts.push(
      'No se detectaron líneas con montos CLP válidos. Usa el botón "Cargar ejemplo de boleta" o pega filas con montos como $1.378.'
    );
  } else {
    if (peakSurchargeCount > 0) {
      alerts.push(
        `Se detectaron ${peakSurchargeCount} ${
          peakSurchargeCount === 1 ? 'cruce con recargo' : 'cruces con recargo'
        } por horario Punta o Saturación${
          estimatedPeakExtra > 0
            ? ` (+${formatCLP(estimatedPeakExtra)} sobre tarifa base)`
            : ''
        }. Valida que la hora de paso coincida con tu viaje real.`
      );
    }
    if (unrecognizedCount > 0 || matchedCount < parsedItems.length) {
      const missingGps = parsedItems.length - matchedCount;
      alerts.push(
        `${missingGps} de ${parsedItems.length} cobros facturados no tienen cruce GPS coincidente en tu historial local. Verifica patente y horario antes de pagar.`
      );
    }
    if (matchedCount === parsedItems.length && peakSurchargeCount === 0) {
      alerts.push(
        'Conciliación limpia: todos los cobros de la boleta coinciden con tus registros en TAG Control.'
      );
    }
  }

  let summary =
    parsedItems.length === 0
      ? 'Pega el detalle de tu cartola para iniciar la auditoría.'
      : `Se auditaron ${parsedItems.length} cobros por un total facturado de ${formatCLP(
          totalBilled
        )} frente a ${formatCLP(totalGpsDetected)} registrados por GPS.`;

  let engine = 'motor-hibrido-local';
  let tokensUsed = estimateTokens(
    { invoiceText, tripsCount: trips.length },
    { totalBilled, matchedCount, peakSurchargeCount, alerts, summary }
  );

  // Optional live Gemini 2.5 Flash-Lite audit synthesis when API key exists
  if (parsedItems.length > 0) {
    const geminiResult = await tryGeminiJson(
      'Eres el auditor IA de boletas TAG en Santiago de Chile. Responde estrictamente en JSON con {"summary": string, "alerts": string[]} (máximo 2 alertas claras y útiles en español chileno).',
      JSON.stringify({
        totalBilled,
        totalGpsDetected,
        parsedCount: parsedItems.length,
        matchedCount,
        peakSurchargeCount,
        unrecognizedCount,
        estimatedPeakExtra,
        items: auditedItems.map((i) => ({
          label: i.label,
          billedAmount: i.billedAmount,
          expectedBase: i.expectedBase,
          status: i.status,
        })),
      })
    );

    if (geminiResult?.parsed?.summary) {
      summary = geminiResult.parsed.summary;
      if (
        Array.isArray(geminiResult.parsed.alerts) &&
        geminiResult.parsed.alerts.length > 0
      ) {
        alerts.splice(0, alerts.length, ...geminiResult.parsed.alerts.slice(0, 3));
      }
      engine = GEMINI_MODEL;
      if (geminiResult.tokensUsed) {
        tokensUsed = geminiResult.tokensUsed;
      }
    }
  }

  return {
    totalBilled,
    totalGpsDetected,
    difference: totalBilled - totalGpsDetected,
    parsedCount: parsedItems.length,
    matchedCount,
    peakSurchargeCount,
    unrecognizedCount,
    estimatedPeakExtra,
    items: auditedItems,
    alerts,
    summary,
    tokensUsed,
    engine,
    model: GEMINI_MODEL,
  };
}
