// 10. Authorization + RBAC: This middleware permits a route only when the
// authenticated user's role matches the required role, such as "admin".
// Return a middleware function configured for one required role.
const authorizeRole = (requiredRole) => {
    return (req, res, next) => {
        // Stop the request when authentication succeeded but the role is insufficient.
        if (req.user.role !== requiredRole) {
            return res.status(403).json({
                message: "Access denied"
            })
        }

        // Continue to the protected handler when the role is allowed.
        next();
    }
}

// Export the role-checking middleware factory for protected routes.
export default authorizeRole;