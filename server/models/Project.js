const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Project title is required'],
    trim: true,
    minlength: [2, 'Title must be at least 2 characters long'],
    maxlength: [100, 'Title cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  color: {
    type: String,
    default: '#3B82F6',
    match: [/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, 'Please enter a valid hex color']
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  members: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    role: {
      type: String,
      enum: ['owner', 'admin', 'member', 'viewer'],
      default: 'member'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    }
  }],
  status: {
    type: String,
    enum: ['active', 'on-hold', 'completed', 'archived'],
    default: 'active'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  dueDate: {
    type: Date
  },
  progress: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  tags: [{
    type: String,
    trim: true,
    maxlength: 20
  }],
  settings: {
    isPublic: {
      type: Boolean,
      default: false
    },
    allowComments: {
      type: Boolean,
      default: true
    },
    taskStatuses: [{
      name: String,
      color: String,
      order: Number
    }]
  },
  stats: {
    totalTasks: {
      type: Number,
      default: 0
    },
    completedTasks: {
      type: Number,
      default: 0
    },
    overdueTasks: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Indexes for better query performance
projectSchema.index({ owner: 1, status: 1 });
projectSchema.index({ 'members.user': 1 });
projectSchema.index({ createdAt: -1 });

// Default task statuses
projectSchema.pre('save', function(next) {
  if (this.isNew && (!this.settings.taskStatuses || this.settings.taskStatuses.length === 0)) {
    this.settings.taskStatuses = [
      { name: 'To Do', color: '#6B7280', order: 1 },
      { name: 'In Progress', color: '#3B82F6', order: 2 },
      { name: 'Review', color: '#F59E0B', order: 3 },
      { name: 'Done', color: '#10B981', order: 4 }
    ];
  }
  next();
});

// Virtual for task completion percentage
projectSchema.virtual('completionRate').get(function() {
  if (this.stats.totalTasks === 0) return 0;
  return Math.round((this.stats.completedTasks / this.stats.totalTasks) * 100);
});

// Method to check if user is a member
projectSchema.methods.isMember = function(userId) {
  return this.owner.equals(userId) || 
         this.members.some(member => member.user.equals(userId));
};

// Method to get user role in project
projectSchema.methods.getUserRole = function(userId) {
  if (this.owner.equals(userId)) return 'owner';
  
  const member = this.members.find(member => member.user.equals(userId));
  return member ? member.role : null;
};

// Method to add member
projectSchema.methods.addMember = function(userId, role = 'member') {
  if (this.isMember(userId)) {
    throw new Error('User is already a member of this project');
  }
  
  this.members.push({
    user: userId,
    role: role
  });
  
  return this.save();
};

// Method to remove member
projectSchema.methods.removeMember = function(userId) {
  this.members = this.members.filter(member => !member.user.equals(userId));
  return this.save();
};

// Method to update stats
projectSchema.methods.updateStats = async function() {
  const Task = mongoose.model('Task');
  
  const stats = await Task.aggregate([
    { $match: { project: this._id } },
    {
      $group: {
        _id: null,
        totalTasks: { $sum: 1 },
        completedTasks: {
          $sum: {
            $cond: [{ $eq: ['$status', 'done'] }, 1, 0]
          }
        },
        overdueTasks: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ['$status', 'done'] },
                  { $lt: ['$dueDate', new Date()] },
                  { $ne: ['$dueDate', null] }
                ]
              },
              1,
              0
            ]
          }
        }
      }
    }
  ]);

  if (stats.length > 0) {
    this.stats = stats[0];
  } else {
    this.stats = { totalTasks: 0, completedTasks: 0, overdueTasks: 0 };
  }

  return this.save();
};

const Project = mongoose.model('Project', projectSchema);

module.exports = Project;
