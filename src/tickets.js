const express = require('express');
const mongoose = require('mongoose');
const { Ticket, Agent } = require('./db');
const { getCache, setCache, delCache, delCacheByPattern } = require('./redis');

const TICKETS_TTL_SECONDS = 60;
const STATS_TTL_SECONDS = 60;

async function invalidateTicketCaches() {
  await Promise.all([
    delCacheByPattern('tickets:list:*'),
    delCache('dashboard:stats'),
  ]);
}

function buildTicketIdQuery(idOrTicketId) {
  if (mongoose.Types.ObjectId.isValid(idOrTicketId)) {
    return { $or: [{ _id: idOrTicketId }, { ticketId: idOrTicketId }] };
  }
  return { ticketId: idOrTicketId };
}

const ticketRouter = express.Router();

ticketRouter.get('/', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const status = (req.query.status || '').trim();
    const priority = (req.query.priority || '').trim();
    const category = (req.query.category || '').trim();
    const sortOrder = req.query.sort === 'oldest' ? 1 : -1;

    const cacheKey = `tickets:list:${search.toLowerCase()}|${status}|${priority}|${category}|${sortOrder}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ ...cached, cache: 'HIT' });
    }

    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (priority && priority !== 'All') filter.priority = priority;
    if (category && category !== 'All') filter.category = category;
    if (search) {
      const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { ticketId: safeRegex },
        { customerName: safeRegex },
        { customerEmail: safeRegex },
        { subject: safeRegex },
      ];
    }

    const tickets = await Ticket.find(filter).sort({ createdAt: sortOrder }).lean();
    const payload = { tickets, total: tickets.length };
    await setCache(cacheKey, payload, TICKETS_TTL_SECONDS);

    return res.json({ ...payload, cache: 'MISS' });
  } catch (err) {
    return next(err);
  }
});

ticketRouter.get('/:id', async (req, res, next) => {
  try {
    const ticket = await Ticket.findOne(buildTicketIdQuery(req.params.id)).lean();
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    return res.json({ ticket });
  } catch (err) {
    return next(err);
  }
});

ticketRouter.post('/', async (req, res, next) => {
  try {
    const {
      customerName,
      customerEmail,
      subject,
      description,
      category,
      priority,
      status,
      assignedAgent,
    } = req.body || {};

    if (!customerName || !customerEmail || !subject || !description) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'customerName, customerEmail, subject, and description are required.',
      });
    }

    const ticket = await Ticket.create({
      customerName: String(customerName).trim(),
      customerEmail: String(customerEmail).trim(),
      subject: String(subject).trim(),
      description: String(description).trim(),
      category: category ? String(category).trim() : 'General',
      priority: priority || 'Medium',
      status: status || 'Open',
      assignedAgent: assignedAgent ? String(assignedAgent).trim() : '',
    });

    await invalidateTicketCaches();
    return res.status(201).json({ ticket });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Validation failed', message: err.message });
    }
    return next(err);
  }
});

ticketRouter.put('/:id', async (req, res, next) => {
  try {
    const query = buildTicketIdQuery(req.params.id);
    const allowedFields = [
      'customerName',
      'customerEmail',
      'subject',
      'description',
      'category',
      'priority',
      'status',
      'assignedAgent',
    ];

    const setUpdates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        setUpdates[field] = String(req.body[field]).trim();
      }
    }

    const updateOps = {};
    if (Object.keys(setUpdates).length > 0) {
      updateOps.$set = setUpdates;
    }

    if (req.body.newMessage && req.body.newMessage.message) {
      const msg = req.body.newMessage;
      updateOps.$push = {
        conversationHistory: {
          senderType: msg.senderType || 'Agent',
          senderName: String(msg.senderName || 'Support Agent').trim(),
          message: String(msg.message).trim(),
          createdAt: new Date(),
        },
      };
    }

    if (Object.keys(updateOps).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided' });
    }

    const updated = await Ticket.findOneAndUpdate(query, updateOps, {
      new: true,
      runValidators: true,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    await invalidateTicketCaches();
    return res.json({ ticket: updated });
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Validation failed', message: err.message });
    }
    return next(err);
  }
});

ticketRouter.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await Ticket.findOneAndDelete(buildTicketIdQuery(req.params.id));
    if (!deleted) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    await invalidateTicketCaches();
    return res.json({ message: 'Ticket deleted successfully', id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

const dashboardRouter = express.Router();

dashboardRouter.get('/stats', async (req, res, next) => {
  try {
    const cacheKey = 'dashboard:stats';
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.json({ ...cached, cache: 'HIT' });
    }

    const [tickets, recentTickets] = await Promise.all([
      Ticket.find().select('status priority').lean(),
      Ticket.find().sort({ createdAt: -1 }).limit(6).lean(),
    ]);

    const statusCounts = { Open: 0, 'In Progress': 0, Resolved: 0, Closed: 0 };
    const priorityCounts = { Low: 0, Medium: 0, High: 0, Critical: 0 };

    for (const t of tickets) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
      if (priorityCounts[t.priority] !== undefined) priorityCounts[t.priority] += 1;
    }

    const stats = {
      totalTickets: tickets.length,
      openTickets: statusCounts.Open,
      inProgressTickets: statusCounts['In Progress'],
      resolvedTickets: statusCounts.Resolved,
      closedTickets: statusCounts.Closed,
      criticalTickets: priorityCounts.Critical,
      statusDistribution: Object.entries(statusCounts).map(([label, count]) => ({ label, count })),
      priorityDistribution: Object.entries(priorityCounts).map(([label, count]) => ({ label, count })),
      recentTickets,
    };

    await setCache(cacheKey, stats, STATS_TTL_SECONDS);
    return res.json({ ...stats, cache: 'MISS' });
  } catch (err) {
    return next(err);
  }
});

const agentRouter = express.Router();

agentRouter.get('/', async (req, res, next) => {
  try {
    const [agents, tickets] = await Promise.all([
      Agent.find().sort({ name: 1 }).lean(),
      Ticket.find().select('assignedAgent status').lean(),
    ]);

    const workload = {};
    for (const ticket of tickets) {
      if (ticket.assignedAgent) {
        if (!workload[ticket.assignedAgent]) {
          workload[ticket.assignedAgent] = { total: 0, open: 0 };
        }
        workload[ticket.assignedAgent].total += 1;
        if (ticket.status === 'Open' || ticket.status === 'In Progress') {
          workload[ticket.assignedAgent].open += 1;
        }
      }
    }

    const enriched = agents.map((agent) => ({
      ...agent,
      assignedCount: workload[agent.name]?.total || 0,
      activeCount: workload[agent.name]?.open || 0,
    }));

    return res.json({ agents: enriched });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  ticketRouter,
  dashboardRouter,
  agentRouter,
  invalidateTicketCaches,
};
