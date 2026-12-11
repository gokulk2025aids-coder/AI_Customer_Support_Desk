const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../src/db', () => {
  const actual = jest.requireActual('../src/db');
  return {
    ...actual,
    FAQ: {
      find: jest.fn(),
      create: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findByIdAndDelete: jest.fn(),
    },
  };
});

jest.mock('../src/redis', () => ({
  getRedisStatus: jest.fn(() => 'connected'),
  getCache: jest.fn(),
  setCache: jest.fn(),
  delCache: jest.fn(),
  delCacheByPattern: jest.fn(),
}));

const app = require('../src/app');
const { FAQ } = require('../src/db');
const redis = require('../src/redis');
const { normalizeText, tokenize, retrieveRelevantFaqs } = require('../src/rag');

const SAMPLE_FAQS = [
  {
    _id: 'faq1',
    title: 'Password Reset and Account Recovery',
    category: 'Account',
    question: 'How do I reset my password or recover a locked account?',
    answer: 'Click Forgot Password on sign-in. Reset links expire in 30 minutes.',
  },
  {
    _id: 'faq2',
    title: 'Refund Policy and Cancellation',
    category: 'Billing',
    question: 'What is your refund policy if I cancel my subscription?',
    answer: 'Annual plans qualify for a full refund within 14 days.',
  },
  {
    _id: 'faq3',
    title: 'Two-Factor Authentication (2FA) Setup',
    category: 'Security',
    question: 'How do I enable two-factor authentication (2FA)?',
    answer: 'Go to Profile > Security > 2FA and scan the QR code.',
  },
  {
    _id: 'faq4',
    title: 'Webhook Delivery Failures and Retries',
    category: 'Developer API',
    question: 'Why are my webhooks failing and how does retry work?',
    answer: 'Failed webhooks retry 6 times with exponential backoff.',
  },
];

describe('RAG Service & FAQ CRUD API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redis.getCache.mockResolvedValue(null);
    redis.setCache.mockResolvedValue(true);
    redis.delCacheByPattern.mockResolvedValue(2);
  });

  test('normalizeText and tokenize strip punctuation and stopwords', () => {
    expect(normalizeText('How do I RESET my Password?!')).toBe('how do i reset my password');
    expect(tokenize('How do I reset my passwords?')).toEqual(['reset', 'password']);
  });

  test('retrieveRelevantFaqs returns top matching FAQs and caches result', async () => {
    FAQ.find.mockReturnValue({ lean: jest.fn().mockResolvedValue(SAMPLE_FAQS) });

    const res = await retrieveRelevantFaqs('I forgot my password and need account recovery');
    expect(res.matched).toBe(true);
    expect(res.cache).toBe('MISS');
    expect(res.sources.length).toBeGreaterThan(0);
    expect(res.sources.length).toBeLessThanOrEqual(3);
    expect(res.sources[0].title).toBe('Password Reset and Account Recovery');
    expect(res.context).toContain('Reset links expire in 30 minutes');
    expect(redis.setCache).toHaveBeenCalled();

    redis.getCache.mockResolvedValueOnce({
      matched: true,
      sources: res.sources,
      context: res.context,
    });
    const hitRes = await retrieveRelevantFaqs('I forgot my password and need account recovery');
    expect(hitRes.cache).toBe('HIT');
    expect(FAQ.find).toHaveBeenCalledTimes(1);
  });

  test('retrieveRelevantFaqs returns safe no-match when query has no relevant FAQ', async () => {
    FAQ.find.mockReturnValue({ lean: jest.fn().mockResolvedValue(SAMPLE_FAQS) });

    const res = await retrieveRelevantFaqs('Do you manufacture espresso machines or coffee grinders?');
    expect(res.matched).toBe(false);
    expect(res.sources).toEqual([]);
    expect(res.context).toBe('');
  });

  test('GET /api/faqs returns FAQs and supports search', async () => {
    FAQ.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(SAMPLE_FAQS),
      }),
    });

    const res = await request(app).get('/api/faqs?search=password');
    expect(res.status).toBe(200);
    expect(res.body.faqs).toHaveLength(4);
  });

  test('POST /api/faqs creates FAQ and invalidates RAG cache', async () => {
    const newFaq = {
      _id: new mongoose.Types.ObjectId().toString(),
      title: 'Custom Domains',
      question: 'How do I add a custom domain?',
      answer: 'Configure a CNAME record under Workspace Settings.',
      category: 'Workspace',
    };
    FAQ.create.mockResolvedValue(newFaq);

    const res = await request(app).post('/api/faqs').send({
      title: 'Custom Domains',
      question: 'How do I add a custom domain?',
      answer: 'Configure a CNAME record under Workspace Settings.',
      category: 'Workspace',
    });

    expect(res.status).toBe(201);
    expect(res.body.faq.title).toBe('Custom Domains');
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('rag:faq:*');
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('faqs:list:*');
  });

  test('PUT /api/faqs/:id and DELETE /api/faqs/:id update/delete FAQ and invalidate cache', async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    FAQ.findByIdAndUpdate.mockResolvedValue({ _id: validId, title: 'Updated Title' });
    FAQ.findByIdAndDelete.mockResolvedValue({ _id: validId });

    const putRes = await request(app).put(`/api/faqs/${validId}`).send({ title: 'Updated Title' });
    expect(putRes.status).toBe(200);
    expect(putRes.body.faq.title).toBe('Updated Title');

    const delRes = await request(app).delete(`/api/faqs/${validId}`);
    expect(delRes.status).toBe(200);
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('rag:faq:*');
  });
});
