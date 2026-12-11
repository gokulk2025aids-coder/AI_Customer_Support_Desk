const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { FAQ } = require('./db');
const { getCache, setCache, delCacheByPattern } = require('./redis');

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should',
  'can', 'could', 'may', 'might', 'must', 'i', 'me', 'my', 'we', 'our', 'you',
  'your', 'he', 'she', 'it', 'its', 'they', 'their', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'about', 'against',
  'between', 'into', 'through', 'during', 'before', 'after', 'from', 'up',
  'down', 'out', 'off', 'over', 'under', 'and', 'but', 'or', 'if', 'as',
  'until', 'while', 'not', 'no', 'so', 'than', 'too', 'very', 'just', 'get',
]);

const DEFAULT_MIN_SCORE = 0.15;
const FAQ_CACHE_TTL_SECONDS = 300;

function normalizeText(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stemToken(token) {
  if (token.length > 4 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.length > 4 && token.endsWith('es')) {
    return token.slice(0, -2);
  }
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

function tokenize(text = '') {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const tokens = normalized
    .split(' ')
    .map(stemToken)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
  return Array.from(new Set(tokens));
}

function buildDocumentFrequency(faqs) {
  const df = new Map();
  for (const faq of faqs) {
    const combined = `${faq.title || ''} ${faq.question || ''} ${faq.category || ''} ${faq.answer || ''}`;
    const uniqueTokens = tokenize(combined);
    for (const token of uniqueTokens) {
      df.set(token, (df.get(token) || 0) + 1);
    }
  }
  return df;
}

function scoreFaq(queryTokens, faq, dfMap, totalDocs) {
  if (!queryTokens.length) return 0;

  const titleTokens = new Set(tokenize(faq.title));
  const questionTokens = new Set(tokenize(faq.question));
  const categoryTokens = new Set(tokenize(faq.category));
  const answerTokens = new Set(tokenize(faq.answer));

  let weightedMatch = 0;
  let totalQueryWeight = 0;

  for (const token of queryTokens) {
    const docFreq = dfMap.get(token) || 0;
    const idf = Math.log((totalDocs + 1) / (docFreq + 1)) + 1;
    totalQueryWeight += idf;

    let fieldWeight = 0;
    if (titleTokens.has(token)) fieldWeight += 1.6;
    if (questionTokens.has(token)) fieldWeight += 1.4;
    if (categoryTokens.has(token)) fieldWeight += 0.8;
    if (answerTokens.has(token)) fieldWeight += 1.0;

    if (fieldWeight > 0) {
      // Cap per-token boost while still rewarding title + question + answer overlap
      weightedMatch += idf * Math.min(fieldWeight, 2.5);
    }
  }

  if (totalQueryWeight === 0) return 0;
  const rawScore = weightedMatch / (totalQueryWeight * 1.6);
  return Number(Math.min(1, rawScore).toFixed(4));
}

function buildContext(matchedFaqs) {
  if (!matchedFaqs.length) return '';
  return matchedFaqs
    .map(
      (faq, idx) =>
        `[FAQ ${idx + 1}] ID: ${faq.id} | Title: ${faq.title} | Category: ${faq.category}\nQuestion: ${faq.question}\nAnswer: ${faq.answer}`
    )
    .join('\n\n');
}

function buildRagCacheKey(normalizedQuery, limit, minScore) {
  const hash = crypto
    .createHash('sha1')
    .update(`${normalizedQuery}|${limit}|${minScore}`)
    .digest('hex');
  return `rag:faq:${hash}`;
}

async function retrieveRelevantFaqs(query, options = {}) {
  const limit = options.limit || 3;
  const minScore =
    options.minScore !== undefined
      ? Number(options.minScore)
      : Number(process.env.RAG_MIN_RELEVANCE_SCORE || DEFAULT_MIN_SCORE);

  const normalizedQuery = normalizeText(query);
  const queryTokens = tokenize(normalizedQuery);

  if (!queryTokens.length) {
    return {
      matched: false,
      sources: [],
      context: '',
      cache: 'BYPASS',
    };
  }

  const cacheKey = buildRagCacheKey(normalizedQuery, limit, minScore);
  const cached = await getCache(cacheKey);
  if (cached) {
    return { ...cached, cache: 'HIT' };
  }

  const faqs = await FAQ.find().lean();
  if (!faqs || faqs.length === 0) {
    return {
      matched: false,
      sources: [],
      context: '',
      cache: 'MISS',
    };
  }

  const dfMap = buildDocumentFrequency(faqs);
  const scored = faqs
    .map((faq) => {
      const score = scoreFaq(queryTokens, faq, dfMap, faqs.length);
      return {
        id: String(faq._id),
        title: faq.title,
        category: faq.category,
        question: faq.question,
        answer: faq.answer,
        score,
      };
    })
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const sources = scored.map(({ id, title, category, question, score }) => ({
    id,
    title,
    category,
    question,
    score,
  }));

  const payload = {
    matched: scored.length > 0,
    sources,
    context: buildContext(scored),
  };

  await setCache(cacheKey, payload, FAQ_CACHE_TTL_SECONDS);

  return {
    ...payload,
    cache: 'MISS',
  };
}

async function invalidateFaqCache() {
  await Promise.all([
    delCacheByPattern('rag:faq:*'),
    delCacheByPattern('faqs:list:*'),
  ]);
}

const faqRouter = express.Router();

faqRouter.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const category = (req.query.category || '').trim();
    const cacheKey = `faqs:list:${search.toLowerCase()}|${category.toLowerCase()}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ ...cached, cache: 'HIT' });
    }

    const filter = {};
    if (category && category !== 'All') {
      filter.category = category;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { question: regex }, { answer: regex }, { category: regex }];
    }

    const faqs = await FAQ.find(filter).sort({ createdAt: -1 }).lean();
    const payload = { faqs, total: faqs.length };
    await setCache(cacheKey, payload, 120);
    return res.json({ ...payload, cache: 'MISS' });
  } catch (err) {
    return next(err);
  }
});

faqRouter.post('/', async (req, res, next) => {
  try {
    const { title, question, answer, category } = req.body || {};
    if (!title || !question || !answer) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Fields title, question, and answer are required.',
      });
    }

    const faq = await FAQ.create({
      title: String(title).trim(),
      question: String(question).trim(),
      answer: String(answer).trim(),
      category: category ? String(category).trim() : 'General',
    });

    await invalidateFaqCache();
    return res.status(201).json({ faq });
  } catch (err) {
    return next(err);
  }
});

faqRouter.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid FAQ ID' });
    }

    const updates = {};
    for (const field of ['title', 'question', 'answer', 'category']) {
      if (req.body[field] !== undefined) {
        updates[field] = String(req.body[field]).trim();
      }
    }

    const updated = await FAQ.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({ error: 'FAQ not found' });
    }

    await invalidateFaqCache();
    return res.json({ faq: updated });
  } catch (err) {
    return next(err);
  }
});

faqRouter.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid FAQ ID' });
    }

    const deleted = await FAQ.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ error: 'FAQ not found' });
    }

    await invalidateFaqCache();
    return res.json({ message: 'FAQ deleted successfully', id });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  normalizeText,
  tokenize,
  scoreFaq,
  buildContext,
  retrieveRelevantFaqs,
  invalidateFaqCache,
  faqRouter,
};
