const express = require('express');
const mongoose = require('mongoose');
const { GoogleGenAI } = require('@google/genai');
const { Ticket } = require('./db');
const { retrieveRelevantFaqs } = require('./rag');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

async function generateWithGemini({ systemInstruction, contents }) {
  const client = createGeminiClient();
  if (!client) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const response = await client.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      temperature: 0.2,
    },
  });

  const text = (response && response.text ? response.text : '').trim();
  if (!text) {
    const err = new Error('Gemini returned an empty response.');
    err.statusCode = 502;
    throw err;
  }
  return text;
}

async function answerCustomerQuestion(question) {
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) {
    const err = new Error('Please provide a customer question.');
    err.statusCode = 400;
    throw err;
  }

  const ragResult = await retrieveRelevantFaqs(cleanQuestion, { limit: 3 });

  if (!ragResult.matched) {
    return {
      answer:
        "I couldn't find a matching answer in our product FAQs. Please try rephrasing your question or create a support ticket so one of our specialists can help you.",
      sources: [],
      fallback: true,
      ragCache: ragResult.cache,
    };
  }

  const systemInstruction = [
    'You are a helpful, accurate AI Customer Support Assistant.',
    'Answer the customer question using ONLY the facts in the Provided FAQ Context below.',
    'Do NOT invent product features, prices, URLs, or policies not explicitly stated in the FAQ context.',
    'If the FAQ context only partially answers the question, state what is covered and recommend opening a support ticket for anything missing.',
    'Keep the response clear, concise, and friendly.',
  ].join(' ');

  const contents = [
    'Provided FAQ Context:',
    ragResult.context,
    '',
    `Customer Question: ${cleanQuestion}`,
  ].join('\n');

  const answer = await generateWithGemini({ systemInstruction, contents });

  return {
    answer,
    sources: ragResult.sources,
    fallback: false,
    ragCache: ragResult.cache,
  };
}

async function suggestTicketReply(ticket) {
  const query = `${ticket.subject || ''} ${ticket.description || ''}`.trim();
  const ragResult = await retrieveRelevantFaqs(query, { limit: 3 });

  const historyLines = (ticket.conversationHistory || [])
    .slice(-6)
    .map((entry) => `[${entry.senderType} - ${entry.senderName}]: ${entry.message}`)
    .join('\n');

  const systemInstruction = [
    'You are a senior customer support engineer drafting a reply for a human support agent to review.',
    'Write a polite, empathetic, actionable draft reply addressed to the customer by name.',
    'Ground technical or policy details in the Provided FAQ Context when available.',
    'Do NOT invent unverified policies or claim actions were taken if they were not.',
    'Keep the draft ready to send without placeholder brackets unless clearly necessary.',
  ].join(' ');

  const contents = [
    `Ticket ID: ${ticket.ticketId || ticket._id}`,
    `Customer Name: ${ticket.customerName}`,
    `Category: ${ticket.category || 'General'} | Priority: ${ticket.priority} | Status: ${ticket.status}`,
    `Subject: ${ticket.subject}`,
    `Description: ${ticket.description}`,
    '',
    historyLines ? `Recent Conversation History:\n${historyLines}\n` : 'Recent Conversation History: None\n',
    ragResult.matched
      ? `Relevant FAQ Context:\n${ragResult.context}`
      : 'Relevant FAQ Context: No exact FAQ match found. Acknowledge the issue clearly and outline next troubleshooting steps.',
  ].join('\n');

  const suggestedReply = await generateWithGemini({ systemInstruction, contents });

  return {
    suggestedReply,
    sources: ragResult.sources,
    groundedInFaq: ragResult.matched,
    ragCache: ragResult.cache,
  };
}

const aiRouter = express.Router();

aiRouter.post('/chat', async (req, res) => {
  try {
    const { question } = req.body || {};
    if (!question || !String(question).trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const result = await answerCustomerQuestion(question);
    return res.json(result);
  } catch (err) {
    const status = err.statusCode || 502;
    return res.status(status).json({
      error: 'AI Assistant unavailable',
      message:
        status === 503
          ? 'Gemini AI service is not configured. Please check GEMINI_API_KEY.'
          : 'Unable to generate an AI response right now. Please try again or create a support ticket.',
    });
  }
});

aiRouter.post('/suggest-reply', async (req, res) => {
  try {
    const { ticketId } = req.body || {};
    if (!ticketId) {
      return res.status(400).json({ error: 'ticketId is required' });
    }

    const query = mongoose.Types.ObjectId.isValid(ticketId)
      ? { $or: [{ _id: ticketId }, { ticketId }] }
      : { ticketId };

    const ticket = await Ticket.findOne(query).lean();
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const result = await suggestTicketReply(ticket);
    return res.json(result);
  } catch (err) {
    const status = err.statusCode || 502;
    return res.status(status).json({
      error: 'AI Reply suggestion failed',
      message:
        status === 503
          ? 'Gemini AI service is not configured. Please check GEMINI_API_KEY.'
          : 'Unable to draft an AI reply right now. You can still write a reply manually.',
    });
  }
});

module.exports = {
  createGeminiClient,
  generateWithGemini,
  answerCustomerQuestion,
  suggestTicketReply,
  aiRouter,
};
