import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SantaChat } from "@/components/santa-chat";

export default async function SantaPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return <SantaChat userId={userId} />;
}
