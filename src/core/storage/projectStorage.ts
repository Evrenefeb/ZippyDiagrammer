import {
  ProjectDocumentSchema,
  type ProjectDocument,
  type ProjectSummary,
} from '@/core/schema/project.schema';

const PROJECT_INDEX_KEY = 'zd:projects:index';
const PROJECT_ITEM_PREFIX = 'zd:projects:item:';
const ACTIVE_PROJECT_KEY = 'zd:projects:active-id';

function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readIndexIds(): string[] {
  const storage = getStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(PROJECT_INDEX_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

function writeIndexIds(ids: readonly string[]): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    const unique = Array.from(new Set(ids));
    storage.setItem(PROJECT_INDEX_KEY, JSON.stringify(unique));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadProjectFromStorage(id: string): ProjectDocument | null {
  const storage = getStorage();
  if (!storage || !id) {
    return null;
  }
  try {
    const raw = storage.getItem(`${PROJECT_ITEM_PREFIX}${id}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    const validated = ProjectDocumentSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function saveProjectToStorage(project: ProjectDocument): ProjectDocument {
  const validated = ProjectDocumentSchema.parse(project);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(
        `${PROJECT_ITEM_PREFIX}${validated.id}`,
        JSON.stringify(validated),
      );
      const ids = readIndexIds();
      if (!ids.includes(validated.id)) {
        writeIndexIds([...ids, validated.id]);
      }
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return validated;
}

export function deleteProjectFromStorage(id: string): void {
  const storage = getStorage();
  if (!storage || !id) {
    return;
  }
  try {
    storage.removeItem(`${PROJECT_ITEM_PREFIX}${id}`);
    const ids = readIndexIds().filter((existing) => existing !== id);
    writeIndexIds(ids);
    if (storage.getItem(ACTIVE_PROJECT_KEY) === id) {
      storage.removeItem(ACTIVE_PROJECT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function listProjectsFromStorage(): ProjectSummary[] {
  const ids = readIndexIds();
  const summaries: ProjectSummary[] = [];

  for (const id of ids) {
    const doc = loadProjectFromStorage(id);
    if (doc) {
      summaries.push({
        id: doc.id,
        title: doc.title,
        diagramCount: doc.diagrams.length,
        updatedAt: doc.updatedAt,
      });
    }
  }

  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getActiveProjectIdFromStorage(): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectIdInStorage(id: string): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(ACTIVE_PROJECT_KEY, id);
  } catch {
    // Ignore storage errors
  }
}
