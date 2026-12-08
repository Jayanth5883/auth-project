
import express from "express";
import pool from "../db.js";

const router = express.Router();


/**
 * @swagger
 * /api/employees:
 *   post:
 *     summary: Create a new employee
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - department
 *               - salary
 *             properties:
 *               name:
 *                 type: string
 *                 example: Ravi Kumar
 *               email:
 *                 type: string
 *                 example: ravi@gmail.com
 *               department:
 *                 type: string
 *                 example: IT
 *               salary:
 *                 type: number
 *                 example: 45000
 *     responses:
 *       201:
 *         description: Employee created successfully
 *       400:
 *         description: Invalid or missing fields
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
// 1. CREATE EMPLOYEE
router.post("/", async (req, res) => {
    const { name, email, department, salary } = req.body;

    if (!name || !email || !department || salary === undefined) {
        return res.status(400).json({
            message: "All fields are required"
        });
    }

    if (!Number.isFinite(Number(salary)) || Number(salary) < 0) {
        return res.status(400).json({
            message: "Salary must be a valid non-negative number"
        });
    }

    const result = await pool.query(
        `INSERT INTO employees (name, email, department, salary)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [name, email, department, salary]
    );

// Get Socket.IO instance
const io = req.app.get("io");

// Broadcast employee creation notification
io.to("employees").emit("employee:created", result.rows[0]);

res.status(201).json({
    message: "Employee created successfully",
    employee: result.rows[0]
});
});


/**
 * @swagger
 * /api/employees:
 *   get:
 *     summary: Get all employees
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Employees retrieved successfully
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */
// 2. GET ALL EMPLOYEES
router.get("/", async (req, res) => {
    const result = await pool.query(
        "SELECT * FROM employees ORDER BY id ASC"
    );

    res.status(200).json({
        count: result.rowCount,
        employees: result.rows
    });
});


/**
 * @swagger
 * /api/employees/{id}:
 *   get:
 *     summary: Get employee by ID
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee retrieved successfully
 *       400:
 *         description: Invalid employee ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Employee not found
 *       500:
 *         description: Internal server error
 */
// 3. GET EMPLOYEE BY ID
router.get("/:id", async (req, res) => {
    const { id } = req.params;

    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            message: "Invalid employee ID"
        });
    }

    const result = await pool.query(
        "SELECT * FROM employees WHERE id = $1",
        [id]
    );

    if (result.rows.length === 0) {
        return res.status(404).json({
            message: "Employee not found"
        });
    }

    res.status(200).json({
        employee: result.rows[0]
    });
});


/**
 * @swagger
 * /api/employees/{id}:
 *   patch:
 *     summary: Update employee details
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Employee ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - department
 *               - salary
 *             properties:
 *               name:
 *                 type: string
 *                 example: Ravi Kumar
 *               email:
 *                 type: string
 *                 example: ravi@gmail.com
 *               department:
 *                 type: string
 *                 example: Development
 *               salary:
 *                 type: number
 *                 example: 55000
 *     responses:
 *       200:
 *         description: Employee updated successfully
 *       400:
 *         description: Invalid input
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Employee not found
 *       500:
 *         description: Internal server error
 */
// 4. UPDATE EMPLOYEE
router.patch("/:id", async (req, res) => {
    const { id } = req.params;
    const { name, email, department, salary } = req.body;

    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            message: "Invalid employee ID"
        });
    }

    if (!name || !email || !department || salary === undefined ||
        !Number.isFinite(Number(salary)) || Number(salary) < 0) {
        return res.status(400).json({
            message: "Provide valid name, email, department and salary"
        });
    }

    const result = await pool.query(
        `UPDATE employees
         SET name = $1,
             email = $2,
             department = $3,
             salary = $4
         WHERE id = $5
         RETURNING *`,
        [name, email, department, salary, id]
    );

    if (result.rows.length === 0) {
        return res.status(404).json({
            message: "Employee not found"
        });
    }

    //Get Socket.IO instance
    const io=req.app.get("io");

    // Broadcast employee update notification
    io.to("employees").emit("employee:updated",result.rows[0]);

    console.log("Employee update notification emitted:",result.rows[0]);

    res.status(200).json({
        message: "Employee updated successfully",
        employee: result.rows[0]
    });
});


/**
 * @swagger
 * /api/employees/{id}:
 *   delete:
 *     summary: Delete employee
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee deleted successfully
 *       400:
 *         description: Invalid employee ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Employee not found
 *       500:
 *         description: Internal server error
 */
// 5. DELETE EMPLOYEE
router.delete("/:id", async (req, res) => {
    const { id } = req.params;

    if (!/^[1-9]\d*$/.test(id)) {
        return res.status(400).json({
            message: "Invalid employee ID"
        });
    }

    const result = await pool.query(
        "DELETE FROM employees WHERE id = $1 RETURNING *",
        [id]
    );

    if (result.rows.length === 0) {
        return res.status(404).json({
            message: "Employee not found"
        });
    }

    // Get Socket.IO instance
    const io=req.app.get("io");

    // Broadcast employee deletion notification
    io.to("employees").emit("employee:deleted",result.rows[0].id);

    console.log("Employee deleted notification emitted:",result.rows[0].id);

    res.status(200).json({
        message: "Employee deleted successfully",
        employee: result.rows[0]
    });
});

export default router;
