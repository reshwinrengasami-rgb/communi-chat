import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const wishSchema = new Schema({
  text: { type: String, required: true, maxlength: 150 },
  image: { type: String, default: "" },
}, { _id: false });
const participantSchema = new Schema({
  userId: { type: String, required: true },
  firstName: { type: String, required: true, maxlength: 80 },
  lastName: { type: String, required: true, maxlength: 80 },
  wishes: { type: [wishSchema], required: true },
}, { _id: false });
const assignmentSchema = new Schema({
  giverId: { type: String, required: true },
  recipientId: { type: String, required: true },
}, { _id: false });
const secretSantaSchema = new Schema({
  _id: { type: String, required: true },
  organizerId: { type: String, required: true },
  participants: { type: [participantSchema], default: [] },
  assignments: { type: [assignmentSchema], default: [] },
  announced: { type: Boolean, default: false },
  revision: { type: Number, default: 0 },
}, { timestamps: true });

type SecretSantaDocument = InferSchemaType<typeof secretSantaSchema>;
export default (models.SecretSanta as Model<SecretSantaDocument> | undefined) ??
  model<SecretSantaDocument>("SecretSanta", secretSantaSchema);
