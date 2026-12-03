import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderPlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SAMPLE_SERVICES, SERVICE_CATEGORIES } from '../../data/sampleData';
import { slugifyCategoryId } from '../../services/adminStore';
import { CategoryId, ServiceCategory, ServiceItem } from '../../types';
import { ServiceVisual } from '../common/ServiceVisual';

interface AdminServicesManagerProps {
  categories: ServiceCategory[];
  services: ServiceItem[];
  onSaveCategories: (updated: ServiceCategory[]) => void;
  onSaveServices: (updated: ServiceItem[]) => void;
}

const ICON_OPTIONS: ServiceCategory['iconName'][] = [
  'Zap',
  'Droplets',
  'Wind',
  'PaintRoller',
  'Hammer',
  'Cpu',
  'Sparkles',
  'Cctv',
  'Gauge',
  'Sun',
];

export const AdminServicesManager: React.FC<AdminServicesManagerProps> = ({
  categories,
  services,
  onSaveCategories,
  onSaveServices,
}) => {
  const [subTab, setSubTab] = useState<'services' | 'categories'>('services');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Service Form Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [srvTitle, setSrvTitle] = useState('');
  const [srvCategoryId, setSrvCategoryId] = useState<CategoryId>(
    categories[0]?.id ?? 'electrician'
  );
  const [srvPrice, setSrvPrice] = useState('1800');
  const [srvDuration, setSrvDuration] = useState('60–90 mins');
  const [srvDescription, setSrvDescription] = useState('');
  const [srvTasksText, setSrvTasksText] = useState('');
  const [srvFeatured, setSrvFeatured] = useState(false);
  const [srvError, setSrvError] = useState<string | null>(null);

  // Category Form Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<CategoryId | null>(null);
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catIcon, setCatIcon] = useState<ServiceCategory['iconName']>('Zap');
  const [catError, setCatError] = useState<string | null>(null);

  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    kind: 'service' | 'category';
    id: string;
    label: string;
  } | null>(null);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  /* ---------------- SERVICE CRUD ---------------- */
  const openAddService = () => {
    setEditingServiceId(null);
    setSrvTitle('');
    setSrvCategoryId(categories[0]?.id ?? 'electrician');
    setSrvPrice('1800');
    setSrvDuration('60–90 mins');
    setSrvDescription('');
    setSrvTasksText('Initial fault inspection\nStandard repair labor\nPost-service safety check');
    setSrvFeatured(false);
    setSrvError(null);
    setServiceModalOpen(true);
  };

  const openEditService = (srv: ServiceItem) => {
    setEditingServiceId(srv.id);
    setSrvTitle(srv.title);
    setSrvCategoryId(srv.categoryId);
    setSrvPrice(String(srv.startingPricePkr));
    setSrvDuration(srv.estimatedDuration);
    setSrvDescription(srv.shortDescription);
    setSrvTasksText(srv.includedTasks.join('\n'));
    setSrvFeatured(srv.featured);
    setSrvError(null);
    setServiceModalOpen(true);
  };

  const handleServiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = srvTitle.trim();
    const desc = srvDescription.trim();
    const price = Number(srvPrice);
    const duration = srvDuration.trim();
    const tasks = srvTasksText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (title.length < 4) {
      setSrvError('Service title must be at least 4 characters.');
      return;
    }
    if (!Number.isFinite(price) || price < 300 || price > 250000) {
      setSrvError('Enter a realistic starting price between PKR 300 and PKR 250,000.');
      return;
    }
    if (desc.length < 12) {
      setSrvError('Please enter a short description (at least 12 characters).');
      return;
    }
    if (!duration) {
      setSrvError('Estimated duration is required.');
      return;
    }

    const matchedCategory = categories.find((c) => c.id === srvCategoryId);
    const categoryName = matchedCategory?.name ?? 'Home Service';

    if (editingServiceId) {
      const updated = services.map((item) =>
        item.id === editingServiceId
          ? {
              ...item,
              title,
              categoryId: srvCategoryId,
              categoryName,
              visualTheme: srvCategoryId,
              startingPricePkr: Math.round(price),
              estimatedDuration: duration,
              shortDescription: desc,
              includedTasks: tasks.length > 0 ? tasks : item.includedTasks,
              featured: srvFeatured,
            }
          : item
      );
      onSaveServices(updated);
      setServiceModalOpen(false);
      showFeedback('success', `Updated service "${title}" in Demo Mode.`);
    } else {
      const newItem: ServiceItem = {
        id: `srv-admin-${Date.now().toString(36)}`,
        categoryId: srvCategoryId,
        categoryName,
        title,
        shortDescription: desc,
        startingPricePkr: Math.round(price),
        rating: 4.8,
        reviewCount: 0,
        estimatedDuration: duration,
        visualTheme: srvCategoryId,
        includedTasks:
          tasks.length > 0 ? tasks : ['On-site inspection & standard labor estimate'],
        popularityRank: services.length + 1,
        featured: srvFeatured,
        isSampleData: false,
      };
      onSaveServices([newItem, ...services]);
      setServiceModalOpen(false);
      showFeedback('success', `Added new service "${title}" in Demo Mode.`);
    }
  };

  /* ---------------- CATEGORY CRUD ---------------- */
  const openAddCategory = () => {
    setEditingCategoryId(null);
    setCatName('');
    setCatDescription('');
    setCatIcon('Zap');
    setCatError(null);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: ServiceCategory) => {
    setEditingCategoryId(cat.id);
    setCatName(cat.name);
    setCatDescription(cat.shortDescription);
    setCatIcon(cat.iconName);
    setCatError(null);
    setCatModalOpen(true);
  };

  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = catName.trim();
    const desc = catDescription.trim();

    if (name.length < 3) {
      setCatError('Category name must be at least 3 characters.');
      return;
    }
    if (desc.length < 10) {
      setCatError('Please enter a short description (at least 10 characters).');
      return;
    }

    if (editingCategoryId) {
      const updatedCats = categories.map((c) =>
        c.id === editingCategoryId ? { ...c, name, shortDescription: desc, iconName: catIcon } : c
      );
      const updatedServices = services.map((s) =>
        s.categoryId === editingCategoryId ? { ...s, categoryName: name } : s
      );
      onSaveCategories(updatedCats);
      onSaveServices(updatedServices);
      setCatModalOpen(false);
      showFeedback('success', `Updated category "${name}".`);
    } else {
      const newId = slugifyCategoryId(name);
      if (categories.some((c) => c.id === newId)) {
        setCatError('A category with a similar name already exists.');
        return;
      }
      const newCat: ServiceCategory = {
        id: newId,
        name,
        shortDescription: desc,
        serviceCount: 0,
        iconName: catIcon,
      };
      onSaveCategories([...categories, newCat]);
      setCatModalOpen(false);
      showFeedback('success', `Created category "${name}".`);
    }
  };

  /* ---------------- DELETE HANDLER ---------------- */
  const handleConfirmDelete = () => {
    if (!confirmDeleteTarget) return;
    if (confirmDeleteTarget.kind === 'service') {
      const updated = services.filter((s) => s.id !== confirmDeleteTarget.id);
      onSaveServices(updated);
      showFeedback('success', `Deleted service "${confirmDeleteTarget.label}".`);
    } else {
      const hasLinked = services.some((s) => s.categoryId === confirmDeleteTarget.id);
      if (hasLinked) {
        showFeedback(
          'error',
          `Cannot delete "${confirmDeleteTarget.label}" while services are assigned to it. Reassign or delete those services first.`
        );
      } else {
        const updated = categories.filter((c) => c.id !== confirmDeleteTarget.id);
        onSaveCategories(updated);
        showFeedback('success', `Deleted category "${confirmDeleteTarget.label}".`);
      }
    }
    setConfirmDeleteTarget(null);
  };

  const handleResetDefaults = () => {
    onSaveCategories(SERVICE_CATEGORIES);
    onSaveServices(SAMPLE_SERVICES);
    showFeedback('success', 'Restored default FIXORA categories and services.');
  };

  const query = searchQuery.trim().toLowerCase();
  const filteredServices = services.filter(
    (s) =>
      !query ||
      s.title.toLowerCase().includes(query) ||
      s.categoryName.toLowerCase().includes(query) ||
      s.shortDescription.toLowerCase().includes(query)
  );
  const filteredCategories = categories.filter(
    (c) =>
      !query ||
      c.name.toLowerCase().includes(query) ||
      c.shortDescription.toLowerCase().includes(query)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1628]">
            Manage Services &amp; Categories
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Add, edit, or remove home service offerings and categories (Demo Mode browser storage).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={subTab === 'services' ? openAddService : openAddCategory}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {subTab === 'services' ? (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Service</span>
              </>
            ) : (
              <>
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Add Category</span>
              </>
            )}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Segmented Sub-Tab & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('services')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'services'
                ? 'bg-[#0A1628] text-white'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            Services ({services.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'categories'
                ? 'bg-[#0A1628] text-white'
                : 'text-slate-600 hover:text-[#0A1628]'
            }`}
          >
            Categories ({categories.length})
          </button>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subTab === 'services' ? 'Search services...' : 'Search categories...'
            }
            className="w-full h-10 pl-9 pr-8 rounded-lg border border-slate-200 bg-[#F7F9FC] focus:bg-white text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* SERVICES TABLE / LIST */}
      {subTab === 'services' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden">
          {filteredServices.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-bold text-[#0A1628]">No services match your search</p>
              <p className="text-xs text-slate-500">
                Try another keyword or click Add Service to create a new listing.
              </p>
            </div>
          ) : (
            filteredServices.map((srv) => (
              <div
                key={srv.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-16 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                    <ServiceVisual
                      categoryId={srv.categoryId}
                      title={srv.title}
                      imageUrl={srv.imageUrl}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-semibold text-[#0D9488]">{srv.categoryName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{srv.estimatedDuration}</span>
                      {srv.featured && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0A1628]">Featured</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#0A1628] truncate">{srv.title}</h3>
                    <p className="text-xs text-slate-500 truncate max-w-xl">
                      {srv.shortDescription}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-sm font-bold text-[#0A1628] tabular-nums">
                      PKR {srv.startingPricePkr.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">Starting estimate</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditService(srv)}
                      aria-label={`Edit ${srv.title}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-slate-700 hover:text-[#0D9488] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteTarget({
                          kind: 'service',
                          id: srv.id,
                          label: srv.title,
                        })
                      }
                      aria-label={`Delete ${srv.title}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* CATEGORIES GRID */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCategories.map((cat) => {
            const linkedCount = services.filter((s) => s.categoryId === cat.id).length;
            return (
              <div
                key={cat.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#0A1628]">{cat.name}</h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {linkedCount} {linkedCount === 1 ? 'service' : 'services'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {cat.shortDescription}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-slate-400">{cat.id}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditCategory(cat)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D9488] text-xs font-semibold text-slate-700 hover:text-[#0D9488] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteTarget({
                          kind: 'category',
                          id: cat.id,
                          label: cat.name,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD / EDIT SERVICE MODAL */}
      {serviceModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingServiceId ? 'Edit service' : 'Add service'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setServiceModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingServiceId ? 'Edit Service' : 'Add New Service'}
              </h2>
              <button
                type="button"
                onClick={() => setServiceModalOpen(false)}
                aria-label="Close service form"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleServiceSubmit} className="p-5 space-y-4">
              {srvError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                  {srvError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service Title *
                </label>
                <input
                  type="text"
                  value={srvTitle}
                  onChange={(e) => setSrvTitle(e.target.value)}
                  placeholder="e.g., Inverter AC Master Tune-Up"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={srvCategoryId}
                    onChange={(e) => setSrvCategoryId(e.target.value as CategoryId)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] bg-white focus:outline-none focus:border-[#0D9488]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Starting Price (PKR) *
                  </label>
                  <input
                    type="number"
                    min={300}
                    max={250000}
                    value={srvPrice}
                    onChange={(e) => setSrvPrice(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estimated Duration *
                </label>
                <input
                  type="text"
                  value={srvDuration}
                  onChange={(e) => setSrvDuration(e.target.value)}
                  placeholder="e.g., 60–90 mins"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Description *
                </label>
                <textarea
                  rows={2}
                  value={srvDescription}
                  onChange={(e) => setSrvDescription(e.target.value)}
                  placeholder="Describe what is covered during this service visit..."
                  className="w-full p-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Included Tasks (one per line)
                </label>
                <textarea
                  rows={3}
                  value={srvTasksText}
                  onChange={(e) => setSrvTasksText(e.target.value)}
                  className="w-full p-3 rounded-lg border border-slate-200 text-xs text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={srvFeatured}
                  onChange={(e) => setSrvFeatured(e.target.checked)}
                  className="accent-[#0D9488]"
                />
                <span>Mark as Featured Service</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  {editingServiceId ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT CATEGORY MODAL */}
      {catModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCategoryId ? 'Edit category' : 'Add category'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCatModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-[#0A1628] text-white px-5 py-4 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingCategoryId ? 'Edit Service Category' : 'Add Service Category'}
              </h2>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                aria-label="Close category form"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCategorySubmit} className="p-5 space-y-4">
              {catError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                  {catError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g., Pest Control"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Description *
                </label>
                <textarea
                  rows={2}
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  placeholder="Briefly summarize services under this category..."
                  className="w-full p-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] focus:outline-none focus:border-[#0D9488] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Icon Style
                </label>
                <select
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value as ServiceCategory['iconName'])}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-[#0A1628] bg-white focus:outline-none focus:border-[#0D9488]"
                >
                  {ICON_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  {editingCategoryId ? 'Save Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1628]/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteTarget(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4">
            <h3 className="text-base font-bold text-[#0A1628]">
              Delete {confirmDeleteTarget.kind === 'service' ? 'Service' : 'Category'}?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to remove{' '}
              <strong className="text-[#0A1628]">{confirmDeleteTarget.label}</strong> from the
              catalog?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
