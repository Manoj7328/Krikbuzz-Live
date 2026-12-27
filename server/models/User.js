import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    totalPoints: {
      type: Number,
      default: 0,
    },
    predictionsCount: {
      type: Number,
      default: 0,
    },
    exactHits: {
      type: Number,
      default: 0,
    },
    closeHits: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Fast leaderboard sorting & role lookups
userSchema.index({ totalPoints: -1, exactHits: -1, createdAt: 1 });
userSchema.index({ role: 1 });

export const User = mongoose.model('User', userSchema);
