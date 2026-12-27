import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/roles.js';

async function bootstrapAdmin() {
  const email = env.adminEmail.trim().toLowerCase();
  const password = env.adminPassword;
  const name = env.adminName.trim() || 'Krikbuzz Admin';

  if (!email || !password) {
    console.error(
      'ERROR: ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env before running bootstrap.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('ERROR: ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDB();

    // Prevent accidental creation of multiple admin accounts
    const existingAdmin = await User.findOne({ role: ROLES.ADMIN });
    if (existingAdmin) {
      console.log(`Admin account already exists (${existingAdmin.email}). Skipping creation.`);
      return;
    }

    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      console.error(
        `ERROR: A user with email "${email}" already exists with role "${existingEmail.role}". Refusing to overwrite.`
      );
      process.exitCode = 1;
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const admin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: ROLES.ADMIN,
      isActive: true,
    });

    console.log(`Initial admin account created successfully: ${admin.email} (${admin._id})`);
  } catch (err) {
    console.error('Admin bootstrap failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

bootstrapAdmin();
