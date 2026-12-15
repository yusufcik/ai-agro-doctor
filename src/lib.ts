import { z } from "zod";

export const AnalysisSchema = z.object({
  is_plant: z.boolean(),
  image_quality: z.enum(["good", "acceptable", "poor"]),
  can_analyze: z.boolean(),
  short_summary: z.string().max(1000),
  observed_symptoms: z.array(z.string()),
  possible_causes: z.array(
    z.object({
      name: z.string(),
      confidence: z.enum(["low", "medium", "high"]),
      reason: z.string(),
    }),
  ),
  safe_checks: z.array(z.string()),
  safe_actions: z.array(z.string()),
  more_information_needed: z.array(z.string()),
  professional_help_recommended: z.boolean(),
  professional_help_reason: z.string(),
  limitations: z.array(z.string()),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export type Ctx = {
  plantName: string; // "unknown" bo'lishi mumkin
  plantPart?: string;
  symptoms: string[];
  duration?: string;
  watering?: string;
  environment?: string;
  region?: string;
  notes?: string;
};

export type Prepared = { base64: string; mime: string; thumb: string };
export type Saved = { id: string; createdAt: number; plantName: string; thumb: string; result: Analysis };

export class AppError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
export const MAX_BYTES = 8 * 1024 * 1024;
const MIN_SIDE = 256;

export const PARTS = ["Barg", "Poya", "Ildiz atrofi", "Meva", "Butun o'simlik", "Bilmayman"];
export const SYMPTOMS = ["Sarg'ayish", "Dog'lar", "Qurish", "So'lish", "Teshiklar", "Mog'orga o'xshash qatlam", "O'sish sekinlashishi", "Boshqa"];
export const DURATIONS = ["Bugun payqadim", "2-3 kundan beri", "Taxminan 1 haftadan beri", "2 haftadan ko'proq", "Bilmayman"];
export const WATERINGS = ["Odatdagidek", "Ko'paygan", "Kamaygan", "Bilmayman"];
export const ENVIRONMENTS = ["Ochiq dala", "Issiqxona", "Uy", "Bog'", "Boshqa"];

function toCanvas(bmp: ImageBitmap, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

/** Faylni tekshiradi, kichraytiradi va qayta kodlaydi (EXIF/GPS olib tashlanadi). */
export async function prepareImage(file: File): Promise<Prepared> {
  if (!ALLOWED.includes(file.type))
    throw new AppError("BAD_TYPE", "Faqat JPEG, PNG yoki WebP rasm yuklash mumkin.");
  if (file.size > MAX_BYTES)
    throw new AppError("TOO_LARGE", "Rasm juda katta. 8 MB dan kichik rasm tanlang.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new AppError("NOT_IMAGE", "Fayl rasm sifatida ochilmadi. Boshqa rasm tanlang.");
  }
  if (Math.min(bmp.width, bmp.height) < MIN_SIDE)
    throw new AppError("TOO_SMALL", "Rasm juda kichik. Kamida 256x256 piksel bo'lsin.");
  const full = toCanvas(bmp, 1280).toDataURL("image/jpeg", 0.85);
  const thumb = toCanvas(bmp, 160).toDataURL("image/jpeg", 0.6);
  bmp.close();
  return { base64: full.split(",")[1], mime: "image/jpeg", thumb };
}

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");

export async function analyze(img: Prepared, context: Ctx): Promise<Analysis> {
  if (!API_URL)
    throw new AppError("NOT_CONFIGURED", "AI xizmati hali sozlanmagan. Iltimos, keyinroq urinib ko'ring.");
  if (!navigator.onLine)
    throw new AppError("OFFLINE", "Internet aloqasi yo'q. Ulanishni tekshirib, qayta urinib ko'ring.");

  let res: Response;
  try {
    res = await fetch(`${API_URL}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: img.base64, mimeType: img.mime, context }),
      signal: AbortSignal.timeout(50_000),
    });
  } catch {
    throw new AppError("NETWORK", "Serverga ulanib bo'lmadi yoki javob kechikdi. Qayta urinib ko'ring.");
  }
  if (res.status === 429)
    throw new AppError("RATE_LIMIT", "So'rovlar limiti tugadi. Bir necha daqiqadan so'ng qayta urinib ko'ring.");
  if (res.status === 503)
    throw new AppError("UNAVAILABLE", "AI xizmati hozir mavjud emas yoki sozlanmagan.");
  if (!res.ok) throw new AppError("SERVER", "Tahlilni yakunlab bo'lmadi. Qayta urinib ko'ring.");

  const parsed = AnalysisSchema.safeParse((await res.json().catch(() => null))?.analysis);
  if (!parsed.success)
    throw new AppError("BAD_RESPONSE", "Tahlilni yakunlab bo'lmadi, qayta urinib ko'ring.");
  const a = parsed.data;
  if (!a.is_plant || !a.can_analyze) a.possible_causes = []; // o'simlik aniqlanmasa tashxis ko'rsatilmaydi
  return a;
}

const KEY = "agro-doctor-history-v1";

export function loadHistory(): Saved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw)
      ? raw.filter((x) => x && AnalysisSchema.safeParse(x.result).success)
      : [];
  } catch {
    return [];
  }
}

export function saveHistory(list: Saved[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* xotira to'lgan bo'lishi mumkin */
  }
}
