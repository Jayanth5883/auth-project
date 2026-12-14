// Import Express
import express from "express";

import { createServer } from "node:http";
import { Server } from "socket.io";

import socketAuthMiddleware from "./middleware/socketAuthMiddleware.js";

// Import dotenv
import dotenv from "dotenv";

// Import cookie-parser
import cookieParser from "cookie-parser";

// Import CORS
import cors from "cors";

// Import Swagger
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./swagger.js";

// Import routes
import authRoutes from "./routes/auth.js";
import userRoutesV1 from "./routes/v1/users.js";
import userRoutesV2 from "./routes/v2/users.js";
import profileRoutes from "./routes/v1/profile.js";
import employeeRoutes from "./routes/employees.js";

// Import and start email worker
import "./workers/emailWorker.js";

import authenticateJWT from "./middleware/authMiddleware.js";

// Import error handler
import errorHandler from "./middleware/errorHandler.js";

// Load environment variables
dotenv.config();

// Create the Express application that receives and dispatches HTTP requests.
const app = express();

// Render (and most hosts) sit behind a proxy. This is required for
// secure cookies (sameSite: "none", secure: true) to work correctly.
app.set("trust proxy", 1);


// --------------------------------------------------
// CORS (single source of truth)
// --------------------------------------------------

// Allowed frontend origins (no trailing slashes)
const allowedOrigins = [
    "http://localhost:5173",
    "https://workspace-frontend-pied.vercel.app",
    process.env.FRONTEND_URL
].filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests without an Origin header (e.g. server-to-server, curl)
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
};

// Must come BEFORE body parsers, routes and everything else.
// This also automatically answers preflight (OPTIONS) requests.
app.use(cors(corsOptions));


// --------------------------------------------------
// HTTP SERVER + SOCKET.IO
// --------------------------------------------------

// Create HTTP server using express
const httpServer = createServer(app);

// Attach Socket.io to the HTTP server (reuses the same allowed origins)
const io = new Server(httpServer, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Authenticate every incoming Socket.IO connection
io.use(socketAuthMiddleware);

// Make Socket.Io accessible inside Express routes
app.set("io", io);

// Store online users and their socket id's
const onlineUsers = new Map();

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    const userId = socket.user.id;

    socket.join(`user:${userId}`);
    socket.join("employees");

    // Check whether this is the user's first connection
    const isFirstConnection = !onlineUsers.has(userId);

    if (isFirstConnection) {
        onlineUsers.set(userId, new Set());
    }

    // Store socket ID
    onlineUsers.get(userId).add(socket.id);

    console.log("Online users:", onlineUsers);

    // Notify when the user comes online for the first time
    if (isFirstConnection) {
        io.emit("user:online", { userId });
        console.log(`User ${userId} is online`);
    }

    // Private message event
    socket.on("private:message", (data) => {
        console.log("Private message event received:", data);

        const { receiverId, message } = data;
        console.log("Sending to room:", `user:${receiverId}`);

        // Send message to the receiver's private room
        io.to(`user:${receiverId}`).emit("private:message", {
            senderId: userId,
            message
        });
    });

    socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);

        const userSockets = onlineUsers.get(userId);

        if (userSockets) {
            userSockets.delete(socket.id);

            // User goes offline only when all connections close
            if (userSockets.size === 0) {
                onlineUsers.delete(userId);

                io.emit("user:offline", { userId });
                console.log(`User ${userId} is now offline`);
            } else {
                console.log(`User ${userId} is still online`);
            }
        }

        console.log("Online users:", onlineUsers);
    });
});


// Use the configured port, or default to port 3000 for local development.
const PORT = process.env.PORT || 3000;


// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json());

// Parse the refresh-token cookie so authentication routes can read req.cookies.
app.use(cookieParser());


// --------------------------------------------------
// SWAGGER DOCUMENTATION
// --------------------------------------------------

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));


// --------------------------------------------------
// ROUTES
// --------------------------------------------------

app.use("/auth", authRoutes);

app.use("/api/v1/users", userRoutesV1);

app.use("/api/v2/users", userRoutesV2);

app.use("/api/v1/profile", profileRoutes);

app.use("/api/employees", authenticateJWT, employeeRoutes);


// --------------------------------------------------
// MAIN ROUTE
// --------------------------------------------------

// Home page
app.get("/", (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Auth Project</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    text-align: center;
                    padding-top: 100px;
                    background-color: #f4f4f4;
                }

                h1 {
                    color: #333;
                }

                p {
                    color: #666;
                }

                a {
                    display: inline-block;
                    padding: 12px 25px;
                    background-color: #737477;
                    color: white;
                    text-decoration: none;
                    border-radius: 6px;
                    font-weight: bold;
                }

                a:hover {
                    background-color: #111213;
                }
            </style>
        </head>
        <body>
            <h1>Authentication Server</h1>
            <p>Welcome to the Auth Project API.</p>

            <a href="/api-docs/">Open Swagger Documentation</a>
        </body>
        </html>
    `);
});


// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

app.use(errorHandler);


// --------------------------------------------------
// START SERVER
// --------------------------------------------------

httpServer.listen(PORT, () => {
    // Start accepting requests after all middleware and routes are registered.
    console.log(`Server running on http://localhost:${PORT}`);
    console.log("Socket.io server is ready");
});
