import { Assessment, migrateAssessment } from '../schema/assessment';

const SESSION_KEY = 'frame_idea_assessor_session_v1';
const MAX_JSON_BYTES = 5 * 1024 * 1024; // 5 MB safety limit

export function slugifyTitle(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 48) || 'untitled';
}

export function buildAssessmentFilename(title: string, date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `frame-assessment-${slugifyTitle(title)}-${yyyy}-${mm}-${dd}.json`;
}

export function downloadAssessmentJson(assessment: Assessment): void {
  const payload = JSON.stringify(assessment, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildAssessmentFilename(assessment.meta.title);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseAssessmentJsonString(rawText: string): Assessment {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  return migrateAssessment(parsed);
}

export async function parseAssessmentFile(file: File): Promise<Assessment> {
  if (file.size > MAX_JSON_BYTES) {
    throw new Error('File exceeds the 5 MB limit for saved assessments.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext && ext !== 'json') {
    throw new Error('Invalid file type. Please select a .json assessment file.');
  }
  const text = await file.text();
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();
  if (!trimmed.startsWith('{')) {
    throw new Error('The selected file does not contain a JSON object.');
  }
  return parseAssessmentJsonString(text);
}

export function saveToSessionStorage(assessment: Assessment): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(assessment));
  } catch {
    // Ignore quota/private-mode errors gracefully
  }
}

export function loadFromSessionStorage(): Assessment | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return parseAssessmentJsonString(raw);
  } catch {
    return null;
  }
}

export function clearSessionStorage(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
