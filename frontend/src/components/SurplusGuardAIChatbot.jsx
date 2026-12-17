import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import aiService from '../services/aiService';
import { extractErrorMessage } from '../services/api';
import { startWebSpeechRecognition } from '../utils/webSpeech';

const SUGGESTED_BY_ROLE = {
  customer: [
    'How do I buy discounted surplus food and verify pickup?',
    'What is the cancellation policy for customer orders?',
    'What common food allergens must restaurants disclose?',
  ],
  restaurant: [
    'How do I create a discounted listing or free donation?',
    'What storage temperatures does FSSAI recommend for cooked food?',
    'How do I verify customer or NGO pickup OTPs?',
  ],
  ngo: [
    'How does a verified NGO request free food donations?',
    'What should an NGO inspect before collecting donated food?',
    'How does split donation allocation work?',
  ],
  admin: [
    'What guidelines govern SurplusGuard partner verification?',
    'What information must restaurants declare before listing food?',
  ],
  guest: [
    'How does SurplusGuard work?',
    'What is the difference between discounted food and free donations?',
    'How should cooked rice be stored safely?',
  ],
};

export const SurplusGuardAIChatbot = () => {
  const { user, isAuthenticated } = useAuth();
  const { language } = useLanguage();

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');

  const endRef = useRef(null);
  const role = user?.role || 'guest';
  const suggestions = SUGGESTED_BY_ROLE[role] || SUGGESTED_BY_ROLE.guest;

  useEffect(() => {
    setConversationId(null);
    setMessages([
      {
        sender: 'assistant',
        content: `Hello${user?.name ? `, ${user.name}` : ''}! I'm SurplusGuard AI (${role} assistant). Ask me about surplus meals, donations, order pickup, or FSSAI food safety guidance.`,
        citations: [],
      },
    ]);
  }, [user?._id, user?.name, role]);

  useEffect(() => {
    if (open && !minimized) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, minimized, loading]);

  const handleMicInput = async () => {
    setMicError('');
    const langMap = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };
    await startWebSpeechRecognition({
      lang: langMap[language] || 'en-IN',
      onStart: () => setListening(true),
      onResult: (transcript) => setInput((prev) => (prev ? `${prev} ${transcript}` : transcript)),
      onError: (msg) => setMicError(msg),
      onEnd: () => setListening(false),
    });
  };

  const sendMessage = async (textToSend) => {
    const trimmed = String(textToSend || '').trim();
    if (!trimmed || loading) return;

    const userMsg = { sender: 'user', content: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await aiService.chat({
        conversationId: isAuthenticated ? conversationId : undefined,
        message: trimmed,
        mode: 'assistant',
        language,
        history: !isAuthenticated ? messages.slice(-6) : undefined,
      });

      if (res.data?.conversation?._id) {
        setConversationId(res.data.conversation._id);
      }

      const assistantMsg = res.data?.assistantMessage;
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          content: assistantMsg?.content || 'No response received.',
          citations: assistantMsg?.citations || [],
          groundedInKnowledgeBase: assistantMsg?.groundedInKnowledgeBase,
        },
      ]);
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        'Unable to connect to the AI service. Please retry.'
      );
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          content: msg.toLowerCase().includes('api key not valid')
            ? 'Gemini authentication failed. Please check the server configuration.'
            : msg,
          citations: [],
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 z-40">
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setMinimized(false);
          }}
          aria-label="Open SurplusGuard AI Assistant"
          className="h-14 px-4 rounded-full bg-primary text-on-primary shadow-lg hover:bg-on-primary-container transition-all flex items-center gap-gutter-xs"
        >
          <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
            smart_toy
          </span>
          <span className="font-label text-label-md hidden sm:inline">SurplusGuard AI</span>
        </button>
      )}

      {open && (
        <section
          aria-label="SurplusGuard AI Chatbot"
          className="w-[calc(100vw-2rem)] sm:w-96 bg-surface border border-outline-variant rounded-xl shadow-xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="bg-primary text-on-primary px-gutter-md py-3 flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                smart_toy
              </span>
              <div>
                <h2 className="font-headline text-title-sm leading-tight">SurplusGuard AI</h2>
                <span className="text-label-sm opacity-90 capitalize">
                  {role} Assistant • RAG Grounded
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link
                to="/food-safety-advisor"
                title="Open Food Safety Advisor"
                className="p-1 rounded hover:bg-white/15 text-on-primary"
              >
                <span className="material-symbols-outlined text-title-md">health_and_safety</span>
              </Link>
              <button
                type="button"
                onClick={() => setMinimized((m) => !m)}
                aria-label={minimized ? 'Expand chat' : 'Minimize chat'}
                className="p-1 rounded hover:bg-white/15"
              >
                <span className="material-symbols-outlined text-title-md">
                  {minimized ? 'expand_less' : 'remove'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="p-1 rounded hover:bg-white/15"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>
          </div>

          {!minimized && (
            <>
              {/* Messages */}
              <div className="h-80 overflow-y-auto p-gutter-md flex flex-col gap-gutter-sm bg-background">
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-lg px-3 py-2 text-body-sm whitespace-pre-wrap ${
                        msg.sender === 'user'
                          ? 'bg-primary text-on-primary'
                          : msg.isError
                          ? 'bg-error-container text-on-error-container border border-error'
                          : 'bg-surface border border-outline-variant text-on-surface'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {msg.citations?.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 max-w-[90%]">
                        {msg.citations.map((c, cIdx) => (
                          <span
                            key={cIdx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container text-label-sm font-label"
                          >
                            <span className="material-symbols-outlined text-[12px]">menu_book</span>
                            {c.documentName} (p.{c.pageNumber || 1})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="self-start bg-surface border border-outline-variant rounded-lg px-3 py-2 text-body-sm text-on-surface-variant flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                    <span>Searching knowledge base...</span>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              {/* Suggested Questions */}
              <div className="px-gutter-sm py-2 bg-surface border-t border-outline-variant flex gap-1.5 overflow-x-auto">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(s)}
                    className="shrink-0 px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container text-label-sm font-label transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Input */}
              {micError && (
                <div className="px-gutter-sm py-1.5 bg-error-container/30 text-error text-label-sm">
                  {micError}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="p-gutter-sm bg-surface border-t border-outline-variant flex items-center gap-gutter-xs"
              >
                <button
                  type="button"
                  onClick={handleMicInput}
                  disabled={loading}
                  aria-label="Speak question via microphone"
                  title="Browser Web Speech Voice Input"
                  className={`w-9 h-9 rounded border flex items-center justify-center shrink-0 ${
                    listening
                      ? 'border-error bg-error-container text-on-error-container'
                      : 'border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md">
                    {listening ? 'graphic_eq' : 'mic'}
                  </span>
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask SurplusGuard AI..."
                  className="flex-1 rounded border border-outline-variant px-3 py-2 text-body-sm focus:border-primary focus:ring-primary"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Send message"
                  className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center hover:bg-on-primary-container disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-title-md">send</span>
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </div>
  );
};

export default SurplusGuardAIChatbot;
