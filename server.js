// Import Express
import express from "express";

import { createServer } from "node:http";
import { Server } from "socket.io";

import socketAuthMiddleware from "./middleware/socketAuthMiddleware.js";

// Import dotenv
import dotenv from "dotenv";

// Import cookie-parser
import cookieParser from "cookie-parser";

// Import Swagger
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./swagger.js";

// Import routes
import authRoutes from "./routes/auth.js";
import userRoutesV1 from "./routes/v1/users.js";
import userRoutesV2 from "./routes/v2/users.js";
import profileRoutes from "./routes/v1/profile.js";
import employeeRoutes from "./routes/employees.js"

// Import and start email worker
import "./workers/emailWorker.js";

import authenticateJWT from "./middleware/authMiddleware.js";

// Import error handler
import errorHandler from "./middleware/errorHandler.js";

// Load environment variables
dotenv.config();

// Create the Express application that receives and dispatches HTTP requests.
// Create Express application
const app = express();

// Create HTTP server using express 
const httpServer=createServer(app);

// Attach Socket.io to the HTTP server 
const io=new Server(httpServer);

// Authenticate every incoming Socket.IO connection
io.use(socketAuthMiddleware);

// Make Socket.Io accessible inside Express routes
app.set("io",io);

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
    socket.on("private:message",(data)=>{
        console.log("Private message event recieved:", data);

        const {receiverId,message}=data;
        console.log("Sending to room:", `user:${receiverId}`)

        // Send message to the recievers private room
        io.to(`user:${receiverId}`).emit("private:message",{
            senderId:userId,
            message
        })
    })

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
// Get port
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

app.use("/api/employees",authenticateJWT,employeeRoutes)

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
    console.log("Socket.io server is ready")
});
