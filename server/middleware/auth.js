const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production';

// Generate JWT token
const generateToken = (userId) => {
  return jwt.sign(
    { userId }, 
    JWT_SECRET, 
    { 
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      issuer: 'taskmanager-api'
    }
  );
};

// Authentication middleware
const authenticate = async (req, res, next) => {
  try {
    // Get token from header
    const authHeader = req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ 
        success: false,
        message: 'No token provided or invalid format. Please login.' 
      });
    }

    // Extract token
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Get user from database
    const user = await User.findById(decoded.userId).select('-password');
    
    if (!user) {
      return res.status(401).json({ 
        success: false,
        message: 'User not found. Please login again.' 
      });
    }

    // Check if user account is verified (if you implement email verification)
    if (!user.isVerified) {
      return res.status(401).json({ 
        success: false,
        message: 'Account not verified. Please check your email.' 
      });
    }

    // Update last active timestamp
    user.updateLastActive();

    // Add user to request object
    req.user = user;
    next();

  } catch (error) {
    console.error('Authentication error:', error);
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        success: false,
        message: 'Invalid token. Please login again.' 
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false,
        message: 'Token expired. Please login again.' 
      });
    }

    res.status(500).json({ 
      success: false,
      message: 'Authentication failed. Please try again.' 
    });
  }
};

// Optional authentication (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.header('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // No token, but continue
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.userId).select('-password');
    
    if (user && user.isVerified) {
      req.user = user;
      user.updateLastActive();
    }
    
    next();
  } catch (error) {
    // Don't fail on optional auth, just continue without user
    next();
  }
};

// Authorization middleware for different roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        success: false,
        message: 'Authentication required' 
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false,
        message: 'Insufficient permissions' 
      });
    }

    next();
  };
};

// Project membership middleware
const checkProjectMembership = async (req, res, next) => {
  try {
    const Project = require('../models/Project');
    const projectId = req.params.projectId || req.body.project;

    if (!projectId) {
      return res.status(400).json({ 
        success: false,
        message: 'Project ID is required' 
      });
    }

    const project = await Project.findById(projectId);
    
    if (!project) {
      return res.status(404).json({ 
        success: false,
        message: 'Project not found' 
      });
    }

    // Check if user is a member or owner
    if (!project.isMember(req.user._id)) {
      return res.status(403).json({ 
        success: false,
        message: 'Access denied. You are not a member of this project.' 
      });
    }

    // Add project and user role to request
    req.project = project;
    req.userRole = project.getUserRole(req.user._id);
    
    next();
  } catch (error) {
    console.error('Project membership check error:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error checking project membership' 
    });
  }
};

// Project admin middleware (owner or admin role)
const checkProjectAdmin = (req, res, next) => {
  if (!['owner', 'admin'].includes(req.userRole)) {
    return res.status(403).json({ 
      success: false,
      message: 'Admin privileges required for this action' 
    });
  }
  next();
};

// Rate limiting middleware (basic implementation)
const createRateLimit = (windowMs = 15 * 60 * 1000, maxRequests = 100) => {
  const requests = new Map();

  return (req, res, next) => {
    const userId = req.user?._id?.toString() || req.ip;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old requests
    if (requests.has(userId)) {
      const userRequests = requests.get(userId).filter(time => time > windowStart);
      requests.set(userId, userRequests);
    }

    // Get current requests
    const currentRequests = requests.get(userId) || [];

    if (currentRequests.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please try again later.',
        retryAfter: Math.ceil(windowMs / 1000)
      });
    }

    // Add current request
    currentRequests.push(now);
    requests.set(userId, currentRequests);

    next();
  };
};

module.exports = {
  generateToken,
  authenticate,
  optionalAuth,
  authorize,
  checkProjectMembership,
  checkProjectAdmin,
  createRateLimit
};
