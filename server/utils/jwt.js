import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

function getJwtSecret() {
  if (!env.jwtSecret) {
    throw new Error('JWT_SECRET is not defined in server/.env');
  }
  return env.jwtSecret;
}

export function generateToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: env.jwtExpiresIn || '7d',
    }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}
