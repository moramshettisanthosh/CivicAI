import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  calculateHaversineDistanceMeters,
  computeHybridDuplicateScore,
  cosineSimilarity,
} from './src/lib/similarity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-helium';
const EMBEDDING_MODEL = 'gemini-embedding-2';

const CATEGORIES = [
  'Road Potholes',
  'Garbage Accumulation',
  'Water Leakage',
  'Damaged Roads',
  'Drainage Problems',
  'Street Lighting',
  'Other Infrastructure',
] as const;

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'] as const;

// Simple in-memory sliding-window rate limiter for AI endpoints (35 req/min/IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (entry.count >= 35) {
    res.status(429).json({
      error: 'Too many AI requests. Please wait a minute before trying again.',
    });
    return;
  }
  entry.count += 1;
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('401') ||
    raw.includes('403')
  ) {
    return {
      status: 502,
      message: 'The Gemini API key is invalid or unauthorized. Please check Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach Gemini right now. Please try again in a few moments.',
  };
}

const complaintSummarySchema = z.object({
  complaintCode: z.string().max(30),
  title: z.string().max(160),
  category: z.string().max(64),
  severity: z.string().max(24),
  status: z.string().max(32),
  department: z.string().max(100),
  locationText: z.string().max(240),
  isSampleData: z.boolean().optional(),
});

const chatRequestSchema = z.object({
  message: z.string().min(1).max(1500),
  language: z.enum(['en', 'te']).default('en'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(2000),
      }),
    )
    .max(12)
    .default([]),
  complaintsContext: z.array(complaintSummarySchema).max(25).default([]),
});

const assistRequestSchema = z.object({
  notes: z.string().min(5).max(1200),
  language: z.enum(['en', 'te']).default('en'),
  locationText: z.string().max(240).optional(),
});

const analyzeImageSchema = z.object({
  imageDataUrl: z
    .string()
    .min(64)
    .max(2_500_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
  language: z.enum(['en', 'te']).default('en'),
});

const detectRoadDamageSchema = z.object({
  imageDataUrl: z
    .string()
    .min(64)
    .max(2_800_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
  confidenceThreshold: z.number().min(0.05).max(0.95).optional(),
});

const yoloBboxSchema = z.object({
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
});

const yoloUpstreamResponseSchema = z.object({
  status: z.literal('ok'),
  image_width: z.number().positive(),
  image_height: z.number().positive(),
  inference_time_ms: z.number().nonnegative(),
  confidence_threshold: z.number(),
  iou_threshold: z.number(),
  detection_count: z.number().int().nonnegative(),
  detections: z.array(
    z.object({
      class_id: z.number().int().nonnegative(),
      class_name: z.string().min(1).max(120),
      confidence: z.number().min(0).max(1),
      bbox: yoloBboxSchema,
      bbox_normalized: yoloBboxSchema,
    }),
  ),
  model_info: z.object({
    model_file: z.string(),
    architecture: z.string(),
    image_size: z.number().int().positive(),
    num_classes: z.number().int().nullable(),
    classes: z.array(z.object({ id: z.number().int(), name: z.string() })),
    training_metadata: z.record(z.string(), z.unknown()).optional(),
  }),
});

function getYoloServiceUrl(): string | null {
  const raw = process.env.YOLO_SERVICE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

const duplicateCheckSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  category: z.string().min(2).max(64),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  candidates: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        complaintCode: z.string().min(4).max(32),
        title: z.string().max(160),
        description: z.string().max(2000),
        category: z.string().max(64),
        locationText: z.string().max(240),
        status: z.string().max(32),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
      }),
    )
    .max(25),
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', async (_req: Request, res: Response) => {
  const yoloBaseUrl = getYoloServiceUrl();
  let yoloStatus: {
    configured: boolean;
    reachable: boolean;
    modelLoaded: boolean;
    status: 'ok' | 'model_missing' | 'unreachable' | 'not_configured';
    modelFile?: string;
    numClasses?: number | null;
    error?: string | null;
  };

  if (!yoloBaseUrl) {
    yoloStatus = {
      configured: false,
      reachable: false,
      modelLoaded: false,
      status: 'not_configured',
      error: 'YOLO_SERVICE_URL is not configured in server environment variables.',
    };
  } else {
    try {
      const probe = await fetch(`${yoloBaseUrl}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });
      if (!probe.ok) {
        yoloStatus = {
          configured: true,
          reachable: false,
          modelLoaded: false,
          status: 'unreachable',
          error: `YOLOv11 health probe returned HTTP ${probe.status}.`,
        };
      } else {
        const data = (await probe.json()) as {
          status?: string;
          model_loaded?: boolean;
          model_file?: string;
          num_classes?: number | null;
          error?: string | null;
        };
        const loaded = Boolean(data.model_loaded);
        yoloStatus = {
          configured: true,
          reachable: true,
          modelLoaded: loaded,
          status: loaded ? 'ok' : 'model_missing',
          modelFile: data.model_file,
          numClasses: typeof data.num_classes === 'number' ? data.num_classes : null,
          error: data.error ?? null,
        };
      }
    } catch {
      yoloStatus = {
        configured: true,
        reachable: false,
        modelLoaded: false,
        status: 'unreachable',
        error: 'Unable to reach YOLOv11 FastAPI service (it may be offline or waking up).',
      };
    }
  }

  res.json({
    status: 'ok',
    geminiConfigured: Boolean(getGeminiClient()),
    reverseGeocodingConfigured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()),
    yolo: yoloStatus,
    models: {
      chatAndVision: GEMINI_MODEL,
      embeddings: EMBEDDING_MODEL,
      roadDamageDetector: 'YOLOv11n (best.pt, external FastAPI)',
    },
  });
});

app.get('/api/maps/reverse-geocode', async (req: Request, res: Response) => {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim();
  if (!apiKey) {
    res.json({
      configured: false,
      address: null,
      message: 'Reverse geocoding awaiting GOOGLE_MAPS_SERVER_API_KEY in server environment.',
    });
    return;
  }

  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    return;
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(
      `${lat},${lng}`,
    )}&key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    if (!response.ok) {
      res.status(502).json({ error: 'Geocoding API returned an unexpected status.' });
      return;
    }
    const payload = (await response.json()) as {
      status?: string;
      results?: Array<{ formatted_address?: string }>;
    };
    const address = payload.results?.[0]?.formatted_address || null;
    res.json({
      configured: true,
      address,
      status: payload.status || 'UNKNOWN',
    });
  } catch (err) {
    console.error('Reverse geocode error:', err);
    res.status(502).json({ error: 'Unable to complete reverse geocoding right now.' });
  }
});

app.post('/api/ai/chat', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured on the server yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { message, language, history, complaintsContext } = parsed.data;
  const languageDirective =
    language === 'te'
      ? 'Respond primarily in natural, respectful Telugu (తెలుగు). Keep exact Complaint IDs (e.g., CIV-2026-XXXX) and official category labels in English where helpful.'
      : 'Respond in clear, concise, respectful English suitable for a municipal civic portal.';

  const contextBlock =
    complaintsContext.length > 0
      ? `\n\nAuthenticated citizen's actual complaints on record (DO NOT invent any IDs or statuses not listed here):\n${complaintsContext
          .map(
            (c) =>
              `- ${c.complaintCode} | Title: ${c.title} | Category: ${c.category} | Severity: ${c.severity} | Status: ${c.status} | Department: ${c.department} | Location: ${c.locationText}${c.isSampleData ? ' [SAMPLE RECORD]' : ''}`,
          )
          .join('\n')}`
      : '\n\nNo complaints are currently attached for this user session. If they ask about a specific complaint ID, politely ask them to sign in or check My Complaints.';

  const systemInstruction = `You are the CivicAI Assistant for a municipal civic issue management system (B.Tech AI & ML major project).
Your duties:
1. Help citizens describe civic issues clearly across all 7 categories: ${CATEGORIES.join(', ')}.
2. Explain the CivicAI submission process step-by-step (Sign in -> Submit Complaint -> Upload photo & run AI image analysis -> Pin location on Google Maps -> Receive CIV-YYYY-XXXX tracking ID -> Track status: Submitted, Under Review, Verified, Assigned, In Progress, Resolved, Rejected).
3. Answer complaint-status questions strictly from the provided authenticated complaints context. Never fabricate tracking IDs, dates, or official remarks.
4. Never claim a complaint has been submitted unless the user already completed submission in the app database.
5. Be honest about AI modules: Gemini multimodal image analysis and gemini-embedding-2 hybrid duplicate detection are live via server APIs, whereas a custom-trained YOLOv11 Python service and automated before/after SSIM verification remain modular integration points.
${languageDirective}${contextBlock}`;

  try {
    const conversationText = [
      ...history.map((h) => `${h.role === 'user' ? 'Citizen' : 'CivicAI Assistant'}: ${h.text}`),
      `Citizen: ${message}`,
    ].join('\n\n');

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: systemInstruction,
      input: conversationText,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            suggestedCategory: { type: 'string' },
            suggestedSeverity: { type: 'string' },
            draftTitle: { type: 'string' },
            draftDescription: { type: 'string' },
          },
          required: ['reply', 'suggestedCategory', 'suggestedSeverity', 'draftTitle', 'draftDescription'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      return;
    }

    const result = JSON.parse(rawText) as {
      reply: string;
      suggestedCategory: string;
      suggestedSeverity: string;
      draftTitle: string;
      draftDescription: string;
    };

    const validCategory = CATEGORIES.includes(result.suggestedCategory as (typeof CATEGORIES)[number])
      ? result.suggestedCategory
      : undefined;
    const validSeverity = SEVERITIES.includes(result.suggestedSeverity as (typeof SEVERITIES)[number])
      ? result.suggestedSeverity
      : undefined;

    res.json({
      reply: result.reply,
      suggestedCategory: validCategory,
      suggestedSeverity: validSeverity,
      draftTitle: result.draftTitle || undefined,
      draftDescription: result.draftDescription || undefined,
    });
  } catch (error) {
    console.error('Gemini /api/ai/chat error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/assist', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = assistRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide at least 5 characters describing the issue.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured on the server yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { notes, language, locationText } = parsed.data;
  const langRule =
    language === 'te'
      ? 'Keep title and description in crisp municipal English; write the rationale summary in Telugu (తెలుగు).'
      : 'Write the title, description, and rationale in clear, formal municipal English.';

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: `You help citizens turn brief notes about a public infrastructure issue into a clear municipal complaint.
Choose category strictly from: ${CATEGORIES.join(', ')}.
Choose urgency strictly from: ${SEVERITIES.join(', ')}.
${langRule}
Do not invent measurements, dates, or landmarks absent from the citizen's notes.`,
      input: `Citizen notes: ${notes}\nLocation (optional): ${locationText || 'Not specified yet'}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            category: { type: 'string' },
            severity: { type: 'string' },
            description: { type: 'string' },
            rationale: { type: 'string' },
          },
          required: ['title', 'category', 'severity', 'description', 'rationale'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    const result = JSON.parse(rawText) as {
      title: string;
      category: string;
      severity: string;
      description: string;
      rationale: string;
    };

    res.json({
      title: result.title.slice(0, 140),
      category: CATEGORIES.includes(result.category as (typeof CATEGORIES)[number])
        ? result.category
        : 'Other Infrastructure',
      severity: SEVERITIES.includes(result.severity as (typeof SEVERITIES)[number])
        ? result.severity
        : 'Medium',
      description: result.description.slice(0, 2000),
      rationale: result.rationale.slice(0, 400),
    });
  } catch (error) {
    console.error('Gemini /api/ai/assist error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Real Multimodal Civic Issue Image Classification via Gemini Interactions API
app.post('/api/ai/analyze-image', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = analyzeImageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid JPG, PNG, or WebP photograph under size limits.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured on the server yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const { imageDataUrl, language } = parsed.data;
  const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Malformed image data URL.' });
    return;
  }

  const [, mimeType, base64Data] = match;
  const explainLang =
    language === 'te'
      ? 'Write the explanation in clear Telugu (తెలుగు), and keep suggestedTitle and suggestedDescription in clear municipal English.'
      : 'Write explanation, suggestedTitle, and suggestedDescription in clear, factual municipal English.';

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: `You are a municipal civic infrastructure image analyst.
Inspect the attached photograph strictly and honestly.
Allowed categories: ${CATEGORIES.join(', ')}, or "Uncertain".
Rules:
1. If the photo does NOT show a public infrastructure / civic maintenance issue (e.g., selfie, pet, screenshot, indoor object), set isCivicIssue=false and predictedCategory="Uncertain".
2. If the photo is too blurry, dark, or obstructed to determine the issue reliably, set isBlurryOrUnclear=true and predictedCategory="Uncertain".
3. Never invent street names, ward numbers, or hidden damage not visible in the photograph.
4. Suggest a practical urgency level from: ${SEVERITIES.join(', ')} based strictly on visible safety risk.
5. ${explainLang}`,
      input: [
        {
          type: 'image',
          mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
          data: base64Data,
        },
        {
          type: 'text',
          text: 'Classify the civic infrastructure issue visible in this photograph and draft a concise complaint title and description.',
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isCivicIssue: { type: 'boolean' },
            isBlurryOrUnclear: { type: 'boolean' },
            predictedCategory: { type: 'string' },
            suggestedUrgency: { type: 'string' },
            explanation: { type: 'string' },
            suggestedTitle: { type: 'string' },
            suggestedDescription: { type: 'string' },
          },
          required: [
            'isCivicIssue',
            'isBlurryOrUnclear',
            'predictedCategory',
            'suggestedUrgency',
            'explanation',
            'suggestedTitle',
            'suggestedDescription',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty image analysis.' });
      return;
    }

    const result = JSON.parse(rawText) as {
      isCivicIssue: boolean;
      isBlurryOrUnclear: boolean;
      predictedCategory: string;
      suggestedUrgency: string;
      explanation: string;
      suggestedTitle: string;
      suggestedDescription: string;
    };

    const allowedCat = [...CATEGORIES, 'Uncertain'];
    const safeCategory = allowedCat.includes(result.predictedCategory)
      ? result.predictedCategory
      : 'Uncertain';
    const safeUrgency = SEVERITIES.includes(result.suggestedUrgency as (typeof SEVERITIES)[number])
      ? result.suggestedUrgency
      : 'Medium';

    res.json({
      isCivicIssue: Boolean(result.isCivicIssue),
      isBlurryOrUnclear: Boolean(result.isBlurryOrUnclear),
      predictedCategory: safeCategory,
      suggestedUrgency: safeUrgency,
      explanation: result.explanation.slice(0, 1000),
      suggestedTitle: result.suggestedTitle.slice(0, 140),
      suggestedDescription: result.suggestedDescription.slice(0, 2000),
      modelName: GEMINI_MODEL,
      confidenceNote:
        'Calibrated numeric confidence is omitted because multimodal LLM responses do not provide softmax class probabilities.',
      analyzedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Gemini /api/ai/analyze-image error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Real Embedding-Based Hybrid Duplicate Detection (gemini-embedding-2 + cosine similarity + Haversine)
app.post('/api/ai/check-duplicates', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = duplicateCheckSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid duplicate check payload.' });
    return;
  }

  const { title, description, category, latitude, longitude, candidates } = parsed.data;
  if (candidates.length === 0) {
    res.json({
      modelName: EMBEDDING_MODEL,
      matches: [],
      method: 'Haversine GPS + gemini-embedding-2 cosine similarity',
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured on the server yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    // Pre-filter candidates by GPS when available so embedding comparison scales efficiently
    const preFiltered = candidates.filter((cand) => {
      if (
        typeof latitude === 'number' &&
        typeof longitude === 'number' &&
        typeof cand.latitude === 'number' &&
        typeof cand.longitude === 'number'
      ) {
        return calculateHaversineDistanceMeters(latitude, longitude, cand.latitude, cand.longitude) <= 2500;
      }
      return true;
    });

    if (preFiltered.length === 0) {
      res.json({
        modelName: EMBEDDING_MODEL,
        matches: [],
        method: 'Haversine GPS pre-filter (0 candidates within 2.5 km)',
      });
      return;
    }

    const queryText = `${category}: ${title}. ${description}`.slice(0, 1500);
    const candidateTexts = preFiltered.map((c) => `${c.category}: ${c.title}. ${c.description}`.slice(0, 1500));

    const embedResult = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: [queryText, ...candidateTexts],
    });

    const vectors = embedResult.embeddings || [];
    const queryVec = vectors[0]?.values || [];
    if (queryVec.length === 0) {
      res.status(502).json({ error: 'Embedding model returned empty vectors.' });
      return;
    }

    const matches = preFiltered
      .map((cand, idx) => {
        const candVec = vectors[idx + 1]?.values || [];
        const textSimilarity = cosineSimilarity(queryVec, candVec);
        const distanceMeters =
          typeof latitude === 'number' &&
          typeof longitude === 'number' &&
          typeof cand.latitude === 'number' &&
          typeof cand.longitude === 'number'
            ? calculateHaversineDistanceMeters(latitude, longitude, cand.latitude, cand.longitude)
            : undefined;

        const { combinedScore, reasonParts } = computeHybridDuplicateScore({
          textSimilarity,
          distanceMeters,
          sameCategory: cand.category === category,
          sameStatusOpen: cand.status !== 'Resolved' && cand.status !== 'Rejected',
        });

        return {
          candidateComplaintId: cand.id,
          candidateComplaintCode: cand.complaintCode,
          candidateTitle: cand.title,
          candidateCategory: cand.category,
          candidateLocation: cand.locationText,
          candidateStatus: cand.status,
          distanceMeters,
          textSimilarity,
          combinedScore,
          reason:
            reasonParts.length > 0
              ? reasonParts.join(' · ')
              : `Semantic similarity ${(textSimilarity * 100).toFixed(1)}%`,
        };
      })
      .filter((m) => m.combinedScore >= 0.52)
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, 5);

    res.json({
      modelName: EMBEDDING_MODEL,
      method: 'Haversine GPS pre-filter + gemini-embedding-2 cosine similarity + category match',
      matches,
    });
  } catch (error) {
    console.error('Gemini /api/ai/check-duplicates error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Secure proxy to external Python FastAPI YOLOv11n Road Damage Detection service
app.post('/api/ml/detect-road-damage', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = detectRoadDamageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please provide a valid JPG, PNG, or WebP photograph within size limits.',
    });
    return;
  }

  const yoloBaseUrl = getYoloServiceUrl();
  if (!yoloBaseUrl) {
    res.status(503).json({
      error:
        'YOLOv11 road damage service is not connected yet. Deploy yolo-service with best.pt and set YOLO_SERVICE_URL on the server. You can still use Gemini AI photo analysis.',
      code: 'YOLO_NOT_CONFIGURED',
    });
    return;
  }

  const match = parsed.data.imageDataUrl.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/,
  );
  if (!match) {
    res.status(400).json({ error: 'Malformed image data URL.' });
    return;
  }

  const [, mimeType, base64Data] = match;
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const imageBuffer = Buffer.from(base64Data, 'base64');

  const formData = new FormData();
  formData.append('file', new Blob([imageBuffer], { type: mimeType }), `complaint.${ext}`);

  const confQuery =
    typeof parsed.data.confidenceThreshold === 'number'
      ? `?conf=${encodeURIComponent(parsed.data.confidenceThreshold.toFixed(2))}`
      : '';

  const headers: Record<string, string> = {};
  const yoloApiKey = process.env.YOLO_SERVICE_API_KEY?.trim();
  if (yoloApiKey) {
    headers['X-API-Key'] = yoloApiKey;
  }

  try {
    const upstream = await fetch(`${yoloBaseUrl}/predict${confQuery}`, {
      method: 'POST',
      headers,
      body: formData,
      signal: AbortSignal.timeout(25000),
    });

    if (!upstream.ok) {
      let detail = '';
      try {
        const errBody = (await upstream.json()) as { detail?: string };
        if (typeof errBody.detail === 'string') {
          detail = errBody.detail.slice(0, 300);
        }
      } catch {
        // Ignore non-JSON error body
      }

      if (upstream.status === 401 || upstream.status === 403) {
        res.status(502).json({
          error:
            'YOLOv11 service rejected authentication. Confirm YOLO_SERVICE_API_KEY matches YOLO_API_KEY in yolo-service.',
          code: 'YOLO_AUTH_FAILED',
        });
        return;
      }

      if (upstream.status === 503) {
        res.status(503).json({
          error:
            detail ||
            'YOLOv11 model weights (best.pt) are not loaded on the Python service yet. Upload best.pt and restart the service.',
          code: 'YOLO_MODEL_MISSING',
        });
        return;
      }

      res.status(502).json({
        error: detail || `YOLOv11 service returned an unexpected error (HTTP ${upstream.status}).`,
        code: 'YOLO_UPSTREAM_ERROR',
      });
      return;
    }

    const rawJson = await upstream.json();
    const validated = yoloUpstreamResponseSchema.safeParse(rawJson);
    if (!validated.success) {
      res.status(502).json({
        error: 'YOLOv11 service returned an unexpected response format.',
        code: 'YOLO_INVALID_RESPONSE',
      });
      return;
    }

    res.json(validated.data);
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    if (isTimeout) {
      res.status(504).json({
        error:
          'YOLOv11 detection timed out (the Python service may be waking up from sleep). Please try again in a few seconds.',
        code: 'YOLO_TIMEOUT',
      });
      return;
    }

    console.error('YOLOv11 /api/ml/detect-road-damage error:', error);
    res.status(503).json({
      error:
        'YOLOv11 service is currently unavailable. Confirm the Python FastAPI backend is running and YOLO_SERVICE_URL is reachable. Gemini AI analysis remains available.',
      code: 'YOLO_UNREACHABLE',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '..', 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicAI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CivicAI server:', err);
  process.exit(1);
});
