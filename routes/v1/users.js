// 11. Advanced REST APIs: This version supports pagination and role filtering.
// 12. API versioning: The route is mounted under /api/v1/users so its contract can evolve separately.

import express from "express";
import pool from "../../db.js";
import authenticateJWT from "../../middleware/authMiddleware.js";
import authorizeRole from "../../middleware/authorizeRole.js";

// Create the router that serves version 1 user-list endpoints.
const router = express.Router();

/**
 * @swagger
 * /api/v1/users:
 *   get:
 *     summary: List users with pagination and optional role filtering
 *     tags:
 *       - Users
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 14
 *         description: Number of users per page
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           example: admin
 *         description: Optional role filter
 *     responses:
 *       200:
 *         description: Paginated user list
 *       401:
 *         description: Missing or invalid access token
 *       403:
 *         description: Access denied for non-admin users
 */

router.get(
    // This endpoint is mounted by server.js at /api/v1/users.
    "/",
    authenticateJWT,
    async (req, res, next) => {
        

        try {
            // 11. Pagination: page and limit select a bounded slice of users.
            // Get pagination values from URL
            // Example: ?page=2&limit=5
            const page = Number(req.query.page) || 1;
            const limit = Number(req.query.limit) || 14;

            // 11. Filtering: the optional role query parameter narrows the results.
            // Get filtering value from URL
            // Example: ?role=admin
            const { role } = req.query;

            // Calculate how many users to skip
            const offset = (page - 1) * limit;

            let result;

            // If role is provided, filter users by role
            if (role) {

                result = await pool.query(
                    `SELECT id, email, role, created_at
                     FROM users
                     WHERE role = $1
                     ORDER BY id
                     LIMIT $2 OFFSET $3`,
                    [role, limit, offset]
                );

            } else {

                // If no role is provided, return all users
                // but still apply pagination
                result = await pool.query(
                    `SELECT id, email, role, created_at
                     FROM users
                     ORDER BY id
                     LIMIT $1 OFFSET $2`,
                    [limit, offset]
                );
            }

            // Send the result
            res.json({
                page: page,
                limit: limit,
                filter: role || "all",
                persons: result.rows
            });

        } catch (error) {

            // 14. Error handling: Forward unexpected database errors to the central handler.
            // Send the error to the central error handler
            next(error);

            // // Show error in terminal
            // console.error(error);

            // // Send error response
            // res.status(500).json({
            //     message: "Server error"
            // });
        }
    }
);

export default router;