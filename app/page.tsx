import { auth, currentUser } from "@clerk/nextjs/server";
import { ChatDashboard } from "@/components/chat-dashboard";
import { LandingPage } from "@/app/landing-page";
import { ResumeSession } from "@/components/resume-session";
import { shownUsername } from "@/lib/shown-username";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { userId } = await auth();
  const landing = (
    <>
      <ResumeSession />
      <LandingPage />
    </>
  );
  if (!userId) return landing;

  const clerkUser = await currentUser();
  if (!clerkUser) return landing;

  const email =
    clerkUser.primaryEmailAddress?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress ??
    "";

  return (
    <ChatDashboard
      user={{
        id: clerkUser.id,
        name: shownUsername(clerkUser) || "CommuniChat user",
        email,
        imageUrl: clerkUser.imageUrl,
      }}
    />
  );
}
