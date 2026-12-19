import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ExpenseCategory } from '../../types';
import { formatINR, getTodayISO } from '../../services/integrations';

const CATEGORIES: ExpenseCategory[] = ['rent', 'electricity', 'internet', 'salaries', 'maintenance', 'other'];

export const ExpensesView: React.FC = () => {
  const { db, activeCafe, addExpense, deleteExpense } = useApp();
  const [filterCat, setFilterCat] = useState<'all' | ExpenseCategory>('all');
  const [category, setCategory] = useState<ExpenseCategory>('electricity');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState<number>(2500);

  if (!activeCafe) return null;

  const expenses = db.expenses.filter((e) => e.cafeId === activeCafe.id);
  const filtered = filterCat === 'all' ? expenses : expenses.filter((e) => e.category === filterCat);
  const total = filtered.reduce((s, e) => s + e.amount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amount <= 0) return;
    addExpense({ category, title: title.trim(), date, amount });
    setTitle('');
    setAmount(1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Expense Tracking</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">Track rent, electricity, internet, salaries, maintenance, and other operating costs.</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-[#6B7280]">Total ({filterCat === 'all' ? 'All' : filterCat})</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#EF4444]">{formatINR(total)}</p>
        </div>
      </div>

      {/* Add Expense Form */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs text-[#9CA3AF] mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF] capitalize"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs text-[#9CA3AF] mb-1">Description</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., UPS battery servicing"
            className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-2 py-2 text-xs text-[#FFFFFF]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Amount (₹)</label>
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-2 py-2 text-xs font-mono text-[#FFFFFF]"
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Expense
        </button>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] w-fit">
        {(['all', ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilterCat(c)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
              filterCat === c ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'text-[#6B7280] hover:text-[#FFFFFF]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[#6B7280] border-b border-[#262626]">
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium text-right">Amount</th>
              <th className="px-4 py-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626] text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#6B7280]">
                  No expenses recorded yet.
                </td>
              </tr>
            ) : (
              filtered.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#1A1A1A]/50">
                  <td className="px-4 py-3 font-mono text-[#9CA3AF] whitespace-nowrap">{exp.date}</td>
                  <td className="px-4 py-3 capitalize text-[#D1D5DB]">{exp.category}</td>
                  <td className="px-4 py-3 font-medium text-[#FFFFFF]">{exp.title}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#FFFFFF]">
                    {formatINR(exp.amount)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      className="p-1 text-[#6B7280] hover:text-[#EF4444] cursor-pointer"
                      aria-label="Delete expense"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
