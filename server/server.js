const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const http = require('http');
const socketIo = require('socket.io');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: [process.env.CLIENT_URL || "http://localhost:3000", "http://localhost:3001", "http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "DELETE"]
  }
});

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/taskmanagement';

// Middleware
app.use(cors({
  origin: [process.env.CLIENT_URL || "http://localhost:3000", "http://localhost:3001", "http://localhost:3000"],
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/projects', require('./routes/projects'));

// Basic route for testing
app.get('/', (req, res) => {
  res.json({ 
    message: 'Task Management API is running!',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      tasks: '/api/tasks',
      projects: '/api/projects'
    }
  });
});

// MongoDB Connection
const connectDB = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ MongoDB connected successfully');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    // In production, you might want to exit the process
    // process.exit(1);
  }
};

// Socket.io Connection Handling
io.on('connection', (socket) => {
  console.log('👤 User connected:', socket.id);

  // Join a project room for real-time updates
  socket.on('join_project', (projectId) => {
    socket.join(`project_${projectId}`);
    console.log(`🏠 User ${socket.id} joined project ${projectId}`);
  });

  // Leave a project room
  socket.on('leave_project', (projectId) => {
    socket.leave(`project_${projectId}`);
    console.log(`🚪 User ${socket.id} left project ${projectId}`);
  });

  // Handle task updates
  socket.on('task_updated', (data) => {
    socket.to(`project_${data.projectId}`).emit('task_updated', data);
  });

  // Handle new task creation
  socket.on('task_created', (data) => {
    socket.to(`project_${data.projectId}`).emit('task_created', data);
  });

  // Handle task deletion
  socket.on('task_deleted', (data) => {
    socket.to(`project_${data.projectId}`).emit('task_deleted', data);
  });

  // Handle task status change
  socket.on('task_status_changed', (data) => {
    socket.to(`project_${data.projectId}`).emit('task_status_changed', data);
  });

  socket.on('disconnect', () => {
    console.log('👋 User disconnected:', socket.id);
  });
});

// Start server
const startServer = async () => {
  // Connect to MongoDB first
  await connectDB();
  
  server.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
    console.log(`📱 Socket.io is ready for real-time connections`);
    console.log(`🌐 API available at http://localhost:${PORT}`);
  });
};

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.error('Unhandled Promise Rejection:', err.message);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err.message);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down server...');
  await mongoose.connection.close();
  server.close(() => {
    console.log('✅ Server closed successfully');
    process.exit(0);
  });
});

startServer();
