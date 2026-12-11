const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../src/db', () => {
  const actual = jest.requireActual('../src/db');
  return {
    ...actual,
    getDbStatus: jest.fn(() => 'connected'),
    Ticket: {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      findOneAndUpdate: jest.fn(),
      findOneAndDelete: jest.fn(),
    },
    Agent: {
      find: jest.fn(),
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
const { Ticket, Agent } = require('../src/db');
const redis = require('../src/redis');

function mockLeanQuery(result) {
  return {
    sort: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(result),
      limit: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(result),
      }),
    }),
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(result),
    }),
    lean: jest.fn().mockResolvedValue(result),
  };
}

describe('Tickets, Dashboard & Redis Caching API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redis.getCache.mockResolvedValue(null);
    redis.setCache.mockResolvedValue(true);
    redis.delCache.mockResolvedValue(true);
    redis.delCacheByPattern.mockResolvedValue(1);
  });

  test('Mongoose schema validates missing required ticket fields and bad email', () => {
    const actualDb = jest.requireActual('../src/db');
    const badTicket = new actualDb.Ticket({
      customerName: 'A',
      customerEmail: 'not-an-email',
    });
    const err = badTicket.validateSync();
    expect(err).toBeDefined();
    expect(err.errors.customerEmail).toBeDefined();
    expect(err.errors.subject).toBeDefined();
    expect(err.errors.description).toBeDefined();
  });

  test('POST /api/tickets creates a ticket and invalidates caches', async () => {
    const createdTicket = {
      _id: new mongoose.Types.ObjectId().toString(),
      ticketId: 'TKT-9001',
      customerName: 'Alice Walker',
      customerEmail: 'alice@example.com',
      subject: 'Cannot download invoice',
      description: 'Billing PDF button gives a 500 error.',
      category: 'Billing',
      priority: 'High',
      status: 'Open',
      assignedAgent: 'Maya Lin',
      conversationHistory: [],
    };
    Ticket.create.mockResolvedValue(createdTicket);

    const res = await request(app).post('/api/tickets').send({
      customerName: 'Alice Walker',
      customerEmail: 'alice@example.com',
      subject: 'Cannot download invoice',
      description: 'Billing PDF button gives a 500 error.',
      category: 'Billing',
      priority: 'High',
      assignedAgent: 'Maya Lin',
    });

    expect(res.status).toBe(201);
    expect(res.body.ticket.ticketId).toBe('TKT-9001');
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('tickets:list:*');
    expect(redis.delCache).toHaveBeenCalledWith('dashboard:stats');
  });

  test('POST /api/tickets returns 400 when required fields are missing', async () => {
    const res = await request(app).post('/api/tickets').send({
      customerName: 'Alice',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(Ticket.create).not.toHaveBeenCalled();
  });

  test('GET /api/tickets handles Cache MISS then Cache HIT', async () => {
    const sampleTickets = [
      { _id: '1', ticketId: 'TKT-1001', subject: 'Login issue', status: 'Open', priority: 'High' },
    ];
    Ticket.find.mockReturnValue(mockLeanQuery(sampleTickets));

    const missRes = await request(app).get('/api/tickets');
    expect(missRes.status).toBe(200);
    expect(missRes.body.cache).toBe('MISS');
    expect(missRes.body.tickets).toHaveLength(1);
    expect(redis.setCache).toHaveBeenCalled();

    redis.getCache.mockResolvedValueOnce({ tickets: sampleTickets, total: 1 });
    const hitRes = await request(app).get('/api/tickets');
    expect(hitRes.status).toBe(200);
    expect(hitRes.body.cache).toBe('HIT');
    expect(Ticket.find).toHaveBeenCalledTimes(1);
  });

  test('GET /api/tickets continues working when Redis cache is unavailable', async () => {
    redis.getCache.mockResolvedValue(null);
    redis.setCache.mockResolvedValue(false);
    const sampleTickets = [
      { _id: '2', ticketId: 'TKT-1002', subject: 'Webhook error', status: 'Open', priority: 'Critical' },
    ];
    Ticket.find.mockReturnValue(mockLeanQuery(sampleTickets));

    const res = await request(app).get('/api/tickets');
    expect(res.status).toBe(200);
    expect(res.body.tickets).toHaveLength(1);
  });

  test('GET /api/tickets/:id returns ticket or 404 when missing', async () => {
    const ticket = { _id: '507f1f77bcf86cd799439011', ticketId: 'TKT-1001', subject: 'Test' };
    Ticket.findOne.mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(ticket) });

    const found = await request(app).get('/api/tickets/TKT-1001');
    expect(found.status).toBe(200);
    expect(found.body.ticket.ticketId).toBe('TKT-1001');

    Ticket.findOne.mockReturnValueOnce({ lean: jest.fn().mockResolvedValue(null) });
    const missing = await request(app).get('/api/tickets/TKT-NOT-FOUND');
    expect(missing.status).toBe(404);
  });

  test('PUT /api/tickets/:id updates ticket and appends conversation message', async () => {
    const updated = {
      _id: '507f1f77bcf86cd799439011',
      ticketId: 'TKT-1001',
      status: 'In Progress',
      conversationHistory: [{ senderType: 'Agent', senderName: 'Aarav', message: 'Investigating now.' }],
    };
    Ticket.findOneAndUpdate.mockResolvedValue(updated);

    const res = await request(app)
      .put('/api/tickets/TKT-1001')
      .send({
        status: 'In Progress',
        newMessage: { senderType: 'Agent', senderName: 'Aarav', message: 'Investigating now.' },
      });

    expect(res.status).toBe(200);
    expect(res.body.ticket.status).toBe('In Progress');
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('tickets:list:*');
    expect(redis.delCache).toHaveBeenCalledWith('dashboard:stats');
  });

  test('DELETE /api/tickets/:id deletes ticket and invalidates cache', async () => {
    Ticket.findOneAndDelete.mockResolvedValue({ _id: '1', ticketId: 'TKT-1001' });

    const res = await request(app).delete('/api/tickets/TKT-1001');
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
    expect(redis.delCacheByPattern).toHaveBeenCalledWith('tickets:list:*');
  });

  test('GET /api/dashboard/stats computes totals and caches result', async () => {
    const tickets = [
      { status: 'Open', priority: 'Critical' },
      { status: 'In Progress', priority: 'High' },
      { status: 'Resolved', priority: 'Low' },
    ];
    Ticket.find
      .mockReturnValueOnce(mockLeanQuery(tickets))
      .mockReturnValueOnce(mockLeanQuery(tickets));

    const res = await request(app).get('/api/dashboard/stats');
    expect(res.status).toBe(200);
    expect(res.body.totalTickets).toBe(3);
    expect(res.body.openTickets).toBe(1);
    expect(res.body.inProgressTickets).toBe(1);
    expect(res.body.resolvedTickets).toBe(1);
    expect(res.body.criticalTickets).toBe(1);
    expect(redis.setCache).toHaveBeenCalledWith('dashboard:stats', expect.any(Object), 60);
  });

  test('GET /api/agents returns agents with ticket workload counts', async () => {
    Agent.find.mockReturnValue(
      mockLeanQuery([
        { _id: 'a1', name: 'Aarav Sharma', email: 'aarav@desk.ai', role: 'Lead' },
      ])
    );
    Ticket.find.mockReturnValue(
      mockLeanQuery([
        { assignedAgent: 'Aarav Sharma', status: 'Open' },
        { assignedAgent: 'Aarav Sharma', status: 'Resolved' },
      ])
    );

    const res = await request(app).get('/api/agents');
    expect(res.status).toBe(200);
    expect(res.body.agents[0].assignedCount).toBe(2);
    expect(res.body.agents[0].activeCount).toBe(1);
  });

  test('GET /api/health returns service status and unknown /api routes return 404', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');
    expect(healthRes.body.database).toBe('connected');

    const missingApi = await request(app).get('/api/does-not-exist');
    expect(missingApi.status).toBe(404);
  });
});

describe('Redis Cache Module Unit Behavior', () => {
  const realRedis = jest.requireActual('../src/redis');

  afterEach(() => {
    realRedis.__setRedisClientForTest(null);
  });

  test('getCache, setCache, delCache, and delCacheByPattern work with a connected client', async () => {
    const store = new Map();
    const mockClient = {
      isOpen: true,
      get: jest.fn(async (k) => store.get(k) || null),
      set: jest.fn(async (k, v) => {
        store.set(k, v);
        return 'OK';
      }),
      del: jest.fn(async (keys) => {
        const list = Array.isArray(keys) ? keys : [keys];
        list.forEach((k) => store.delete(k));
        return list.length;
      }),
      keys: jest.fn(async (pattern) => {
        const prefix = pattern.replace('*', '');
        return Array.from(store.keys()).filter((k) => k.startsWith(prefix));
      }),
    };

    realRedis.__setRedisClientForTest(mockClient);
    expect(realRedis.isRedisReady()).toBe(true);

    expect(await realRedis.getCache('tickets:list:all')).toBeNull();
    expect(await realRedis.setCache('tickets:list:all', { total: 5 }, 60)).toBe(true);
    expect(await realRedis.getCache('tickets:list:all')).toEqual({ total: 5 });

    const deletedCount = await realRedis.delCacheByPattern('tickets:list:*');
    expect(deletedCount).toBe(1);
    expect(await realRedis.getCache('tickets:list:all')).toBeNull();
  });

  test('Redis helpers degrade gracefully when client is unavailable or throws', async () => {
    realRedis.__setRedisClientForTest(null);
    expect(realRedis.isRedisReady()).toBe(false);
    expect(await realRedis.getCache('any')).toBeNull();
    expect(await realRedis.setCache('any', { a: 1 })).toBe(false);
    expect(await realRedis.delCache('any')).toBe(false);
    expect(await realRedis.delCacheByPattern('any:*')).toBe(0);

    realRedis.__setRedisClientForTest({
      isOpen: true,
      get: jest.fn().mockRejectedValue(new Error('ECONNRESET')),
      set: jest.fn().mockRejectedValue(new Error('ECONNRESET')),
      del: jest.fn().mockRejectedValue(new Error('ECONNRESET')),
      keys: jest.fn().mockRejectedValue(new Error('ECONNRESET')),
    });

    expect(await realRedis.getCache('k')).toBeNull();
    expect(await realRedis.setCache('k', { ok: true })).toBe(false);
    expect(await realRedis.delCache('k')).toBe(false);
    expect(await realRedis.delCacheByPattern('k:*')).toBe(0);
  });
});
