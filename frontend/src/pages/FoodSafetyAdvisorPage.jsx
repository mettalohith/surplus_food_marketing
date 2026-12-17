import { useState } from 'react';
import CustomerLayout from '../layouts/CustomerLayout';
import ErrorBanner from '../components/ErrorBanner';
import aiService from '../services/aiService';
import { useLanguage } from '../context/LanguageContext';
import { extractErrorMessage } from '../services/api';
import { startWebSpeechRecognition } from '../utils/webSpeech';

const SAMPLE_QUESTIONS = [
  'How should cooked rice be stored?',
  'What information should a restaurant provide before listing surplus food?',
  'What are common food allergens?',
  'What hygiene precautions should be followed during food handling?',
  'What information should an NGO verify before collecting donated food?',
];

export const FoodSafetyAdvisorPage = () => {
  const { language } = useLanguage();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleVoiceQuestion = async () => {
    setError('');
    const langMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
    await startWebSpeechRecognition({
      lang: langMap[language] || 'en-IN',
      onStart: () => setListening(true),
      onResult: (transcript) => setQuestion(transcript),
      onError: (msg) => setError(msg),
      onEnd: () => setListening(false),
    });
  };

  const askAdvisor = async (qText) => {
    const q = String(qText || question).trim();
    if (!q) return;
    setQuestion(q);
    setLoading(true);
    setError('');

    try {
      const res = await aiService.askFoodSafetyAdvisor({ question: q, language });
      setResult(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to reach Food Safety Advisor.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-4xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-sm shadow-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-11 h-11 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-sm">health_and_safety</span>
            </span>
            <div>
              <h1 className="font-headline text-headline-md text-on-surface">
                SurplusGuard Food Safety Advisor
              </h1>
              <p className="text-body-sm text-on-surface-variant">
                RAG-grounded food hygiene, storage temperature, allergen labeling, and donation
                handling guidance.
              </p>
            </div>
          </div>

          <div className="bg-warning-container text-on-warning-container rounded-md p-gutter-sm text-body-sm">
            <strong>Important Safety Notice:</strong> This advisor retrieves reference guidelines
            from official and platform documentation. It does <strong>not</strong> certify any food
            as safe, approve listings automatically, or replace FSSAI food-safety inspection.
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAdvisor(question);
          }}
          className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Ask a food safety or donation handling question
            </span>
            <div className="flex flex-col sm:flex-row gap-gutter-sm">
              <button
                type="button"
                onClick={handleVoiceQuestion}
                disabled={loading}
                aria-label="Speak safety question"
                className={`px-3 py-2.5 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1 shrink-0 ${
                  listening
                    ? 'border-error bg-error-container text-on-error-container'
                    : 'border-outline-variant text-on-surface hover:border-primary hover:text-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {listening ? 'graphic_eq' : 'mic'}
                </span>
                <span>{listening ? 'Listening...' : 'Voice'}</span>
              </button>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., How should cooked rice be stored?"
                className="flex-1 rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-on-primary-container disabled:opacity-60"
              >
                {loading ? 'Searching Docs...' : 'Ask Advisor'}
              </button>
            </div>
          </label>

          <div className="flex flex-wrap gap-gutter-xs">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askAdvisor(q)}
                className="px-3 py-1 rounded-full bg-surface-container text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container text-label-sm font-label"
              >
                {q}
              </button>
            ))}
          </div>
        </form>

        <ErrorBanner message={error} />

        {result && (
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">Advisor Response</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                  result.groundedInKnowledgeBase
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}
              >
                {result.groundedInKnowledgeBase
                  ? 'Grounded in Knowledge Base'
                  : 'Insufficient KB Match'}
              </span>
            </div>

            <div className="text-body-md text-on-surface whitespace-pre-wrap leading-relaxed">
              {result.answer}
            </div>

            {result.citations?.length > 0 && (
              <div className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-xs">
                <h3 className="font-label text-label-md text-on-surface">
                  Source Citations &amp; References
                </h3>
                <ul className="flex flex-col gap-1.5 text-body-sm">
                  {result.citations.map((c, idx) => (
                    <li
                      key={idx}
                      className="p-2 rounded bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{c.documentName}</strong> (Page {c.pageNumber || 1},{' '}
                        <span className="capitalize">{c.category?.replace(/_/g, ' ')}</span>)
                      </span>
                      {c.sourceUrl && (
                        <a
                          href={c.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline font-label text-label-sm"
                        >
                          Official Reference ↗
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-body-sm text-on-surface-variant border-t border-outline-variant pt-gutter-sm">
              {result.safetyNotice}
            </p>
          </section>
        )}
      </div>
    </CustomerLayout>
  );
};

export default FoodSafetyAdvisorPage;
