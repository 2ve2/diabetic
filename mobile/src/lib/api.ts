import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';

/** 'unsupported' comes from the three-class model: the photo is not foot skin, ask for a retake. */
export type ResultKey = 'no_signs' | 'inconclusive' | 'attention' | 'unsupported';

export type Analysis = {
  result: ResultKey;
  label: string;
  probability: number;
};

export type AnalysisErrorCode = 'invalid_image' | 'image_too_large' | 'network' | 'timeout' | 'unknown';

export class AnalysisError extends Error {
  constructor(public code: AnalysisErrorCode) {
    super(code);
  }
}

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';
const TIMEOUT_MS = 30_000;

/** Send a JPEG to the analysis server. The server keeps nothing. */
export async function analyzeImage(uri: string): Promise<Analysis> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: new File(uri),
      signal: controller.signal,
    });
  } catch {
    throw new AnalysisError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const code = body?.error;
    if (code === 'invalid_image' || code === 'empty_body') throw new AnalysisError('invalid_image');
    if (code === 'image_too_large') throw new AnalysisError('image_too_large');
    throw new AnalysisError('unknown');
  }
  if (!body || !['no_signs', 'inconclusive', 'attention', 'unsupported'].includes(body.result)) {
    throw new AnalysisError('unknown');
  }
  return body as Analysis;
}
