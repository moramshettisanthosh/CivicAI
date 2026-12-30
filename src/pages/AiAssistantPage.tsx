import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Bot, Loader2, Send } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { useAuth } from '../context/AuthContext';
import { listMyComplaints } from '../lib/complaintsService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  type Complaint,
  type ComplaintCategory,
  type ComplaintSeverity,
  type LanguageCode,
} from '../types/civic';
import type { ComplaintDraftPrefill } from './SubmitComplaintPage';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedCategory?: ComplaintCategory;
  suggestedSeverity?: ComplaintSeverity;
  draftTitle?: string;
  draftDescription?: string;
}

interface AiAssistantPageProps {
  onNavigate: (path: string) => void;
  onApplyDraft: (draft: ComplaintDraftPrefill) => void;
}

const PROMPTS_EN = [
  'There is a large pothole near the bus stop damaging bikes. Help me write a complaint.',
  'How do I submit a complaint on CivicAI?',
  'What is the current status of my submitted complaints?',
  'A drinking water pipe burst on our street—which category should I choose?',
];

const PROMPTS_TE = [
  'మా వీధిలో పెద్ద గుంత ఉంది, వాహనాలకు ప్రమాదంగా మారింది. ఫిర్యాదు రాయడానికి సహాయం చేయండి.',
  'CivicAI లో ఫిర్యాదు ఎలా నమోదు చేయాలి?',
  'నా ఫిర్యాదుల ప్రస్తుత స్థితి ఏమిటి?',
  'త్రాగునీటి పైప్ పగిలి నీళ్లు వృధా అవుతున్నాయి, ఏ కేటగిరీ ఎంచుకోవాలి?',
];

export function AiAssistantPage({ onNavigate, onApplyDraft }: AiAssistantPageProps) {
  const { user, authReady, language, setLanguage } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        language === 'te'
          ? 'నమస్కారం! నేను CivicAI సహాయకుడిని. మీ ప్రజా సమస్యలను వివరించడం, సరైన కేటగిరీని ఎంచుకోవడం, ఫిర్యాదు విధానాన్ని తెలుసుకోవడం మరియు మీ ఫిర్యాదు స్థితిని తనిఖీ చేయడంలో సహాయం చేస్తాను.'
          : 'Hello! I am the CivicAI Assistant. I can help you describe public infrastructure issues, suggest the right complaint category, explain the submission process, and answer questions about your complaints in English or Telugu.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!authReady || !user) return;
    void listMyComplaints(user.uid)
      .then((items) => setComplaints(items))
      .catch(() => setComplaints([]));
  }, [authReady, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          history: messages
            .filter((m) => m.id !== 'welcome')
            .slice(-8)
            .map((m) => ({ role: m.role, text: m.text })),
          complaintsContext: complaints.slice(0, 20).map((c) => ({
            complaintCode: c.complaintCode,
            title: c.title,
            category: c.category,
            severity: c.severity,
            status: c.status,
            department: c.department,
            locationText: c.locationText,
            isSampleData: c.isSampleData,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini assistant encountered an error.');
      }

      const validCat = COMPLAINT_CATEGORIES.includes(data.suggestedCategory)
        ? (data.suggestedCategory as ComplaintCategory)
        : undefined;
      const validSev = COMPLAINT_SEVERITIES.includes(data.suggestedSeverity)
        ? (data.suggestedSeverity as ComplaintSeverity)
        : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: String(data.reply || ''),
          suggestedCategory: validCat,
          suggestedSeverity: validSev,
          draftTitle: data.draftTitle || undefined,
          draftDescription: data.draftDescription || undefined,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Gemini assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleLanguageChange = (next: LanguageCode) => {
    setLanguage(next);
  };

  const quickPrompts = language === 'te' ? PROMPTS_TE : PROMPTS_EN;

  return (
    <WorkspaceShell
      route={{ page: 'assistant' }}
      onNavigate={onNavigate}
      breadcrumb="CivicAI / Bilingual Gemini Assistant"
      title="AI Assistant"
      actionButton={
        <div
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200"
          role="group"
          aria-label="Assistant language"
        >
          <button
            type="button"
            onClick={() => handleLanguageChange('en')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => handleLanguageChange('te')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              language === 'te' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            తెలుగు
          </button>
        </div>
      }
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Chat Column */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col h-[calc(100vh-11rem)] min-h-[500px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <span className="text-sm font-semibold text-slate-900">
                CivicAI Gemini Assistant ({language === 'te' ? 'Telugu' : 'English'})
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              {user
                ? `${complaints.length} complaint${complaints.length === 1 ? '' : 's'} linked for status checks`
                : 'Sign in to check personal complaint status'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-900 border border-slate-200'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.role === 'assistant' &&
                  (msg.suggestedCategory || msg.draftTitle || msg.draftDescription) && (
                    <div className="mt-2 max-w-[85%] w-full bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-900">Suggested Complaint Draft</span>
                        {msg.suggestedCategory && <span>· {msg.suggestedCategory}</span>}
                        {msg.suggestedSeverity && <span>· {msg.suggestedSeverity} urgency</span>}
                      </div>
                      {msg.draftTitle && (
                        <p className="text-sm font-semibold text-slate-900">{msg.draftTitle}</p>
                      )}
                      {msg.draftDescription && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {msg.draftDescription}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onApplyDraft({
                            title: msg.draftTitle,
                            category: msg.suggestedCategory,
                            severity: msg.suggestedSeverity,
                            description: msg.draftDescription,
                          });
                          onNavigate(user ? '/submit' : '/login');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline pt-1 cursor-pointer"
                      >
                        <span>{user ? 'Use draft in Submit Complaint' : 'Sign in to submit this draft'}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" aria-hidden="true" />
                <span>Consulting Gemini server endpoint...</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            <div ref={endRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'మీ సమస్యను లేదా ఫిర్యాదు ID ను ఇక్కడ టైప్ చేయండి...'
                  : 'Describe a civic issue or ask about a complaint ID...'
              }
              className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>

        {/* Quick Prompts Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {language === 'te' ? 'త్వరిత ప్రశ్నలు' : 'Suggested Prompts'}
            </h2>
            <div className="space-y-2">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendMessage(prompt)}
                  className="w-full text-left p-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:border-blue-300 hover:bg-blue-50/50 transition-colors cursor-pointer disabled:opacity-60 leading-relaxed"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 text-xs text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-900 mb-1">Server-Side Gemini Security</p>
            All AI calls pass through the Node.js Express proxy route{' '}
            <span className="font-mono">/api/ai/chat</span> using server-side environment variables.
            API credentials are never exposed in frontend code.
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
