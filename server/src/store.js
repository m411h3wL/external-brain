const fs = require("fs");
const os = require("os");
const path = require("path");

const brainDir = path.join(os.homedir(), "Desktop", "External Brain");
const storePath = path.join(brainDir, "terms.json");

function ensureStore() {
  fs.mkdirSync(brainDir, { recursive: true });

  if (!fs.existsSync(storePath)) {
    writeStore({ version: 1, terms: [] });
  }
}

function readStore() {
  ensureStore();

  try {
    const parsed = JSON.parse(fs.readFileSync(storePath, "utf8"));
    return {
      version: parsed.version || 1,
      terms: Array.isArray(parsed.terms) ? parsed.terms : []
    };
  } catch (error) {
    throw new Error(`Could not read External Brain file at ${storePath}: ${error.message}`);
  }
}

function writeStore(data) {
  fs.mkdirSync(brainDir, { recursive: true });
  const tempPath = `${storePath}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  fs.renameSync(tempPath, storePath);
}

function normalizeTerm(value) {
  return String(value || "").trim().toLowerCase();
}

function withCompatFields(term) {
  return {
    ...term,
    semantic_definition: term.meaning || "needs definition",
    needs_definition: !term.meaning || term.meaning === "needs definition"
  };
}

function listTerms() {
  return readStore()
    .terms.slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map(withCompatFields);
}

function getTerm(id) {
  return withCompatFields(readStore().terms.find(term => String(term.id) === String(id)) || null);
}

function findExact(query) {
  const normalized = normalizeTerm(query);
  const found = readStore().terms.find(term => normalizeTerm(term.term) === normalized);
  return found ? withCompatFields(found) : null;
}

function searchTerms(query) {
  const normalized = normalizeTerm(query);

  if (!normalized) {
    return [];
  }

  return listTerms().filter(term =>
    [
      term.term,
      term.meaning,
      term.source_title,
      term.source_url,
      term.surrounding_text,
      term.user_note,
      term.episodic_context
    ].some(value => normalizeTerm(value).includes(normalized))
  );
}

function nextId(terms) {
  return terms.reduce((max, term) => Math.max(max, Number(term.id) || 0), 0) + 1;
}

function saveCapture(capture) {
  const store = readStore();
  const now = new Date().toISOString();
  const existing = store.terms.find(term => normalizeTerm(term.term) === normalizeTerm(capture.term));
  const episodicContext =
    capture.episodic_context ||
    [capture.source_title, capture.surrounding_text].filter(Boolean).join(" - ");

  if (existing) {
    Object.assign(existing, {
      source_url: capture.source_url || existing.source_url || "",
      source_title: capture.source_title || existing.source_title || "",
      surrounding_text: capture.surrounding_text || existing.surrounding_text || "",
      episodic_context: existing.episodic_context || episodicContext,
      updated_at: now
    });
    writeStore(store);
    return withCompatFields(existing);
  }

  const term = {
    id: nextId(store.terms),
    term: capture.term,
    meaning: capture.meaning || capture.semantic_definition || "needs definition",
    source_url: capture.source_url || "",
    source_title: capture.source_title || "",
    surrounding_text: capture.surrounding_text || "",
    user_note: capture.user_note || "",
    episodic_context: episodicContext,
    created_at: capture.created_at || now,
    updated_at: now
  };

  store.terms.push(term);
  writeStore(store);
  return withCompatFields(term);
}

function updateTerm(id, patch) {
  const store = readStore();
  const term = store.terms.find(item => String(item.id) === String(id));

  if (!term) {
    return null;
  }

  for (const field of ["term", "meaning", "user_note", "episodic_context"]) {
    if (Object.prototype.hasOwnProperty.call(patch, field)) {
      term[field] = String(patch[field] || "").trim();
    }
  }

  if (!term.meaning) {
    term.meaning = "needs definition";
  }

  term.updated_at = new Date().toISOString();
  writeStore(store);
  return withCompatFields(term);
}

module.exports = {
  storePath,
  listTerms,
  getTerm,
  findExact,
  searchTerms,
  saveCapture,
  updateTerm
};
