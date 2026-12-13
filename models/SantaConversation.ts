import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const santaConversationSchema = new Schema({
  userId: { type: String, required: true, unique: true, index: true },
  messages: {
    type: [new Schema({
      role: { type: String, enum: ["user", "assistant"], required: true },
      content: { type: String, required: true, maxlength: 2000 },
    }, { _id: false })],
    default: [],
  },
  revision: { type: Number, default: 0 },
}, { timestamps: true });

type SantaConversationDocument = InferSchemaType<typeof santaConversationSchema>;
const SantaConversation = (models.SantaConversation as Model<SantaConversationDocument> | undefined) ??
  model<SantaConversationDocument>("SantaConversation", santaConversationSchema);

export default SantaConversation;
