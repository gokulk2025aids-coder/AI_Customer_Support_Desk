const request = require('supertest');
const mongoose = require('mongoose');

const mockGenerateContent = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

jest.mock('../src/db', () => {
  const actual = jest.requireActual('../src/db');
  return {
    ...actual,
    Ticket: {
      findOne: jest.fn(),
    },
  };
});

jest.mock('../src/rag', () => {
  const actual = jest.requireActual('../src/rag');
  return {
    ...actual,
    retrieveRelevantFaqs: jest.fn(),
  };
});

const app = require('../src/app');
const { Ticket } = require('../src/db');
const { retrieveRelevantFaqs } = require('../src/rag');

describe('AI Chatbot & AI Reply Suggestion API', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-fake-gemini-key';
  });

  afterAll(() => {
    process.env.GEMINI_API_KEY = originalKey;
  });

  test('POST /api/ai/chat retrieves FAQs, passes context to Gemini, and returns sources', async () => {
    retrieveRelevantFaqs.mockResolvedValue({
      matched: true,
      cache: 'MISS',
      sources: [
        {
          id: 'faq1',
          title: 'Password Reset and Account Recovery',
          category: 'Account',
          question: 'How do I reset my password?',
          score: 0.85,
        },
      ],
      context: '[FAQ 1] Title: Password Reset\nAnswer: Click Forgot Password on sign-in.',
    });

    mockGenerateContent.mockResolvedValue({
      text: 'To reset your password, click "Forgot Password" on the sign-in screen.',
    });

    const res = await request(app)
      .post('/api/ai/chat')
      .send({ question: 'How do I reset my password?' });

    expect(res.status).toBe(200);
    expect(res.body.fallback).toBe(false);
    expect(res.body.answer).toContain('Forgot Password');
    expect(res.body.sources).toHaveLength(1);
    expect(res.body.sources[0].title).toBe('Password Reset and Account Recovery');
    expect(mockGenerateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.stringContaining('Click Forgot Password on sign-in.'),
      })
    );
  });

  test('POST /api/ai/chat returns safe fallback without calling Gemini when no FAQ matches', async () => {
    retrieveRelevantFaqs.mockResolvedValue({
      matched: false,
      cache: 'MISS',
      sources: [],
      context: '',
    });

    const res = await request(app)
      .post('/api/ai/chat')
      .send({ question: 'Do you sell espresso machines?' });

    expect(res.status).toBe(200);
    expect(res.body.fallback).toBe(true);
    expect(res.body.sources).toEqual([]);
    expect(res.body.answer).toMatch(/couldn't find a matching answer/i);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  test('POST /api/ai/chat handles Gemini API failures gracefully without leaking keys', async () => {
    retrieveRelevantFaqs.mockResolvedValue({
      matched: true,
      cache: 'MISS',
      sources: [{ id: 'faq1', title: 'Billing', category: 'Billing', score: 0.7 }],
      context: 'Billing context',
    });
    mockGenerateContent.mockRejectedValue(new Error('Upstream 503 with test-fake-gemini-key'));

    const res = await request(app)
      .post('/api/ai/chat')
      .send({ question: 'Where are my invoices?' });

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('AI Assistant unavailable');
    expect(JSON.stringify(res.body)).not.toContain('test-fake-gemini-key');
  });

  test('POST /api/ai/chat returns 400 when question is missing', async () => {
    const res = await request(app).post('/api/ai/chat').send({ question: '   ' });
    expect(res.status).toBe(400);
  });

  test('POST /api/ai/suggest-reply generates an editable reply grounded in ticket + FAQs', async () => {
    const validId = new mongoose.Types.ObjectId().toString();
    Ticket.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: validId,
        ticketId: 'TKT-1001',
        customerName: 'Elena Vance',
        subject: 'Password reset link missing',
        description: 'Account locked after 5 failed attempts.',
        category: 'Account',
        priority: 'High',
        status: 'Open',
        conversationHistory: [
          { senderType: 'Customer', senderName: 'Elena Vance', message: 'Checked spam folder too.' },
        ],
      }),
    });

    retrieveRelevantFaqs.mockResolvedValue({
      matched: true,
      cache: 'HIT',
      sources: [{ id: 'faq1', title: 'Password Reset and Account Recovery', category: 'Account', score: 0.9 }],
      context: 'Wait 15 minutes or use Forgot Password link.',
    });

    mockGenerateContent.mockResolvedValue({
      text: 'Hi Elena, please wait 15 minutes or click Forgot Password to unlock your account immediately.',
    });

    const res = await request(app).post('/api/ai/suggest-reply').send({ ticketId: validId });
    expect(res.status).toBe(200);
    expect(res.body.suggestedReply).toContain('Hi Elena');
    expect(res.body.groundedInFaq).toBe(true);
    expect(res.body.sources).toHaveLength(1);
    expect(mockGenerateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        contents: expect.stringContaining('Checked spam folder too.'),
      })
    );
  });

  test('POST /api/ai/suggest-reply returns 404 when ticket does not exist', async () => {
    Ticket.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });

    const res = await request(app)
      .post('/api/ai/suggest-reply')
      .send({ ticketId: 'TKT-UNKNOWN' });

    expect(res.status).toBe(404);
  });
});
