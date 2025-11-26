import React, { useState } from 'react';
import { Task } from '../services/api';
import * as api from '../services/api';
import { useSocket } from '../contexts/SocketContext';
import LoadingSpinner from './LoadingSpinner';
import {
  PlusIcon,
  CalendarIcon,
  UserIcon,
  ChatBubbleLeftIcon,
  EllipsisVerticalIcon,
} from '@heroicons/react/24/outline';

interface KanbanBoardProps {
  tasks: Task[];
  onTaskUpdate: (tasks: Task[]) => void;
  projectId: string;
}

interface TaskCardProps {
  task: Task;
  onTaskUpdate: (task: Task) => void;
  onTaskDelete: (taskId: string) => void;
}

const TaskCard: React.FC<TaskCardProps> = ({ task, onTaskUpdate, onTaskDelete }) => {
  const [loading, setLoading] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'border-l-red-500';
      case 'medium':
        return 'border-l-yellow-500';
      case 'low':
        return 'border-l-green-500';
      default:
        return 'border-l-gray-300';
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (task.status === newStatus) return;
    
    setLoading(true);
    try {
      const response = await api.updateTask(task._id, { status: newStatus as Task['status'] });
      if (response.data?.task) {
        onTaskUpdate(response.data.task);
      }
    } catch (error) {
      console.error('Error updating task status:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`bg-white rounded-lg shadow-sm border-l-4 ${getPriorityColor(task.priority)} p-4 mb-3 hover:shadow-md transition-shadow cursor-pointer`}>
      {loading && (
        <div className="absolute inset-0 bg-white bg-opacity-75 flex items-center justify-center rounded-lg">
          <LoadingSpinner size="small" />
        </div>
      )}
      
      <div className="flex justify-between items-start mb-2">
        <h4 className="text-sm font-semibold text-gray-900 line-clamp-2">
          {task.title}
        </h4>
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-1 text-gray-400 hover:text-gray-600 rounded"
          >
            <EllipsisVerticalIcon className="w-4 h-4" />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-6 bg-white rounded-md shadow-lg py-1 z-10 min-w-32">
              <button
                onClick={() => handleStatusChange('todo')}
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Move to To Do
              </button>
              <button
                onClick={() => handleStatusChange('in-progress')}
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Move to In Progress
              </button>
              <button
                onClick={() => handleStatusChange('review')}
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Move to Review
              </button>
              <button
                onClick={() => handleStatusChange('done')}
                className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                Move to Done
              </button>
              <hr className="my-1" />
              <button
                onClick={() => onTaskDelete(task._id)}
                className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                Delete Task
              </button>
            </div>
          )}
        </div>
      </div>

      {task.description && (
        <p className="text-xs text-gray-600 mb-3 line-clamp-2">
          {task.description}
        </p>
      )}

      <div className="flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-2">
          {(task.assignees && task.assignees.length > 0) || task.assignee ? (
            <div className="flex items-center">
              <UserIcon className="w-3 h-3 mr-1" />
              <span>{task.assignees?.length || 1}</span>
            </div>
          ) : null}
          {task.comments && task.comments.length > 0 && (
            <div className="flex items-center">
              <ChatBubbleLeftIcon className="w-3 h-3 mr-1" />
              <span>{task.comments.length}</span>
            </div>
          )}
        </div>
        
        {task.dueDate && (
          <div className="flex items-center">
            <CalendarIcon className="w-3 h-3 mr-1" />
            <span>{new Date(task.dueDate).toLocaleDateString()}</span>
          </div>
        )}
      </div>

      {task.priority && (
        <div className="mt-2">
          <span className={`inline-block text-xs px-2 py-1 rounded-full ${
            task.priority === 'high' 
              ? 'bg-red-100 text-red-800' 
              : task.priority === 'medium'
              ? 'bg-yellow-100 text-yellow-800'
              : 'bg-green-100 text-green-800'
          }`}>
            {task.priority}
          </span>
        </div>
      )}
    </div>
  );
};

export default function KanbanBoard({ tasks, onTaskUpdate, projectId }: KanbanBoardProps) {
  const { emitTaskUpdate, emitTaskDeleted } = useSocket();
  const [loading, setLoading] = useState(false);

  const columns = [
    { id: 'todo', title: 'To Do', color: 'bg-gray-50' },
    { id: 'in-progress', title: 'In Progress', color: 'bg-blue-50' },
    { id: 'review', title: 'Review', color: 'bg-yellow-50' },
    { id: 'done', title: 'Done', color: 'bg-green-50' },
  ];

  const getTasksByStatus = (status: string) => {
    return tasks.filter(task => task.status === status);
  };

  const handleTaskUpdate = (updatedTask: Task) => {
    const updatedTasks = tasks.map(task =>
      task._id === updatedTask._id ? updatedTask : task
    );
    onTaskUpdate(updatedTasks);
    emitTaskUpdate({ task: updatedTask, projectId });
  };

  const handleTaskDelete = async (taskId: string) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    
    setLoading(true);
    try {
      await api.deleteTask(taskId);
      const updatedTasks = tasks.filter(task => task._id !== taskId);
      onTaskUpdate(updatedTasks);
      emitTaskDeleted({ taskId, projectId });
    } catch (error) {
      console.error('Error deleting task:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddTask = async (status: string) => {
    // This would open a task creation modal
    // For now, we'll just log it
    console.log(`Add new task with status: ${status}`);
  };

  return (
    <div className="flex gap-6 overflow-x-auto pb-4">
      {columns.map(column => {
        const columnTasks = getTasksByStatus(column.id);
        
        return (
          <div key={column.id} className="flex-shrink-0 w-80">
            <div className={`${column.color} rounded-lg p-4`}>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-900">{column.title}</h3>
                  <span className="bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded-full">
                    {columnTasks.length}
                  </span>
                </div>
                <button
                  onClick={() => handleAddTask(column.id)}
                  className="p-1 text-gray-500 hover:text-gray-700 rounded"
                  title="Add new task"
                >
                  <PlusIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 min-h-32">
                {columnTasks.map(task => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    onTaskUpdate={handleTaskUpdate}
                    onTaskDelete={handleTaskDelete}
                  />
                ))}
                
                {columnTasks.length === 0 && (
                  <div className="text-center py-8 text-gray-500 text-sm">
                    No tasks in {column.title.toLowerCase()}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
      
      {loading && (
        <div className="fixed inset-0 bg-black bg-opacity-25 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6">
            <LoadingSpinner size="large" text="Processing..." />
          </div>
        </div>
      )}
    </div>
  );
}
