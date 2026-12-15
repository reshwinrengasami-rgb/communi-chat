import { Schema, model, models, type Model } from "mongoose";

export type DrawingPresenceData = {
  _id: string;
  channelId: string;
  userId: string;
  sessionId: string;
  lastSeen: Date;
};

const schema = new Schema<DrawingPresenceData>({
  _id: { type: String, required: true },
  channelId: { type: String, required: true, index: true },
  userId: { type: String, required: true },
  sessionId: { type: String, required: true },
  lastSeen: { type: Date, required: true, index: { expires: 7200 } },
}, { versionKey: false });

export default (models.DrawingPresence as Model<DrawingPresenceData> | undefined) ??
  model<DrawingPresenceData>("DrawingPresence", schema);
