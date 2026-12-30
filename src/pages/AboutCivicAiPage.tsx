import { CheckCircle2, Cpu, Database, Lock, MapPin, Server } from 'lucide-react';
import { WorkspaceShell } from '../components/WorkspaceShell';
import { ML_MODULES_REGISTRY } from '../ml';

interface AboutCivicAiPageProps {
  onNavigate: (path: string) => void;
}

const FIRESTORE_COLLECTIONS = [
  'users (owner-only citizen profiles)',
  'admins (verified authority UID whitelist)',
  'departments (municipal divisions)',
  'officers (field officer roster)',
  'complaints (core civic grievance records)',
  'complaints/{id}/updates (status timeline log)',
  'complaintMedia (compressed before & after evidence fallback)',
  'ai_analysis (persisted Gemini Vision inspection logs)',
  'duplicate_candidates (gemini-embedding-2 flagged pairs)',
  'notifications (per-citizen status & submission alerts)',
  'authority_audit_logs (immutable authority action trail)',
];

const FEATURE_MATRIX = [
  { area: 'Citizen Auth (Google + Email/Password)', status: 'Live (Email/Pass needs Console toggle)' },
  { area: '7 Civic Categories incl. Street Lighting', status: 'Live' },
  { area: 'Gemini Multilingual Chat & Drafting (EN/TE)', status: 'Live via server proxy' },
  { area: 'Gemini Multimodal Image Classification', status: 'Live (POST /api/ai/analyze-image)' },
  { area: 'Hybrid Duplicate Detection (Embeddings + Haversine)', status: 'Live (POST /api/ai/check-duplicates)' },
  { area: 'Google Maps Pin Picker & Multi-Marker Map', status: 'Live (Reverse geocode awaits server key)' },
  { area: 'Notifications, Profile, Edit/Cancel while Submitted', status: 'Live' },
  { area: 'Departments, Officers, Duplicate Queue, Audit Logs', status: 'Live' },
  { area: 'Before & After Resolution Evidence Viewer', status: 'Live (Manual inspection)' },
  { area: 'Analytics Charts + Avg Resolution Time + CSV Export', status: 'Live' },
  { area: 'Custom-Trained YOLOv11n Bounding-Box Service', status: 'Service ready (Awaiting best.pt + YOLO_SERVICE_URL)' },
  { area: 'Supervised XGBoost/LightGBM Severity Classifier', status: 'Planned (Awaits SLA dataset)' },
  { area: 'CLIP Visual Image Embedding Deduplication', status: 'Planned (Vector DB)' },
  { area: 'Automated SSIM / Siamese Before-After Verifier', status: 'Planned' },
];

export function AboutCivicAiPage({ onNavigate }: AboutCivicAiPageProps) {
  return (
    <WorkspaceShell
      route={{ page: 'about' }}
      onNavigate={onNavigate}
      breadcrumb="Platform / Project Documentation & ML Roadmap"
      title="About CivicAI"
    >
      <div className="space-y-8">
        {/* Project Overview & Problem Statement */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold text-blue-700 tracking-wide mb-2">
              B.Tech AI &amp; Machine Learning Final-Year Major Project
            </p>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-3">
              CivicAI — AI-Powered Smart Civic Issue Reporting, Detection &amp; Management
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
              CivicAI bridges the accountability gap between residents reporting everyday urban
              infrastructure problems and municipal departments responsible for resolving them. It
              pairs role-based Firebase Firestore persistence, Google Maps pin selection, live
              Gemini multimodal analysis, and embedding-based duplicate detection—while staying
              transparent about which modules run live versus which remain planned ML extensions.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5 pt-6 border-t border-slate-100 text-xs leading-relaxed">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Problem Statement</h3>
              <p className="text-slate-600">
                Manual grievance portals suffer from vague descriptions, uncategorized tickets,
                duplicate submissions for the same defect, lack of photographic proof, and poor
                citizen visibility after filing.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Objectives</h3>
              <p className="text-slate-600">
                Enable fast photo-assisted reporting in English and Telugu, pin exact GPS locations,
                flag likely duplicates before triage, enforce immutable authority audit logs, and
                provide data-driven analytics.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1.5">Expected Impact</h3>
              <p className="text-slate-600">
                Reduced duplicate workload for field engineers, clearer citizen evidence, faster
                routing across municipal divisions, and verifiable before-and-after repair closures.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-100">
            {[
              { icon: CheckCircle2, label: 'AI Live Modules', value: 'Chat, Drafting, Vision, Embeddings' },
              { icon: Database, label: 'Database', value: '11 Firestore Collections + Indexes' },
              { icon: Server, label: 'Backend', value: 'Node.js Express + Rate Limiting' },
              { icon: Lock, label: 'Security', value: 'Server-side AI keys & RBAC rules' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Icon className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    <span>{item.label}</span>
                  </div>
                  <p className="text-xs text-slate-600">{item.value}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* System Architecture & Workflow */}
        <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 mb-1">System Architecture &amp; Workflow</h3>
            <p className="text-xs text-slate-500">
              End-to-end separation of concerns across React UI, Express proxy, Firebase Cloud, and ML roadmap services.
            </p>
          </div>
          <div className="grid md:grid-cols-4 gap-4 text-xs">
            {[
              {
                step: '01. React + Tailwind UI',
                items: ['Citizen & Authority Consoles', 'Google Maps Pin Picker', 'Before/After Photo Viewer'],
              },
              {
                step: '02. Node.js Express Proxy',
                items: ['POST /api/ai/chat & /assist', 'POST /api/ai/analyze-image', 'POST /api/ml/detect-road-damage'],
              },
              {
                step: '03. Firebase Cloud',
                items: ['Auth (Google + Email/Password)', 'Firestore + Storage Rules', 'Immutable Audit Trail'],
              },
              {
                step: '04. ML Services',
                items: ['YOLOv11n FastAPI (awaits best.pt)', 'XGBoost Severity (planned)', 'CLIP Vector & SSIM (planned)'],
              },
            ].map((col) => (
              <div key={col.step} className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                <p className="font-semibold text-slate-900 mb-2">{col.step}</p>
                <ul className="space-y-1.5 text-slate-600">
                  {col.items.map((it) => (
                    <li key={it}>· {it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h4 className="text-sm font-semibold text-slate-900 mb-3">
              Database Architecture (11 Firestore Collections)
            </h4>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-700 font-mono">
              {FIRESTORE_COLLECTIONS.map((col) => (
                <div key={col} className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200">
                  {col}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Implemented vs Planned Matrix */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Implemented vs. Planned Feature Matrix
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Honest engineering status for project evaluation and viva review
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                  <th className="py-3 px-6">Capability</th>
                  <th className="py-3 px-6">Current Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {FEATURE_MATRIX.map((row) => (
                  <tr key={row.area}>
                    <td className="py-2.5 px-6 font-medium text-slate-900">{row.area}</td>
                    <td
                      className={`py-2.5 px-6 font-semibold ${
                        row.status.startsWith('Live') ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4 Modular ML Integration Blueprints */}
        <section className="space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="w-5 h-5 text-slate-800" aria-hidden="true" />
              <h3 className="text-xl font-bold text-slate-900 tracking-tight">
                AI / ML Methodology &amp; Modular Blueprints
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              Live Gemini Vision classification and <span className="font-mono text-xs">gemini-embedding-2</span>{' '}
              duplicate detection execute server-side today, while custom-trained ML models remain
              cleanly separated inside <span className="font-mono text-xs">src/ml/index.ts</span>.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {ML_MODULES_REGISTRY.map((mod) => (
              <article key={mod.id} className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
                <div>
                  <p
                    className={`text-[11px] font-semibold mb-1 ${
                      mod.implementationStatus === 'not_implemented'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {mod.statusLabel}
                  </p>
                  <h4 className="text-base font-bold text-slate-900">{mod.title}</h4>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{mod.purpose}</p>
                </div>

                <div className="space-y-3 text-xs pt-3 border-t border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Models</p>
                    <ul className="space-y-0.5 text-slate-600">
                      {mod.recommendedModels.map((m) => (
                        <li key={m}>· {m}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Datasets</p>
                    <ul className="space-y-0.5 text-slate-600">
                      {mod.recommendedDatasets.map((d) => (
                        <li key={d}>· {d}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="font-semibold text-slate-800 mb-1">APIs &amp; Infrastructure</p>
                    <ul className="space-y-0.5 text-slate-600">
                      {mod.requiredApisOrInfra.map((a) => (
                        <li key={a}>· {a}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-auto pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                  <p>
                    Contract: <span className="font-mono text-slate-800">{mod.expectedEndpoint}</span>
                  </p>
                  <p>
                    Module: <span className="font-mono text-slate-800">{mod.modulePath}</span>
                  </p>
                  <p className="pt-1 text-slate-600 italic">{mod.notes}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Limitations & Maps Notice */}
        <section className="bg-slate-50 border border-slate-200 rounded-lg p-6 text-xs text-slate-600 space-y-3">
          <p className="font-semibold text-slate-900">Known Limitations</p>
          <p className="leading-relaxed">
            Because this project runs on a Starter Tier Firebase environment, privileged backend
            Admin SDK mutations are replaced by strict client-side Firestore/Storage security rules.
            Multimodal LLM image inspection does not output calibrated probabilities or bounding
            boxes. Cross-citizen duplicate matching requires authority scope due to citizen privacy
            isolation rules.
          </p>
          <div className="flex items-start gap-2.5 pt-2 border-t border-slate-200">
            <MapPin className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Location pinning uses Google Maps Platform JavaScript API (
              <span className="font-mono">@vis.gl/react-google-maps</span>). GPS coordinates are
              only requested when a citizen clicks &ldquo;Use GPS&rdquo;. No Google Maps content is
              used to train machine learning models.
            </p>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
