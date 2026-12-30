import {
  ArrowRight,
  Building2,
  Droplets,
  Layers,
  MapPin,
  Route,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { SeverityLabel, StatusLabel } from '../components/StatusText';
import { GENERATED_IMAGES, SAMPLE_COMPLAINT_SEEDS, resolveSampleImageUrl } from '../lib/sampleData';
import { useAuth } from '../context/AuthContext';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

const CATEGORIES = [
  {
    title: 'Road Potholes',
    desc: 'Report hazardous craters, sunken patches, and cracked carriageways affecting commuters.',
    icon: Route,
  },
  {
    title: 'Garbage Accumulation',
    desc: 'Flag overflowing community bins, uncollected waste piles, and sanitation blind spots.',
    icon: Trash2,
  },
  {
    title: 'Water Leakage',
    desc: 'Alert municipal crews about burst feeder lines, valve leaks, and wasted potable water.',
    icon: Droplets,
  },
  {
    title: 'Damaged Roads',
    desc: 'Document eroded shoulders, loose gravel stretches, and unsafe pedestrian crossings.',
    icon: Wrench,
  },
  {
    title: 'Drainage Problems',
    desc: 'Report clogged stormwater grates, blocked culverts, and recurring street flooding.',
    icon: Layers,
  },
  {
    title: 'Other Infrastructure',
    desc: 'Cover broken streetlights, damaged footpaths, public signage, and civic utilities.',
    icon: MapPin,
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { user, isAdmin } = useAuth();
  const featuredSamples = SAMPLE_COMPLAINT_SEEDS.filter((s) => Boolean(s.sampleImageKey));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: [Wordmark] — [4 nav links] — [1 primary CTA] */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Building2 className="w-5 h-5 text-blue-700" aria-hidden="true" />
            <span>CivicAI</span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#samples" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Sample Reports
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/assistant')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/about')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              About CivicAI
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate(user ? '/dashboard' : '/login')}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? 'Open Dashboard' : 'Report Issue'}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-blue-700 tracking-wide mb-3">
                Municipal Issue Reporting &amp; AI Assistance
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] mb-5">
                Report public issues clearly. Track every step to resolution.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                CivicAI connects citizens and municipal departments through structured complaint tracking,
                AI photo inspection, embedding-based duplicate checks, GPS map pinning, and bilingual
                English &amp; Telugu Gemini guidance.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(user ? '/submit' : '/register')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Submit a Complaint</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(isAdmin ? '/authority' : '/authority/login')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <span>Authority Portal</span>
                </button>
              </div>

              <p className="text-xs text-slate-500 mt-5">
                B.Tech Artificial Intelligence &amp; Machine Learning Final-Year Major Project
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-[320px] sm:h-[400px] lg:h-full w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <SafeImage
                  src={GENERATED_IMAGES.hero}
                  alt="Modern city boulevard and municipal civic headquarters in morning daylight"
                  fallbackTitle="CivicAI Smart Municipal Infrastructure"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4-column Platform Capabilities Strip */}
        <section className="bg-slate-50 border-b border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">7</p>
              <p className="text-sm font-semibold text-slate-800 mt-1">Issue Categories</p>
              <p className="text-xs text-slate-600 mt-1">Roads, garbage, water, drainage, street lighting &amp; more</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">EN / తె</p>
              <p className="text-sm font-semibold text-slate-800 mt-1">Bilingual AI Assistant</p>
              <p className="text-xs text-slate-600 mt-1">Gemini chat, drafting &amp; image analysis in English &amp; Telugu</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">7 States</p>
              <p className="text-sm font-semibold text-slate-800 mt-1">Verified Workflow</p>
              <p className="text-xs text-slate-600 mt-1">Submitted through Verified &amp; Assigned to Resolved</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">Hybrid AI</p>
              <p className="text-sm font-semibold text-slate-800 mt-1">Duplicate Check</p>
              <p className="text-xs text-slate-600 mt-1">gemini-embedding-2 vectors + Haversine GPS distance</p>
            </div>
          </div>
        </section>

        {/* Numbered How It Works */}
        <section id="workflow" className="max-w-[1200px] mx-auto px-6 py-16">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Structured resolution from street report to sign-off
            </h2>
            <p className="text-base text-slate-600 mt-3 leading-relaxed">
              Every submission generates a unique tracking code, validates required evidence, and routes
              directly to the municipal authority management console.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                num: '01. Report & Pin Location',
                body: 'Citizens enter details, attach a compressed field photograph, and capture GPS coordinates or pick the exact spot on Google Maps.',
              },
              {
                num: '02. Bilingual AI Drafting',
                body: 'The Gemini assistant refines brief notes in English or Telugu into clear municipal descriptions and suggests the right issue category.',
              },
              {
                num: '03. Authority Triage & Track',
                body: 'Administrators filter by category, ward, severity, and status, assign departments, and post timestamped remarks synced to citizen timelines.',
              },
            ].map((step) => (
              <div key={step.num} className="bg-white border border-slate-200 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-3">{step.num}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Categories */}
        <section className="bg-white border-y border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 py-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Civic issues supported on CivicAI
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  Standardized categories ensure accurate department assignment and analytics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(user ? '/submit' : '/register')}
                className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                File a report now →
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div key={cat.title} className="flex items-start gap-4 pb-6 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-lg bg-slate-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{cat.title}</h3>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">{cat.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Clearly Labeled Sample Field Reports */}
        <section id="samples" className="max-w-[1200px] mx-auto px-6 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold text-amber-700 tracking-wide mb-1.5">
                Sample Demonstration Data · Not Live Citizen Records
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Example civic complaints
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Sign in to view your live complaints →
            </button>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {featuredSamples.map((sample) => (
              <article
                key={sample.complaintCode}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="h-48 w-full bg-slate-100 overflow-hidden">
                  <SafeImage
                    src={resolveSampleImageUrl(sample.sampleImageKey)}
                    alt={sample.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                    <span className="font-mono tabular-nums">{sample.complaintCode}</span>
                    <span>Sample Record</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 leading-snug mb-2">
                    {sample.title}
                  </h3>
                  <p className="text-xs text-slate-600 mb-4 line-clamp-2 flex-1">
                    {sample.description}
                  </p>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <SeverityLabel severity={sample.severity} />
                    <StatusLabel status={sample.status} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Authority Console Showcase */}
        <section className="bg-white border-t border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 py-16 grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <div className="h-[280px] sm:h-[340px] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <SafeImage
                  src={GENERATED_IMAGES.controlRoom}
                  alt="Municipal operations office reviewing infrastructure maps and complaints"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold text-emerald-700 tracking-wide mb-2">
                For Municipal Departments
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-4">
                Built for transparent administration and honest AI engineering
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                Administrators inspect spatial issue clusters on Google Maps, update ticket status with
                immutable remarks, and review analytics charts. Beyond the live Gemini assistant, CivicAI
                defines four modular ML integration interfaces clearly separated from deployed features.
              </p>
              <div className="flex flex-wrap gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Explore AI/ML Architecture
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/authority/login')}
                  className="px-5 py-2.5 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Authority Login
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-white font-semibold text-base">
              <Building2 className="w-4 h-4 text-blue-400" aria-hidden="true" />
              <span>CivicAI</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              AI-Powered Civic Issue Management System · B.Tech AI &amp; ML Final-Year Project
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-300">
            <button type="button" onClick={() => onNavigate('/register')} className="hover:text-white cursor-pointer">
              Citizen Registration
            </button>
            <button type="button" onClick={() => onNavigate('/login')} className="hover:text-white cursor-pointer">
              Citizen Login
            </button>
            <button type="button" onClick={() => onNavigate('/authority/login')} className="hover:text-white cursor-pointer">
              Authority Login
            </button>
            <button type="button" onClick={() => onNavigate('/assistant')} className="hover:text-white cursor-pointer">
              AI Assistant
            </button>
            <button type="button" onClick={() => onNavigate('/about')} className="hover:text-white cursor-pointer">
              About
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
