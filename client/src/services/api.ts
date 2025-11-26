import axios, { AxiosResponse, AxiosError } from 'axios';

// API configuration
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

// Create axios instance
const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Types
export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatar?: string;
  jobTitle?: string;
  bio?: string;
  preferences: {
    theme: 'light' | 'dark' | 'system';
    notifications: {
      email: boolean;
      push: boolean;
    };
  };
  projects?: Project[];
  lastActive: string;
  createdAt: string;
}

export interface Project {
  _id: string;
  name: string;
  title: string;
  description?: string;
  color: string;
  owner: User;
  members: Array<{
    user: User;
    role: 'owner' | 'admin' | 'member' | 'viewer';
    joinedAt: string;
  }>;
  status: 'active' | 'on-hold' | 'completed' | 'archived' | 'in-progress';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  startDate: string;
  dueDate?: string;
  progress: number;
  tags: string[];
  settings: {
    isPublic: boolean;
    allowComments: boolean;
    taskStatuses: Array<{
      name: string;
      color: string;
      order: number;
    }>;
  };
  stats: {
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  _id: string;
  title: string;
  description?: string;
  status: 'todo' | 'in-progress' | 'review' | 'done' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  project: Project;
  assignee?: User;
  assignees?: User[];
  reporter: User;
  dueDate?: string;
  estimatedHours?: number;
  actualHours: number;
  tags: string[];
  attachments: Array<{
    name: string;
    url: string;
    size: number;
    type: string;
    uploadedBy: User;
    uploadedAt: string;
  }>;
  comments: Array<{
    _id: string;
    user: User;
    content: string;
    createdAt: string;
    updatedAt: string;
  }>;
  checklist: Array<{
    _id: string;
    text: string;
    completed: boolean;
    completedBy?: User;
    completedAt?: string;
  }>;
  position: number;
  completedAt?: string;
  archivedAt?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Unauthorized - clear token and redirect to login
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authApi = {
  register: async (userData: { name: string; email: string; password: string }): Promise<ApiResponse<AuthResponse>> => {
    const response = await api.post('/auth/register', userData);
    return response.data;
  },

  login: async (credentials: { email: string; password: string }): Promise<ApiResponse<AuthResponse>> => {
    const response = await api.post('/auth/login', credentials);
    return response.data;
  },

  getMe: async (): Promise<ApiResponse<{ user: User }>> => {
    const response = await api.get('/auth/me');
    return response.data;
  },

  updateProfile: async (updates: Partial<Pick<User, 'name' | 'avatar'>>): Promise<ApiResponse<{ user: User }>> => {
    const response = await api.put('/auth/profile', updates);
    return response.data;
  },

  updatePreferences: async (preferences: User['preferences']): Promise<ApiResponse<{ preferences: User['preferences'] }>> => {
    const response = await api.put('/auth/preferences', preferences);
    return response.data;
  },

  changePassword: async (data: { currentPassword: string; newPassword: string }): Promise<ApiResponse> => {
    const response = await api.post('/auth/change-password', data);
    return response.data;
  },

  logout: async (): Promise<ApiResponse> => {
    const response = await api.post('/auth/logout');
    return response.data;
  }
};

// Projects API
export const projectsApi = {
  getProjects: async (params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
    sort?: string;
  }): Promise<ApiResponse<{ projects: Project[]; pagination: any }>> => {
    const response = await api.get('/projects', { params });
    return response.data;
  },

  createProject: async (projectData: {
    title: string;
    description?: string;
    color?: string;
    priority?: string;
    dueDate?: string;
    tags?: string[];
  }): Promise<ApiResponse<{ project: Project }>> => {
    const response = await api.post('/projects', projectData);
    return response.data;
  },

  getProject: async (projectId: string): Promise<ApiResponse<{ project: Project; userRole: string }>> => {
    const response = await api.get(`/projects/${projectId}`);
    return response.data;
  },

  updateProject: async (projectId: string, updates: Partial<Project>): Promise<ApiResponse<{ project: Project }>> => {
    const response = await api.put(`/projects/${projectId}`, updates);
    return response.data;
  },

  deleteProject: async (projectId: string): Promise<ApiResponse> => {
    const response = await api.delete(`/projects/${projectId}`);
    return response.data;
  },

  addMember: async (projectId: string, memberData: { email: string; role?: string }): Promise<ApiResponse<{ project: Project }>> => {
    const response = await api.post(`/projects/${projectId}/members`, memberData);
    return response.data;
  },

  updateMemberRole: async (projectId: string, userId: string, role: string): Promise<ApiResponse<{ project: Project }>> => {
    const response = await api.put(`/projects/${projectId}/members/${userId}`, { role });
    return response.data;
  },

  removeMember: async (projectId: string, userId: string): Promise<ApiResponse<{ project: Project }>> => {
    const response = await api.delete(`/projects/${projectId}/members/${userId}`);
    return response.data;
  },

  getProjectStats: async (projectId: string): Promise<ApiResponse<any>> => {
    const response = await api.get(`/projects/${projectId}/stats`);
    return response.data;
  }
};

// Tasks API
export const tasksApi = {
  getTasks: async (params?: {
    project?: string;
    status?: string;
    priority?: string;
    assignee?: string;
    search?: string;
    page?: number;
    limit?: number;
    sort?: string;
    includeArchived?: boolean;
  }): Promise<ApiResponse<{ tasks: Task[]; pagination: any }>> => {
    const response = await api.get('/tasks', { params });
    return response.data;
  },

  createTask: async (taskData: {
    title: string;
    description?: string;
    status?: string;
    priority?: string;
    project: string;
    assignee?: string;
    dueDate?: string;
    estimatedHours?: number;
    tags?: string[];
  }): Promise<ApiResponse<{ task: Task }>> => {
    const response = await api.post('/tasks', taskData);
    return response.data;
  },

  getTask: async (taskId: string): Promise<ApiResponse<{ task: Task }>> => {
    const response = await api.get(`/tasks/${taskId}`);
    return response.data;
  },

  updateTask: async (taskId: string, updates: Partial<Task>): Promise<ApiResponse<{ task: Task }>> => {
    const response = await api.put(`/tasks/${taskId}`, updates);
    return response.data;
  },

  updateTaskPosition: async (taskId: string, data: { newPosition: number; newStatus?: string }): Promise<ApiResponse<{ task: Task }>> => {
    const response = await api.put(`/tasks/${taskId}/position`, data);
    return response.data;
  },

  deleteTask: async (taskId: string): Promise<ApiResponse> => {
    const response = await api.delete(`/tasks/${taskId}`);
    return response.data;
  },

  addComment: async (taskId: string, content: string): Promise<ApiResponse<{ comment: any }>> => {
    const response = await api.post(`/tasks/${taskId}/comments`, { content });
    return response.data;
  },

  addChecklistItem: async (taskId: string, text: string): Promise<ApiResponse<{ checklistItem: any }>> => {
    const response = await api.post(`/tasks/${taskId}/checklist`, { text });
    return response.data;
  },

  toggleChecklistItem: async (taskId: string, itemId: string): Promise<ApiResponse<{ task: Task }>> => {
    const response = await api.put(`/tasks/${taskId}/checklist/${itemId}`);
    return response.data;
  }
};

// Utility functions
export const setAuthToken = (token: string) => {
  localStorage.setItem('auth_token', token);
};

export const removeAuthToken = () => {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('user');
};

export const getAuthToken = () => {
  return localStorage.getItem('auth_token');
};

// Simplified exports for components
export const getProjects = () => projectsApi.getProjects();
export const getProject = (id: string) => projectsApi.getProject(id);
export const getTasks = (projectId: string) => tasksApi.getTasks({ project: projectId });
export const updateTask = (taskId: string, updates: Partial<Task>) => tasksApi.updateTask(taskId, updates);
export const deleteTask = (taskId: string) => tasksApi.deleteTask(taskId);

export default api;
