// Import the generator that builds an OpenAPI document from route annotations.
import swaggerJsdoc from "swagger-jsdoc";

// Define the metadata, security scheme, schemas, and route files for the API docs.
const swaggerOptions = {
    definition: {
        // Declare the OpenAPI specification version used by Swagger UI.
        openapi: "3.0.0",

        // Describe the API shown at the documentation endpoint.
        info: {
            title: "Auth Project API",
            version: "1.0.0",
            description: "Authentication and User Management API"
        },

        // Tell Swagger UI where the local API is hosted.
        servers: [
            {
                servers: [
    {
        url: process.env.RENDER_EXTERNAL_URL || "http://localhost:3000"
    }
],
            }
        ],

        // Define reusable authentication rules and response data shapes.
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT"
                }
            },
            schemas: {
                User: {
                    type: "object",
                    properties: {
                        id: { type: "integer", example: 1 },
                        email: { type: "string", format: "email", example: "test@gmail.com" },
                        role: { type: "string", example: "user" },
                        created_at: { type: "string", format: "date-time" }
                    }
                },
                Error: {
                    type: "object",
                    properties: {
                        message: { type: "string", example: "Invalid input" }
                    }
                }
            }
        }
    },

    // Files containing Swagger documentation
    apis: [
        "./routes/auth.js",
        "./routes/employees.js",
        "./routes/v1/profile.js",
        "./routes/v1/users.js",
        "./routes/v2/users.js"
    ]
};

// Generate the OpenAPI document from the options and route annotations.
const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Export the document so server.js can mount Swagger UI.
export default swaggerSpec;


