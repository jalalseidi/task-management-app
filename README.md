# Task Management App

A full-stack collaborative task management application with real-time updates, built with React, Node.js, Express, MongoDB, and Socket.io.

## Features

- 🔐 **Authentication & Authorization** - JWT-based auth with role-based access control
- 📋 **Project Management** - Create and manage multiple projects
- ✅ **Task Management** - Kanban-style board with drag-and-drop functionality
- 👥 **Team Collaboration** - Add team members with different roles
- 💬 **Comments** - Discuss tasks with team members
- ✔️ **Checklists** - Break down tasks into subtasks
- 🎨 **Customizable** - Project colors, tags, and statuses
- ⚡ **Real-time Updates** - Live updates via WebSocket connections
- 📱 **Responsive Design** - Works on desktop and mobile devices

## Tech Stack

### Frontend
- React 19 with TypeScript
- React Router for navigation
- Tailwind CSS for styling
- @dnd-kit for drag-and-drop
- Axios for API requests
- Socket.io-client for real-time updates
- Lucide React for icons

### Backend
- Node.js with Express
- MongoDB with Mongoose
- Socket.io for real-time communication
- JWT for authentication
- bcrypt for password hashing
- Express Validator for input validation

## Project Structure

```
task-management-app/
├── client/                 # React frontend
│   ├── public/
│   └── src/
│       ├── components/     # Reusable components
│       ├── contexts/       # React contexts (Auth, Socket)
│       ├── pages/          # Page components
│       ├── services/       # API service layer
│       └── App.tsx         # Main app component
│
└── server/                 # Node.js backend
    ├── middleware/         # Auth & validation middleware
    ├── models/             # MongoDB models
    ├── routes/             # API routes
    └── server.js           # Express server setup
```

## Getting Started

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (local or Atlas)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd task-management-app
   ```

2. **Set up the backend**
   ```bash
   cd server
   npm install
   ```

   Create a `.env` file in the server directory:
   ```env
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/task-management
   JWT_SECRET=your_jwt_secret_key_here
   NODE_ENV=development
   ```

3. **Set up the frontend**
   ```bash
   cd ../client
   npm install
   ```

   Create a `.env` file in the client directory:
   ```env
   REACT_APP_API_URL=http://localhost:5000
   REACT_APP_SOCKET_URL=http://localhost:5000
   ```

### Running the Application

1. **Start MongoDB** (if running locally)
   ```bash
   mongod
   ```

2. **Start the backend server**
   ```bash
   cd server
   npm run dev
   ```
   The server will run on http://localhost:5000

3. **Start the frontend** (in a new terminal)
   ```bash
   cd client
   npm start
   ```
   The app will open at http://localhost:3000

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile
- `PUT /api/auth/preferences` - Update preferences
- `POST /api/auth/change-password` - Change password

### Projects
- `GET /api/projects` - Get all projects
- `POST /api/projects` - Create a project
- `GET /api/projects/:id` - Get project details
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project
- `POST /api/projects/:id/members` - Add member
- `PUT /api/projects/:id/members/:userId` - Update member role
- `DELETE /api/projects/:id/members/:userId` - Remove member
- `GET /api/projects/:id/stats` - Get project statistics

### Tasks
- `GET /api/tasks` - Get all tasks (with filters)
- `POST /api/tasks` - Create a task
- `GET /api/tasks/:id` - Get task details
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task
- `PUT /api/tasks/:id/position` - Update task position
- `POST /api/tasks/:id/comments` - Add comment
- `POST /api/tasks/:id/checklist` - Add checklist item
- `PUT /api/tasks/:id/checklist/:itemId` - Toggle checklist item

## Real-time Events

The application uses Socket.io for real-time updates:

- `project:updated` - Project was updated
- `task:created` - New task created
- `task:updated` - Task updated
- `task:deleted` - Task deleted
- `task:moved` - Task moved between statuses

## Security Features

- Password hashing with bcrypt
- JWT token authentication
- Role-based authorization
- Input validation and sanitization
- Rate limiting on auth endpoints
- CORS configuration
- Environment variable protection

## Development

### Available Scripts

**Client:**
- `npm start` - Start development server
- `npm build` - Build for production
- `npm test` - Run tests

**Server:**
- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon

## Deployment

### Frontend (Vercel/Netlify)
1. Build the client: `cd client && npm run build`
2. Deploy the `build` folder to your hosting service
3. Update environment variables with production API URL

### Backend (Heroku/Railway/DigitalOcean)
1. Set environment variables
2. Ensure MongoDB connection is configured
3. Deploy the server directory
4. Set `NODE_ENV=production`

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - feel free to use this project for personal or commercial purposes.

## Author

Created as part of a portfolio project showcase.

## Support

For issues or questions, please open an issue on GitHub.
