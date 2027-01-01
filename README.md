# Communichat

Communichat is a dark-first real-time messaging dashboard built with the Next.js App Router, Clerk, Stream Chat, Stream Video, and MongoDB/Mongoose.
## Requirements

- Node.js 20.9+
- A Clerk application
- A Stream application with Chat and Video enabled
- A MongoDB database

## Run locally

1. Copy `.env.example` to `.env.local` and fill in the credentials below.
2. Install dependencies with `npm install`.
3. Start the development server with `npm run dev`.
4. Open `http://localhost:3000` and create an account.

### Environment variables

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk application API keys |
| `CLERK_SECRET_KEY` | Clerk application API keys |
| `NEXT_PUBLIC_STREAM_API_KEY` | Stream application dashboard |
| `STREAM_API_SECRET` | Stream application dashboard; server-side only |
| `MONGODB_URI` | MongoDB connection string |
| `NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY` | Web Push VAPID public key |
| `WEB_PUSH_VAPID_PRIVATE_KEY` | Matching Web Push private key; server-side only |
| `WEB_PUSH_VAPID_SUBJECT` | Public HTTPS URL for your app, such as `https://your-domain.example` |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase console web app configuration |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Firebase Cloud Messaging web push public key |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase service account credentials, server-side only |

The authenticated `/api/stream/token` route provisions the signed-in user in Stream and upserts their MongoDB profile/settings. When someone opens Communichat, the authenticated profile-sync request also refreshes the latest Clerk usernames and photos for members of their recent chats in Stream. This avoids requiring a Clerk webhook; profile changes sync the next time a chat member opens Communichat.

## Included features

- Clerk sign-in/sign-up and protected workspace routes
- User and settings Mongoose models, with idempotent profile synchronization
- Server-issued Stream user tokens; the Stream secret is never sent to the browser
- Real-time Stream messaging with channel lists, direct messages, group channels, media uploads, typing indicators, read receipts, threaded replies, and single-vote polls
- A group Secret Santa exchange with private assignments and wish lists
- GIF search and sending through Stream's built-in `/giphy` command, with no separate Giphy API key
- Stream Video calling overlay with microphone, camera, screen-share, and leave controls
- Ringing call invitations that recipients can accept or decline, with adaptive incoming video
- A public landing page and responsive call prompts, including a full-screen incoming-call prompt on mobile
- Browser push notifications for messages and incoming calls and an optional in-page ringtone
- A solo snowball game with bots and an optional real-time group drawing-telephone game
- Recipients who open Communichat while a call is still active can find and join that call
- Responsive dashboard layout and dark theme

Create a direct message or group channel from the **+** button in the conversation rail. Use the poll button beside the composer to create a poll with two to four options; polls must be enabled for the channel type and members need the `send-poll` permission in the Stream dashboard. The poll button explains when these settings are missing; reopen the conversation after changing them. Use the **GIF** button next to the composer to search and send a GIF (leave the search empty for a random GIF); Stream's Giphy command must be enabled for the channel type in the Stream dashboard. Call buttons invite members of the selected conversation; recipients can join or decline from the incoming call prompt. Each invite creates a new Stream call and sends the ring event with the call request. Video resolution is adaptive, so network conditions and camera hardware may result in a lower resolution. Stream's channel permissions and upload settings are managed in the Stream dashboard. For a production deployment, configure Clerk's allowed origins and Stream's production permissions.

Use the message actions to edit or delete your messages, add reactions, or pin messages when Stream permissions allow. The conversation header has message search and a pinned-message list; each shows up to 25 results and can jump to a message. Search requires message search to be enabled for the Stream channel type.

Regular conversations offer a button to send a New Year fireworks message on December 31 and January 1. Animated fireworks appear in the chat background only for the first five minutes of January 1, starting at midnight in the visitor's local time. The fireworks stay still when reduced motion is enabled.

### Secret Santa

In a group conversation, open the gift button and start an exchange. Each participant joins with a first and last name and exactly five wishes; each wish can have an optional picture. Pictures are resized before upload. The organizer can remove participants and draw names once at least two people join, after which joining and editing close. Everyone gets a different recipient and can see only their own recipient and wish list in the app. Each giver buys one gift. The organizer can announce all recipient names together at the meetup; the app displays them to the group and attempts to post them in chat without revealing givers. With only two participants, assignments are naturally easy to infer.

Each group has one persistent exchange, limited to 20 participants; there is no reset or second exchange in the current version. Exchange details are stored in MongoDB, and group membership is checked on access. Database administrators can access the stored data.

The old AI Santa chat has been removed. Its saved histories are **not** automatically deleted. After deploying this version so no old server can write new histories, back up the intended database if needed and explicitly select its `MONGODB_URI` in the environment. Then run `node scripts\delete-santa-history.mjs --confirm-delete-all-santa-history` once for that database. For a local `.env.local`, use `node --env-file=.env.local scripts\delete-santa-history.mjs --confirm-delete-all-santa-history`. This permanently deletes every old AI Santa conversation in the selected database and prints the number deleted; it does not delete Secret Santa exchanges. Run it separately for each database that needs cleanup.

The people picker searches registered profiles through an authenticated server
endpoint after at least two characters of a username are entered. It
does not return email addresses or list users for an empty search. Search is
limited to 30 requests per signed-in account per minute, with counters stored
in MongoDB; database failures cause the search to fail rather than bypass the
limit. This alone
is not a complete directory privacy boundary: users with Stream user-query
permission may still query Stream directly. Restrict that permission in the
Stream dashboard and verify that existing chat and call flows still work.
Profiles synced from Clerk use usernames, or "CommuniChat user" when none is
set. Existing Stream profiles are refreshed when their owners or recent chat
members open the app; older unsynced profiles and historical data may still
contain names. Review and migrate existing Stream data before relying on this
as a complete privacy guarantee.
Restrict Stream channel and user-query permissions to the intended members,
configure moderation and rate limits in the Stream dashboard, and enable
multi-factor authentication for administrator accounts in Clerk. To hide words
in the existing `profanity` blocklist, configure its rule in the Stream
moderation policy for chat with the `mask` action and test it on the deployed
channel type. This replaces matching text rather than applying a visual blur;
the application does not configure or verify the Stream policy. Preserve other
rules when editing the policy: an API upsert replaces the existing policy.
In calls, mobile devices can switch cameras when the camera is enabled. To
share a screen, use HTTPS and a browser that supports screen capture, choose
**Share screen**, and select a screen, window, or tab in the browser's prompt.
You may opt in to sharing screen audio before starting; the browser and selected
source determine whether audio is available. Use **Stop sharing** or the
browser's own stop control to stop. The Stream Video call type must grant the
screen-share capability. Android and iOS app WebViews may not support browser
screen capture; native mobile screen sharing is not implemented.

Use the palette button in a conversation header to change the top button size,
your outgoing bubble color, and the chat background color or photo. Photos must
be PNG, JPEG, or WebP and smaller than 290 KB. Settings are stored on this
device by default. Enabling account sync stores them, including the photo, in
MongoDB; existing synced settings replace this device's settings when sync is
enabled. Disabling sync stops this device updating the account copy; it does not
delete the account copy or turn off sync on other devices.

Audio calls start with the camera off; participants can turn it on explicitly.
Calls request microphone access on joining. If access or audio playback is
blocked, follow the message in the call and check browser or device permissions.
Network conditions can still affect call quality.

### Snowball arena

In a group conversation, open Snowball Arena with the gamepad button and start a 90-second round against four computer-controlled bots. Click or tap empty snow to move, or use arrow keys, WASD, or the movement buttons. Click or tap a bot to throw at it, or use the button to throw at the nearest bot. After a hit, players briefly get a yellow-ringed shield. This is a solo game running in your browser: it doesn't require the game server, and scores reset each round.

### Drawing telephone

Open the pencil button in a group conversation. Three to eight members write phrases, then alternate drawing and guessing in 90-second rounds. Each player sees only the preceding clue until all chains are revealed. A missed round is left blank. Closing the panel cancels an active game; if a connection is lost, the other players detect it after approximately 45 seconds. Only one tab per account can play in a group.

The game uses the existing Next.js app, Clerk, Stream credentials, and MongoDB; no separate game server or new API key is needed. The app checks group membership on every request and polls approximately every five seconds, so updates may take a few seconds. Drawings are limited to 64 KiB each. Game state is stored in MongoDB and reset when everyone leaves. MongoDB TTL indexes remove room records approximately two hours after the last game change and presence records approximately two hours after the last heartbeat. Database administrators can access stored drawings and guesses. MongoDB TTL deletion is not immediate, and the hosting environment must allow Mongoose to create indexes. Polling and membership checks consume database and Stream API requests; heavy simultaneous usage may reach service limits.

### Browser push setup

For Firebase Cloud Messaging, create a **web app** in your Firebase project and
enable Cloud Messaging. Set the five `NEXT_PUBLIC_FIREBASE_*` values from the
web app configuration and Cloud Messaging web push certificate, and set the
three server-only `FIREBASE_*` service account values in your hosting provider.
The private key must stay secret; escaped `\n` sequences are supported.
Configure the Stream webhook in step 3 below and deploy the site. Sign in,
enable the bell, allow notifications, then use the test button. If the bell was
already enabled using Web Push, turn it off and on to switch to FCM. Browsers
unsupported by Firebase continue to use Web Push; keep its VAPID settings for
those browsers and existing subscriptions. FCM background delivery depends on
the browser and operating system; a force-stopped browser may not receive pushes.
Message pushes request a seven-day delivery window; the push service may expire
them sooner. Calls retain a one-minute window. A powered-off device cannot
display or play notifications until it is powered on and reconnects.
Stream does not support web push through its native push providers, so browser
FCM is delivered by the signed Stream webhook and Firebase Admin integration,
not by a GetStream `firebase-web` provider. See
[Stream's push notification documentation](https://getstream.io/docs/platform/push-notifications/).

The separate Android mobile app uses a Stream Firebase push provider. Configure
`firebase-android` in the Stream dashboard, enable message push for the channel
type, and allow notifications on the phone. The mobile app must register its
device while signed in. Delivery also depends on Firebase, Stream settings, and
Android battery restrictions; test on a real device with the app backgrounded.

1. Generate a VAPID key pair once with `npx web-push generate-vapid-keys`. Keep the private key secret and do not regenerate it after users subscribe.
2. Set `NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, and `WEB_PUSH_VAPID_SUBJECT` in `.env.local` and in your hosting provider's environment settings. The subject can be your public HTTPS site URL; the private key must not use a `NEXT_PUBLIC_` prefix.
3. Deploy the site over HTTPS. In the Stream dashboard, add a webhook to `https://your-domain.example/api/webhooks/stream` and subscribe it to both `call.ring` and `message.new`. The handler verifies Stream's `X-Signature` with `STREAM_API_SECRET` before sending notifications.
4. Sign in on each browser/device and enable the bell in a conversation header. Allow browser notifications. The app creates and saves a Web Push or FCM subscription; use the adjacent ringing-bell button to send a push test specifically to that device. A server acceptance response means the push service accepted the request, not that the notification was displayed.
5. Test a call with the recipient's browser open in the background. The deployed webhook must be publicly reachable; localhost is not reachable by Stream.

The push-subscription API requires the VAPID key pair and stores each signed-in user's browser endpoints in MongoDB. Expired push endpoints are removed automatically. The default incoming-call chime repeats until the call is answered, declined, or ends; an uploaded custom ringtone plays once per incoming call. Sound preferences and uploaded files are saved in that browser; audio files must be smaller than 50 KB. The uploaded call sound is used while the page is running; closed-page push notifications use the sound and vibration behavior provided by the browser and operating system. Web Push does not let a website choose a custom notification sound while its page is closed. Push delivery while the browser is closed depends on browser and operating-system support; a fully stopped browser may not receive pushes.

On iPhone and iPad, install CommuniChat from Safari with **Share → Add to Home Screen**, then open it from its Home Screen icon and allow notifications. Web Push for Home Screen web apps requires iOS/iPadOS 16.4 or newer. Android users can allow notifications in a supported browser; browser settings must also allow CommuniChat notifications.

## Project layout

```text
app/
  api/stream/token/       Authenticated Stream token endpoint
  sign-in/                Clerk sign-in page
  sign-up/                Clerk sign-up page
  globals.css             Tailwind base and Stream theme
  layout.tsx              Root Clerk provider and metadata
  landing-page.tsx        Public marketing page
  page.tsx                Public landing page and authenticated workspace entry
components/
  chat-dashboard.tsx      Chat, conversation rail, and video-call UI
lib/
  mongodb.ts              Mongoose connection cache
  sync-user.ts            Clerk-to-MongoDB profile synchronization
models/
  Settings.ts             User preferences model
  User.ts                 Persistent user metadata model
proxy.ts                  Clerk route protection
```
