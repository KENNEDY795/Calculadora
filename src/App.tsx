import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Calculator, 
  Info, 
  Trash2, 
  Download, 
  RefreshCw, 
  DollarSign, 
  Clock, 
  Briefcase, 
  Percent,
  TrendingUp,
  FileText,
  Save,
  Edit,
  History,
  Plus
} from 'lucide-react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip, 
  Legend 
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { motion, AnimatePresence } from 'motion/react';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface PricingData {
  id?: string;
  serviceName: string;
  serviceHours: number;
  laborRate: number;
  materials: number;
  additionalCosts: number;
  fixedExpenses: number;
  monthlyHours: number;
  apportionmentPercent: number;
  taxRegime: 'Simples Nacional' | 'Lucro Presumido' | 'Personalizado';
  taxPercent: number;
  profitMargin: number;
  pricingMethod: 'margin' | 'markup';
  markupFactor: number;
  financialFees: number;
  updatedAt?: string;
}

const initialData: PricingData = {
  serviceName: '',
  serviceHours: 0,
  laborRate: 0,
  materials: 0,
  additionalCosts: 0,
  fixedExpenses: 0,
  monthlyHours: 160,
  apportionmentPercent: 100,
  taxRegime: 'Simples Nacional',
  taxPercent: 6,
  profitMargin: 20,
  pricingMethod: 'margin',
  markupFactor: 1.5,
  financialFees: 0,
};

export default function App() {
  const [data, setData] = useState<PricingData>(initialData);
  const [isCalculating, setIsCalculating] = useState(false);
  const [savedCalculations, setSavedCalculations] = useState<PricingData[]>([]);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Load saved calculations on mount
  useEffect(() => {
    const saved = localStorage.getItem('precificapro_saved');
    if (saved) {
      try {
        setSavedCalculations(JSON.parse(saved));
      } catch (e) {
        console.error("Erro ao carregar dados salvos", e);
      }
    }
  }, []);

  // Save to localStorage whenever savedCalculations changes
  useEffect(() => {
    localStorage.setItem('precificapro_saved', JSON.stringify(savedCalculations));
  }, [savedCalculations]);

  const calculations = useMemo(() => {
    const { 
      serviceHours, 
      laborRate, 
      materials, 
      additionalCosts, 
      fixedExpenses, 
      monthlyHours, 
      apportionmentPercent, 
      taxPercent, 
      profitMargin,
      pricingMethod,
      markupFactor,
      financialFees
    } = data;

    // 1. Custo total da mão de obra
    const totalLaborCost = serviceHours * laborRate;

    // 2. Rateio das despesas fixas
    const fixedExpenseAllocation = monthlyHours > 0 
      ? (fixedExpenses / monthlyHours) * serviceHours * (apportionmentPercent / 100)
      : 0;

    // 3. Custo total do serviço
    const totalCost = totalLaborCost + materials + additionalCosts + fixedExpenseAllocation;

    // 4. Preço de venda sugerido
    let sellingPrice = 0;
    let profitValue = 0;
    let taxValue = 0;
    let financialFeesValue = 0;

    if (pricingMethod === 'margin') {
      // Markup de Divisor: Preço = Custo / (1 - (Impostos% + Margem% + Taxas%))
      const divisor = 1 - (taxPercent / 100 + profitMargin / 100 + financialFees / 100);
      sellingPrice = divisor > 0 ? totalCost / divisor : 0;
      profitValue = sellingPrice * (profitMargin / 100);
      taxValue = sellingPrice * (taxPercent / 100);
      financialFeesValue = sellingPrice * (financialFees / 100);
    } else {
      // Markup Multiplicador: Preço = Custo * Markup
      sellingPrice = totalCost * markupFactor;
      taxValue = sellingPrice * (taxPercent / 100);
      financialFeesValue = sellingPrice * (financialFees / 100);
      profitValue = sellingPrice - totalCost - taxValue - financialFeesValue;
    }

    const effectiveMarkup = totalCost > 0 ? sellingPrice / totalCost : 0;
    const effectiveMargin = sellingPrice > 0 ? (profitValue / sellingPrice) * 100 : 0;

    return {
      totalLaborCost,
      fixedExpenseAllocation,
      totalCost,
      profitValue,
      taxValue,
      financialFeesValue,
      sellingPrice,
      effectiveMarkup,
      effectiveMargin
    };
  }, [data]);

  const chartData = [
    { name: 'Mão de Obra', value: calculations.totalLaborCost, color: '#3b82f6' },
    { name: 'Materiais/Extras', value: data.materials + data.additionalCosts, color: '#60a5fa' },
    { name: 'Despesas Fixas', value: calculations.fixedExpenseAllocation, color: '#93c5fd' },
    { name: 'Impostos', value: calculations.taxValue, color: '#f87171' },
    { name: 'Taxas Fin.', value: calculations.financialFeesValue, color: '#fb923c' },
    { name: 'Lucro', value: calculations.profitValue, color: '#10b981' },
  ].filter(item => item.value > 0);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    
    if (name === 'taxRegime') {
      let newTax = data.taxPercent;
      if (value === 'Simples Nacional') newTax = 6;
      if (value === 'Lucro Presumido') newTax = 13.33;
      setData(prev => ({ ...prev, taxRegime: value as any, taxPercent: newTax }));
      return;
    }

    setData(prev => ({
      ...prev,
      [name]: type === 'number' ? parseFloat(value) || 0 : value
    }));
  };

  const handleRecalculate = () => {
    setIsCalculating(true);
    setTimeout(() => setIsCalculating(false), 600);
  };

  const handleClear = () => {
    setData(initialData);
  };

  const handleSave = () => {
    if (!data.serviceName) {
      alert("Por favor, dê um nome ao serviço antes de salvar.");
      return;
    }

    const now = new Date().toISOString();
    const newCalc = { 
      ...data, 
      id: data.id || Math.random().toString(36).substr(2, 9),
      updatedAt: now 
    };

    setSavedCalculations(prev => {
      const index = prev.findIndex(c => c.id === newCalc.id);
      if (index >= 0) {
        const updated = [...prev];
        updated[index] = newCalc;
        return updated;
      }
      return [newCalc, ...prev];
    });

    setData(newCalc);
    alert("Configuração salva com sucesso!");
  };

  const handleDeleteSaved = (id: string) => {
    if (confirm("Tem certeza que deseja excluir esta configuração?")) {
      setSavedCalculations(prev => prev.filter(c => c.id !== id));
      if (data.id === id) {
        setData(initialData);
      }
    }
  };

  const handleLoadSaved = (calc: PricingData) => {
    setData(calc);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportPDF = async () => {
    if (!resultsRef.current) return;
    
    const canvas = await html2canvas(resultsRef.current, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#f8fafc'
    });
    
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgProps = pdf.getImageProperties(imgData);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(`Precificacao-${data.serviceName || 'Servico'}.pdf`);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-20">
      {/* Header */}
      <motion.header 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border-b border-slate-200 py-10 px-4"
      >
        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center justify-center p-3 bg-blue-600 rounded-2xl mb-6 shadow-lg shadow-blue-200">
            <Calculator className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight mb-3">
            Calculadora Inteligente de Precificação de Serviços
          </h1>
          <p className="text-slate-500 text-lg max-w-2xl mx-auto">
            Descubra o preço ideal para seus serviços considerando todos os custos do seu negócio com a <span className="text-blue-600 font-semibold">PrecificaPro</span>.
          </p>
        </div>
      </motion.header>

      <main className="max-w-6xl mx-auto px-4 mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Form Section */}
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="lg:col-span-7 space-y-8"
        >
          
          {/* Informações do Serviço */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-blue-100 transition-colors">
            <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
              <Briefcase className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Informações do Serviço</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Nome do serviço
                  <Tooltip text="Ex: Consultoria de Marketing, Desenvolvimento Web, etc." />
                </label>
                <input
                  type="text"
                  name="serviceName"
                  value={data.serviceName}
                  onChange={handleInputChange}
                  placeholder="Ex: Consultoria Estratégica"
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Tempo estimado (horas)
                  <Tooltip text="Tempo total que você ou sua equipe levará para concluir o serviço." />
                </label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="number"
                    name="serviceHours"
                    value={data.serviceHours}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Custos Diretos */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-blue-100 transition-colors">
            <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
              <DollarSign className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Custos Diretos</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Mão de obra / hora (R$)
                  <Tooltip text="Quanto custa uma hora de trabalho (salário + encargos)." />
                </label>
                <input
                  type="number"
                  name="laborRate"
                  value={data.laborRate}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Materiais (R$)
                  <Tooltip text="Custos com insumos físicos utilizados especificamente neste serviço." />
                </label>
                <input
                  type="number"
                  name="materials"
                  value={data.materials}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Custos adicionais (R$)
                  <Tooltip text="Deslocamento, alimentação, softwares específicos, etc." />
                </label>
                <input
                  type="number"
                  name="additionalCosts"
                  value={data.additionalCosts}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
            </div>
          </section>

          {/* Despesas Operacionais */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-blue-100 transition-colors">
            <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
              <TrendingUp className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Despesas Operacionais</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Despesas fixas (R$)
                  <Tooltip text="Aluguel, luz, internet, sistemas, etc. (valor mensal total)." />
                </label>
                <input
                  type="number"
                  name="fixedExpenses"
                  value={data.fixedExpenses}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Horas produtivas / mês
                  <Tooltip text="Quantidade de horas efetivamente faturáveis no mês." />
                </label>
                <input
                  type="number"
                  name="monthlyHours"
                  value={data.monthlyHours}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Rateio (%)
                  <Tooltip text="Percentual das despesas fixas que este serviço deve absorver." />
                </label>
                <input
                  type="number"
                  name="apportionmentPercent"
                  value={data.apportionmentPercent}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
            </div>
          </section>

          {/* Impostos e Margem */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-blue-100 transition-colors">
            <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
              <Percent className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Impostos e Taxas</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Regime Tributário
                  <Tooltip text="Escolha o regime para aplicar percentuais padrão ou personalizado." />
                </label>
                <select
                  name="taxRegime"
                  value={data.taxRegime}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none bg-white"
                >
                  <option value="Simples Nacional">Simples Nacional</option>
                  <option value="Lucro Presumido">Lucro Presumido</option>
                  <option value="Personalizado">Personalizado</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Impostos (%)
                  <Tooltip text="Percentual total de impostos sobre a nota fiscal." />
                </label>
                <input
                  type="number"
                  name="taxPercent"
                  value={data.taxPercent}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                  Taxas Financeiras (%)
                  <Tooltip text="Taxas de cartão, antecipação ou boletos (sobre o valor bruto)." />
                </label>
                <input
                  type="number"
                  name="financialFees"
                  value={data.financialFees}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                />
              </div>
            </div>
          </section>

          {/* Método de Precificação */}
          <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-blue-100 transition-colors">
            <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
              <TrendingUp className="w-5 h-5 text-blue-600" />
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Método de Precificação</h2>
            </div>
            <div className="space-y-6">
              <div className="flex p-1 bg-slate-100 rounded-xl w-fit">
                <button
                  onClick={() => setData(prev => ({ ...prev, pricingMethod: 'margin' }))}
                  className={cn(
                    "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                    data.pricingMethod === 'margin' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Margem de Lucro
                </button>
                <button
                  onClick={() => setData(prev => ({ ...prev, pricingMethod: 'markup' }))}
                  className={cn(
                    "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                    data.pricingMethod === 'markup' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Markup Multiplicador
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.pricingMethod === 'margin' ? (
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                      Margem de Lucro Desejada (%)
                      <Tooltip text="Quanto você deseja lucrar livre sobre o preço de venda." />
                    </label>
                    <input
                      type="number"
                      name="profitMargin"
                      value={data.profitMargin}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                      Fator de Markup
                      <Tooltip text="Multiplicador aplicado sobre o custo total (Ex: 2.5)." />
                    </label>
                    <input
                      type="number"
                      name="markupFactor"
                      step="0.1"
                      value={data.markupFactor}
                      onChange={handleInputChange}
                      className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    />
                  </div>
                )}
                
                <div className="bg-blue-50 rounded-xl p-4 flex items-center gap-4">
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <TrendingUp className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Resultado Inverso</p>
                    <p className="text-sm font-bold text-blue-900">
                      {data.pricingMethod === 'margin' 
                        ? `Markup: ${calculations.effectiveMarkup.toFixed(2)}x` 
                        : `Margem: ${calculations.effectiveMargin.toFixed(1)}%`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap gap-4 pt-4">
            <button
              onClick={handleRecalculate}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <RefreshCw className={cn("w-5 h-5", isCalculating && "animate-spin")} />
              Recalcular
            </button>
            <button
              onClick={handleSave}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-emerald-200 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Save className="w-5 h-5" />
              {data.id ? 'Atualizar' : 'Salvar'}
            </button>
            <button
              onClick={handleClear}
              className="bg-white hover:bg-slate-50 text-slate-600 font-bold py-3 px-6 rounded-xl border border-slate-200 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Trash2 className="w-5 h-5" />
              Limpar
            </button>
          </div>

          {/* Saved Calculations List */}
          {savedCalculations.length > 0 && (
            <section className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-6 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-600" />
                  <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider text-xs">Cálculos Salvos</h2>
                </div>
                <button 
                  onClick={() => setData(initialData)}
                  className="text-blue-600 text-xs font-bold flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3 h-3" /> Novo Cálculo
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {savedCalculations.map((calc) => (
                  <div 
                    key={calc.id}
                    className={cn(
                      "p-4 rounded-xl border transition-all flex items-center justify-between group",
                      data.id === calc.id ? "border-blue-500 bg-blue-50" : "border-slate-100 hover:border-slate-300"
                    )}
                  >
                    <div className="flex-1 cursor-pointer" onClick={() => handleLoadSaved(calc)}>
                      <h4 className="font-bold text-slate-800">{calc.serviceName}</h4>
                      <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">
                        {calc.pricingMethod === 'margin' ? 'Margem' : 'Markup'} • {new Date(calc.updatedAt || '').toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => handleLoadSaved(calc)}
                        className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-100 rounded-lg transition-all"
                        title="Editar"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDeleteSaved(calc.id!)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-100 rounded-lg transition-all"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </motion.div>

        {/* Results Panel */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.4 }}
          className="lg:col-span-5"
        >
          <div className="sticky top-8 space-y-6" ref={resultsRef}>
            <div className="bg-slate-900 rounded-3xl p-8 text-white shadow-2xl overflow-hidden relative">
              <div className="absolute top-0 right-0 p-8 opacity-10">
                <TrendingUp className="w-32 h-32" />
              </div>
              
              <div className="relative z-10">
                <p className="text-blue-400 font-bold uppercase tracking-widest text-[10px] mb-2">Preço de Venda Recomendado</p>
                <AnimatePresence mode="wait">
                  <motion.h2 
                    key={calculations.sellingPrice}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-5xl font-black mb-8 tracking-tighter"
                  >
                    {formatCurrency(calculations.sellingPrice)}
                  </motion.h2>
                </AnimatePresence>

                <div className="space-y-4 border-t border-white/10 pt-6">
                  <ResultRow label="Custo Total do Serviço" value={formatCurrency(calculations.totalCost)} />
                  <ResultRow label="Margem de Lucro" value={formatCurrency(calculations.profitValue)} subValue={`${calculations.effectiveMargin.toFixed(1)}%`} />
                  <ResultRow label="Impostos" value={formatCurrency(calculations.taxValue)} subValue={`${data.taxPercent}%`} />
                  <ResultRow label="Taxas Financeiras" value={formatCurrency(calculations.financialFeesValue)} subValue={`${data.financialFees}%`} />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-200">
              <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-blue-600" />
                Composição do Preço
              </h3>
              
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      animationDuration={1000}
                    >
                      {chartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      formatter={(value: number) => formatCurrency(value)}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                    />
                    <Legend verticalAlign="bottom" height={36}/>
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-8 space-y-3">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Detalhamento Técnico</h4>
                <DetailItem label="Mão de Obra" value={formatCurrency(calculations.totalLaborCost)} />
                <DetailItem label="Materiais e Extras" value={formatCurrency(data.materials + data.additionalCosts)} />
                <DetailItem label="Rateio de Despesas" value={formatCurrency(calculations.fixedExpenseAllocation)} />
              </div>

              {/* Memória de Cálculo */}
              <div className="mt-8 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <FileText className="w-3 h-3" />
                  Memória de Cálculo
                </h4>
                <div className="space-y-4 text-[11px] text-slate-600 leading-relaxed">
                  <div>
                    <p className="font-bold text-slate-800">1. Custo de Mão de Obra:</p>
                    <p>{data.serviceHours}h × {formatCurrency(data.laborRate)}/h = <span className="font-semibold">{formatCurrency(calculations.totalLaborCost)}</span></p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">2. Rateio de Despesas Fixas:</p>
                    <p>({formatCurrency(data.fixedExpenses)} ÷ {data.monthlyHours}h) × {data.serviceHours}h × {data.apportionmentPercent}% = <span className="font-semibold">{formatCurrency(calculations.fixedExpenseAllocation)}</span></p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">3. Custo Total (Base):</p>
                    <p>{formatCurrency(calculations.totalLaborCost)} (MO) + {formatCurrency(data.materials + data.additionalCosts)} (Mat/Ext) + {formatCurrency(calculations.fixedExpenseAllocation)} (Fixas) = <span className="font-semibold">{formatCurrency(calculations.totalCost)}</span></p>
                  </div>
                  <div className="pt-2 border-t border-slate-200">
                    <p className="font-bold text-slate-800">4. Preço de Venda ({data.pricingMethod === 'margin' ? 'Margem' : 'Markup'}):</p>
                    {data.pricingMethod === 'margin' ? (
                      <>
                        <p className="italic mb-1">Fórmula: Custo ÷ (1 - (Impostos% + Margem% + Taxas%))</p>
                        <p>{formatCurrency(calculations.totalCost)} ÷ (1 - ({(data.taxPercent + data.profitMargin + data.financialFees) / 100})) = <span className="text-blue-600 font-bold">{formatCurrency(calculations.sellingPrice)}</span></p>
                      </>
                    ) : (
                      <>
                        <p className="italic mb-1">Fórmula: Custo × Fator de Markup</p>
                        <p>{formatCurrency(calculations.totalCost)} × {data.markupFactor} = <span className="text-blue-600 font-bold">{formatCurrency(calculations.sellingPrice)}</span></p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={handleExportPDF}
                className="w-full mt-8 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-6 rounded-xl transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                <Download className="w-5 h-5" />
                Exportar Cálculo em PDF
              </button>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="max-w-6xl mx-auto px-4 mt-20 text-center text-slate-400 text-xs pb-10">
        <p>© 2026 PrecificaPro – Todos os direitos reservados.</p>
        <p className="mt-1">Ferramenta profissional para gestão de precificação empresarial.</p>
      </footer>
    </div>
  );
}

function Tooltip({ text }: { text: string }) {
  return (
    <div className="group relative inline-block">
      <Info className="w-3.5 h-3.5 text-slate-400 cursor-help" />
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-48 p-2 bg-slate-800 text-white text-[10px] rounded-lg shadow-xl z-50">
        {text}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
      </div>
    </div>
  );
}

function ResultRow({ label, value, subValue }: { label: string; value: string; subValue?: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-slate-400 text-sm">{label}</span>
      <div className="text-right">
        <span className="font-bold block">{value}</span>
        {subValue && <span className="text-[10px] text-blue-400 font-bold uppercase">{subValue}</span>}
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0">
      <span className="text-slate-500 text-sm">{label}</span>
      <span className="font-semibold text-slate-700">{value}</span>
    </div>
  );
}
