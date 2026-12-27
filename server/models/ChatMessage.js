import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      default: 'demo',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    userRole: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
    },
    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 300,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    moderationStatus: {
      type: String,
      enum: ['APPROVED', 'REJECTED'],
      default: 'APPROVED',
    },
    moderationReason: {
      type: String,
      default: null,
    },
    moderationSource: {
      type: String,
      enum: ['GEMINI', 'RULE_BASED', 'FALLBACK'],
      default: 'RULE_BASED',
    },
  },
  {
    timestamps: true,
  }
);

// Fast recent chat message loading
chatMessageSchema.index({ matchId: 1, moderationStatus: 1, isDeleted: 1, createdAt: -1 });
chatMessageSchema.index({ userId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
