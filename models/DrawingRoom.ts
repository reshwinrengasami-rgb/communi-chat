import { Schema, model, models, type Model } from "mongoose";
import type { StoredRelay } from "@/server/drawing-relay.mjs";

export type DrawingRoomData = {
  _id: string;
  revision: number;
  gameId: string;
  game: StoredRelay;
  notice: string;
  expiresAt: Date;
};

const schema = new Schema<DrawingRoomData>({
  _id: { type: String, required: true },
  revision: { type: Number, required: true },
  gameId: { type: String, required: true },
  game: { type: Schema.Types.Mixed, required: true },
  notice: { type: String, default: "" },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { versionKey: false });

export default (models.DrawingRoom as Model<DrawingRoomData> | undefined) ??
  model<DrawingRoomData>("DrawingRoom", schema);
