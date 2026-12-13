import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  FileSearch,
  FlaskConical,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  analyzeSpendingPattern,
  buildDemoWeekTrips,
  reconcileInvoiceText,
  SAMPLE_INVOICE_TEXT,
} from '../services/aiCopilot';
import { formatCLP } from '../utils/format';

const RISK_STYLES = {
  bajo: {
    label: 'Riesgo bajo',
    badge: 'bg-emerald-50 text-[#15803D] border-emerald-200',
    accent: 'text-[#1E7E53]',
  },
  medio: {
    label: 'Riesgo medio',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    accent: 'text-amber-600',
  },
  alto: {
    label: 'Riesgo alto',
    badge: 'bg-red-50 text-red-700 border-red-200',
    accent: 'text-red-600',
  },
};

const AUDIT_ITEM_BADGES = {
  coincide: {
    label: 'Coincide',
    cls: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  },
  recargo_punta: {
    label: 'Recargo punta',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  no_reconocido: {
    label: 'Sin cruce GPS',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
};

export default function AiCopilotModal({ trips, config, onClose }) {
  const [activeTab, setActiveTab] = useState('diagnostico');
  const [usingDemoWeek, setUsingDemoWeek] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(true);

  const [invoiceText, setInvoiceText] = useState('');
  const [auditResult, setAuditResult] = useState(null);
  const [auditing, setAuditing] = useState(false);

  const demoWeekTrips = useMemo(() => buildDemoWeekTrips(), []);
  const effectiveTrips = usingDemoWeek ? demoWeekTrips : trips;

  const runAnalysis = async (sourceTrips = effectiveTrips) => {
    setAnalyzing(true);
    try {
      const result = await analyzeSpendingPattern({
        trips: sourceTrips,
        monthlyBudget: config.monthlyBudget,
        profile: config.profile,
      });
      setAnalysis(result);
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    void runAnalysis(effectiveTrips);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usingDemoWeek, trips, config.monthlyBudget, config.profile]);

  const handleLoadSample = async () => {
    setInvoiceText(SAMPLE_INVOICE_TEXT);
    setAuditing(true);
    try {
      const result = await reconcileInvoiceText({
        invoiceText: SAMPLE_INVOICE_TEXT,
        trips: effectiveTrips,
      });
      setAuditResult(result);
    } finally {
      setAuditing(false);
    }
  };

  const handleRunAudit = async (e) => {
    e.preventDefault();
    if (!invoiceText.trim()) return;
    setAuditing(true);
    try {
      const result = await reconcileInvoiceText({
        invoiceText,
        trips: effectiveTrips,
      });
      setAuditResult(result);
    } finally {
      setAuditing(false);
    }
  };

  const riskStyle =
    RISK_STYLES[analysis?.riskLevel || 'bajo'] || RISK_STYLES.bajo;

  const activeTokens =
    activeTab === 'diagnostico'
      ? analysis?.tokensUsed
      : auditResult?.tokensUsed;
  const activeEngine =
    activeTab === 'diagnostico' ? analysis?.engine : auditResult?.engine;

  return (
    <div className="absolute inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-2.5 sm:p-3">
      <div className="w-full bg-white rounded-[28px] shadow-2xl overflow-hidden animate-notification-in max-h-[92%] flex flex-col">
        {/* Sticky Top Header */}
        <div className="shrink-0 bg-gradient-to-br from-[#0F172A] via-[#132A22] to-[#1E7E53] text-white px-4 pt-4 pb-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 text-emerald-300 flex items-center justify-center shrink-0">
                <Sparkles className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[15px] font-extrabold leading-tight">
                    Copiloto IA TAG
                  </h2>
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-400/20 text-emerald-200 text-[9.5px] font-bold uppercase tracking-wide">
                    IA
                  </span>
                </div>
                <p className="text-[11px] text-emerald-100/85 truncate mt-0.5">
                  Proyección inteligente y conciliación de boleta
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Cerrar Copiloto IA"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Two-tab switcher */}
          <div className="grid grid-cols-2 gap-1 bg-white/10 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('diagnostico')}
              className={`py-2 px-2 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'diagnostico'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Diagnóstico y Proyección
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('conciliar')}
              className={`py-2 px-2 rounded-lg text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'conciliar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <FileSearch className="w-3.5 h-3.5" />
              Conciliar Boleta TAG
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto phone-scroll p-4 bg-[#F8FAFC] space-y-3.5">
          {activeTab === 'diagnostico' ? (
            analyzing || !analysis ? (
              <div className="bg-white rounded-2xl p-6 text-center space-y-2 border border-slate-200/80">
                <Bot className="w-7 h-7 text-[#1E7E53] mx-auto animate-pulse" />
                <p className="text-xs font-bold text-slate-700">
                  Analizando tus patrones de viaje...
                </p>
              </div>
            ) : (
              <>
                {/* Demo week quick toggle banner */}
                {usingDemoWeek ? (
                  <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-amber-900 leading-tight">
                        Vista previa · Semana de ejemplo (6 viajes)
                      </p>
                      <p className="text-[10px] text-amber-800/90 truncate mt-0.5">
                        4 Costanera Norte (08:30) + 2 Ruta 68 (viernes 18:30)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUsingDemoWeek(false)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300/80 text-amber-900 text-[10.5px] font-bold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar mis viajes reales
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-dashed border-slate-300 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-700 leading-tight">
                        {trips.length < 3
                          ? '¿Quieres ver cómo proyecta la IA con una semana real?'
                          : 'Modo presentación / demo'}
                      </p>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">
                        No altera tus viajes reales ni envía métricas
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUsingDemoWeek(true)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10.5px] font-bold transition cursor-pointer"
                    >
                      <FlaskConical className="w-3 h-3 text-[#1E7E53]" />
                      Cargar semana de ejemplo (Demo)
                    </button>
                  </div>
                )}

                {/* Smart weighted month-end projection card */}
                <section className="bg-white rounded-2xl p-4 shadow-2xs ring-1 ring-slate-900/5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Proyección inteligente de cierre
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${riskStyle.badge}`}
                    >
                      {riskStyle.label}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <p
                      className={`text-[30px] font-extrabold tracking-tight tabular-nums leading-none ${riskStyle.accent}`}
                    >
                      {formatCLP(analysis.projectedMonthEnd)}
                    </p>
                    <p className="text-[11.5px] text-slate-500 tabular-nums">
                      Meta: <strong className="text-slate-800">{formatCLP(analysis.monthlyBudget)}</strong>
                    </p>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-snug">
                    Ponderado por calendario RM: quedan{' '}
                    <strong className="text-slate-700">
                      {analysis.calendar.remainingWeekdays} días hábiles
                    </strong>{' '}
                    y{' '}
                    <strong className="text-slate-700">
                      {analysis.calendar.remainingWeekend} días de fin de semana
                    </strong>{' '}
                    ({analysis.tripsAnalyzed}{' '}
                    {analysis.tripsAnalyzed === 1 ? 'viaje analizado' : 'viajes analizados'}).
                  </p>
                </section>

                {/* Tariff block breakdown */}
                <section className="bg-white rounded-2xl p-4 shadow-2xs ring-1 ring-slate-900/5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Desglose por bloque tarifario
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      Total: {formatCLP(analysis.monthlySpent)}
                    </span>
                  </div>

                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    {analysis.monthlySpent > 0 && (
                      <>
                        <div
                          className="h-full bg-[#1E7E53] transition-all"
                          style={{ width: `${analysis.breakdown.offPeakSharePct}%` }}
                        />
                        <div
                          className="h-full bg-amber-500 transition-all"
                          style={{ width: `${analysis.breakdown.peakSharePct}%` }}
                        />
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-2.5">
                      <span className="block text-[10.5px] font-semibold text-emerald-800">
                        Fuera de Punta
                      </span>
                      <span className="block text-sm font-extrabold text-[#15803D] tabular-nums mt-0.5">
                        {formatCLP(analysis.breakdown.fueraPuntaSpent)}
                      </span>
                      <span className="text-[10px] text-emerald-700 tabular-nums">
                        {analysis.breakdown.offPeakSharePct}% del gasto
                      </span>
                    </div>

                    <div className="rounded-xl bg-amber-50/80 border border-amber-100 p-2.5">
                      <span className="block text-[10.5px] font-semibold text-amber-800">
                        Punta / Saturación
                      </span>
                      <span className="block text-sm font-extrabold text-amber-700 tabular-nums mt-0.5">
                        {formatCLP(analysis.breakdown.peakCombinedSpent)}
                      </span>
                      <span className="text-[10px] text-amber-700 tabular-nums">
                        {analysis.breakdown.peakSharePct}% del gasto
                      </span>
                    </div>
                  </div>
                </section>

                {/* Actionable AI Insights */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Recomendaciones de ahorro
                    </span>
                    <button
                      type="button"
                      onClick={() => runAnalysis(effectiveTrips)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E7E53] hover:text-[#15803D] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Actualizar
                    </button>
                  </div>

                  <div className="space-y-2">
                    {analysis.insights.map((tip, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-2xl p-3.5 shadow-2xs ring-1 ring-slate-900/5 flex items-start gap-2.5"
                      >
                        <div className="w-7 h-7 rounded-xl bg-emerald-50 text-[#1E7E53] flex items-center justify-center shrink-0 mt-0.5">
                          <Lightbulb className="w-4 h-4" />
                        </div>
                        <p className="text-[12px] text-slate-700 leading-relaxed">
                          {tip}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )
          ) : (
            /* TAB 2: Conciliar Boleta TAG */
            <div className="space-y-3.5">
              <form
                onSubmit={handleRunAudit}
                className="bg-white rounded-2xl p-4 shadow-2xs ring-1 ring-slate-900/5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="tag-invoice-textarea"
                    className="text-xs font-bold text-slate-800"
                  >
                    Detalle de boleta o cartola TAG
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#15803D] text-[10.5px] font-bold transition cursor-pointer"
                  >
                    Cargar ejemplo de boleta
                  </button>
                </div>

                <textarea
                  id="tag-invoice-textarea"
                  rows={4}
                  value={invoiceText}
                  onChange={(e) => setInvoiceText(e.target.value)}
                  placeholder="Pega aquí las líneas de tu cartola TAG (fecha, autopista, pórtico y monto en CLP) o carga el ejemplo..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11.5px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E7E53]/30 focus:border-[#1E7E53] focus:bg-white transition font-mono leading-relaxed"
                />

                <button
                  type="submit"
                  disabled={!invoiceText.trim() || auditing}
                  className="w-full py-3 px-4 rounded-xl bg-[#1E7E53] hover:bg-[#15803D] disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <FileSearch className="w-4 h-4" />
                  {auditing ? 'Auditando cobros con IA...' : 'Auditar boleta con IA'}
                </button>
              </form>

              {auditResult && (
                <div className="space-y-3 animate-notification-in">
                  {/* Billed vs GPS summary card */}
                  <section className="bg-white rounded-2xl p-4 shadow-2xs ring-1 ring-slate-900/5 space-y-3">
                    <div className="grid grid-cols-2 divide-x divide-slate-100">
                      <div className="pr-3">
                        <span className="text-[10.5px] font-semibold text-slate-500">
                          Total facturado boleta
                        </span>
                        <p className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                          {formatCLP(auditResult.totalBilled)}
                        </p>
                      </div>
                      <div className="pl-3">
                        <span className="text-[10.5px] font-semibold text-slate-500">
                          Detectado por GPS
                        </span>
                        <p className="text-xl font-extrabold text-[#1E7E53] tabular-nums mt-0.5">
                          {formatCLP(auditResult.totalGpsDetected)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 text-center">
                      <div className="rounded-xl bg-emerald-50/70 py-1.5 px-1">
                        <span className="block text-sm font-extrabold text-[#15803D] tabular-nums">
                          {auditResult.matchedCount}
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-800">
                          Coinciden
                        </span>
                      </div>
                      <div className="rounded-xl bg-amber-50/80 py-1.5 px-1">
                        <span className="block text-sm font-extrabold text-amber-700 tabular-nums">
                          {auditResult.peakSurchargeCount}
                        </span>
                        <span className="text-[10px] font-semibold text-amber-800">
                          Recargo punta
                        </span>
                      </div>
                      <div className="rounded-xl bg-red-50/80 py-1.5 px-1">
                        <span className="block text-sm font-extrabold text-red-700 tabular-nums">
                          {auditResult.unrecognizedCount}
                        </span>
                        <span className="text-[10px] font-semibold text-red-800">
                          No reconocidos
                        </span>
                      </div>
                    </div>

                    <p className="text-[11.5px] text-slate-600 leading-snug">
                      {auditResult.summary}
                    </p>
                  </section>

                  {/* Audit alerts */}
                  {auditResult.alerts.length > 0 && (
                    <section className="space-y-1.5">
                      {auditResult.alerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl bg-amber-50/90 border border-amber-200/90 p-3 flex items-start gap-2"
                        >
                          {auditResult.matchedCount === auditResult.parsedCount &&
                          auditResult.peakSurchargeCount === 0 ? (
                            <CheckCircle2 className="w-4 h-4 text-[#1E7E53] shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <p className="text-[11.5px] text-amber-950 leading-snug">
                            {alert}
                          </p>
                        </div>
                      ))}
                    </section>
                  )}

                  {/* Audited line items */}
                  {auditResult.items.length > 0 && (
                    <section className="bg-white rounded-2xl p-3.5 shadow-2xs ring-1 ring-slate-900/5 space-y-2.5">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Detalle auditado ({auditResult.items.length} cruces)
                      </h3>
                      <div className="space-y-2">
                        {auditResult.items.map((item) => {
                          const badge =
                            AUDIT_ITEM_BADGES[item.status] ||
                            AUDIT_ITEM_BADGES.no_reconocido;
                          return (
                            <div
                              key={item.key}
                              className="rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 space-y-1"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 leading-snug">
                                    {item.label}
                                  </p>
                                  <p className="text-[10.5px] text-slate-500">
                                    {item.highwayPart}
                                    {item.datePart ? ` · ${item.datePart}` : ''}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="block text-xs font-extrabold text-slate-900 tabular-nums">
                                    {formatCLP(item.billedAmount)}
                                  </span>
                                  <span
                                    className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold ${badge.cls}`}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                              </div>
                              <p className="text-[10.5px] text-slate-600 leading-snug flex items-start gap-1">
                                <ShieldAlert className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                                <span>{item.note}</span>
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Transparent AI Model & Token Cost Footer */}
        <div className="shrink-0 bg-white border-t border-slate-200/80 px-4 py-2.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium truncate">
            <Cpu className="w-3.5 h-3.5 text-[#1E7E53] shrink-0" />
            {activeEngine === 'gemini-2.5-flash-lite'
              ? 'Gemini 2.5 Flash-Lite (en vivo)'
              : 'Motor híbrido · gemini-2.5-flash-lite'}
          </span>
          {activeTokens && (
            <span className="tabular-nums font-semibold text-slate-600 shrink-0">
              ~{activeTokens.total} tokens
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
