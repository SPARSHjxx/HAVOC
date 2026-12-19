import React, { useState } from 'react';
import { Plus, Trash2, Pencil, Upload, Gamepad2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GameItem, GamePlatform } from '../../types';
import { compressImageFile } from '../../services/integrations';

export const GamesView: React.FC = () => {
  const { activeCafe, addGame, updateGame, deleteGame, pushToast } = useApp();
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<GamePlatform>('PC');
  const [coverImage, setCoverImage] = useState<string>('');
  const [editing, setEditing] = useState<GameItem | null>(null);
  const [filterPlatform, setFilterPlatform] = useState<'All' | GamePlatform>('All');

  if (!activeCafe) return null;

  const filtered =
    filterPlatform === 'All'
      ? activeCafe.games
      : activeCafe.games.filter((g) => g.platform === filterPlatform);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 480, 0.72);
      setCoverImage(compressed);
    } catch {
      pushToast('Could not read image file', 'danger');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateGame({
        ...editing,
        name: name.trim(),
        platform,
        coverImage: coverImage || undefined,
      });
      setEditing(null);
    } else {
      addGame({
        name: name.trim(),
        platform,
        coverImage: coverImage || undefined,
      });
    }
    setName('');
    setPlatform('PC');
    setCoverImage('');
  };

  const startEdit = (g: GameItem) => {
    setEditing(g);
    setName(g.name);
    setPlatform(g.platform);
    setCoverImage(g.coverImage || '');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#FFFFFF]">Games Library</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Add, edit, or remove games available at your cafe. Players see this list on your public page and can filter cafes by game.
        </p>
      </div>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#262626] bg-[#121212] p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#FFFFFF]">
            {editing ? `Edit "${editing.name}"` : 'Add a Game'}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setName('');
                setPlatform('PC');
                setCoverImage('');
              }}
              className="text-xs text-[#9CA3AF] hover:text-[#FFFFFF] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs text-[#9CA3AF] mb-1">Game Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Valorant, EA FC 25, GTA V"
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#FF8A00] focus:outline-none"
              required
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs text-[#9CA3AF] mb-1">Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as GamePlatform)}
              className="w-full rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs text-[#FFFFFF]"
            >
              <option value="PC">PC</option>
              <option value="PS5">PS5</option>
              <option value="Xbox">Xbox</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-[#9CA3AF] mb-1">Cover (optional)</label>
            <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#262626] bg-[#0A0A0A] text-xs text-[#D1D5DB] hover:border-[#FF8A00] cursor-pointer truncate">
              <Upload className="w-3.5 h-3.5 shrink-0" />
              {coverImage ? 'Change' : 'Upload'}
              <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            </label>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {editing ? 'Update' : 'Add Game'}
            </button>
          </div>
        </div>

        {coverImage && (
          <div className="flex items-center gap-3 text-xs text-[#9CA3AF]">
            <img src={coverImage} alt="Game cover preview" className="w-12 h-16 object-cover rounded-md border border-[#262626]" />
            <button
              type="button"
              onClick={() => setCoverImage('')}
              className="text-[#EF4444] hover:underline cursor-pointer"
            >
              Remove cover
            </button>
          </div>
        )}
      </form>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#121212] border border-[#262626] w-fit">
        {(['All', 'PC', 'PS5', 'Xbox'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setFilterPlatform(p)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              filterPlatform === p ? 'bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white' : 'text-[#9CA3AF] hover:text-[#FFFFFF]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Games Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#262626] bg-[#121212] py-14 text-center space-y-2">
          <Gamepad2 className="w-8 h-8 text-[#6B7280] mx-auto" />
          <p className="text-sm font-medium text-[#FFFFFF]">No games added yet</p>
          <p className="text-xs text-[#9CA3AF]">Add your installed PC, PS5, or Xbox games above so players can discover your cafe.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((g) => (
            <div
              key={g.id}
              className="rounded-xl border border-[#262626] bg-[#121212] overflow-hidden flex flex-col"
            >
              {g.coverImage ? (
                <div className="aspect-[16/10] overflow-hidden border-b border-[#262626]">
                  <img src={g.coverImage} alt={g.name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="aspect-[16/10] flex items-center justify-center bg-gradient-to-br from-[#1A1A1A] to-[#0A0A0A] border-b border-[#262626]">
                  <Gamepad2 className="w-8 h-8 text-[#6B7280]" />
                </div>
              )}
              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[#FFFFFF] truncate">{g.name}</p>
                  <p className="text-xs text-[#22D3EE] mt-0.5">{g.platform}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(g)}
                    className="p-1.5 rounded-lg border border-[#262626] text-[#9CA3AF] hover:text-[#FFFFFF] cursor-pointer"
                    aria-label={`Edit ${g.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteGame(g.id)}
                    className="p-1.5 rounded-lg border border-[#262626] text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                    aria-label={`Delete ${g.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
