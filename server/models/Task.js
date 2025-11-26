const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Task title is required'],
    trim: true,
    minlength: [1, 'Title must be at least 1 character long'],
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  status: {
    type: String,
    enum: ['todo', 'in-progress', 'review', 'done'],
    default: 'todo'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
  },
  assignee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reporter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  dueDate: {
    type: Date
  },
  estimatedHours: {
    type: Number,
    min: 0,
    max: 1000
  },
  actualHours: {
    type: Number,
    min: 0,
    default: 0
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: 20
  }],
  attachments: [{
    name: String,
    url: String,
    size: Number,
    type: String,
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  comments: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  }],
  checklist: [{
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    completed: {
      type: Boolean,
      default: false
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    completedAt: Date
  }],
  position: {
    type: Number,
    default: 0
  },
  completedAt: {
    type: Date
  },
  archivedAt: {
    type: Date
  },
  isArchived: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Indexes for better query performance
taskSchema.index({ project: 1, status: 1 });
taskSchema.index({ assignee: 1, status: 1 });
taskSchema.index({ dueDate: 1, status: 1 });
taskSchema.index({ position: 1 });
taskSchema.index({ createdAt: -1 });

// Virtual for overdue status
taskSchema.virtual('isOverdue').get(function() {
  return this.dueDate && this.dueDate < new Date() && this.status !== 'done';
});

// Virtual for completion percentage of checklist
taskSchema.virtual('checklistProgress').get(function() {
  if (!this.checklist || this.checklist.length === 0) return 100;
  
  const completedItems = this.checklist.filter(item => item.completed).length;
  return Math.round((completedItems / this.checklist.length) * 100);
});

// Pre-save middleware to set completed date
taskSchema.pre('save', function(next) {
  // Set completedAt when status changes to done
  if (this.isModified('status')) {
    if (this.status === 'done' && !this.completedAt) {
      this.completedAt = new Date();
    } else if (this.status !== 'done') {
      this.completedAt = undefined;
    }
  }
  
  next();
});

// Post-save middleware to update project stats
taskSchema.post('save', async function(doc) {
  try {
    const Project = mongoose.model('Project');
    const project = await Project.findById(doc.project);
    if (project) {
      await project.updateStats();
    }
  } catch (error) {
    console.error('Error updating project stats:', error);
  }
});

// Post-remove middleware to update project stats
taskSchema.post('remove', async function(doc) {
  try {
    const Project = mongoose.model('Project');
    const project = await Project.findById(doc.project);
    if (project) {
      await project.updateStats();
    }
  } catch (error) {
    console.error('Error updating project stats after task removal:', error);
  }
});

// Method to add comment
taskSchema.methods.addComment = function(userId, content) {
  this.comments.push({
    user: userId,
    content: content
  });
  return this.save();
};

// Method to update comment
taskSchema.methods.updateComment = function(commentId, content) {
  const comment = this.comments.id(commentId);
  if (!comment) {
    throw new Error('Comment not found');
  }
  
  comment.content = content;
  comment.updatedAt = new Date();
  return this.save();
};

// Method to remove comment
taskSchema.methods.removeComment = function(commentId) {
  this.comments.pull(commentId);
  return this.save();
};

// Method to add checklist item
taskSchema.methods.addChecklistItem = function(text) {
  this.checklist.push({ text });
  return this.save();
};

// Method to toggle checklist item
taskSchema.methods.toggleChecklistItem = function(itemId, userId = null) {
  const item = this.checklist.id(itemId);
  if (!item) {
    throw new Error('Checklist item not found');
  }
  
  item.completed = !item.completed;
  if (item.completed) {
    item.completedBy = userId;
    item.completedAt = new Date();
  } else {
    item.completedBy = undefined;
    item.completedAt = undefined;
  }
  
  return this.save();
};

// Method to remove checklist item
taskSchema.methods.removeChecklistItem = function(itemId) {
  this.checklist.pull(itemId);
  return this.save();
};

// Method to archive task
taskSchema.methods.archive = function() {
  this.isArchived = true;
  this.archivedAt = new Date();
  return this.save();
};

// Method to unarchive task
taskSchema.methods.unarchive = function() {
  this.isArchived = false;
  this.archivedAt = undefined;
  return this.save();
};

// Static method to get tasks by status
taskSchema.statics.getByStatus = function(projectId, status) {
  return this.find({ project: projectId, status, isArchived: false })
             .populate('assignee', 'name email avatar')
             .populate('reporter', 'name email avatar')
             .sort({ position: 1, createdAt: -1 });
};

// Static method to get overdue tasks
taskSchema.statics.getOverdue = function(projectId) {
  return this.find({
    project: projectId,
    dueDate: { $lt: new Date() },
    status: { $ne: 'done' },
    isArchived: false
  }).populate('assignee', 'name email avatar');
};

const Task = mongoose.model('Task', taskSchema);

module.exports = Task;
