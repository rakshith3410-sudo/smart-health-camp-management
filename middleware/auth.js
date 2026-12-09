// middleware/auth.js
// Small functions that run BEFORE a route to check who the user is.

// Only let logged-in users through. Everyone else goes to the login page.
function requireLogin(req, res, next) {
  if (!req.session.user) {
    req.session.flash = { type: 'error', message: 'Please log in first.' };
    return res.redirect('/login');
  }
  next();
}

// Only let users with one of the given roles through.
// Usage: requireRole('admin')  or  requireRole('volunteer', 'admin')
function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.session.user) {
      return res.redirect('/login');
    }
    if (!roles.includes(req.session.user.role)) {
      req.session.flash = { type: 'error', message: 'You do not have permission to open that page.' };
      return res.redirect('/');
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };
