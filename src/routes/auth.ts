import { Hono } from 'hono';
import {
  registerSchema,
  loginSchema,
  resetPasswordSchema,
  newPasswordSchema,
  createUser,
  findUserByEmail,
  comparePassword,
  generateToken,
  updateLastLogin,
  verifyEmail,
  createPasswordResetToken,
  resetPassword,
} from '../utils/auth';

const auth = new Hono();

// Register new user
auth.post('/register', async (c) => {
  try {
    const body = await c.req.json();
    const validatedData = registerSchema.parse(body);

    // Check if user already exists
    const existingUser = await findUserByEmail(validatedData.email);
    if (existingUser) {
      return c.json({ error: 'User with this email already exists' }, 409);
    }

    // Create new user
    const user = await createUser(validatedData);

    // Generate JWT token
    const token = generateToken(user.id);

    return c.json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerified,
      },
      token,
    }, 201);
  } catch (error) {
    if (error instanceof Error) {
      return c.json({ error: error.message }, 400);
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Login user
auth.post('/login', async (c) => {
  try {
    const body = await c.req.json();
    const validatedData = loginSchema.parse(body);

    // Find user by email
    const user = await findUserByEmail(validatedData.email);
    if (!user || !user.password) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    // Check if user is active
    if (!user.isActive) {
      return c.json({ error: 'Account is deactivated' }, 401);
    }

    // Verify password
    const isPasswordValid = await comparePassword(validatedData.password, user.password);
    if (!isPasswordValid) {
      return c.json({ error: 'Invalid email or password' }, 401);
    }

    // Update last login
    await updateLastLogin(user.id);

    // Generate JWT token
    const token = generateToken(user.id);

    return c.json({
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerified,
      },
      token,
    });
  } catch (error) {
    if (error instanceof Error) {
      return c.json({ error: error.message }, 400);
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Verify email
auth.post('/verify-email', async (c) => {
  try {
    const body = await c.req.json();
    const { token } = body;

    if (!token) {
      return c.json({ error: 'Verification token is required' }, 400);
    }

    const user = await verifyEmail(token);
    if (!user) {
      return c.json({ error: 'Invalid or expired verification token' }, 400);
    }

    return c.json({
      message: 'Email verified successfully',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error) {
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Request password reset
auth.post('/forgot-password', async (c) => {
  try {
    const body = await c.req.json();
    const validatedData = resetPasswordSchema.parse(body);

    const result = await createPasswordResetToken(validatedData.email);
    if (!result) {
      // Don't reveal if email exists or not for security
      return c.json({ message: 'If an account with this email exists, a password reset link has been sent' });
    }

    // TODO: Send password reset email
    // For now, we'll just return the reset token in development
    const resetToken = result.resetToken;

    return c.json({
      message: 'Password reset link sent to your email',
      resetToken: process.env.NODE_ENV === 'development' ? resetToken : undefined,
    });
  } catch (error) {
    if (error instanceof Error) {
      return c.json({ error: error.message }, 400);
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Reset password with token
auth.post('/reset-password', async (c) => {
  try {
    const body = await c.req.json();
    const validatedData = newPasswordSchema.parse(body);

    const user = await resetPassword(validatedData.token, validatedData.password);
    if (!user) {
      return c.json({ error: 'Invalid or expired reset token' }, 400);
    }

    return c.json({
      message: 'Password reset successfully',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      return c.json({ error: error.message }, 400);
    }
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Get current user profile
auth.get('/me', async (c) => {
  try {
    const authHeader = c.req.header('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return c.json({ error: 'Authorization header required' }, 401);
    }

    const token = authHeader.substring(7);
    const { authenticateToken } = await import('../utils/auth');
    const user = await authenticateToken(token);

    if (!user) {
      return c.json({ error: 'Invalid or expired token' }, 401);
    }

    return c.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        emailVerified: user.emailVerified,
        timezone: user.timezone,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    return c.json({ error: 'Internal server error' }, 500);
  }
});

// Resend email verification
auth.post('/resend-verification', async (c) => {
  try {
    const body = await c.req.json();
    const { email } = body;

    if (!email) {
      return c.json({ error: 'Email is required' }, 400);
    }

    const user = await findUserByEmail(email);
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }

    if (user.emailVerified) {
      return c.json({ error: 'Email is already verified' }, 400);
    }

    // TODO: Send email verification email
    return c.json({
      message: 'Verification email sent',
      verificationToken: process.env.NODE_ENV === 'development' ? user.emailVerificationToken : undefined,
    });
  } catch (error) {
    return c.json({ error: 'Internal server error' }, 500);
  }
});

export default auth; 