"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  User,
  Trophy,
  Flame,
  LogOut,
  CheckCircle2,
  Award,
  Calendar,
  Activity,
  PlayCircle,
  Camera,
  Trash2,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  X,
  Move,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { signOut, updateUserPassword } from "@/features/auth/api/authActions";
import { updateProfile } from "@/features/players/api/playerActions";
import { refreshClientUserProfile } from "@/hooks/useClientUserProfile";
import { formatRating } from "@/lib/utils";
import { ratingLevel } from "@/features/admin/utils/playerDirectory";
import type { RankedPlayer } from "@/features/rankings/api/rankingActions";
import { HOT_STREAK_MIN } from "@/features/rankings/utils/form";
import { formatPointDiff } from "@/features/rankings/utils/leaderboardModes";
import type { PlayerRatingHistory, Profile } from "@/types";
import { RatingTrend } from "@/features/players/components/RatingTrend";
import {
  formatPlacementLabel,
  groupMatchesBySession,
  normalizePlayerMatches,
  type FormattedPlayerMatch,
  type SessionMatchGroup,
} from "@/features/players/utils/sessionHistory";

const NO_HISTORY: PlayerRatingHistory[] = [];
const CROP_CONTAINER_SIZE = 240;

function getCoverBaseSize(width: number, height: number, containerSize = CROP_CONTAINER_SIZE) {
  if (!width || !height) return { baseW: containerSize, baseH: containerSize };
  const aspect = width / height;
  return aspect < 1
    ? { baseW: containerSize, baseH: containerSize / aspect }
    : { baseW: containerSize * aspect, baseH: containerSize };
}

function clampCropPan(
  nextPan: { x: number; y: number },
  zoomLevel: number,
  dimensions: { width: number; height: number },
  containerSize = CROP_CONTAINER_SIZE
) {
  const { baseW, baseH } = getCoverBaseSize(dimensions.width, dimensions.height, containerSize);
  const maxPanX = Math.max(0, (baseW * zoomLevel - containerSize) / 2);
  const maxPanY = Math.max(0, (baseH * zoomLevel - containerSize) / 2);
  return {
    x: Math.min(maxPanX, Math.max(-maxPanX, nextPan.x)),
    y: Math.min(maxPanY, Math.max(-maxPanY, nextPan.y)),
  };
}
import { formatMatchScore } from "@/features/matches/utils/scoring";

export interface ProfileRankingSnapshot {
  monthKey: string;
  monthLabel: string;
  allTimeStanding: RankedPlayer | null;
  monthlyStanding: RankedPlayer | null;
  championMonths: { month: string; label: string }[];
}

interface ProfileViewProps {
  profile: Profile;
  matches?: any[];
  /** Rating changes over time, oldest first, for the trend chart. */
  ratingHistory?: PlayerRatingHistory[];
  rankingSnapshot?: ProfileRankingSnapshot;
}

export function ProfileView({
  profile,
  matches = [],
  ratingHistory = NO_HISTORY,
  rankingSnapshot,
}: ProfileViewProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url || null);
  const [isUploading, setIsUploading] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Change Password State
  const [isChangingPasswordModal, setIsChangingPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword || newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setIsSubmittingPassword(true);
    const formData = new FormData();
    formData.set("currentPassword", currentPassword);
    formData.set("newPassword", newPassword);
    formData.set("confirmPassword", confirmPassword);

    const res = await updateUserPassword(formData);
    setIsSubmittingPassword(false);

    if (res?.error) {
      setPasswordError(res.error);
    } else {
      setPasswordSuccess("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setIsChangingPasswordModal(false);
        setPasswordSuccess(null);
      }, 1500);
    }
  }

  // Image Cropper State
  const [isCropping, setIsCropping] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number }>({ width: 240, height: 240 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ mouseX: 0, mouseY: 0, panX: 0, panY: 0 });
  const imageElementRef = useRef<HTMLImageElement>(null);

  const winRate = useMemo(() => {
    return profile.games_played > 0
      ? Math.round((profile.games_won / profile.games_played) * 100)
      : 0;
  }, [profile.games_played, profile.games_won]);

  async function handleLogout() {
    setIsLoggingOut(true);
    await signOut();
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarNotice("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }

    // Client-Side Guard: Reject raw files over 5MB
    const MAX_RAW_FILE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_RAW_FILE_SIZE) {
      setAvatarNotice("Image too large. Please select a photo under 5MB.");
      return;
    }

    setAvatarNotice(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      const tempImg = new Image();
      tempImg.onload = () => {
        const dims = { width: tempImg.naturalWidth, height: tempImg.naturalHeight };
        setCropImageSrc(src);
        setImageDimensions(dims);
        setZoom(1);
        // If portrait photo, start slightly biased toward the head while staying clamped inside the frame
        if (dims.height > dims.width) {
          const { baseH } = getCoverBaseSize(dims.width, dims.height);
          const initialPanY = Math.min((baseH - CROP_CONTAINER_SIZE) / 3, 40);
          setPan(clampCropPan({ x: 0, y: initialPanY }, 1, dims));
        } else {
          setPan({ x: 0, y: 0 });
        }
        setIsCropping(true);
      };
      tempImg.src = src;
    };
    reader.readAsDataURL(file);

    // Reset input value so re-selecting same file triggers change
    e.target.value = "";
  }

  // Pan & Drag Handlers for Cropper
  function handleMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    setIsDragging(true);
    setDragStart({
      mouseX: e.clientX,
      mouseY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    });
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!isDragging) return;
    const deltaX = e.clientX - dragStart.mouseX;
    const deltaY = e.clientY - dragStart.mouseY;
    setPan(
      clampCropPan(
        { x: dragStart.panX + deltaX, y: dragStart.panY + deltaY },
        zoom,
        imageDimensions
      )
    );
  }

  function handleMouseUp() {
    setIsDragging(false);
  }

  // Touch handlers for mobile
  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (!touch) return;
      setIsDragging(true);
      setDragStart({
        mouseX: touch.clientX,
        mouseY: touch.clientY,
        panX: pan.x,
        panY: pan.y,
      });
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    const deltaX = touch.clientX - dragStart.mouseX;
    const deltaY = touch.clientY - dragStart.mouseY;
    setPan(
      clampCropPan(
        { x: dragStart.panX + deltaX, y: dragStart.panY + deltaY },
        zoom,
        imageDimensions
      )
    );
  }

  async function handleApplyCrop() {
    if (!cropImageSrc || !imageElementRef.current) return;

    setIsUploading(true);
    const img = imageElementRef.current;
    const canvas = document.createElement("canvas");
    const OUTPUT_SIZE = 256;
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      const containerSize = CROP_CONTAINER_SIZE;
      const scaleRatio = OUTPUT_SIZE / containerSize;
      const { baseW, baseH } = getCoverBaseSize(img.naturalWidth, img.naturalHeight, containerSize);

      // Fill clean white background (fallback only; cover-fit + clamped pan prevents exposed edges)
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const drawW = baseW * zoom * scaleRatio;
      const drawH = baseH * zoom * scaleRatio;

      const drawX = (OUTPUT_SIZE - drawW) / 2 + (pan.x * scaleRatio);
      const drawY = (OUTPUT_SIZE - drawH) / 2 + (pan.y * scaleRatio);

      ctx.save();
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      const compressedDataUrl = canvas.toDataURL("image/jpeg", 0.85);

      // Optimistic UI update
      setAvatarUrl(compressedDataUrl);
      setIsCropping(false);
      setCropImageSrc(null);

      const formData = new FormData();
      formData.set("avatarUrl", compressedDataUrl);
      const res = await updateProfile(profile.id, formData);

      setIsUploading(false);
      if (res.error) {
        setAvatarNotice(`Error: ${res.error}`);
      } else {
        void refreshClientUserProfile();
        setAvatarNotice("Profile picture updated!");
        setTimeout(() => setAvatarNotice(null), 3500);
      }
    }
  }

  async function handleRemoveAvatar() {
    if (!confirm("Remove your profile picture?")) return;
    setIsUploading(true);
    setAvatarUrl(null);

    const formData = new FormData();
    formData.set("avatarUrl", "__REMOVE__");
    await updateProfile(profile.id, formData);
    void refreshClientUserProfile();
    setIsUploading(false);
    setAvatarNotice("Profile picture removed.");
    setTimeout(() => setAvatarNotice(null), 3000);
  }

  const displayMatches: FormattedPlayerMatch[] = useMemo(
    () => normalizePlayerMatches(matches),
    [matches]
  );

  const sessionGroups = useMemo(() => groupMatchesBySession(displayMatches), [displayMatches]);
  const [selectedSession, setSelectedSession] = useState<SessionMatchGroup | null>(null);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      {/* Profile Header Card */}
      <Card className="border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shadow-md backdrop-blur-md">
        <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {/* Interactive Avatar Upload Container */}
            <div className="relative group shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
              
              <div
                onClick={() => !isUploading && fileInputRef.current?.click()}
                className="relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-emerald-500/40 bg-emerald-50 dark:bg-slate-950 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 shadow-md shadow-emerald-500/10 transition-transform active:scale-95 group-hover:border-emerald-500"
                title="Click to change profile picture"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={profile.full_name || "Avatar"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  profile.full_name ? profile.full_name.slice(0, 2).toUpperCase() : "DC"
                )}

                {/* Hover overlay with Camera icon */}
                <div className="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  {isUploading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                  ) : (
                    <>
                      <Camera className="h-5 w-5" />
                      <span className="text-[9px] font-mono font-bold mt-0.5">EDIT</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                  {profile.full_name || profile.display_name || "DCTECH Employee"}
                </h1>
                <Badge variant={profile.role === "admin" ? "volt" : "secondary"} className="text-xs uppercase font-mono">
                  {profile.email?.toLowerCase() === "admin@dctechmicro.com" ? "System Admin" : profile.role}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{profile.email}</p>
              
              {avatarNotice && (
                <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold animate-pulse">
                  ✓ {avatarNotice}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {profile.email?.toLowerCase() === "admin@dctechmicro.com" ? (
                  <Badge variant="outline" className="text-xs font-mono border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/30">
                    🛡️ Non-Playing Administrator
                  </Badge>
                ) : (
                  <>
                    <Badge
                      variant="outline"
                      className="text-xs font-mono border-sky-500/30 bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
                    >
                      ★ Rating {formatRating(profile.skill_rating)}
                    </Badge>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Verified Employee
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="flex-1 sm:flex-initial text-xs text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Camera className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
                Change Photo
              </Button>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveAvatar}
                  disabled={isUploading}
                  title="Remove profile photo"
                  aria-label="Remove profile photo"
                  className="px-2.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setIsChangingPasswordModal(true);
                setPasswordError(null);
                setPasswordSuccess(null);
                setCurrentPassword("");
                setNewPassword("");
                setConfirmPassword("");
              }}
              className="text-xs text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono"
            >
              <KeyRound className="h-3.5 w-3.5 mr-1.5 text-amber-500" />
              Change Password
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="text-xs text-rose-500 dark:text-red-400 hover:bg-rose-50 dark:hover:bg-red-950/40 border-rose-500/30"
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              {isLoggingOut ? "Signing out..." : "Sign Out"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Photo Cropping & Position Adjustment Modal */}
      <Modal
        isOpen={Boolean(isCropping && cropImageSrc)}
        onClose={() => {
          setIsCropping(false);
          setCropImageSrc(null);
        }}
      >
        {cropImageSrc && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 cursor-default">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Camera className="h-4 w-4 text-emerald-500" />
                  Crop & Position Avatar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  Drag the photo to center & use slider to zoom
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCropping(false);
                  setCropImageSrc(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Interactive Crop Viewport */}
            {(() => {
              const { baseW, baseH } = getCoverBaseSize(imageDimensions.width, imageDimensions.height);

              return (
                <div className="flex flex-col items-center justify-center">
                  <div
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onTouchStart={handleTouchStart}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleMouseUp}
                    className="relative h-60 w-60 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-950 border-2 border-emerald-500 shadow-lg flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
                  >
                    {/* Visual guideline circle overlay (dimmed outside circle like Facebook) */}
                    <div className="pointer-events-none absolute inset-0 rounded-2xl border border-slate-300 dark:border-white/20 z-10" />
                    <div className="pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-emerald-500/80 z-10 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />

                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={imageElementRef}
                      src={cropImageSrc}
                      alt="Crop Preview"
                      draggable={false}
                      style={{
                        width: `${baseW}px`,
                        height: `${baseH}px`,
                        maxWidth: "none",
                        maxHeight: "none",
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        transformOrigin: "center center",
                      }}
                      className="pointer-events-none select-none transition-transform duration-75 absolute"
                    />

                    <div className="absolute bottom-2 left-2 bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5 rounded-md flex items-center gap-1 pointer-events-none z-20 border border-slate-700">
                      <Move className="h-3 w-3 text-emerald-400" /> Drag to center face
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Controls: Zoom slider & Reset */}
            <div className="space-y-3 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-400">
                <span className="flex items-center gap-1.5 font-bold">
                  <ZoomIn className="h-3.5 w-3.5 text-emerald-500" /> Zoom: {zoom.toFixed(1)}x
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 flex items-center gap-1 font-mono"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Center
                </button>
              </div>

              <div className="flex items-center gap-3">
                <ZoomOut className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => {
                    const nextZoom = parseFloat(e.target.value);
                    setZoom(nextZoom);
                    setPan((prev) => clampCropPan(prev, nextZoom, imageDimensions));
                  }}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <ZoomIn className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsCropping(false);
                  setCropImageSrc(null);
                }}
                disabled={isUploading}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleApplyCrop}
                disabled={isUploading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1.5" />
                    Save & Apply Photo
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Change Password Modal */}
      <Modal
        isOpen={isChangingPasswordModal}
        onClose={() => setIsChangingPasswordModal(false)}
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                    Change Account Password
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Update credentials for {profile.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsChangingPasswordModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 rounded-lg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {passwordError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-400 text-xs font-mono flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-mono flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4 font-mono text-xs">
              <div className="space-y-1.5">
                <label className="text-slate-700 dark:text-slate-300 font-bold block">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPassword ? "text" : "password"}
                    name="currentPassword"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-700 dark:text-slate-300 font-bold block">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    name="newPassword"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-700 dark:text-slate-300 font-bold block">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    name="confirmPassword"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsChangingPasswordModal(false)}
                  disabled={isSubmittingPassword}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="volt"
                  size="sm"
                  disabled={isSubmittingPassword}
                  className="font-bold text-xs font-mono"
                >
                  {isSubmittingPassword ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Updating Password...
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 mr-1.5" />
                      Save New Password
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Player Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 text-center shadow-xs">
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">GAMES PLAYED</div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
            {profile.games_played}
          </div>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 text-center shadow-xs">
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">GAMES WON</div>
          <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
            {profile.games_won}
          </div>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 text-center shadow-xs">
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">WIN RATE</div>
          <div className="text-3xl font-extrabold text-emerald-700 dark:text-[#d4e938] mt-1">
            {winRate}%
          </div>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 text-center shadow-xs">
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">SKILL RATING</div>
          <div className="text-3xl font-extrabold text-sky-600 dark:text-sky-400 mt-1 font-mono">
            {formatRating(profile.skill_rating)}
          </div>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
            {ratingLevel(profile.skill_rating)}
          </p>
          {ratingHistory.length === 0 && profile.email?.toLowerCase() !== "admin@dctechmicro.com" && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
              Play ranked games to track trend
            </p>
          )}
        </Card>
      </div>

      {/* Rankings Snapshot: All-Time Rank, Current Month Standing, and Past Champion Badges */}
      {rankingSnapshot && profile.email?.toLowerCase() !== "admin@dctechmicro.com" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href={`/rankings?view=monthly&month=${encodeURIComponent(rankingSnapshot.monthKey)}`}
            className="group block"
          >
            <Card className="h-full border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 shadow-xs transition-colors group-hover:border-emerald-500/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-emerald-500" />
                  {rankingSnapshot.monthLabel}
                </span>
                {rankingSnapshot.monthlyStanding &&
                  rankingSnapshot.monthlyStanding.win_streak >= HOT_STREAK_MIN && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-600 dark:text-orange-400">
                      <Flame className="h-3 w-3" aria-hidden />
                      {rankingSnapshot.monthlyStanding.win_streak}W
                    </span>
                  )}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2 flex-wrap">
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-slate-100">
                  {rankingSnapshot.monthlyStanding?.rank != null
                    ? `#${rankingSnapshot.monthlyStanding.rank}${rankingSnapshot.monthlyStanding.tied ? " (tied)" : ""}`
                    : rankingSnapshot.monthlyStanding
                      ? "In progress"
                      : "No games yet"}
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {rankingSnapshot.monthlyStanding
                    ? `${rankingSnapshot.monthlyStanding.games_won}W-${rankingSnapshot.monthlyStanding.games_lost}L · ${rankingSnapshot.monthlyStanding.win_rate}% · ${formatPointDiff(rankingSnapshot.monthlyStanding.point_diff)}`
                    : "View monthly board →"}
                </span>
              </div>
            </Card>
          </Link>

          <Link href="/rankings?view=all_time" className="group block">
            <Card className="h-full border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 shadow-xs transition-colors group-hover:border-emerald-500/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-amber-500" />
                  All-Time Ranking
                </span>
                {rankingSnapshot.allTimeStanding &&
                  rankingSnapshot.allTimeStanding.win_streak >= HOT_STREAK_MIN && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-600 dark:text-orange-400">
                      <Flame className="h-3 w-3" aria-hidden />
                      {rankingSnapshot.allTimeStanding.win_streak}W streak
                    </span>
                  )}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-slate-100">
                  {rankingSnapshot.allTimeStanding?.rank != null
                    ? `#${rankingSnapshot.allTimeStanding.rank}${rankingSnapshot.allTimeStanding.tied ? " (tied)" : ""}`
                    : "Unranked"}
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {rankingSnapshot.allTimeStanding?.rank != null
                    ? `${ratingLevel(rankingSnapshot.allTimeStanding.skill_rating)} · View ladder →`
                    : `${rankingSnapshot.allTimeStanding?.gamesToQualify ?? 3} more ranked games`}
                </span>
              </div>
            </Card>
          </Link>

          {rankingSnapshot.championMonths.length > 0 && (
            <Card className="sm:col-span-2 border-amber-400/40 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <Award className="h-4 w-4 text-amber-500" />
                  Monthly Champion
                </span>
                {rankingSnapshot.championMonths.map((c) => (
                  <Link
                    key={c.month}
                    href={`/rankings?view=monthly&month=${encodeURIComponent(c.month)}`}
                    className="rounded-full border border-amber-400/50 bg-white/80 dark:bg-slate-900/70 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors"
                  >
                    {c.label}
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Rating Trend (shown once ranked games are recorded) */}
      {profile.email?.toLowerCase() !== "admin@dctechmicro.com" && ratingHistory.length > 0 && (
        <RatingTrend history={ratingHistory} currentRating={Number(profile.skill_rating || 2)} />
      )}

      {/* Match History Table (Grouped by Session) */}
      <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm">
        <CardHeader className="pb-3 border-b border-slate-200 dark:border-slate-800/60 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Trophy className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
              Recent Match History
            </CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sessions you&apos;ve played in
            </p>
          </div>
          <Badge variant="outline" className="font-mono text-xs shrink-0">
            {sessionGroups.length} {sessionGroups.length === 1 ? "Session" : "Sessions"}
          </Badge>
        </CardHeader>

        <CardContent className="pt-3 divide-y divide-slate-200 dark:divide-slate-800/60">
          {sessionGroups.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 space-y-3">
              <Trophy className="h-6 w-6 text-slate-400 dark:text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm text-slate-700 dark:text-slate-300 font-semibold">No Matches Played Yet</p>
                <p className="text-slate-500 dark:text-slate-400 text-xs max-w-md mx-auto">
                  Check in to an open-play session and record your first match to start tracking your rating!
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Browse Sessions
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Activity className="h-3.5 w-3.5 text-emerald-500" />
                  Live Courts
                </Link>
              </div>
            </div>
          ) : (
            sessionGroups.map((group) => {
              const placementLabel = formatPlacementLabel(group.placement, group.sessionStatus);
              return (
                <div
                  key={group.key}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {placementLabel && (
                        <Badge
                          variant={group.placement?.rank === 1 ? "volt" : "secondary"}
                          className="text-[11px] font-mono font-bold py-0.5 px-2 shrink-0"
                        >
                          {placementLabel}
                        </Badge>
                      )}
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {group.sessionTitle}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-xs font-mono text-slate-500 dark:text-slate-400">
                      <span>{group.date}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {group.wins}W - {group.losses}L
                        {group.ties > 0 ? ` - ${group.ties}T` : ""}
                      </span>
                      <span>·</span>
                      <span>
                        {group.matches.length} {group.matches.length === 1 ? "Match" : "Matches"}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedSession(group)}
                    className="min-h-11 sm:min-h-9 shrink-0 font-semibold text-xs cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 mr-1.5" />
                    View matches
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Session Matches Modal */}
      <Modal isOpen={Boolean(selectedSession)} onClose={() => setSelectedSession(null)}>
        {selectedSession && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col cursor-default">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5 shrink-0">
              <div className="min-w-0 space-y-1">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {selectedSession.sessionTitle}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {formatPlacementLabel(selectedSession.placement, selectedSession.sessionStatus) && (
                    <>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatPlacementLabel(selectedSession.placement, selectedSession.sessionStatus)}
                      </span>
                      <span>·</span>
                    </>
                  )}
                  <span>{selectedSession.date}</span>
                  <span>·</span>
                  <span>
                    {selectedSession.matches.length}{" "}
                    {selectedSession.matches.length === 1 ? "Match" : "Matches"} ({selectedSession.wins}W -{" "}
                    {selectedSession.losses}L{selectedSession.ties > 0 ? ` - ${selectedSession.ties}T` : ""})
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSession(null)}
                aria-label="Close session matches"
                className="h-10 w-10 shrink-0 rounded-full border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800/60 overflow-y-auto flex-1 pr-1">
              {selectedSession.matches.map((m, idx) => (
                <div key={m.id || idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`flex h-8 w-10 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold mt-0.5 ${
                        m.result === "WIN"
                          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                          : m.result === "LIVE"
                          ? "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 animate-pulse"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {m.result}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {m.court} • {m.format}
                        </span>
                        {m.duration && (
                          <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                            • {m.duration}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-0.5">
                        {m.partner && (
                          <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">🤝 Partner:</span>
                            <span className="font-bold">{m.partner}</span>
                          </div>
                        )}
                        {m.opponents && (
                          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-slate-400">⚔️ vs:</span>
                            <span className="font-medium text-slate-700 dark:text-slate-200">{m.opponents}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="font-mono text-base font-black text-slate-900 dark:text-slate-100 shrink-0 pl-13 sm:pl-0 sm:text-right tabular-nums">
                    {m.score}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
              {selectedSession.sessionId && (
                <Link
                  href={`/sessions/${selectedSession.sessionId}`}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Open Session
                </Link>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedSession(null)}
                className="min-h-11 px-4 text-xs font-semibold cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
