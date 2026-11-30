// Gymlane backend — Express + Socket.IO entry point.
require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const { errorHandler, notFound } = require('./middleware/error');
const { setIo } = require('./services/notify');
const { startJobs } = require('./jobs/scheduled');

const app = express();
const server = http.createServer(app);

// Socket.IO — real-time notifications (Phase 6).
// Path /api/socket.io so the ALB's /api/* rule routes socket traffic to
// the backend (the default /socket.io/ path would hit the frontend
// target group). The frontend client uses the same path.
const io = new Server(server, {
  path: '/api/socket.io',
  cors: { origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true },
});
app.set('io', io);
setIo(io);
io.on('connection', (socket) => {
  socket.on('join', (userId) => {
    if (userId) socket.join(`user:${userId}`);
  });
  socket.on('disconnect', () => {});
});

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 200 }));

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'gymlane-backend' }));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/members', require('./routes/members'));
app.use('/api/trainers', require('./routes/trainers'));
app.use('/api/plans', require('./routes/plans'));
app.use('/api/subscriptions', require('./routes/subscriptions'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/workouts', require('./routes/workouts'));
app.use('/api/diet', require('./routes/diet'));
app.use('/api/progress', require('./routes/progress'));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Gymlane backend listening on http://localhost:${PORT}`);
  startJobs();
});

module.exports = { app, server, io };
