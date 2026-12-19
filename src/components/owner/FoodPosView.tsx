import React, { useState } from 'react';
import { Plus, Trash2, Send, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MenuItem } from '../../types';
import { formatINR } from '../../services/integrations';

export const FoodPosView: React.FC = () => {
  const { db, activeCafe, upsertMenuItem, deleteMenuItem, addFoodToStation, updateOrderStatus, sendStationMessage } = useApp();
  const [tab, setTab] = useState<'orders' | 'menu'>('orders');
  const [selectedStation, setSelectedStation] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [chatStationId, setChatStationId] = useState<string>('');

  // New menu item form
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState<MenuItem['category']>('Snacks');
  const [itemPrice, setItemPrice] = useState(100);
  const [itemStock, setItemStock] = useState(20);

  if (!activeCafe) return null;

  const cafeStations = db.stations.filter((s) => s.cafeId === activeCafe.id);
  const effectiveChatStationId = chatStationId || cafeStations[0]?.id || '';
  const menu = db.menuItems.filter((m) => m.cafeId === activeCafe.id);
  const orders = db.foodOrders.filter((o) => o.cafeId === activeCafe.id);
  const activeStations = cafeStations.filter((s) => s.session);
  const cafeMessages = effectiveChatStationId
    ? db.messages.filter((m) => m.cafeId === activeCafe.id && m.stationId === effectiveChatStationId)
    : [];
  const lowStock = menu.filter((m) => m.stock <= m.lowStockThreshold);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    upsertMenuItem({ name: itemName.trim(), category: itemCat, price: itemPrice, stock: itemStock });
    setItemName('');
    setItemPrice(100);
    setItemStock(20);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !effectiveChatStationId) return;
    sendStationMessage(effectiveChatStationId, 'counter', replyText);
    setReplyText('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Food POS & Seat Orders</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Unlimited menu items, low-stock tracking, live QR seat orders, and player-to-counter chat.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] w-fit">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'orders' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            Seat Orders & Chat ({orders.filter((o) => o.status === 'preparing').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'menu' ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            Menu & Stock ({menu.length})
          </button>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/5 px-4 py-3 flex items-center gap-2.5 text-xs text-[#FDE68A]">
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
          <span>
            Low stock warning: {lowStock.map((m) => `${m.name} (${m.stock} left)`).join(' · ')}
          </span>
        </div>
      )}

      {tab === 'orders' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Seat Orders Queue */}
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-semibold text-sm text-[#FFFFFF]">Live Seat-Wise Order Queue</h2>
            {orders.length === 0 ? (
              <div className="rounded-xl border border-[#262626] bg-[#121212] p-10 text-center text-sm text-[#6B7280]">
                No food orders yet. Players can scan a station QR or order from My Session.
              </div>
            ) : (
              orders.map((ord) => (
                <div key={ord.id} className="rounded-xl border border-[#262626] bg-[#121212] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[#FF8A00]">{ord.stationCode}</span>
                      <span className="text-xs text-[#9CA3AF]">· {ord.customerName}</span>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          ord.status === 'preparing' ? 'text-[#F59E0B]' : 'text-[#10B981]'
                        }`}
                      >
                        · {ord.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#FFFFFF] mt-1.5">
                      {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] mt-1 tabular-nums">
                      Total {formatINR(ord.total)} · {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {ord.status === 'preparing' ? (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'delivered')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] text-[#0A0A0A] text-xs font-bold hover:brightness-95 cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Delivered
                    </button>
                  ) : (
                    <span className="text-xs text-[#10B981] font-medium">Delivered</span>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Seat-Wise Counter Chat */}
          <div className="lg:col-span-5 rounded-xl border border-[#262626] bg-[#121212] flex flex-col h-[460px]">
            <div className="px-4 py-3 border-b border-[#262626] flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#FFFFFF]">Seat Chat</span>
              <select
                value={effectiveChatStationId}
                onChange={(e) => setChatStationId(e.target.value)}
                disabled={cafeStations.length === 0}
                className="rounded-md border border-[#262626] bg-[#0A0A0A] px-2 py-1 text-xs font-mono text-[#FFFFFF]"
              >
                {cafeStations.length === 0 ? (
                  <option value="">No stations</option>
                ) : (
                  cafeStations.slice(0, 20).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {cafeMessages.length === 0 ? (
                <p className="text-xs text-[#6B7280] text-center py-8">No messages with this seat yet.</p>
              ) : (
                cafeMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                      msg.sender === 'counter'
                        ? 'ml-auto bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-medium'
                        : 'bg-[#1A1A1A] text-[#FFFFFF] border border-[#262626]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p className={`text-[10px] mt-1 font-mono ${msg.sender === 'counter' ? 'text-[#0A0A0A]/70' : 'text-[#6B7280]'}`}>
                      {msg.sender === 'counter' ? 'Counter' : msg.stationCode} ·{' '}
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendReply} className="p-3 border-t border-[#262626] flex gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Reply to seat..."
                className="flex-1 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white font-bold cursor-pointer"
                aria-label="Send reply"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Add Item Form */}
          <form onSubmit={handleAddItem} className="rounded-xl border border-[#262626] bg-[#121212] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-xs text-[#9CA3AF] mb-1">Item Name</label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g., Loaded Nachos"
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#9CA3AF] mb-1">Category</label>
              <select
                value={itemCat}
                onChange={(e) => setItemCat(e.target.value as MenuItem['category'])}
                className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
              >
                <option value="Drinks">Drinks</option>
                <option value="Snacks">Snacks</option>
                <option value="Meals">Meals</option>
                <option value="Combos">Combos</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Price (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-2.5 py-2 text-xs font-mono text-[#FFFFFF]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3AF] mb-1">Stock</label>
                <input
                  type="number"
                  min={0}
                  value={itemStock}
                  onChange={(e) => setItemStock(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-2.5 py-2 text-xs font-mono text-[#FFFFFF]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Item
            </button>
          </form>

          {/* Add directly to active station picker */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-[#9CA3AF]">Quick add to running station bill:</span>
            <select
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="rounded-lg border border-[#262626] bg-[#121212] px-3 py-1.5 text-xs text-[#FFFFFF]"
            >
              <option value="">Choose station...</option>
              {activeStations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} ({s.session?.customerName})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#6B7280] border-b border-[#262626]">
                    <th className="px-4 py-3 font-medium">Item</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium text-right">Price</th>
                    <th className="px-4 py-3 font-medium text-right">Stock</th>
                    <th className="px-4 py-3 font-medium text-right">Sold</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {menu.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-[#6B7280]">
                        No menu items yet. Add drinks, snacks, or combos above.
                      </td>
                    </tr>
                  ) : (
                    menu.map((item) => {
                      const low = item.stock <= item.lowStockThreshold;
                    return (
                      <tr key={item.id} className="hover:bg-[#1A1A1A]/50 text-xs">
                        <td className="px-4 py-3 font-medium text-[#FFFFFF]">{item.name}</td>
                        <td className="px-4 py-3 text-[#9CA3AF]">{item.category}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#FFFFFF]">
                          {formatINR(item.price)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <span className={low ? 'text-[#F59E0B] font-bold' : 'text-[#FFFFFF]'}>
                            {item.stock} {low ? '(Low)' : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9CA3AF]">{item.soldCount}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => upsertMenuItem({ ...item, stock: item.stock + 10 })}
                              className="px-2 py-1 rounded border border-[#262626] bg-[#1A1A1A] text-[11px] text-[#FFFFFF] hover:border-[#FF8A00] cursor-pointer"
                            >
                              +10 Stock
                            </button>
                            {selectedStation && (
                              <button
                                type="button"
                                disabled={item.stock === 0}
                                onClick={() => addFoodToStation(selectedStation, item, 1)}
                                className="px-2 py-1 rounded bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                              >
                                Add to Bill
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteMenuItem(item.id)}
                              className="p-1 text-[#6B7280] hover:text-[#EF4444] cursor-pointer"
                              aria-label="Delete item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
