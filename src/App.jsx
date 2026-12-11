import React, { useCallback, useEffect, useState } from 'react';
import {
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';
import axios from 'axios';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  Inbox,
  LayoutDashboard,
  Loader2,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Ticket as TicketIcon,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

const STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved', 'Closed'];
const PRIORITY_OPTIONS = ['Low', 'Medium', 'High', 'Critical'];
const CATEGORY_OPTIONS = [
  'General',
  'Account',
  'Billing',
  'Security',
  'Developer API',
  'Integrations',
  'Workspace',
  'Support',
];

function StatusBadge({ value }) {
  const styles = {
    Open: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    'In Progress': 'bg-amber-50 text-amber-700 ring-amber-600/20',
    Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    Closed: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        styles[value] || styles.Closed
      }`}
    >
      {value}
    </span>
  );
}

function PriorityBadge({ value }) {
  const styles = {
    Low: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    Medium: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    High: 'bg-orange-50 text-orange-700 ring-orange-600/20',
    Critical: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        styles[value] || styles.Medium
      }`}
    >
      {value}
    </span>
  );
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ToastList({ toasts, onDismiss }) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg ${
            t.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {t.type === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-current opacity-60 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

function CreateTicketModal({ open, onClose, agents, onCreated, notify }) {
  const [form, setForm] = useState({
    customerName: '',
    customerEmail: '',
    subject: '',
    description: '',
    category: 'General',
    priority: 'Medium',
    assignedAgent: '',
  });
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/tickets', form);
      notify(`Ticket ${data.ticket.ticketId} created`, 'success');
      setForm({
        customerName: '',
        customerEmail: '',
        subject: '',
        description: '',
        category: 'General',
        priority: 'Medium',
        assignedAgent: '',
      });
      onCreated(data.ticket);
      onClose();
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to create ticket', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Create Support Ticket</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Customer Name *</label>
              <input
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="Jane Doe"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Customer Email *</label>
              <input
                required
                type="email"
                value={form.customerEmail}
                onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                placeholder="jane@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Subject *</label>
            <input
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Brief summary of the issue"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Assign Agent</label>
              <select
                value={form.assignedAgent}
                onChange={(e) => setForm({ ...form, assignedAgent: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {agents.map((a) => (
                  <option key={a._id || a.name} value={a.name}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description *</label>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detailed description of the customer's question or problem..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Ticket
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DashboardPage({ onOpenCreate }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/dashboard/stats');
      setStats(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-medium">{error}</p>
        <button
          type="button"
          onClick={loadStats}
          className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const cards = [
    { label: 'Total Tickets', value: stats.totalTickets, accent: 'text-slate-900', bg: 'bg-white' },
    { label: 'Open', value: stats.openTickets, accent: 'text-sky-600', bg: 'bg-white' },
    { label: 'In Progress', value: stats.inProgressTickets, accent: 'text-amber-600', bg: 'bg-white' },
    { label: 'Resolved', value: stats.resolvedTickets, accent: 'text-emerald-600', bg: 'bg-white' },
    { label: 'Critical Priority', value: stats.criticalTickets, accent: 'text-rose-600', bg: 'bg-rose-50/40' },
  ];

  const total = Math.max(stats.totalTickets, 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Support Operations Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live ticket metrics, priority distribution, and recent activity
            {stats.cache && (
              <span className="ml-2 rounded bg-slate-200/70 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                Cache: {stats.cache}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadStats}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <Link
            to="/assistant"
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
          >
            <Bot className="h-4 w-4" />
            AI Assistant
          </Link>
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-2xl border border-slate-200 p-5 shadow-sm ${c.bg}`}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className={`mt-2 text-3xl font-bold ${c.accent}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Ticket Status Distribution</h2>
          <div className="space-y-3">
            {(stats.statusDistribution || []).map((item) => {
              const pct = Math.round((item.count / total) * 100);
              const barColor =
                item.label === 'Open'
                  ? 'bg-sky-500'
                  : item.label === 'In Progress'
                  ? 'bg-amber-500'
                  : item.label === 'Resolved'
                  ? 'bg-emerald-500'
                  : 'bg-slate-400';
              return (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-xs font-medium text-slate-700">
                    <span>{item.label}</span>
                    <span>{item.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <h3 className="mb-3 mt-6 text-sm font-semibold text-slate-900">Priority Breakdown</h3>
          <div className="grid grid-cols-2 gap-2">
            {(stats.priorityDistribution || []).map((item) => (
              <div key={item.label} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <PriorityBadge value={item.label} />
                <span className="font-semibold text-slate-800">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Tickets</h2>
            <Link to="/tickets" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              View all tickets →
            </Link>
          </div>
          {!stats.recentTickets?.length ? (
            <div className="flex flex-col items-center justify-center py-10 text-slate-400">
              <Inbox className="mb-2 h-8 w-8" />
              <p className="text-sm">No tickets yet. Create your first support ticket.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-2 font-medium">ID</th>
                    <th className="pb-2 font-medium">Subject</th>
                    <th className="pb-2 font-medium">Customer</th>
                    <th className="pb-2 font-medium">Priority</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.recentTickets.map((t) => (
                    <tr key={t._id} className="hover:bg-slate-50">
                      <td className="py-2.5 font-mono text-xs text-slate-600">
                        <Link to={`/tickets/${t.ticketId || t._id}`} className="font-semibold text-indigo-600 hover:underline">
                          {t.ticketId}
                        </Link>
                      </td>
                      <td className="py-2.5 font-medium text-slate-800 max-w-xs truncate">
                        <Link to={`/tickets/${t.ticketId || t._id}`} className="hover:text-indigo-600">
                          {t.subject}
                        </Link>
                      </td>
                      <td className="py-2.5 text-slate-600">{t.customerName}</td>
                      <td className="py-2.5"><PriorityBadge value={t.priority} /></td>
                      <td className="py-2.5"><StatusBadge value={t.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TicketsPage({ agents, notify, onOpenCreate, refreshSignal }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All');
  const [priority, setPriority] = useState('All');
  const [sort, setSort] = useState('newest');
  const [cacheTag, setCacheTag] = useState('');
  const navigate = useNavigate();

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/tickets', {
        params: { search, status, priority, sort },
      });
      setTickets(data.tickets || []);
      setCacheTag(data.cache || '');
    } catch (err) {
      notify(err.response?.data?.error || 'Failed to load tickets', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, priority, sort, notify]);

  useEffect(() => {
    const timer = setTimeout(fetchTickets, 180);
    return () => clearTimeout(timer);
  }, [fetchTickets, refreshSignal]);

  const handleQuickUpdate = async (id, patch) => {
    try {
      await api.put(`/tickets/${id}`, patch);
      notify('Ticket updated', 'success');
      fetchTickets();
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const handleDelete = async (id, ticketId) => {
    if (!window.confirm(`Delete ticket ${ticketId}?`)) return;
    try {
      await api.delete(`/tickets/${id}`);
      notify(`Deleted ${ticketId}`, 'success');
      fetchTickets();
    } catch (err) {
      notify('Failed to delete ticket', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Support Tickets</h1>
          <p className="text-sm text-slate-500">
            Search, filter, prioritize, and assign customer support requests
            {cacheTag && (
              <span className="ml-2 rounded bg-slate-200/70 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                Cache: {cacheTag}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Ticket
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, subject, customer name or email..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="All">All Priorities</option>
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          </div>
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-400">
            <Inbox className="mb-2 h-9 w-9" />
            <p className="text-sm font-medium text-slate-600">No matching tickets found</p>
            <p className="text-xs">Try clearing filters or create a new ticket.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Ticket ID</th>
                  <th className="px-4 py-3 font-medium">Subject & Customer</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Assigned Agent</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600">
                      <Link to={`/tickets/${t.ticketId || t._id}`} className="hover:underline">
                        {t.ticketId}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/tickets/${t.ticketId || t._id}`)}
                        className="text-left font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {t.subject}
                      </button>
                      <div className="text-xs text-slate-500">
                        {t.customerName} · {t.customerEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.priority}
                        onChange={(e) => handleQuickUpdate(t._id, { priority: e.target.value })}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                      >
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        onChange={(e) => handleQuickUpdate(t._id, { status: e.target.value })}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.assignedAgent || ''}
                        onChange={(e) => handleQuickUpdate(t._id, { assignedAgent: e.target.value })}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {agents.map((a) => (
                          <option key={a._id || a.name} value={a.name}>{a.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(t.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/tickets/${t.ticketId || t._id}`}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Open
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(t._id, t.ticketId)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                          title="Delete ticket"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function TicketDetailsPage({ agents, notify }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [manualReply, setManualReply] = useState('');
  const [aiDraft, setAiDraft] = useState('');
  const [aiSources, setAiSources] = useState([]);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [savingMsg, setSavingMsg] = useState(false);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/tickets/${id}`);
      setTicket(data.ticket);
    } catch (err) {
      notify(err.response?.data?.error || 'Ticket not found', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  const updateMeta = async (patch) => {
    try {
      const { data } = await api.put(`/tickets/${ticket._id}`, patch);
      setTicket(data.ticket);
      notify('Ticket updated', 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const handleGenerateAiReply = async () => {
    setGeneratingAi(true);
    try {
      const { data } = await api.post('/ai/suggest-reply', { ticketId: ticket._id });
      setAiDraft(data.suggestedReply || '');
      setAiSources(data.sources || []);
      notify('AI reply draft generated for your review', 'success');
    } catch (err) {
      notify(
        err.response?.data?.message || 'Could not generate AI reply. Check Gemini configuration.',
        'error'
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCopyDraft = async () => {
    if (!aiDraft) return;
    try {
      await navigator.clipboard.writeText(aiDraft);
      notify('AI draft copied to clipboard', 'success');
    } catch {
      notify('Copy failed in this browser context', 'error');
    }
  };

  const handleAppendMessage = async (messageText, senderType = 'Agent') => {
    if (!messageText.trim()) return;
    setSavingMsg(true);
    try {
      const { data } = await api.put(`/tickets/${ticket._id}`, {
        newMessage: {
          senderType,
          senderName: ticket.assignedAgent || 'Support Agent',
          message: messageText.trim(),
        },
      });
      setTicket(data.ticket);
      if (senderType === 'Agent') {
        setManualReply('');
      }
      if (messageText === aiDraft) {
        setAiDraft('');
      }
      notify('Reply added to ticket conversation', 'success');
    } catch (err) {
      notify('Failed to add reply to conversation', 'error');
    } finally {
      setSavingMsg(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-slate-700 font-medium">Ticket could not be found.</p>
        <Link to="/tickets" className="mt-3 inline-block text-sm font-medium text-indigo-600">
          ← Back to Tickets
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/tickets')}
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-indigo-600">{ticket.ticketId}</span>
              <StatusBadge value={ticket.status} />
              <PriorityBadge value={ticket.priority} />
            </div>
            <h1 className="text-xl font-bold text-slate-900">{ticket.subject}</h1>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <span>
                Reported by <strong className="text-slate-800">{ticket.customerName}</strong> ({ticket.customerEmail})
              </span>
              <span>{formatDate(ticket.createdAt)}</span>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquare className="h-4 w-4 text-indigo-600" />
              Conversation History ({ticket.conversationHistory?.length || 0})
            </h2>

            {!ticket.conversationHistory?.length ? (
              <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                No replies logged yet. Use the AI Reply Generator or compose a response below.
              </p>
            ) : (
              <div className="space-y-3">
                {ticket.conversationHistory.map((entry, idx) => (
                  <div
                    key={entry._id || idx}
                    className={`rounded-xl border p-3.5 text-sm ${
                      entry.senderType === 'Customer'
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-indigo-100 bg-indigo-50/50'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {entry.senderName} ({entry.senderType})
                      </span>
                      <span className="text-slate-400">{formatDate(entry.createdAt)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-700">{entry.message}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 border-t border-slate-200 pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  AI Support Copilot
                </span>
                <button
                  type="button"
                  onClick={handleGenerateAiReply}
                  disabled={generatingAi}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60"
                >
                  {generatingAi ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Generate AI Reply
                </button>
              </div>

              {aiDraft && (
                <div className="mb-5 rounded-xl border border-violet-200 bg-violet-50/40 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-violet-800">
                      Editable AI Draft (Agent Approval Required)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCopyDraft}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                      <button
                        type="button"
                        disabled={savingMsg}
                        onClick={() => handleAppendMessage(aiDraft, 'Agent')}
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Add to Conversation
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={5}
                    value={aiDraft}
                    onChange={(e) => setAiDraft(e.target.value)}
                    className="w-full rounded-lg border border-violet-200 bg-white p-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  {aiSources.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span className="font-medium">FAQ Sources:</span>
                      {aiSources.map((s) => (
                        <span
                          key={s.id}
                          className="rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-violet-200"
                        >
                          {s.title} ({Math.round(s.score * 100)}%)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">Add Manual Agent Reply</label>
                <textarea
                  rows={3}
                  value={manualReply}
                  onChange={(e) => setManualReply(e.target.value)}
                  placeholder="Write a reply to log in the ticket conversation..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingMsg || !manualReply.trim()}
                    onClick={() => handleAppendMessage(manualReply, 'Agent')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Reply
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Ticket Properties</h2>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
              <select
                value={ticket.status}
                onChange={(e) => updateMeta({ status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Priority</label>
              <select
                value={ticket.priority}
                onChange={(e) => updateMeta({ priority: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Assigned Agent</label>
              <select
                value={ticket.assignedAgent || ''}
                onChange={(e) => updateMeta({ assignedAgent: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Unassigned</option>
                {agents.map((a) => (
                  <option key={a._id || a.name} value={a.name}>{a.name}</option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 space-y-1">
              <div>Category: <strong className="text-slate-700">{ticket.category}</strong></div>
              <div>Created: <strong className="text-slate-700">{formatDate(ticket.createdAt)}</strong></div>
              <div>Updated: <strong className="text-slate-700">{formatDate(ticket.updatedAt)}</strong></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AiAssistantPage({ notify }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const sampleQuestions = [
    'How do I reset my password or unlock my account?',
    'What is your refund policy if I cancel an annual plan?',
    'How do I enable two-factor authentication (2FA)?',
    'What are your SLA response times for Critical tickets?',
    'Do you sell physical hardware routers?',
  ];

  const askQuestion = async (textToAsk) => {
    const q = (textToAsk ?? question).trim();
    if (!q || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    if (!textToAsk) setQuestion('');
    setLoading(true);

    try {
      const { data } = await api.post('/ai/chat', { question: q });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer,
          sources: data.sources || [],
          fallback: Boolean(data.fallback),
          ragCache: data.ragCache,
        },
      ]);
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        'AI Assistant failed to respond. Please check backend Gemini configuration.';
      notify(errMsg, 'error');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: errMsg,
          sources: [],
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Customer Support Assistant</h1>
        <p className="text-sm text-slate-500">
          Powered by simple FAQ RAG (Top-3 keyword/TF-IDF retrieval) + Google Gemini grounded answers
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {sampleQuestions.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => askQuestion(sample)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          >
            {sample}
          </button>
        ))}
      </div>

      <div className="flex min-h-[420px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="space-y-4 overflow-y-auto max-h-[460px] pr-1">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400">
              <Bot className="mb-3 h-10 w-10 text-indigo-500" />
              <p className="text-sm font-medium text-slate-700">Ask any product or policy question</p>
              <p className="mt-1 max-w-md text-xs">
                The assistant retrieves the top 3 matching FAQs from MongoDB (cached in Redis) and grounds Gemini&apos;s answer strictly in those sources.
              </p>
            </div>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : m.error
                      ? 'border border-rose-200 bg-rose-50 text-rose-800'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>

                  {m.fallback && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      No matching FAQ found — safe fallback returned
                    </div>
                  )}

                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Retrieved FAQ Sources ({m.sources.length})</span>
                        {m.ragCache && <span className="font-mono text-[11px]">RAG Cache: {m.ragCache}</span>}
                      </div>
                      <div className="space-y-1.5">
                        {m.sources.map((src) => (
                          <div
                            key={src.id}
                            className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs ring-1 ring-slate-200"
                          >
                            <div>
                              <span className="font-medium text-slate-800">{src.title}</span>
                              <span className="ml-2 text-slate-400">({src.category})</span>
                            </div>
                            <span className="font-mono text-[11px] font-semibold text-indigo-600">
                              {Math.round(src.score * 100)}% match
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Searching FAQs and generating grounded answer...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion();
          }}
          className="mt-4 flex gap-2 border-t border-slate-200 pt-4"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a customer support question..."
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask AI
          </button>
        </form>
      </div>
    </div>
  );
}

function FaqsPage({ notify }) {
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'General', question: '', answer: '' });

  const loadFaqs = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/faqs', { params: { search, category } });
      setFaqs(data.faqs || []);
    } catch (err) {
      notify('Failed to load FAQs', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, category, notify]);

  useEffect(() => {
    const timer = setTimeout(loadFaqs, 150);
    return () => clearTimeout(timer);
  }, [loadFaqs]);

  const openNew = () => {
    setEditing(null);
    setForm({ title: '', category: 'General', question: '', answer: '' });
    setModalOpen(true);
  };

  const openEdit = (faq) => {
    setEditing(faq);
    setForm({
      title: faq.title,
      category: faq.category || 'General',
      question: faq.question,
      answer: faq.answer,
    });
    setModalOpen(true);
  };

  const saveFaq = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/faqs/${editing._id}`, form);
        notify('FAQ updated and RAG cache invalidated', 'success');
      } else {
        await api.post('/faqs', form);
        notify('FAQ added and RAG cache invalidated', 'success');
      }
      setModalOpen(false);
      loadFaqs();
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to save FAQ', 'error');
    }
  };

  const deleteFaq = async (id) => {
    if (!window.confirm('Delete this FAQ from the knowledge base?')) return;
    try {
      await api.delete(`/faqs/${id}`);
      notify('FAQ deleted', 'success');
      loadFaqs();
    } catch {
      notify('Failed to delete FAQ', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Product FAQ Knowledge Base</h1>
          <p className="text-sm text-slate-500">
            Manage FAQs used by the simple keyword/TF-IDF RAG pipeline
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add FAQ
        </button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search FAQs..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="All">All Categories</option>
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
        </div>
      ) : faqs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          No FAQs match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {faqs.map((faq) => (
            <div key={faq._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {faq.category}
                  </span>
                  <h3 className="mt-1.5 font-semibold text-slate-900">{faq.title}</h3>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(faq)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Edit FAQ"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFaq(faq._id)}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    title="Delete FAQ"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs font-medium text-slate-600">Q: {faq.question}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{faq.answer}</p>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? 'Edit FAQ' : 'Add Product FAQ'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveFaq} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Question *</label>
                <input
                  required
                  value={form.question}
                  onChange={(e) => setForm({ ...form, question: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Answer *</label>
                <textarea
                  required
                  rows={4}
                  value={form.answer}
                  onChange={(e) => setForm({ ...form, answer: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Save FAQ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function AgentsPage({ agents }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Support Agents</h1>
        <p className="text-sm text-slate-500">Active support team roster and current ticket workload</p>
      </div>
      {agents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No agents found in the database.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {agents.map((agent) => (
            <div key={agent._id || agent.email} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
                  {agent.name?.charAt(0)}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">{agent.name}</h3>
                  <p className="text-xs text-slate-500">{agent.role}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{agent.email}</p>
              <div className="mt-4 flex justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">Active: <strong className="text-slate-900">{agent.activeCount ?? 0}</strong></span>
                <span className="text-slate-500">Total: <strong className="text-slate-900">{agent.assignedCount ?? 0}</strong></span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [mobileMenu, setMobileMenu] = useState(false);
  const [health, setHealth] = useState(null);
  const [agents, setAgents] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    api.get('/health').then((r) => setHealth(r.data)).catch(() => {});
    api.get('/agents').then((r) => setAgents(r.data.agents || [])).catch(() => {});
  }, [refreshSignal]);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tickets', label: 'Tickets', icon: TicketIcon },
    { to: '/assistant', label: 'AI Assistant', icon: Bot },
    { to: '/faqs', label: 'FAQs', icon: BookOpen },
    { to: '/agents', label: 'Agents', icon: UserCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 transform border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileMenu ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">SupportDesk AI</div>
            <div className="text-[11px] text-slate-500">Customer Ops + RAG</div>
          </div>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileMenu(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        {health && (
          <div className="absolute bottom-4 left-3 right-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1"><Database className="h-3.5 w-3.5" /> MongoDB</span>
              <span className={`font-semibold ${health.database === 'connected' ? 'text-emerald-600' : 'text-amber-600'}`}>
                {health.database}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Redis Cache</span>
              <span className={`font-semibold ${health.redis === 'connected' ? 'text-emerald-600' : 'text-slate-500'}`}>
                {health.redis}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Gemini AI</span>
              <span className={`font-semibold ${health.geminiConfigured ? 'text-emerald-600' : 'text-amber-600'}`}>
                {health.geminiConfigured ? 'ready' : 'no key'}
              </span>
            </div>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileMenu(!mobileMenu)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden lg:block text-xs font-medium text-slate-500">
            AI Customer Support Desk · Express + MongoDB + Redis + Gemini RAG
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Ticket
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <Routes>
            <Route path="/" element={<DashboardPage onOpenCreate={() => setCreateOpen(true)} />} />
            <Route
              path="/tickets"
              element={
                <TicketsPage
                  agents={agents}
                  notify={notify}
                  onOpenCreate={() => setCreateOpen(true)}
                  refreshSignal={refreshSignal}
                />
              }
            />
            <Route path="/tickets/:id" element={<TicketDetailsPage agents={agents} notify={notify} />} />
            <Route path="/assistant" element={<AiAssistantPage notify={notify} />} />
            <Route path="/faqs" element={<FaqsPage notify={notify} />} />
            <Route path="/agents" element={<AgentsPage agents={agents} />} />
          </Routes>
        </main>
      </div>

      <CreateTicketModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        agents={agents}
        notify={notify}
        onCreated={() => setRefreshSignal((s) => s + 1)}
      />
      <ToastList
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
