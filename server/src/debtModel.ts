import mongoose, { Schema, type Model, type Types } from 'mongoose';
import type { DebtCurrency, DebtDirection, DebtMovementKind, DebtPlan } from '@lilachat/shared';

/**
 * A personal debt (José 10/12): it lives in one of my own notes chats
 * (`Chat.debtId`), and only I see it. Each movement has its card in that chat
 * (`seq`); its proofs are messages of the chat, never copies.
 */
export interface DebtMovementEntry {
  _id: Types.ObjectId;
  kind: DebtMovementKind;
  cents: number;
  /** «YYYY-MM-DD»: a day, never a moment. */
  day: string;
  note?: string;
  seq?: number;
  /** Files already in the chat that were picked as its proof; what answers its card counts too. */
  proofSeqs?: number[];
  /** A retry of the same request does not write it twice. */
  clientKey: string;
}

export interface DebtRecord {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  chatId: Types.ObjectId;
  clientKey: string;
  person: string;
  direction: DebtDirection;
  currency: DebtCurrency;
  plan?: DebtPlan;
  remind: boolean;
  /** The chat's reminder that rings on the due day (`debtReminder.ts`). */
  reminderId?: Types.ObjectId;
  movements: DebtMovementEntry[];
  /** Deleted with its chat (`debtClosing.ts`): on no screen, and it never rings. */
  deletedAt?: Date;
}

const debtSchema = new Schema<DebtRecord>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    chatId: { type: Schema.Types.ObjectId, ref: 'Chat', required: true },
    clientKey: { type: String, required: true },
    person: { type: String, required: true, trim: true },
    direction: { type: String, enum: ['owe', 'owed'], required: true },
    currency: { type: String, enum: ['PEN', 'USD'], required: true },
    plan: { type: new Schema({ monthlyCents: { type: Number, required: true }, dueDay: { type: Number, required: true }, firstMonth: { type: String } }, { _id: false }), default: undefined },
    remind: { type: Boolean, default: false },
    reminderId: { type: Schema.Types.ObjectId },
    deletedAt: { type: Date },
    movements: [
      {
        kind: { type: String, enum: ['loan', 'payment'], required: true },
        cents: { type: Number, required: true },
        day: { type: String, required: true },
        note: { type: String },
        seq: { type: Number },
        proofSeqs: { type: [Number], default: undefined },
        clientKey: { type: String, required: true },
      },
    ],
  },
  { timestamps: true }
);
// The vault has no autoIndex: created by hand with José's OK. A person has a handful of debts, so the list works without them.
debtSchema.index({ ownerId: 1, clientKey: 1 }, { unique: true });
debtSchema.index({ chatId: 1 });

export const DebtModel: Model<DebtRecord> = (mongoose.models.Debt as Model<DebtRecord>) ?? mongoose.model<DebtRecord>('Debt', debtSchema);
