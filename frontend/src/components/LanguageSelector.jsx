import { useLanguage } from '../context/LanguageContext';

export const LanguageSelector = ({ compact = false }) => {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface px-2 py-1">
      <span className="material-symbols-outlined text-primary text-title-sm" aria-hidden="true">
        translate
      </span>
      <select
        aria-label="Select display language"
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        className={`bg-transparent border-0 p-0 pr-5 font-label text-on-surface focus:ring-0 ${
          compact ? 'text-label-sm' : 'text-label-md'
        }`}
      >
        <option value="en">English</option>
        <option value="te">తెలుగు (Telugu)</option>
        <option value="hi">हिन्दी (Hindi)</option>
      </select>
    </div>
  );
};

export default LanguageSelector;
