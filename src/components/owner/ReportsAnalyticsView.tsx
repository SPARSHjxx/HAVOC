import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { exportToCSV, formatINR } from '../../services/integrations';

export const ReportsAnalyticsView: React.FC = () => {
  const { db, activeCafe } = useApp();
  const [range, setRange] = useState<'daily' | 'monthly'>('daily');

  const cafeBills = useMemo(
    () => (activeCafe ? db.bills.filter((b) => b.cafeId === activeCafe.id) : []),
    [db.bills, activeCafe]
  );
  const cafeExpenses = useMemo(
    () => (activeCafe ? db.expenses.filter((e) => e.cafeId === activeCafe.id) : []),
    [db.expenses, activeCafe]
  );

  if (!activeCafe) return null;

  const totalGaming = cafeBills.reduce((s, b) => s + b.gamingCharge, 0);
  const totalFood = cafeBills.reduce((s, b) => s + b.foodCharge, 0);
  const totalRev = cafeBills.reduce((s, b) => s + b.total, 0);
  const totalExpenses = cafeExpenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalRev - totalExpenses;

  const dailyMap = new Map<string, { label: string; gamingRevenue: number; foodRevenue: number; expenses: number }>();
  cafeBills.forEach((b) => {
    const day = new Date(b.createdAt).toISOString().slice(0, 10);
    const cur = dailyMap.get(day) || { label: day, gamingRevenue: 0, foodRevenue: 0, expenses: 0 };
    cur.gamingRevenue += b.gamingCharge;
    cur.foodRevenue += b.foodCharge;
    dailyMap.set(day, cur);
  });
  cafeExpenses.forEach((e) => {
    const day = e.date.slice(0, 10);
    const cur = dailyMap.get(day) || { label: day, gamingRevenue: 0, foodRevenue: 0, expenses: 0 };
    cur.expenses += e.amount;
    dailyMap.set(day, cur);
  });

  const dailyData = Array.from(dailyMap.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(-14)
    .map((d) => ({ ...d, profit: d.gamingRevenue + d.foodRevenue - d.expenses }));

  const monthMap = new Map<string, { label: string; gamingRevenue: number; foodRevenue: number; expenses: number }>();
  cafeBills.forEach((b) => {
    const m = new Date(b.createdAt).toISOString().slice(0, 7);
    const cur = monthMap.get(m) || { label: m, gamingRevenue: 0, foodRevenue: 0, expenses: 0 };
    cur.gamingRevenue += b.gamingCharge;
    cur.foodRevenue += b.foodCharge;
    monthMap.set(m, cur);
  });
  cafeExpenses.forEach((e) => {
    const m = e.date.slice(0, 7);
    const cur = monthMap.get(m) || { label: m, gamingRevenue: 0, foodRevenue: 0, expenses: 0 };
    cur.expenses += e.amount;
    monthMap.set(m, cur);
  });

  const monthlyData = Array.from(monthMap.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(-6)
    .map((m) => ({ ...m, profit: m.gamingRevenue + m.foodRevenue - m.expenses }));

  const chartData = range === 'daily' ? dailyData : monthlyData;

  const revenueSplit = [
    { name: 'Gaming Time', value: totalGaming, color: '#FF8A00' },
    { name: 'Food & Drinks', value: totalFood, color: '#22D3EE' },
  ].filter((x) => x.value > 0);

  const handleExportCSV = () => {
    exportToCSV(
      `${activeCafe.slug}-revenue-report.csv`,
      ['Period', 'Gaming Revenue (INR)', 'Food Revenue (INR)', 'Total Revenue (INR)', 'Expenses (INR)', 'Net P&L (INR)'],
      chartData.map((row) => [
        row.label,
        row.gamingRevenue,
        row.foodRevenue,
        row.gamingRevenue + row.foodRevenue,
        row.expenses,
        row.profit,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Reports & P&L Analytics</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Daily and monthly revenue, gaming vs food split, profit & loss, and export tools.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626]">
            <button
              type="button"
              onClick={() => setRange('daily')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                range === 'daily' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF]'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setRange('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                range === 'monthly' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF]'
              }`}
            >
              Monthly
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={chartData.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#262626] bg-[#121212] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white hover:brightness-95 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* P&L Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Gaming Revenue</p>
          <p className="font-mono tabular-nums text-xl font-bold text-[#FFFFFF] mt-1.5">{formatINR(totalGaming)}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Food & Drinks</p>
          <p className="font-mono tabular-nums text-xl font-bold text-[#22D3EE] mt-1.5">{formatINR(totalFood)}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Recorded Expenses</p>
          <p className="font-mono tabular-nums text-xl font-bold text-[#EF4444] mt-1.5">{formatINR(totalExpenses)}</p>
        </div>
        <div className="rounded-xl border border-[#262626] bg-[#121212] p-4">
          <p className="text-xs text-[#9CA3AF]">Net Profit / Loss</p>
          <p className={`font-mono tabular-nums text-xl font-bold mt-1.5 ${netProfit >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
            {formatINR(netProfit)}
          </p>
        </div>
      </div>

      {/* Main Bar Chart + Pie Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-[#262626] bg-[#121212] p-5">
          <h2 className="font-semibold text-sm text-[#FFFFFF] mb-4">
            {range === 'daily' ? 'Daily Gaming vs Food Revenue' : 'Monthly Revenue vs Expenses'}
          </h2>
          {chartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-[#6B7280] text-center px-6">
              No bills or expenses recorded yet. Reports will populate automatically as you bill sessions and log expenses.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis dataKey="label" stroke="#6B7280" fontSize={11} />
                  <YAxis stroke="#6B7280" fontSize={11} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #262626', borderRadius: 8, fontSize: 12 }}
                    formatter={(value: unknown) => formatINR(Number(value))}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="gamingRevenue" name="Gaming" fill="#FF8A00" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="foodRevenue" name="Food" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-[#262626] bg-[#121212] p-5">
          <h2 className="font-semibold text-sm text-[#FFFFFF] mb-4">Gaming vs Food Split</h2>
          {revenueSplit.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-[#6B7280] text-center px-4">
              No revenue recorded yet.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={revenueSplit} dataKey="value" nameKey="name" innerRadius={55} outerRadius={86} paddingAngle={3}>
                    {revenueSplit.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1A1A1A', border: '1px solid #262626', borderRadius: 8, fontSize: 12 }}
                    formatter={(value: unknown) => formatINR(Number(value))}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Period Summary Table */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262626] text-xs font-semibold text-[#FFFFFF]">
          Recorded Bills ({cafeBills.length})
        </div>
        {cafeBills.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B7280]">No bills yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#6B7280] border-b border-[#262626]">
                  <th className="px-4 py-2.5 font-medium">Bill #</th>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Mode</th>
                  <th className="px-4 py-2.5 font-medium text-right">Gaming</th>
                  <th className="px-4 py-2.5 font-medium text-right">Food</th>
                  <th className="px-4 py-2.5 font-medium text-right">Discount</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {cafeBills.map((b) => (
                  <tr key={b.id} className="hover:bg-[#1A1A1A]/50">
                    <td className="px-4 py-2.5 font-mono text-[#FFFFFF]">{b.id}</td>
                    <td className="px-4 py-2.5 text-[#D1D5DB]">{b.customerName}</td>
                    <td className="px-4 py-2.5 text-[#9CA3AF]">{b.paymentMode}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#FFFFFF]">{formatINR(b.gamingCharge)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#22D3EE]">{formatINR(b.foodCharge)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#9CA3AF]">{formatINR(b.discount)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#FF8A00]">{formatINR(b.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
