require('dotenv').config();
const dns = require('dns');
const mongoose = require('mongoose');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const conversationEntrySchema = new mongoose.Schema(
  {
    senderType: {
      type: String,
      enum: ['Customer', 'Agent', 'AI_Draft'],
      required: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const ticketSchema = new mongoose.Schema(
  {
    ticketId: {
      type: String,
      unique: true,
      trim: true,
      index: true,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters'],
      maxlength: 120,
    },
    customerEmail: {
      type: String,
      required: [true, 'Customer email is required'],
      trim: true,
      lowercase: true,
      match: [EMAIL_REGEX, 'Please provide a valid customer email address'],
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Subject is required'],
      trim: true,
      minlength: [3, 'Subject must be at least 3 characters'],
      maxlength: 200,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: 5000,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 80,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved', 'Closed'],
      default: 'Open',
      index: true,
    },
    assignedAgent: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    conversationHistory: {
      type: [conversationEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

ticketSchema.index({ createdAt: -1 });
ticketSchema.index({ subject: 'text', description: 'text', customerName: 'text' });

ticketSchema.pre('validate', function generateTicketId(next) {
  if (!this.ticketId) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const timePart = Date.now().toString(36).slice(-4).toUpperCase();
    this.ticketId = `TKT-${timePart}${suffix}`;
  }
  next();
});

const faqSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'FAQ title is required'],
      trim: true,
      maxlength: 200,
      index: true,
    },
    question: {
      type: String,
      required: [true, 'FAQ question is required'],
      trim: true,
      maxlength: 500,
    },
    answer: {
      type: String,
      required: [true, 'FAQ answer is required'],
      trim: true,
      maxlength: 4000,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 80,
      index: true,
    },
  },
  { timestamps: true }
);

const agentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Agent name is required'],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Agent email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [EMAIL_REGEX, 'Please provide a valid agent email address'],
    },
    role: {
      type: String,
      default: 'Support Agent',
      trim: true,
      maxlength: 80,
    },
  },
  { timestamps: true }
);

const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema);
const FAQ = mongoose.models.FAQ || mongoose.model('FAQ', faqSchema);
const Agent = mongoose.models.Agent || mongoose.model('Agent', agentSchema);

const DEFAULT_AGENTS = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@supportdesk.ai', role: 'Senior Support Engineer' },
  { name: 'Maya Lin', email: 'maya.lin@supportdesk.ai', role: 'Billing & Account Specialist' },
  { name: 'Liam Carter', email: 'liam.carter@supportdesk.ai', role: 'Technical Support Lead' },
  { name: 'Sofia Alvarez', email: 'sofia.alvarez@supportdesk.ai', role: 'Customer Success Agent' },
];

const DEFAULT_FAQS = [
  {
    title: 'Password Reset and Account Recovery',
    category: 'Account',
    question: 'How do I reset my password or recover a locked account?',
    answer:
      'Click "Forgot Password" on the sign-in screen and enter your registered email address. A password reset link valid for 30 minutes will be sent to your inbox. If your account was locked after 5 failed attempts, wait 15 minutes or use the reset link to unlock it immediately.',
  },
  {
    title: 'Subscription Billing Cycles and Invoices',
    category: 'Billing',
    question: 'Where can I download my monthly invoices and update billing details?',
    answer:
      'Navigate to Settings > Billing & Invoices to view past receipts, download PDF invoices, and update your credit card or tax ID. Charges are billed automatically on the same day each month or year depending on your plan.',
  },
  {
    title: 'Refund Policy and Cancellation',
    category: 'Billing',
    question: 'What is your refund policy if I cancel my subscription?',
    answer:
      'Annual plans are eligible for a full refund within 14 days of initial purchase or renewal. Monthly plans can be canceled anytime from Settings > Billing; your access remains active until the end of the current billing period.',
  },
  {
    title: 'Two-Factor Authentication (2FA) Setup',
    category: 'Security',
    question: 'How do I enable two-factor authentication (2FA) on my account?',
    answer:
      'Go to Profile > Security > Two-Factor Authentication and scan the QR code with an authenticator app such as Google Authenticator or Authy. Save your 10 one-time backup recovery codes in a safe place.',
  },
  {
    title: 'API Key Generation and Rate Limits',
    category: 'Developer API',
    question: 'How do I create an API key and what are the request rate limits?',
    answer:
      'Open Developer Settings > API Keys and click "Generate New Key". Standard plans allow 120 requests per minute, while Pro and Enterprise plans allow 600 and 2,500 requests per minute respectively. Keep keys secret and never expose them in browser code.',
  },
  {
    title: 'Team Member Invitations and Roles',
    category: 'Workspace',
    question: 'How can I invite team members and assign Admin or Agent permissions?',
    answer:
      'Workspace Owners and Admins can invite members from Settings > Team by entering their email address and choosing Viewer, Agent, or Admin role. Invitations expire after 7 days and can be resent from the Pending Invites tab.',
  },
  {
    title: 'Webhook Delivery Failures and Retries',
    category: 'Developer API',
    question: 'Why are my webhooks failing and how does automatic retry work?',
    answer:
      'Webhooks expect an HTTP 2xx response within 5 seconds. Failed deliveries are retried automatically with exponential backoff up to 6 times over 24 hours. Inspect delivery logs under Developer Settings > Webhooks.',
  },
  {
    title: 'Data Export and GDPR Deletion Requests',
    category: 'Security',
    question: 'How do I export my workspace data or request permanent account deletion?',
    answer:
      'You can export tickets, customers, and audit logs in JSON or CSV format from Settings > Data Management. For permanent GDPR deletion, submit a deletion request from Settings > Privacy; all records are purged within 72 hours.',
  },
  {
    title: 'SSO SAML Integration Guide',
    category: 'Security',
    question: 'Does the platform support Single Sign-On (SSO) with Okta or Google Workspace?',
    answer:
      'Yes, Enterprise plans support SAML 2.0 SSO with Okta, Azure AD, and Google Workspace. Upload your Identity Provider metadata XML under Settings > Security > Single Sign-On and verify your domain via DNS TXT record.',
  },
  {
    title: 'SLA Response Times by Priority Level',
    category: 'Support',
    question: 'What are the guaranteed SLA response times for Critical and High priority tickets?',
    answer:
      'Critical priority tickets receive an initial engineering response within 1 hour (24/7). High priority tickets are answered within 4 business hours, Medium within 12 business hours, and Low within 24 business hours.',
  },
  {
    title: 'Slack and Email Notification Rules',
    category: 'Integrations',
    question: 'How do I connect Slack notifications for newly created Critical tickets?',
    answer:
      'Go to Integrations > Slack, authorize your Slack workspace, and select a target channel. You can filter notifications by ticket priority, status change, or assigned agent.',
  },
];

const DEFAULT_TICKETS = [
  {
    ticketId: 'TKT-1001',
    customerName: 'Elena Vance',
    customerEmail: 'elena.vance@acmecorp.io',
    subject: 'Unable to reset password after 5 failed login attempts',
    description:
      'My account got locked after entering the wrong password several times and the reset email has not arrived after 10 minutes.',
    category: 'Account',
    priority: 'High',
    status: 'Open',
    assignedAgent: 'Aarav Sharma',
    conversationHistory: [
      {
        senderType: 'Customer',
        senderName: 'Elena Vance',
        message: 'I checked my spam folder too and still cannot unlock my account before our morning standup.',
      },
    ],
  },
  {
    ticketId: 'TKT-1002',
    customerName: 'Marcus Sterling',
    customerEmail: 'm.sterling@fintechlabs.com',
    subject: 'Webhook deliveries timing out with 504 errors',
    description:
      'Our production webhook endpoint was down for 15 minutes during maintenance. Will missed ticket.created events be retried automatically?',
    category: 'Developer API',
    priority: 'Critical',
    status: 'In Progress',
    assignedAgent: 'Liam Carter',
    conversationHistory: [
      {
        senderType: 'Customer',
        senderName: 'Marcus Sterling',
        message: 'We restored our endpoint at 09:30 UTC. Can you confirm if retries are queued?',
      },
      {
        senderType: 'Agent',
        senderName: 'Liam Carter',
        message: 'Checking your webhook delivery queue right now and verifying backoff status.',
      },
    ],
  },
  {
    ticketId: 'TKT-1003',
    customerName: 'Priya Nair',
    customerEmail: 'priya@designstudio.co',
    subject: 'Need PDF invoice for last month annual renewal',
    description:
      'Our finance team needs the tax-compliant PDF invoice for our annual subscription renewed three days ago.',
    category: 'Billing',
    priority: 'Medium',
    status: 'Resolved',
    assignedAgent: 'Maya Lin',
    conversationHistory: [
      {
        senderType: 'Agent',
        senderName: 'Maya Lin',
        message: 'You can download the PDF receipt directly from Settings > Billing & Invoices. I also emailed a copy to your billing contact.',
      },
    ],
  },
  {
    ticketId: 'TKT-1004',
    customerName: 'Daniel Kim',
    customerEmail: 'dkim@cloudops.dev',
    subject: 'Request to enable SAML SSO with Okta',
    description:
      'We upgraded to Enterprise and want to configure Okta SAML 2.0 SSO for 45 engineering team members.',
    category: 'Security',
    priority: 'Medium',
    status: 'Open',
    assignedAgent: 'Sofia Alvarez',
    conversationHistory: [],
  },
  {
    ticketId: 'TKT-1005',
    customerName: 'Hannah Brooks',
    customerEmail: 'hannah@retailpulse.com',
    subject: 'API rate limit exceeded during bulk ticket import',
    description:
      'We are importing historical support tickets and hitting HTTP 429 errors. What is our plan rate limit?',
    category: 'Developer API',
    priority: 'Low',
    status: 'Closed',
    assignedAgent: 'Liam Carter',
    conversationHistory: [],
  },
];

async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    console.warn('[MongoDB] MONGODB_URI is not set. Database features will remain unavailable until configured.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log('[MongoDB] Connected to MongoDB Atlas');
    return true;
  } catch (error) {
    const isSrvDnsError =
      uri.startsWith('mongodb+srv://') &&
      /querySrv|EBADRESP|ETIMEOUT|ENOTFOUND|ECONNREFUSED/i.test(error.message || '');

    if (isSrvDnsError) {
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await mongoose.connect(uri, {
          serverSelectionTimeoutMS: 8000,
        });
        console.log('[MongoDB] Connected to MongoDB Atlas (via fallback DNS)');
        return true;
      } catch (retryError) {
        console.error('[MongoDB] Connection failed:', retryError.message);
        return false;
      }
    }

    console.error('[MongoDB] Connection failed:', error.message);
    return false;
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getDbStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

async function seedDatabaseIfEmpty() {
  if (mongoose.connection.readyState !== 1) {
    return { seeded: false, reason: 'MongoDB not connected' };
  }

  let seededCount = 0;

  const agentCount = await Agent.countDocuments();
  if (agentCount === 0) {
    await Agent.insertMany(DEFAULT_AGENTS);
    seededCount += DEFAULT_AGENTS.length;
  }

  const faqCount = await FAQ.countDocuments();
  if (faqCount === 0) {
    await FAQ.insertMany(DEFAULT_FAQS);
    seededCount += DEFAULT_FAQS.length;
  }

  const ticketCount = await Ticket.countDocuments();
  if (ticketCount === 0) {
    await Ticket.insertMany(DEFAULT_TICKETS);
    seededCount += DEFAULT_TICKETS.length;
  }

  if (seededCount > 0) {
    console.log(`[Seed] Inserted ${seededCount} starter records into MongoDB`);
  }

  return { seeded: seededCount > 0, inserted: seededCount };
}

if (require.main === module && process.argv.includes('--seed')) {
  (async () => {
    const connected = await connectDB();
    if (!connected) {
      process.exit(1);
    }
    const result = await seedDatabaseIfEmpty();
    console.log('[Seed] Done:', result);
    await disconnectDB();
    process.exit(0);
  })();
}

module.exports = {
  connectDB,
  disconnectDB,
  getDbStatus,
  seedDatabaseIfEmpty,
  Ticket,
  FAQ,
  Agent,
  DEFAULT_FAQS,
  DEFAULT_AGENTS,
  DEFAULT_TICKETS,
};
