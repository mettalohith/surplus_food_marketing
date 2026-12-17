import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import ImageUploader from '../../components/ImageUploader';
import ErrorBanner from '../../components/ErrorBanner';
import { StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import foodService from '../../services/foodService';
import aiService from '../../services/aiService';
import { uploadImageToCloudinary } from '../../services/uploadService';
import { extractErrorMessage } from '../../services/api';
import { startWebSpeechRecognition } from '../../utils/webSpeech';
import {
  FALLBACK_FOOD_IMAGE,
  formatCurrency,
  formatDiscountPercent,
  toLocalDateTimeInputValue,
} from '../../utils/formatters';

export const AddFoodListingPage = () => {
  const { restaurant, demoMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const canPublishListings =
    restaurant?.verificationStatus === 'verified' ||
    (restaurant?.verificationStatus === 'demo_verified' && demoMode);

  const [listingType, setListingType] = useState('discounted');
  const [foodImageFile, setFoodImageFile] = useState(null);
  const [previewImgUrl, setPreviewImgUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    foodName: '',
    category: 'meals',
    description: '',
    quantityAvailable: 10,
    quantityUnit: 'plates',
    originalPrice: 120,
    discountedPrice: 60,
    preparationDateTime: toLocalDateTimeInputValue(new Date(Date.now() - 3600000)),
    pickupStartTime: toLocalDateTimeInputValue(new Date()),
    pickupDeadline: toLocalDateTimeInputValue(new Date(Date.now() + 4 * 3600000)),
    storageInstructions: 'Kept hot in insulated food-grade warmers (65°C)',
    allergens: '',
    ingredients: '',
    intendedRecipientType: 'All Verified NGOs & Shelters',
    pickupDeliveryOption: 'ngo_pickup',
    isMysteryBox: false,
    estimatedContents: '',
    declaredByRestaurant: false,
  });

  // AI Vision & Voice states
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiSuggestionsMeta, setAiSuggestionsMeta] = useState(null);
  const [voiceLang, setVoiceLang] = useState('en-IN');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voiceMissingFields, setVoiceMissingFields] = useState([]);

  const updateField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleFileSelect = (file) => {
    setFoodImageFile(file);
    if (file) {
      setPreviewImgUrl(URL.createObjectURL(file));
    }
  };

  const handleAnalyzeImage = async () => {
    if (!foodImageFile) {
      showToast('Please select a food photograph first.', 'warning');
      return;
    }
    setAiAnalyzing(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('foodImage', foodImageFile);
      const res = await aiService.analyzeFoodImage(fd);
      const s = res.data?.suggestions;
      if (s) {
        setForm((prev) => ({
          ...prev,
          foodName: s.foodName || prev.foodName,
          category: s.category || prev.category,
          description: s.description || prev.description,
          ingredients: s.possibleVisibleIngredients?.length
            ? s.possibleVisibleIngredients.join(', ')
            : prev.ingredients,
        }));
        setAiSuggestionsMeta(s);
        showToast('AI food image suggestions populated! Please review and edit before publishing.', 'success');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'AI image analysis unavailable.'), 'error');
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleStartBrowserVoice = async () => {
    setVoiceError('');
    await startWebSpeechRecognition({
      lang: voiceLang,
      onStart: () => setListening(true),
      onResult: (text) => {
        setVoiceTranscript(text);
        showToast('Speech captured! Click "Fill Form from Speech" to extract fields.', 'success');
      },
      onError: (msg) => {
        setVoiceError(msg);
        showToast(msg, 'warning');
      },
      onEnd: () => setListening(false),
    });
  };

  const handleParseVoice = async () => {
    if (!voiceTranscript.trim()) {
      showToast('Speak or enter a food description first.', 'warning');
      return;
    }
    setParsingVoice(true);
    setError('');
    try {
      const langCode = voiceLang.split('-')[0];
      const res = await aiService.parseVoiceListing({
        transcript: voiceTranscript.trim(),
        languageHint: langCode,
      });
      const parsed = res.data;
      if (parsed.listingType) setListingType(parsed.listingType);
      setForm((prev) => ({
        ...prev,
        foodName: parsed.foodName ?? prev.foodName,
        category: parsed.category ?? prev.category,
        quantityAvailable: parsed.quantityAvailable ?? prev.quantityAvailable,
        quantityUnit: parsed.quantityUnit ?? prev.quantityUnit,
        discountedPrice: parsed.discountedPrice ?? prev.discountedPrice,
        originalPrice: parsed.originalPrice ?? prev.originalPrice,
        description: parsed.description ?? prev.description,
        preparationDateTime: parsed.preparationDateTime
          ? toLocalDateTimeInputValue(parsed.preparationDateTime)
          : prev.preparationDateTime,
        pickupDeadline: parsed.pickupDeadline
          ? toLocalDateTimeInputValue(parsed.pickupDeadline)
          : prev.pickupDeadline,
      }));
      setVoiceMissingFields(parsed.missingFields || []);
      showToast('Voice fields extracted! Review and fill any missing required details.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Voice listing parsing failed.'), 'error');
    } finally {
      setParsingVoice(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.declaredByRestaurant) {
      setError('You must explicitly confirm the food safety declaration before publishing.');
      return;
    }

    const qtyNum = Number(form.quantityAvailable);
    if (!Number.isInteger(qtyNum) || qtyNum < 1) {
      setError('Available quantity must be a positive whole number.');
      return;
    }

    if (listingType === 'discounted' && Number(form.discountedPrice) >= Number(form.originalPrice)) {
      setError('Discounted price must be strictly less than original price.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('foodName', form.foodName);
      fd.append('description', form.description);
      fd.append('category', form.category);
      fd.append('listingType', listingType);
      fd.append('quantityAvailable', String(form.quantityAvailable));
      fd.append('quantityUnit', form.quantityUnit);
      fd.append('preparationDateTime', new Date(form.preparationDateTime).toISOString());
      fd.append('pickupStartTime', new Date(form.pickupStartTime).toISOString());
      fd.append('pickupDeadline', new Date(form.pickupDeadline).toISOString());
      fd.append('storageInstructions', form.storageInstructions);
      fd.append('allergens', form.allergens);
      fd.append('ingredients', form.ingredients);
      fd.append(
        'foodSafetyDeclaration',
        JSON.stringify({
          declaredByRestaurant: true,
          declarationText:
            'Restaurant confirms food was hygienically prepared, stored safely, and fit for consumption within the pickup window.',
        })
      );

      if (listingType === 'discounted') {
        fd.append('originalPrice', String(form.originalPrice));
        fd.append('discountedPrice', String(form.discountedPrice));
        fd.append('isMysteryBox', String(form.isMysteryBox));
        if (form.isMysteryBox && form.estimatedContents) {
          fd.append('estimatedContents', form.estimatedContents);
        }
      } else {
        fd.append('originalPrice', '0');
        fd.append('discountedPrice', '0');
        fd.append('intendedRecipientType', form.intendedRecipientType);
        fd.append('pickupDeliveryOption', form.pickupDeliveryOption);
      }

      if (foodImageFile) {
        const uploaded = await uploadImageToCloudinary(foodImageFile, 'surplusguard/food');
        if (uploaded.fallbackToMultipart) {
          fd.append('foodImage', foodImageFile);
        } else {
          fd.append('foodImage', uploaded.url);
          fd.append('foodImageMetadata', JSON.stringify(uploaded.metadata));
        }
      }

      await foodService.create(fd);
      showToast('Food listing published successfully!', 'success');
      navigate('/restaurant/listings');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to publish food listing.'));
    } finally {
      setSubmitting(false);
    }
  };

  const discountPct = formatDiscountPercent(form.originalPrice, form.discountedPrice);

  return (
    <PortalLayout
      portalType="restaurant"
      title="Add Food Listing"
      headerRight={
        <Link
          to="/restaurant/listings"
          className="font-label text-label-md text-primary hover:underline"
        >
          View All Listings
        </Link>
      }
    >
      {restaurant?.verificationStatus === 'demo_verified' && demoMode && (
        <div className="bg-success-container/70 border border-primary/30 text-on-success-container rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm text-body-md font-medium">
          <span>
            Demo Mode: Your restaurant account is enabled for prototype testing. You can now publish surplus food listings.
          </span>
          <StatusBadge status="demo_verified" icon="check_circle" />
        </div>
      )}

      {!canPublishListings && (
        <div className="bg-warning-container border border-accent text-on-warning-container rounded-lg p-gutter-md text-body-md font-medium">
          {restaurant?.verificationStatus === 'demo_verified'
            ? 'Demo Mode is disabled. An administrator must verify your FSSAI license before you can publish listings.'
            : (
              <>
                Only verified restaurants can publish listings. Your status is currently{' '}
                <strong>{restaurant?.verificationStatus || 'pending'}</strong>.
              </>
            )}
        </div>
      )}

      {/* Option A / Option B Selector */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        <button
          type="button"
          onClick={() => setListingType('discounted')}
          className={`text-left rounded-xl p-gutter-lg flex items-center gap-gutter-md transition-colors ${
            listingType === 'discounted'
              ? 'bg-discount-highlight border-2 border-accent shadow-sm'
              : 'bg-surface border border-outline-variant hover:border-accent'
          }`}
        >
          <span className="w-12 h-12 rounded-lg bg-accent text-on-accent flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              local_offer
            </span>
          </span>
          <div>
            <span className="font-label text-label-sm text-on-discount-highlight block">
              OPTION A
            </span>
            <span className="font-headline text-title-lg text-on-surface block">
              SELL AT DISCOUNTED PRICE
            </span>
            <span className="text-body-sm text-on-surface-variant">
              Offer surplus meals to nearby customers at discounted prices.
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setListingType('donation')}
          className={`text-left rounded-xl p-gutter-lg flex items-center gap-gutter-md transition-colors ${
            listingType === 'donation'
              ? 'bg-donation-highlight border-2 border-primary shadow-sm'
              : 'bg-surface border border-outline-variant hover:border-primary'
          }`}
        >
          <span className="w-12 h-12 rounded-lg bg-donation-highlight text-on-donation-highlight flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              volunteer_activism
            </span>
          </span>
          <div>
            <span className="font-label text-label-sm text-primary block">OPTION B</span>
            <span className="font-headline text-title-lg text-on-surface block">
              DONATE FOR FREE
            </span>
            <span className="text-body-sm text-on-surface-variant">
              Offer eligible surplus food free to verified NGOs &amp; orphanages.
            </span>
          </div>
        </button>
      </section>

      <ErrorBanner message={error} />

      {/* Multilingual Voice Food Listing Assistant */}
      <section className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <span className="material-symbols-outlined text-primary">mic</span>
            <h2 className="font-headline text-title-md text-on-surface">
              Multilingual Voice Food Listing (English / తెలుగు / हिन्दी)
            </h2>
          </div>
          <select
            aria-label="Voice input language"
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value)}
            className="rounded border border-outline-variant px-2 py-1 text-body-sm"
          >
            <option value="en-IN">English (India)</option>
            <option value="te-IN">తెలుగు (Telugu)</option>
            <option value="hi-IN">हिन्दी (Hindi)</option>
          </select>
        </div>
        <div className="flex flex-col sm:flex-row gap-gutter-sm">
          <button
            type="button"
            onClick={handleStartBrowserVoice}
            className={`px-gutter-md py-2 rounded border font-label text-label-sm flex items-center justify-center gap-1 ${
              listening
                ? 'border-error bg-error-container text-on-error-container'
                : 'border-primary text-primary hover:bg-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-title-sm">
              {listening ? 'graphic_eq' : 'mic'}
            </span>
            {listening ? 'Listening...' : 'Speak Listing'}
          </button>
          <input
            type="text"
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            placeholder='e.g. "I have 30 extra vegetable meals available today for 60 rupees each"'
            className="flex-1 rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          />
          <button
            type="button"
            disabled={parsingVoice || !voiceTranscript.trim()}
            onClick={handleParseVoice}
            className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-sm hover:bg-on-primary-container disabled:opacity-50"
          >
            {parsingVoice ? 'Extracting...' : 'Fill Form from Speech'}
          </button>
        </div>
        {voiceError && (
          <p className="text-body-sm text-error bg-error-container/30 rounded px-3 py-1.5">
            {voiceError}
          </p>
        )}
        {voiceMissingFields.length > 0 && (
          <p className="text-body-sm text-on-warning-container bg-warning-container rounded px-3 py-1.5">
            Missing fields not spoken (please complete manually):{' '}
            <strong>{voiceMissingFields.join(', ')}</strong>
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-surface border border-outline-variant rounded-lg p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
        >
          <div className="sm:col-span-2 flex flex-col gap-gutter-xs">
            <ImageUploader label="Upload Food Image" onFileSelect={handleFileSelect} />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={!foodImageFile || aiAnalyzing}
                onClick={handleAnalyzeImage}
                className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded border border-primary text-primary font-label text-label-sm hover:bg-primary-container disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-sm">auto_awesome</span>
                {aiAnalyzing ? 'Analyzing Photograph...' : 'Analyze Photo with AI'}
              </button>
              {aiSuggestionsMeta && (
                <span className="text-body-sm text-primary">
                  Suggested: {aiSuggestionsMeta.dietarySuggestion} •{' '}
                  {aiSuggestionsMeta.tags?.join(', ')}
                </span>
              )}
            </div>
            {aiSuggestionsMeta && (
              <p className="text-body-sm bg-info-container text-on-info-container rounded p-2">
                {aiSuggestionsMeta.disclaimer}
              </p>
            )}
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Food Name</span>
            <input
              type="text"
              required
              value={form.foodName}
              onChange={(e) => updateField('foodName', e.target.value)}
              placeholder="Veg Thali"
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Food Category</span>
            <select
              value={form.category}
              onChange={(e) => updateField('category', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            >
              <option value="meals">Meals</option>
              <option value="biryani">Biryani</option>
              <option value="breakfast">Breakfast</option>
              <option value="bakery">Bakery</option>
              <option value="snacks">Snacks</option>
              <option value="desserts">Desserts</option>
              <option value="beverages">Beverages</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-md text-on-surface">Description</span>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Freshly prepared South Indian Veg Thali with steamed rice, dal, curries, and curd."
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Available Quantity</span>
            <input
              type="number"
              required
              min={1}
              step={1}
              value={form.quantityAvailable}
              onChange={(e) => updateField('quantityAvailable', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md tabular-nums focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Quantity Unit</span>
            <select
              value={form.quantityUnit}
              onChange={(e) => updateField('quantityUnit', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            >
              <option value="plates">Plates</option>
              <option value="portions">Portions</option>
              <option value="boxes">Boxes</option>
              <option value="packs">Packs</option>
              <option value="pieces">Pieces</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
          </label>

          {listingType === 'discounted' ? (
            <>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Original Price (₹)</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.originalPrice}
                  onChange={(e) => updateField('originalPrice', e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md tabular-nums focus:border-primary focus:ring-primary"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Discounted Price (₹)
                </span>
                <input
                  type="number"
                  required
                  min={0}
                  value={form.discountedPrice}
                  onChange={(e) => updateField('discountedPrice', e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md tabular-nums focus:border-primary focus:ring-primary"
                />
              </label>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Intended Recipient Type
                </span>
                <select
                  value={form.intendedRecipientType}
                  onChange={(e) => updateField('intendedRecipientType', e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                >
                  <option>All Verified NGOs &amp; Shelters</option>
                  <option>Orphanages</option>
                  <option>Old Age Homes</option>
                  <option>Community Kitchens</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Pickup or Delivery Availability
                </span>
                <select
                  value={form.pickupDeliveryOption}
                  onChange={(e) => updateField('pickupDeliveryOption', e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                >
                  <option value="ngo_pickup">NGO Self-Pickup Only</option>
                  <option value="restaurant_delivery">Restaurant Delivery Available</option>
                  <option value="flexible">Both Pickup &amp; Delivery</option>
                </select>
              </label>
            </>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Preparation Date &amp; Time
            </span>
            <input
              type="datetime-local"
              required
              value={form.preparationDateTime}
              onChange={(e) => updateField('preparationDateTime', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-sm focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Pickup Start Time</span>
            <input
              type="datetime-local"
              required
              value={form.pickupStartTime}
              onChange={(e) => updateField('pickupStartTime', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-sm focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-md text-on-surface">Pickup Deadline</span>
            <input
              type="datetime-local"
              required
              value={form.pickupDeadline}
              onChange={(e) => updateField('pickupDeadline', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-sm focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Storage Conditions</span>
            <input
              type="text"
              value={form.storageInstructions}
              onChange={(e) => updateField('storageInstructions', e.target.value)}
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Allergens (comma-separated)
            </span>
            <input
              type="text"
              value={form.allergens}
              onChange={(e) => updateField('allergens', e.target.value)}
              placeholder="Dairy, Gluten, Peanuts"
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-md text-on-surface">
              Ingredients (comma-separated)
            </span>
            <input
              type="text"
              value={form.ingredients}
              onChange={(e) => updateField('ingredients', e.target.value)}
              placeholder="Rice, Toor Dal, Vegetables"
              className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
            />
          </label>

          {listingType === 'discounted' && (
            <div className="sm:col-span-2 bg-discount-highlight/50 border border-accent/40 rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-xs font-label text-label-md text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isMysteryBox}
                  onChange={(e) => updateField('isMysteryBox', e.target.checked)}
                  className="rounded text-primary focus:ring-primary"
                />
                <span>List as Surprise Food Box (Discounted Mystery Box)</span>
              </label>
              {form.isMysteryBox && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface">
                    Estimated Contents / Item Categories (always disclose known allergens below!)
                  </span>
                  <input
                    type="text"
                    value={form.estimatedContents}
                    onChange={(e) => updateField('estimatedContents', e.target.value)}
                    placeholder="Assorted veg curries, rice, or evening bakery snacks"
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
                  />
                </label>
              )}
            </div>
          )}

          <label className="sm:col-span-2 bg-info-container text-on-info-container rounded-lg p-gutter-md flex items-start gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={form.declaredByRestaurant}
              onChange={(e) => updateField('declaredByRestaurant', e.target.checked)}
              className="mt-1 rounded text-primary focus:ring-primary"
            />
            <span className="text-body-sm">
              <strong>Food Safety Declaration (Required):</strong> I explicitly confirm this food
              was hygienically prepared, stored safely, and is fit for consumption until the
              specified pickup deadline.
            </span>
          </label>

          <div className="sm:col-span-2 flex justify-end gap-gutter-md pt-gutter-sm">
            <button
              type="submit"
              disabled={submitting || !canPublishListings}
              className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container disabled:opacity-60"
            >
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          </div>
        </form>

        {/* Live Listing Preview */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-sm">
          <h2 className="font-headline text-title-md text-on-surface">Live Listing Preview</h2>
          <article className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm">
            <div className="relative h-44 bg-surface-container">
              <img
                src={previewImgUrl || FALLBACK_FOOD_IMAGE}
                alt="Listing preview"
                className="w-full h-full object-cover"
              />
              {listingType === 'donation' ? (
                <span className="absolute top-3 left-3 bg-primary text-on-primary px-2.5 py-1 rounded-full font-label text-label-sm">
                  FREE DONATION
                </span>
              ) : (
                <span className="absolute top-3 left-3 bg-discount-highlight text-on-discount-highlight px-2.5 py-1 rounded-full font-label text-label-sm">
                  {discountPct > 0 ? `${discountPct}% OFF` : 'DISCOUNTED'}
                </span>
              )}
            </div>
            <div className="p-gutter-md">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-headline text-title-lg text-on-surface">
                    {form.foodName || 'Food Item Name'}
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    {restaurant?.restaurantName || 'Your Restaurant'}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  {listingType === 'donation' ? (
                    <span className="font-headline text-title-lg text-primary">Free</span>
                  ) : (
                    <>
                      <span className="text-body-sm text-on-surface-variant line-through block">
                        {formatCurrency(form.originalPrice)}
                      </span>
                      <span className="font-headline text-title-lg text-primary">
                        {formatCurrency(form.discountedPrice)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between text-body-sm text-on-surface-variant mt-gutter-sm pt-gutter-sm border-t border-outline-variant">
                <span>
                  {form.quantityAvailable} {form.quantityUnit} left
                </span>
                <span>{form.category}</span>
              </div>
            </div>
          </article>
        </aside>
      </div>
    </PortalLayout>
  );
};

export default AddFoodListingPage;
