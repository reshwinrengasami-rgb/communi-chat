"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, SwitchCamera, X } from "lucide-react";
import { AdditionalMessageComposerActions, useMessageComposerController } from "stream-chat-react";
import { useBackToClose } from "@/lib/use-back-to-close";

/** The buttons between the text box and Send: emoji, then camera. */
export function ChatComposerActions() {
  const composer = useMessageComposerController();
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdditionalMessageComposerActions />
      <button
        type="button"
        aria-label="Take a photo"
        title="Take a photo"
        onClick={() => setOpen(true)}
        className="grid h-[26px] w-8 shrink-0 place-items-center"
      >
        <Camera size={20} />
      </button>
      {open && createPortal(
        <CameraDialog
          onClose={() => setOpen(false)}
          onUse={(photo) => {
            setOpen(false);
            composer.attachmentManager.uploadFiles([photo]).catch((error: unknown) => {
              console.error("Unable to add the photo", error);
            });
          }}
        />,
        document.body,
      )}
    </>
  );
}

function cameraError(cause: unknown): string {
  const name = cause instanceof Error ? cause.name : "";
  if (name === "NotAllowedError") return "Camera access is blocked. Allow the camera for CommuniChat in your settings, then try again.";
  if (name === "NotFoundError") return "No camera was found on this device.";
  if (name === "NotReadableError") return "The camera is being used by another app. Close it and try again.";
  return "Could not open the camera. Please try again.";
}

function CameraDialog({ onClose, onUse }: { onClose: () => void; onUse: (photo: File) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  useBackToClose(true, onClose);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (active && videoRef.current) videoRef.current.srcObject = stream;
        else stream.getTracks().forEach((track) => track.stop());
      } catch (cause) {
        console.error("Unable to open the camera", cause);
        if (active) setError(cameraError(cause));
      }
    }

    void start();
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [facing]);

  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function takePhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Could not take the photo. Please try again.");
        return;
      }
      const file = new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" });
      setPhoto({ file, url: URL.createObjectURL(file) });
    }, "image/jpeg", 0.9);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Take a photo"
      // React passes clicks on to the message box, which would open the keyboard.
      onClick={(event) => event.stopPropagation()}
      className="fixed inset-0 z-[80] flex flex-col bg-black text-white"
    >
      <div className="flex justify-end px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" autoFocus aria-label="Close camera" onClick={onClose} className="grid size-11 place-items-center rounded-full bg-white/10">
          <X size={24} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={() => setReady(true)}
          className={`size-full object-contain ${facing === "user" ? "-scale-x-100" : ""} ${photo ? "invisible" : ""}`}
        />
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.url} alt="Your photo" className="absolute inset-0 size-full object-contain" />
        )}
        {error ? (
          <p role="alert" className="absolute inset-x-6 top-1/3 text-center text-base">{error}</p>
        ) : !ready && <p className="absolute inset-x-6 top-1/3 text-center text-base">Opening camera…</p>}
      </div>
      <div className="flex min-h-28 items-center justify-center gap-6 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        {photo ? (
          <>
            <button type="button" onClick={() => setPhoto(null)} className="rounded-full bg-white/10 px-6 py-3 text-base">Retake</button>
            <button type="button" onClick={() => onUse(photo.file)} className="rounded-full bg-emerald-600 px-6 py-3 text-base font-semibold">Use photo</button>
          </>
        ) : (
          <>
            <span className="size-12" />
            <button
              type="button"
              aria-label="Take photo"
              disabled={!ready || Boolean(error)}
              onClick={takePhoto}
              className="size-[72px] rounded-full border-4 border-black bg-white outline outline-4 outline-white disabled:opacity-40"
            />
            <button
              type="button"
              aria-label="Switch camera"
              title="Switch camera"
              onClick={() => {
                setReady(false);
                setError("");
                setFacing(facing === "user" ? "environment" : "user");
              }}
              className="grid size-12 place-items-center rounded-full bg-white/10"
            >
              <SwitchCamera size={24} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
