
// Import Express
import express from "express";

import { createServer } from "node:http";
import { Server } from "socket.io";

import socketAuthMiddleware from "./middleware/socketAuthMiddleware.js";

// Import PostgreSQL pool
import pool from "./db.js";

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

// Create Express application
const app = express();

app.set("trust proxy", 1);

// --------------------------------------------------
// CORS
// --------------------------------------------------

const allowedOrigins = [
    "http://localhost:5173",
    "https://workspace-frontend-pied.vercel.app",
    process.env.FRONTEND_URL
].filter(Boolean);

const corsOptions = {
    origin: (origin, callback) => {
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

app.use(cors(corsOptions));

// --------------------------------------------------
// HTTP SERVER + SOCKET.IO
// --------------------------------------------------

const httpServer = createServer(app);

const io = new Server(httpServer, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Authenticate every socket connection
io.use(socketAuthMiddleware);

// Make Socket.IO accessible inside Express routes
app.set("io", io);

// Store online users and their socket IDs
const onlineUsers = new Map();

// Prevent simultaneous delivery attempts for the same
// message within this server instance.
const messagesBeingDelivered = new Set();


// --------------------------------------------------
// OFFLINE MESSAGE DELIVERY
// --------------------------------------------------

async function deliverMessageToSocket(targetSocket, pendingMessage) {

    const messageId = String(pendingMessage.id);

    if (messagesBeingDelivered.has(messageId)) {
        throw new Error("Message delivery already in progress");
    }

    messagesBeingDelivered.add(messageId);

    try {

        // Send the message and wait for receiver acknowledgement.
        const acknowledgement = await targetSocket
            .timeout(10000)
            .emitWithAck("private:message", {
                messageId: pendingMessage.id,
                senderId: String(pendingMessage.sender_id),
                message: pendingMessage.message,
                createdAt: pendingMessage.created_at
            });

        // Delete only after successful acknowledgement.
        if (acknowledgement?.delivered !== true) {
            throw new Error("Receiver did not confirm delivery");
        }

        await pool.query(
            `DELETE FROM pending_messages
             WHERE id = $1 AND receiver_id = $2`,
            [pendingMessage.id, targetSocket.user.id]
        );

        console.log(
            `Message ${messageId} delivered and deleted successfully`
        );

        return true;

    } finally {

        messagesBeingDelivered.delete(messageId);

    }
}


// --------------------------------------------------
// DELIVER PENDING MESSAGES AFTER RECONNECTION
// --------------------------------------------------

async function deliverPendingMessages(socket) {

    const receiverId = socket.user.id;

    try {

        console.log(
            `Checking pending messages for user ${receiverId}`
        );

        const result = await pool.query(
            `SELECT id, sender_id, receiver_id, message, created_at
             FROM pending_messages
             WHERE receiver_id = $1
             ORDER BY created_at ASC, id ASC`,
            [receiverId]
        );

        const pendingMessages = result.rows;

        console.log(
            `Found ${pendingMessages.length} pending messages for user ${receiverId}`
        );

        for (const pendingMessage of pendingMessages) {

            if (!socket.connected) {
                console.log("Socket disconnected during pending delivery");
                break;
            }

            try {

                await deliverMessageToSocket(socket, pendingMessage);

            } catch (error) {

                console.error(
                    `Could not deliver pending message ${pendingMessage.id}:`,
                    error.message
                );

                // Keep the message in PostgreSQL.
                // Stop this delivery attempt.
                break;

            }

        }

    } catch (error) {

        console.error("Pending message retrieval failed:", error);

    }

}


// --------------------------------------------------
// SOCKET CONNECTION
// --------------------------------------------------

io.on("connection", (socket) => {

    console.log("Client connected:", socket.id);

    const userId = socket.user.id;
    const userKey = String(userId);

    // Join user's private room
    socket.join(`user:${userKey}`);

    // Join employee notification room
    socket.join("employees");

    // Check first connection
    const isFirstConnection = !onlineUsers.has(userKey);

    if (isFirstConnection) {
        onlineUsers.set(userKey, new Set());
    }

    // Store socket ID
    onlineUsers.get(userKey).add(socket.id);

    console.log("Online users:", onlineUsers);

    // Notify other clients when user comes online
    if (isFirstConnection) {

        io.emit("user:online", { userId });

        console.log(`User ${userId} is online`);

    }

    // Retrieve pending messages after connection
    deliverPendingMessages(socket).catch(error => {
        console.error("Pending delivery error:", error);
    });


    // --------------------------------------------------
    // PRIVATE MESSAGE
    // --------------------------------------------------

    socket.on("private:message", async (data, acknowledge) => {

        try {

            console.log("Private message received:", data);

            const { receiverId, message } = data || {};

            // Validate receiver ID
            const receiver = Number(receiverId);

            if (!Number.isSafeInteger(receiver) || receiver <= 0) {

                return acknowledge?.({
                    success: false,
                    message: "Invalid receiver ID"
                });

            }

            // Validate message
            if (
                typeof message !== "string" ||
                !message.trim() ||
                message.length > 10000
            ) {

                return acknowledge?.({
                    success: false,
                    message: "Invalid message"
                });

            }

            // Do not allow sending to nonexistent receiver IDs.
            const userExists = await pool.query(
                "SELECT id FROM users WHERE id = $1",
                [receiver]
            );

            if (userExists.rows.length === 0) {

                return acknowledge?.({
                    success: false,
                    message: "Receiver does not exist"
                });

            }

            // ALWAYS save first, whether receiver is online or offline.
            const insertedMessage = await pool.query(
                `INSERT INTO pending_messages
                 (sender_id, receiver_id, message)
                 VALUES ($1, $2, $3)
                 RETURNING id, sender_id, receiver_id, message, created_at`,
                [userId, receiver, message.trim()]
            );

            const savedMessage = insertedMessage.rows[0];

            console.log(
                `Message ${savedMessage.id} temporarily stored`
            );

            const receiverSockets = onlineUsers.get(String(receiver));

            // Receiver is offline
            if (!receiverSockets || receiverSockets.size === 0) {

                console.log(
                    `User ${receiver} is offline. Message queued.`
                );

                return acknowledge?.({
                    success: true,
                    status: "queued",
                    messageId: savedMessage.id,
                    message: "Message saved for offline delivery"
                });

            }

            // Receiver is online: attempt delivery to their sockets.
            const deliveryAttempts = [...receiverSockets]
                .map(socketId => io.sockets.sockets.get(socketId))
                .filter(targetSocket => targetSocket?.connected)
                .map(targetSocket =>
                    deliverMessageToSocket(targetSocket, savedMessage)
                );

            try {

                // Any one authenticated receiver socket can acknowledge.
                await Promise.any(deliveryAttempts);

                console.log(
                    `Message ${savedMessage.id} delivered to user ${receiver}`
                );

                return acknowledge?.({
                    success: true,
                    status: "delivered",
                    messageId: savedMessage.id
                });

            } catch (deliveryError) {

                console.log(
                    `Message ${savedMessage.id} remains pending`
                );

                return acknowledge?.({
                    success: true,
                    status: "queued",
                    messageId: savedMessage.id,
                    message: "Message is waiting for receiver acknowledgement"
                });

            }

        } catch (error) {

            console.error("Private message error:", error);

            return acknowledge?.({
                success: false,
                message: "Unable to process message"
            });

        }

    });


    // --------------------------------------------------
    // DISCONNECT
    // --------------------------------------------------

    socket.on("disconnect", () => {

        console.log("Client disconnected:", socket.id);

        const userSockets = onlineUsers.get(userKey);

        if (userSockets) {

            userSockets.delete(socket.id);

            // User becomes offline only after all sockets disconnect.
            if (userSockets.size === 0) {

                onlineUsers.delete(userKey);

                io.emit("user:offline", { userId });

                console.log(`User ${userId} is now offline`);

            } else {

                console.log(`User ${userId} is still online`);

            }

        }

        console.log("Online users:", onlineUsers);

    });

});


// --------------------------------------------------
// PORT
// --------------------------------------------------

const PORT = process.env.PORT || 3000;


// --------------------------------------------------
// MIDDLEWARE
// --------------------------------------------------

app.use(express.json());

app.use(cookieParser());


// --------------------------------------------------
// SWAGGER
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

app.get("/", (req, res) => {

    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Authentication Server</title>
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

    console.log(`Server running on port ${PORT}`);

    console.log("Socket.IO server is ready");

});
