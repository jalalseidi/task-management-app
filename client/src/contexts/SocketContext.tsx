import React, { createContext, useContext, useEffect, useRef, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';

interface SocketContextType {
  socket: Socket | null;
  joinProject: (projectId: string) => void;
  leaveProject: (projectId: string) => void;
  emitTaskUpdate: (data: any) => void;
  emitTaskCreated: (data: any) => void;
  emitTaskDeleted: (data: any) => void;
  emitTaskStatusChanged: (data: any) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

const SOCKET_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export function SocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, token } = useAuth();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (isAuthenticated && token) {
      // Initialize socket connection
      socketRef.current = io(SOCKET_URL, {
        auth: {
          token,
        },
        transports: ['websocket', 'polling'],
      });

      const socket = socketRef.current;

      // Connection event handlers
      socket.on('connect', () => {
        console.log('🔗 Connected to server:', socket.id);
      });

      socket.on('disconnect', (reason) => {
        console.log('🔌 Disconnected from server:', reason);
      });

      socket.on('connect_error', (error) => {
        console.error('❌ Socket connection error:', error);
      });

      // Task event handlers
      socket.on('task_updated', (data) => {
        console.log('📝 Task updated:', data);
        // Dispatch custom event for components to listen
        window.dispatchEvent(new CustomEvent('taskUpdated', { detail: data }));
      });

      socket.on('task_created', (data) => {
        console.log('➕ Task created:', data);
        window.dispatchEvent(new CustomEvent('taskCreated', { detail: data }));
      });

      socket.on('task_deleted', (data) => {
        console.log('🗑️ Task deleted:', data);
        window.dispatchEvent(new CustomEvent('taskDeleted', { detail: data }));
      });

      socket.on('task_status_changed', (data) => {
        console.log('🔄 Task status changed:', data);
        window.dispatchEvent(new CustomEvent('taskStatusChanged', { detail: data }));
      });

      // Project event handlers
      socket.on('project_updated', (data) => {
        console.log('📁 Project updated:', data);
        window.dispatchEvent(new CustomEvent('projectUpdated', { detail: data }));
      });

      socket.on('member_added', (data) => {
        console.log('👥 Member added:', data);
        window.dispatchEvent(new CustomEvent('memberAdded', { detail: data }));
      });

      socket.on('member_removed', (data) => {
        console.log('👤 Member removed:', data);
        window.dispatchEvent(new CustomEvent('memberRemoved', { detail: data }));
      });

      return () => {
        console.log('🔌 Cleaning up socket connection');
        socket.disconnect();
        socketRef.current = null;
      };
    }
  }, [isAuthenticated, token]);

  const joinProject = (projectId: string) => {
    if (socketRef.current && socketRef.current.connected) {
      console.log('🏠 Joining project room:', projectId);
      socketRef.current.emit('join_project', projectId);
    }
  };

  const leaveProject = (projectId: string) => {
    if (socketRef.current && socketRef.current.connected) {
      console.log('🚪 Leaving project room:', projectId);
      socketRef.current.emit('leave_project', projectId);
    }
  };

  const emitTaskUpdate = (data: any) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('task_updated', data);
    }
  };

  const emitTaskCreated = (data: any) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('task_created', data);
    }
  };

  const emitTaskDeleted = (data: any) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('task_deleted', data);
    }
  };

  const emitTaskStatusChanged = (data: any) => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('task_status_changed', data);
    }
  };

  const value: SocketContextType = {
    socket: socketRef.current,
    joinProject,
    leaveProject,
    emitTaskUpdate,
    emitTaskCreated,
    emitTaskDeleted,
    emitTaskStatusChanged,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextType {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}

// Custom hook for listening to socket events
export function useSocketEvent(event: string, handler: (data: any) => void) {
  useEffect(() => {
    const handleEvent = (e: CustomEvent) => {
      handler(e.detail);
    };

    window.addEventListener(event, handleEvent as EventListener);
    
    return () => {
      window.removeEventListener(event, handleEvent as EventListener);
    };
  }, [event, handler]);
}

export default SocketContext;
