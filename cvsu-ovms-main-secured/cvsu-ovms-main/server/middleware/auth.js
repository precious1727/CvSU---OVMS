import jwt from "jsonwebtoken";
import { logAudit, queryOne } from "../db.js";
import { JWT_SECRET } from "../utils/security.js";

export function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: "Authentication required. Please log in." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    const revoked = queryOne("SELECT jti FROM revoked_tokens WHERE jti = ?", [decoded.jti]);
    if (revoked) {
      return res.status(401).json({ error: "Session has been signed out. Please log in again." });
    }

    const user = queryOne(
      "SELECT id, username, full_name, role, desk_post, is_active FROM users WHERE id = ?",
      [decoded.sub]
    );
    if (!user || !user.is_active) {
      return res.status(401).json({ error: "Account is inactive or no longer authorized." });
    }

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      deskPost: user.desk_post,
      jti: decoded.jti,
      exp: decoded.exp,
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session token. Please log in again." });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      logAudit({
        type: "SECURITY_ALERT",
        actor: req.user?.fullName || "Unknown",
        role: req.user?.role || "anonymous",
        ipAddress: req.ip || "127.0.0.1",
        text: `RBAC Violation Blocked: Attempted ${req.method} ${req.originalUrl} without required role (${allowedRoles.join(", ")}).`,
      });
      return res.status(403).json({
        error: "Access denied. Administrator privileges are required for this action.",
      });
    }
    next();
  };
}
