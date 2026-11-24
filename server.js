// Import Express
import express from "express";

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

import authenticateJWT from "./middleware/authMiddleware.js";

// Import error handler
import errorHandler from "./middleware/errorHandler.js";

// Load environment variables
dotenv.config();

// Create the Express application that receives and dispatches HTTP requests.
// Create Express application
const app = express();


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
// TEST ROUTE
// --------------------------------------------------

app.get("/", (req, res) => {
    // Provide a small health-check response for the running server.
    res.send("Authentication server is running");
});


// --------------------------------------------------
// ERROR HANDLER
// --------------------------------------------------

app.use(errorHandler);


// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
    // Start accepting requests after all middleware and routes are registered.
    console.log(`Server running on http://localhost:${PORT}`);
});