const express = require('express');
const { body, validationResult } = require('express-validator');
const Project = require('../models/Project');
const User = require('../models/User');
const Task = require('../models/Task');
const { authenticate, checkProjectMembership, checkProjectAdmin } = require('../middleware/auth');

const router = express.Router();

// Helper function to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg
      }))
    });
  }
  next();
};

// Validation rules
const projectValidation = [
  body('title')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Project title must be between 2 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('color')
    .optional()
    .matches(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
    .withMessage('Color must be a valid hex color'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Priority must be low, medium, high, or urgent'),
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Due date must be a valid date')
];

// @route   GET /api/projects
// @desc    Get all projects for the authenticated user
// @access  Private
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, search, page = 1, limit = 10, sort = 'createdAt' } = req.query;

    // Build query
    const query = {
      $or: [
        { owner: req.user._id },
        { 'members.user': req.user._id }
      ]
    };

    // Add status filter
    if (status && status !== 'all') {
      query.status = status;
    }

    // Add search filter
    if (search) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { title: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } },
          { tags: { $in: [new RegExp(search, 'i')] } }
        ]
      });
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get projects with pagination
    const projects = await Project.find(query)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar')
      .sort(sort.startsWith('-') ? { [sort.substring(1)]: -1 } : { [sort]: 1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const total = await Project.countDocuments(query);

    res.json({
      success: true,
      data: {
        projects,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          hasNext: skip + projects.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });

  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get projects'
    });
  }
});

// @route   POST /api/projects
// @desc    Create a new project
// @access  Private
router.post('/', authenticate, projectValidation, handleValidationErrors, async (req, res) => {
  try {
    const { title, description, color, priority, dueDate, tags } = req.body;

    const project = new Project({
      title: title.trim(),
      description: description?.trim(),
      color,
      priority,
      owner: req.user._id,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      tags: tags || []
    });

    await project.save();

    // Add project to user's projects array
    await User.findByIdAndUpdate(req.user._id, {
      $push: { projects: project._id }
    });

    // Populate owner information
    await project.populate('owner', 'name email avatar');

    res.status(201).json({
      success: true,
      message: 'Project created successfully',
      data: { project }
    });

  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create project'
    });
  }
});

// @route   GET /api/projects/:projectId
// @desc    Get a specific project
// @access  Private
router.get('/:projectId', authenticate, checkProjectMembership, async (req, res) => {
  try {
    const project = await Project.findById(req.params.projectId)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar');

    res.json({
      success: true,
      data: {
        project,
        userRole: req.userRole
      }
    });

  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get project'
    });
  }
});

// @route   PUT /api/projects/:projectId
// @desc    Update a project
// @access  Private
router.put('/:projectId', authenticate, checkProjectMembership, checkProjectAdmin, projectValidation, handleValidationErrors, async (req, res) => {
  try {
    const allowedUpdates = ['title', 'description', 'color', 'priority', 'status', 'dueDate', 'tags'];
    const updates = {};

    // Filter allowed updates
    Object.keys(req.body).forEach(key => {
      if (allowedUpdates.includes(key)) {
        updates[key] = req.body[key];
      }
    });

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid updates provided'
      });
    }

    // Convert dueDate if provided
    if (updates.dueDate) {
      updates.dueDate = new Date(updates.dueDate);
    }

    const project = await Project.findByIdAndUpdate(
      req.params.projectId,
      updates,
      { new: true, runValidators: true }
    ).populate('owner', 'name email avatar')
     .populate('members.user', 'name email avatar');

    res.json({
      success: true,
      message: 'Project updated successfully',
      data: { project }
    });

  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update project'
    });
  }
});

// @route   DELETE /api/projects/:projectId
// @desc    Delete a project
// @access  Private
router.delete('/:projectId', authenticate, checkProjectMembership, async (req, res) => {
  try {
    // Only project owner can delete
    if (req.userRole !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only project owner can delete the project'
      });
    }

    // Delete all tasks in the project
    await Task.deleteMany({ project: req.params.projectId });

    // Remove project from all users' projects arrays
    await User.updateMany(
      { projects: req.params.projectId },
      { $pull: { projects: req.params.projectId } }
    );

    // Delete the project
    await Project.findByIdAndDelete(req.params.projectId);

    res.json({
      success: true,
      message: 'Project deleted successfully'
    });

  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete project'
    });
  }
});

// @route   POST /api/projects/:projectId/members
// @desc    Add a member to the project
// @access  Private
router.post('/:projectId/members', authenticate, checkProjectMembership, checkProjectAdmin, [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('role')
    .optional()
    .isIn(['admin', 'member', 'viewer'])
    .withMessage('Role must be admin, member, or viewer')
], handleValidationErrors, async (req, res) => {
  try {
    const { email, role = 'member' } = req.body;

    // Find user by email
    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found with this email'
      });
    }

    // Check if user is already a member
    if (req.project.isMember(user._id)) {
      return res.status(409).json({
        success: false,
        message: 'User is already a member of this project'
      });
    }

    // Add member to project
    await req.project.addMember(user._id, role);

    // Add project to user's projects array
    await User.findByIdAndUpdate(user._id, {
      $addToSet: { projects: req.project._id }
    });

    // Get updated project
    const updatedProject = await Project.findById(req.params.projectId)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar');

    res.json({
      success: true,
      message: 'Member added successfully',
      data: { project: updatedProject }
    });

  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add member'
    });
  }
});

// @route   PUT /api/projects/:projectId/members/:userId
// @desc    Update member role
// @access  Private
router.put('/:projectId/members/:userId', authenticate, checkProjectMembership, checkProjectAdmin, [
  body('role')
    .isIn(['admin', 'member', 'viewer'])
    .withMessage('Role must be admin, member, or viewer')
], handleValidationErrors, async (req, res) => {
  try {
    const { role } = req.body;
    const { userId } = req.params;

    // Find member
    const member = req.project.members.find(m => m.user.equals(userId));
    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found in this project'
      });
    }

    // Update role
    member.role = role;
    await req.project.save();

    // Get updated project
    const updatedProject = await Project.findById(req.params.projectId)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar');

    res.json({
      success: true,
      message: 'Member role updated successfully',
      data: { project: updatedProject }
    });

  } catch (error) {
    console.error('Update member role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update member role'
    });
  }
});

// @route   DELETE /api/projects/:projectId/members/:userId
// @desc    Remove a member from the project
// @access  Private
router.delete('/:projectId/members/:userId', authenticate, checkProjectMembership, checkProjectAdmin, async (req, res) => {
  try {
    const { userId } = req.params;

    // Cannot remove the project owner
    if (req.project.owner.equals(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove project owner'
      });
    }

    // Remove member from project
    await req.project.removeMember(userId);

    // Remove project from user's projects array
    await User.findByIdAndUpdate(userId, {
      $pull: { projects: req.project._id }
    });

    // Get updated project
    const updatedProject = await Project.findById(req.params.projectId)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar');

    res.json({
      success: true,
      message: 'Member removed successfully',
      data: { project: updatedProject }
    });

  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove member'
    });
  }
});

// @route   GET /api/projects/:projectId/stats
// @desc    Get project statistics
// @access  Private
router.get('/:projectId/stats', authenticate, checkProjectMembership, async (req, res) => {
  try {
    // Update project stats first
    await req.project.updateStats();

    // Get detailed task statistics
    const taskStats = await Task.aggregate([
      { $match: { project: req.project._id, isArchived: false } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          avgHours: { $avg: '$actualHours' }
        }
      }
    ]);

    // Get priority distribution
    const priorityStats = await Task.aggregate([
      { $match: { project: req.project._id, isArchived: false } },
      {
        $group: {
          _id: '$priority',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get overdue tasks count
    const overdueTasks = await Task.countDocuments({
      project: req.project._id,
      dueDate: { $lt: new Date() },
      status: { $ne: 'done' },
      isArchived: false
    });

    res.json({
      success: true,
      data: {
        project: {
          id: req.project._id,
          title: req.project.title,
          stats: req.project.stats,
          completionRate: req.project.completionRate
        },
        tasksByStatus: taskStats,
        tasksByPriority: priorityStats,
        overdueTasks,
        totalMembers: req.project.members.length + 1 // +1 for owner
      }
    });

  } catch (error) {
    console.error('Get project stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get project statistics'
    });
  }
});

module.exports = router;
