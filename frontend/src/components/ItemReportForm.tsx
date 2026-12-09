import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Upload,
  Sparkles,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  MapPin,
  ArrowRight,
  Lock,
  Loader2,
  Wand2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { LocationPickerMap } from './LocationPickerMap';
import type {
  ImageAnalysisResult,
  ItemReport,
  MatchRecord,
  OrchestrationSummary,
} from '../types';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const CATEGORIES = [
  'Electronics',
  'Wallet & IDs',
  'Keys',
  'Bags & Luggage',
  'Accessories',
  'Clothing',
  'Documents',
  'Other',
];

function defaultDateTimeLocal() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

interface ItemReportFormProps {
  mode: 'lost' | 'found';
}

export const ItemReportForm: React.FC<ItemReportFormProps> = ({ mode }) => {
  const isLost = mode === 'lost';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [description, setDescription] = useState('');
  const [dateTime, setDateTime] = useState(defaultDateTimeLocal());
  const [address, setAddress] = useState('Central Library Entrance, Campus North');
  const [lat, setLat] = useState(37.7749);
  const [lng, setLng] = useState(-122.4194);
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [contactPreference, setContactPreference] = useState('In-app messaging');
  const [questions, setQuestions] = useState<{ question: string; answer: string }[]>(
    isLost ? [{ question: '', answer: '' }] : []
  );

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [aiPreview, setAiPreview] = useState<ImageAnalysisResult | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    item: ItemReport;
    matches: MatchRecord[];
    orchestration?: OrchestrationSummary;
  } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImageError('');
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setImageFile(null);
      setImagePreview('');
      setAiPreview(null);
      setImageError('Invalid file type. Please choose a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageFile(null);
      setImagePreview('');
      setAiPreview(null);
      setImageError('Image is too large. Maximum allowed size is 5 MB.');
      return;
    }

    setImageFile(file);
    setAiPreview(null);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const applyAiToMainForm = (analysis: ImageAnalysisResult, overwriteExisting = false) => {
    if (analysis.category && CATEGORIES.includes(analysis.category)) {
      setCategory(analysis.category);
    }
    if ((overwriteExisting || !color.trim()) && analysis.colors?.length) {
      setColor(analysis.colors.join(', '));
    }
    if (
      (overwriteExisting || !brand.trim()) &&
      analysis.brand &&
      analysis.brand !== 'Unknown'
    ) {
      setBrand(analysis.brand);
    }
    const mergedFeatures = [
      ...(analysis.distinctiveFeatures || []),
      ...(analysis.visibleDamage || []),
    ].filter(Boolean);
    if ((overwriteExisting || !distinctiveFeatures.trim()) && mergedFeatures.length > 0) {
      setDistinctiveFeatures(mergedFeatures.join(', '));
    }
    if (
      (overwriteExisting || !title.trim()) &&
      analysis.itemType &&
      analysis.itemType !== 'Unknown'
    ) {
      const prefixColor = analysis.colors?.[0] ? `${analysis.colors[0]} ` : '';
      const prefixBrand =
        analysis.brand && analysis.brand !== 'Unknown' ? `${analysis.brand} ` : '';
      setTitle(`${prefixColor}${prefixBrand}${analysis.itemType}`.trim());
    }
    if (
      (overwriteExisting || !description.trim()) &&
      analysis.visualDescription &&
      analysis.analysisMode !== 'demo-fallback'
    ) {
      setDescription(analysis.visualDescription);
    }
  };

  const handlePreviewImageAI = async () => {
    if (!imageFile) return;
    setAnalyzingImage(true);
    setImageError('');
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', imageFile);
      formData.append('title', title);
      formData.append('category', category);
      formData.append('color', color);
      formData.append('brand', brand);
      const res = await api.post<{ analysis: ImageAnalysisResult }>('/ai/analyze-image', formData);
      const analysis = res.data.analysis;
      setAiPreview(analysis);
      applyAiToMainForm(analysis, false);
    } catch (err) {
      setImageError(extractErrorMessage(err, 'Failed to analyze image.'));
    } finally {
      setAnalyzingImage(false);
    }
  };

  const updateAiField = <K extends keyof ImageAnalysisResult>(
    field: K,
    value: ImageAnalysisResult[K]
  ) => {
    setAiPreview((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleAddQuestion = () => {
    if (questions.length >= 5) return;
    setQuestions((prev) => [...prev, { question: '', answer: '' }]);
  };

  const handleRemoveQuestion = (index: number) => {
    setQuestions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleQuestionChange = (index: number, field: 'question' | 'answer', value: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, [field]: value } : q))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim() || !description.trim() || !address.trim()) {
      setError('Please complete item name, description, and location address.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('description', description.trim());
      formData.append('dateTime', new Date(dateTime).toISOString());
      formData.append('address', address.trim());
      formData.append('lat', String(lat));
      formData.append('lng', String(lng));
      formData.append('distinctiveFeatures', distinctiveFeatures);
      formData.append('color', color.trim() || 'Unknown');
      formData.append('brand', brand.trim() || 'Unknown');
      formData.append('contactPreference', contactPreference);

      const validQuestions = questions.filter((q) => q.question.trim() && q.answer.trim());
      formData.append('verificationQuestions', JSON.stringify(validQuestions));

      if (imageFile) {
        formData.append('image', imageFile);
      }
      if (aiPreview) {
        formData.append('editedImageAnalysis', JSON.stringify(aiPreview));
      }

      const endpoint = isLost ? '/lost-items' : '/found-items';
      const res = await api.post<{
        item: ItemReport;
        matches: MatchRecord[];
        orchestration?: OrchestrationSummary;
      }>(endpoint, formData);
      setSubmittedResult(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, `Failed to submit ${mode} item report.`));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 animate-slide-up">
        <div className="bg-white rounded-2xl border border-emerald-200 p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                {isLost ? 'Lost Item Report Published!' : 'Found Item Report Published!'}
              </h2>
              <p className="text-sm text-slate-600">
                The <code className="text-indigo-700 font-semibold">masterOrchestrator</code> analyzed your report and ran intelligent matching.
              </p>
            </div>
          </div>

          <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
            <div>
              <span className="font-semibold text-slate-700">Item:</span> {submittedResult.item.title}
            </div>
            <div>
              <span className="font-semibold text-slate-700">AI Image Mode:</span>{' '}
              <span className="uppercase text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                {submittedResult.item.aiImageAnalysis?.mode || 'fallback'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">Potential Matches Discovered:</span>{' '}
              <span className="font-bold text-indigo-600">{submittedResult.matches.length}</span>
            </div>
          </div>

          {submittedResult.orchestration && (
            <div className="mt-6 space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">
                Master Orchestrator Pipeline ({submittedResult.orchestration.durationMs}ms)
              </h3>
              <div className="space-y-1.5">
                {submittedResult.orchestration.agents.map((step) => (
                  <div
                    key={step.agent}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{step.agent}</span>
                      <span className="uppercase px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {step.status}
                      </span>
                    </div>
                    <span className="text-slate-600">{step.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {submittedResult.matches.length > 0 && (
            <div className="mt-6 space-y-3">
              <h3 className="font-bold text-slate-900">Immediate Matches Found</h3>
              {submittedResult.matches.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-indigo-900">
                      {m.tier} — {m.totalScore}/100
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Image {m.breakdown.imageScore}/35 • Desc {m.breakdown.descriptionScore}/30 • Loc {m.breakdown.locationScore}/20 • Time {m.breakdown.timeScore}/15
                    </div>
                  </div>
                  <Link
                    to="/matches"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                  >
                    Inspect Match <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to={`/items/${mode}/${submittedResult.item.id}`}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              View Item Page
            </Link>
            <Link
              to="/matches"
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
            >
              Go to Matches
            </Link>
            <Link
              to="/agents"
              className="px-5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              View Agent Logs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="mb-6">
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
            isLost ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          {isLost ? 'Lost Item Intake' : 'Found Item Intake'}
        </span>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          {isLost ? 'Report a Lost Item' : 'Report a Found Item'}
        </h1>
        <p className="mt-1 text-slate-600 text-sm">
          {isLost
            ? 'Provide accurate visual, location, and private ownership details so ReuniteAI can match and verify safely.'
            : 'Help reunite this item with its owner. ReuniteAI will automatically scan lost reports for matches.'}
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Core Details */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">1. Item Details</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Item Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isLost ? 'e.g. Black iPhone 14 Pro' : 'e.g. Found Silver AirPods Case'}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Detailed Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the item, where it was last seen or found, case, stickers, contents, or condition..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Color (if known)</label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g. Black, Silver"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Brand (if known)</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Apple, Sony, Fossil"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Contact Preference</label>
              <select
                value={contactPreference}
                onChange={(e) => setContactPreference(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-white"
              >
                <option value="In-app messaging">In-app messaging</option>
                <option value="Email">Email</option>
                <option value="Phone or In-app">Phone or In-app</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Distinctive Features (comma-separated)
            </label>
            <input
              type="text"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
              placeholder="e.g. Cracked screen corner, Blue mountain sticker, Engraved initials"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
            />
          </div>
        </div>

        {/* Image Upload & AI Vision Preview */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">2. Photo &amp; AI Visual Inspection</h2>
            <span className="text-xs text-slate-500">JPEG, PNG, WebP up to 5 MB</span>
          </div>

          {imageError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{imageError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-start gap-4">
            <label className="flex-1 w-full cursor-pointer border-2 border-dashed border-slate-300 hover:border-indigo-400 rounded-xl p-6 text-center transition-colors bg-slate-50/50">
              <Upload className="h-7 w-7 text-indigo-500 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-700">
                {imageFile ? imageFile.name : 'Click to upload an item image'}
              </div>
              <div className="text-xs text-slate-500 mt-1">JPEG, PNG, or WebP (max 5 MB)</div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {imagePreview && (
              <div className="w-full sm:w-52 space-y-2">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-full h-36 object-cover rounded-xl border border-slate-200"
                />
                <button
                  type="button"
                  onClick={handlePreviewImageAI}
                  disabled={analyzingImage}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
                >
                  {analyzingImage ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Analyzing image...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Analyze Image
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {aiPreview && (
            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-indigo-950">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span>Extracted AI Information (Editable before submit)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`uppercase px-2.5 py-0.5 rounded-full font-bold border ${
                      (aiPreview.analysisMode || aiPreview.mode) === 'gemini'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {(aiPreview.analysisMode || aiPreview.mode) === 'gemini'
                      ? 'Gemini Vision'
                      : 'Demo Fallback'}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyAiToMainForm(aiPreview, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 font-semibold border border-indigo-200"
                  >
                    <Wand2 className="h-3 w-3" />
                    Apply to Form
                  </button>
                </div>
              </div>

              {aiPreview.fallbackReason && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {aiPreview.fallbackReason}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Item Type</label>
                  <input
                    type="text"
                    value={aiPreview.itemType}
                    onChange={(e) => updateAiField('itemType', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Detected Category</label>
                  <select
                    value={CATEGORIES.includes(aiPreview.category) ? aiPreview.category : 'Other'}
                    onChange={(e) => updateAiField('category', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {[...CATEGORIES, 'Unknown'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Visible Colors</label>
                  <input
                    type="text"
                    value={(aiPreview.colors || []).join(', ')}
                    onChange={(e) =>
                      updateAiField(
                        'colors',
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder="e.g. Black, Silver"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Visible Brand</label>
                  <input
                    type="text"
                    value={aiPreview.brand}
                    onChange={(e) => updateAiField('brand', e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Distinctive Features (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(aiPreview.distinctiveFeatures || []).join(', ')}
                    onChange={(e) =>
                      updateAiField(
                        'distinctiveFeatures',
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Visible Damage (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={(aiPreview.visibleDamage || []).join(', ')}
                    onChange={(e) =>
                      updateAiField(
                        'visibleDamage',
                        e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      )
                    }
                    placeholder="e.g. Cracked corner, Scratch near camera"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Visual Description</label>
                <input
                  type="text"
                  value={aiPreview.visualDescription}
                  onChange={(e) => updateAiField('visualDescription', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Date, Time & OpenStreetMap Location */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-indigo-600" />
            3. Date, Time &amp; Location
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Date &amp; Approximate Time <span className="text-rose-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Location Name / Landmark <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. Central Library West Bench"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
              />
            </div>
          </div>

          <LocationPickerMap
            lat={lat}
            lng={lng}
            markerColor={isLost ? '#e11d48' : '#059669'}
            popupLabel={address || 'Selected Location'}
            onChange={(newLat, newLng, suggested) => {
              setLat(newLat);
              setLng(newLng);
              if (suggested) setAddress(suggested);
            }}
          />
        </div>

        {/* Private Ownership Verification Questions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-600" />
                4. Private Ownership Verification Questions (Optional)
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {isLost
                  ? 'Add secret questions only the real owner knows (e.g. phone wallpaper, sticker inside case). Answers are hashed server-side and never shown publicly.'
                  : 'Optionally add a private check question if needed; owners can still verify using their lost report questions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddQuestion}
              disabled={questions.length >= 5}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Question ({questions.length}/5)
            </button>
          </div>

          {questions.map((q, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={q.question}
                  onChange={(e) => handleQuestionChange(idx, 'question', e.target.value)}
                  placeholder="Question (e.g. What is the lock screen wallpaper?)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={q.answer}
                  onChange={(e) => handleQuestionChange(idx, 'answer', e.target.value)}
                  placeholder="Expected private answer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveQuestion(idx)}
                  className="p-2 text-slate-400 hover:text-rose-600"
                  aria-label="Remove question"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className={`w-full py-3.5 rounded-xl font-bold text-white shadow-sm transition-colors ${
            isLost
              ? 'bg-rose-600 hover:bg-rose-700 disabled:opacity-60'
              : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60'
          }`}
        >
          {submitting
            ? 'Running AI Agents & Submitting Report...'
            : isLost
            ? 'Submit Lost Item & Find Matches'
            : 'Submit Found Item & Find Matches'}
        </button>
      </form>
    </div>
  );
};
