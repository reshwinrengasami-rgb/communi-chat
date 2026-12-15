import mongoose from "mongoose";

if (process.argv.length !== 3 || process.argv[2] !== "--confirm-delete-all-santa-history") {
  console.error("This permanently deletes every old AI Santa conversation in the selected database. Pass --confirm-delete-all-santa-history to proceed.");
  process.exitCode = 1;
} else if (!process.env.MONGODB_URI) {
  console.error("Set MONGODB_URI to the database whose old Santa conversations should be deleted.");
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const result = await mongoose.connection.collection("santaconversations").deleteMany({});
    console.log(`Deleted ${result.deletedCount} old Santa conversation records.`);
  } catch (error) {
    console.error("Santa history deletion failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
