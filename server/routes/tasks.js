const express = require('express');
const { body, validationResult } = require('express-validator');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { authenticate, checkProjectMembership } = require('../middleware/auth');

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
const taskValidation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Task title must be between 1 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Description cannot exceed 1000 characters'),
  body('status')
    .optional()
    .isIn(['todo', 'in-progress', 'review', 'done'])
    .withMessage('Status must be todo, in-progress, review, or done'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Priority must be low, medium, high, or urgent'),
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Due date must be a valid date'),
  body('estimatedHours')
    .optional()
    .isNumeric()
    .withMessage('Estimated hours must be a number')
];

// @route   GET /api/tasks
// @desc    Get tasks (with optional project filter)
// @access  Private
router.get('/', authenticate, async (req, res) => {
  try {
    const { 
      project, 
      status, 
      priority, 
      assignee, 
      search, 
      page = 1, 
      limit = 20, 
      sort = 'createdAt',
      includeArchived = 'false'
    } = req.query;

    // Build query
    const query = {};

    // Project filter
    if (project) {
      // Verify user has access to this project
      const projectDoc = await Project.findById(project);
      if (!projectDoc || !projectDoc.isMember(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied to this project'
        });
      }
      query.project = project;
    } else {
      // Get all projects user has access to
      const userProjects = await Project.find({
        $or: [
          { owner: req.user._id },
          { 'members.user': req.user._id }
        ]
      }).select('_id');
      
      query.project = { $in: userProjects.map(p => p._id) };
    }

    // Status filter
    if (status && status !== 'all') {
      query.status = status;
    }

    // Priority filter
    if (priority && priority !== 'all') {
      query.priority = priority;
    }

    // Assignee filter
    if (assignee) {
      if (assignee === 'me') {
        query.assignee = req.user._id;
      } else if (assignee === 'unassigned') {
        query.assignee = null;
      } else {
        query.assignee = assignee;
      }
    }

    // Archive filter
    if (includeArchived === 'false') {
      query.isArchived = false;
    }

    // Search filter
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { tags: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get tasks with pagination
    const tasks = await Task.find(query)
      .populate('assignee', 'name email avatar')
      .populate('reporter', 'name email avatar')
      .populate('project', 'title color')
      .populate('comments.user', 'name email avatar')
      .sort(sort.startsWith('-') ? { [sort.substring(1)]: -1 } : { [sort]: 1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const total = await Task.countDocuments(query);

    res.json({
      success: true,
      data: {
        tasks,
        pagination: {
          current: parseInt(page),
          pages: Math.ceil(total / parseInt(limit)),
          total,
          hasNext: skip + tasks.length < total,
          hasPrev: parseInt(page) > 1
        }
      }
    });

  } catch (error) {
    console.error('Get tasks error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get tasks'
    });
  }
});

// @route   POST /api/tasks
// @desc    Create a new task
// @access  Private
router.post('/', authenticate, [
  ...taskValidation,
  body('project')
    .isMongoId()
    .withMessage('Valid project ID is required')
], handleValidationErrors, async (req, res) => {
  try {
    const { title, description, status, priority, project, assignee, dueDate, estimatedHours, tags } = req.body;

    // Verify user has access to this project
    const projectDoc = await Project.findById(project);
    if (!projectDoc || !projectDoc.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this project'
      });
    }

    // Verify assignee is a project member if provided
    if (assignee && !projectDoc.isMember(assignee)) {
      return res.status(400).json({
        success: false,
        message: 'Assignee must be a project member'
      });
    }

    // Get the highest position for ordering
    const lastTask = await Task.findOne({ project }).sort({ position: -1 });
    const position = lastTask ? lastTask.position + 1 : 0;

    const task = new Task({
      title: title.trim(),
      description: description?.trim(),
      status: status || 'todo',
      priority: priority || 'medium',
      project,
      assignee: assignee || null,
      reporter: req.user._id,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      estimatedHours,
      tags: tags || [],
      position
    });

    await task.save();

    // Populate related fields
    await task.populate('assignee', 'name email avatar');
    await task.populate('reporter', 'name email avatar');
    await task.populate('project', 'title color');

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: { task }
    });

  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create task'
    });
  }
});

// @route   GET /api/tasks/:taskId
// @desc    Get a specific task
// @access  Private
router.get('/:taskId', authenticate, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId)
      .populate('assignee', 'name email avatar')
      .populate('reporter', 'name email avatar')
      .populate('project', 'title color')
      .populate('comments.user', 'name email avatar')
      .populate('checklist.completedBy', 'name email avatar');

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project._id);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    res.json({
      success: true,
      data: { task }
    });

  } catch (error) {
    console.error('Get task error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get task'
    });
  }
});

// @route   PUT /api/tasks/:taskId
// @desc    Update a task
// @access  Private
router.put('/:taskId', authenticate, taskValidation, handleValidationErrors, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    const allowedUpdates = [
      'title', 'description', 'status', 'priority', 'assignee', 
      'dueDate', 'estimatedHours', 'actualHours', 'tags'
    ];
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

    // Verify assignee is a project member if provided
    if (updates.assignee && !project.isMember(updates.assignee)) {
      return res.status(400).json({
        success: false,
        message: 'Assignee must be a project member'
      });
    }

    // Convert dueDate if provided
    if (updates.dueDate) {
      updates.dueDate = new Date(updates.dueDate);
    }

    // Update task
    Object.keys(updates).forEach(key => {
      task[key] = updates[key];
    });

    await task.save();

    // Populate related fields
    await task.populate('assignee', 'name email avatar');
    await task.populate('reporter', 'name email avatar');
    await task.populate('project', 'title color');

    res.json({
      success: true,
      message: 'Task updated successfully',
      data: { task }
    });

  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update task'
    });
  }
});

// @route   PUT /api/tasks/:taskId/position
// @desc    Update task position (for drag and drop)
// @access  Private
router.put('/:taskId/position', authenticate, [
  body('newPosition')
    .isNumeric()
    .withMessage('New position must be a number'),
  body('newStatus')
    .optional()
    .isIn(['todo', 'in-progress', 'review', 'done'])
    .withMessage('Status must be todo, in-progress, review, or done')
], handleValidationErrors, async (req, res) => {
  try {
    const { newPosition, newStatus } = req.body;
    const task = await Task.findById(req.params.taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    const oldPosition = task.position;
    const oldStatus = task.status;
    
    // Update status if provided
    if (newStatus && newStatus !== oldStatus) {
      task.status = newStatus;
    }

    // Update position
    task.position = newPosition;
    await task.save();

    // Reorder other tasks if needed
    if (newStatus === oldStatus) {
      // Same column, reorder positions
      if (newPosition > oldPosition) {
        // Moving down
        await Task.updateMany(
          { 
            project: task.project, 
            status: task.status,
            position: { $gt: oldPosition, $lte: newPosition },
            _id: { $ne: task._id }
          },
          { $inc: { position: -1 } }
        );
      } else if (newPosition < oldPosition) {
        // Moving up
        await Task.updateMany(
          { 
            project: task.project, 
            status: task.status,
            position: { $gte: newPosition, $lt: oldPosition },
            _id: { $ne: task._id }
          },
          { $inc: { position: 1 } }
        );
      }
    } else {
      // Different column, adjust both columns
      // Decrease positions in old column
      await Task.updateMany(
        { 
          project: task.project, 
          status: oldStatus,
          position: { $gt: oldPosition },
          _id: { $ne: task._id }
        },
        { $inc: { position: -1 } }
      );

      // Increase positions in new column
      await Task.updateMany(
        { 
          project: task.project, 
          status: newStatus,
          position: { $gte: newPosition },
          _id: { $ne: task._id }
        },
        { $inc: { position: 1 } }
      );
    }

    res.json({
      success: true,
      message: 'Task position updated successfully',
      data: { task }
    });

  } catch (error) {
    console.error('Update task position error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update task position'
    });
  }
});

// @route   DELETE /api/tasks/:taskId
// @desc    Delete a task
// @access  Private
router.delete('/:taskId', authenticate, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    await Task.findByIdAndDelete(req.params.taskId);

    res.json({
      success: true,
      message: 'Task deleted successfully'
    });

  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete task'
    });
  }
});

// @route   POST /api/tasks/:taskId/comments
// @desc    Add a comment to a task
// @access  Private
router.post('/:taskId/comments', authenticate, [
  body('content')
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Comment content must be between 1 and 500 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { content } = req.body;
    const task = await Task.findById(req.params.taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    await task.addComment(req.user._id, content.trim());
    await task.populate('comments.user', 'name email avatar');

    res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: { 
        comment: task.comments[task.comments.length - 1]
      }
    });

  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add comment'
    });
  }
});

// @route   POST /api/tasks/:taskId/checklist
// @desc    Add a checklist item
// @access  Private
router.post('/:taskId/checklist', authenticate, [
  body('text')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Checklist text must be between 1 and 200 characters')
], handleValidationErrors, async (req, res) => {
  try {
    const { text } = req.body;
    const task = await Task.findById(req.params.taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    await task.addChecklistItem(text.trim());

    res.status(201).json({
      success: true,
      message: 'Checklist item added successfully',
      data: { 
        checklistItem: task.checklist[task.checklist.length - 1]
      }
    });

  } catch (error) {
    console.error('Add checklist item error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add checklist item'
    });
  }
});

// @route   PUT /api/tasks/:taskId/checklist/:itemId
// @desc    Toggle checklist item completion
// @access  Private
router.put('/:taskId/checklist/:itemId', authenticate, async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);
    
    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found'
      });
    }

    // Verify user has access to this task's project
    const project = await Project.findById(task.project);
    if (!project || !project.isMember(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to this task'
      });
    }

    await task.toggleChecklistItem(req.params.itemId, req.user._id);

    res.json({
      success: true,
      message: 'Checklist item updated successfully',
      data: { task }
    });

  } catch (error) {
    console.error('Toggle checklist item error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update checklist item'
    });
  }
});

module.exports = router;
