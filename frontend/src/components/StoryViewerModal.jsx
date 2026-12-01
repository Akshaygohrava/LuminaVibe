import { useState, useEffect, useRef } from "react";
import api from "../services/api";
import { X, Heart, Trash2, Eye, Pause, Play, ChevronLeft, ChevronRight } from "lucide-react";
import { formatMediaUrl, handleAvatarError, handleImageError, DEFAULT_AVATAR } from "../utils/mediaUrl";
import { formatRelativeTime } from "../utils/timeUtils";
import { useFeedback } from "../context/FeedbackContext";

export default function StoryViewerModal({
  story,
  currentUser,
  onClose,
  onStoryViewed,
  onStoryDeleted,
  onStoryUpdated,
}) {
  const { showToast, confirm } = useFeedback();
  const [slides, setSlides] = useState([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [insightsList, setInsightsList] = useState([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [likeAnim, setLikeAnim] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const videoRef = useRef(null);
  const recordedViewsRef = useRef(new Set());

  useEffect(() => {
    if (story && story.mediaList) {
      setSlides(story.mediaList);
      setSlideIdx(0);
      setProgress(0);
      setIsPaused(false);
      setShowInsights(false);
      recordedViewsRef.current = new Set();
    }
  }, [story]);

  // Live timestamp tick every 15s
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const currentSlide = slides[slideIdx];
  const isOwner = Boolean(
    story?.isSelf ||
    (currentUser?.userId && story?.userId && Number(currentUser.userId) === Number(story.userId)) ||
    (currentUser?.username && story?.username && currentUser.username.toLowerCase() === story.username.toLowerCase())
  );

  // Record view whenever active slide changes
  useEffect(() => {
    if (!story || !currentSlide) return;
    const realStoryId = currentSlide.storyId || story.id;

    if (onStoryViewed) {
      onStoryViewed(story, realStoryId);
    }

    if (realStoryId && typeof realStoryId === "number" && !recordedViewsRef.current.has(realStoryId)) {
      recordedViewsRef.current.add(realStoryId);
      api.post(`/stories/${realStoryId}/view`).catch(() => {});
    }
  }, [slideIdx, story?.id, currentSlide?.storyId]);

  // Sync video playback with pause state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isPaused || showInsights) {
      vid.pause();
    } else {
      vid.play().catch(() => {});
    }
  }, [isPaused, showInsights, slideIdx]);

  // Smooth progress bar timer (pauses cleanly when isPaused or insights open)
  useEffect(() => {
    if (!story || !currentSlide || isPaused || showInsights) return;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          if (slideIdx < slides.length - 1) {
            setSlideIdx((idx) => idx + 1);
            return 0;
          } else {
            onClose();
            return 100;
          }
        }
        return prev + 2; // 5 seconds total (50 ticks * 100ms)
      });
    }, 100);

    return () => clearInterval(interval);
  }, [story, currentSlide, slideIdx, slides.length, isPaused, showInsights, onClose]);

  // Keyboard shortcuts: Esc to close, Space to pause/resume, Left/Right to navigate
  useEffect(() => {
    if (!story) return;
    const handleKey = (e) => {
      if (e.key === "Escape") {
        if (showInsights) setShowInsights(false);
        else onClose();
      } else if (e.key === " ") {
        e.preventDefault();
        setIsPaused((p) => !p);
      } else if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [story, slideIdx, slides.length, showInsights]);

  if (!story || !currentSlide) return null;

  const goNext = () => {
    if (slideIdx < slides.length - 1) {
      setSlideIdx((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (slideIdx > 0) {
      setSlideIdx((prev) => prev - 1);
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  const togglePause = (e) => {
    if (e) e.stopPropagation();
    setIsPaused((prev) => !prev);
  };

  const handleToggleLike = async (e) => {
    e.stopPropagation();
    const realStoryId = currentSlide.storyId || story.id;
    const prevLiked = !!currentSlide.isLiked;
    const prevCount = currentSlide.likesCount || 0;
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    if (nextLiked) {
      setLikeAnim(true);
      setTimeout(() => setLikeAnim(false), 650);
    }

    // Optimistic update for all slides sharing this storyId
    setSlides((prev) =>
      prev.map((s, idx) =>
        (realStoryId && s.storyId === realStoryId) || idx === slideIdx
          ? { ...s, isLiked: nextLiked, likesCount: nextCount }
          : s
      )
    );

    if (typeof realStoryId === "number") {
      try {
        const res = await api.post(`/stories/${realStoryId}/like`);
        const serverLiked = res.data?.liked;
        const serverCount = res.data?.likesCount;
        setSlides((prev) =>
          prev.map((s, idx) =>
            (realStoryId && s.storyId === realStoryId) || idx === slideIdx
              ? {
                  ...s,
                  isLiked: typeof serverLiked === "boolean" ? serverLiked : nextLiked,
                  likesCount: typeof serverCount === "number" ? serverCount : nextCount,
                }
              : s
          )
        );
        if (onStoryUpdated) onStoryUpdated();
      } catch (err) {
        // Revert on error
        setSlides((prev) =>
          prev.map((s, idx) =>
            (realStoryId && s.storyId === realStoryId) || idx === slideIdx
              ? { ...s, isLiked: prevLiked, likesCount: prevCount }
              : s
          )
        );
        showToast("Could not update story like.", "error", { title: "Action Failed" });
      }
    }
  };

  const handleDeleteStory = async (e) => {
    e.stopPropagation();
    setIsPaused(true);

    const confirmed = await confirm({
      title: "Delete Story?",
      message: "Are you sure you want to delete this story? This cannot be undone.",
      confirmText: "Delete Story",
      cancelText: "Cancel",
      danger: true,
    });

    if (!confirmed) {
      setIsPaused(false);
      return;
    }

    const realStoryId = currentSlide.storyId || story.id;
    try {
      if (typeof realStoryId === "number") {
        await api.delete(`/stories/${realStoryId}`);
      }
      showToast("Story deleted successfully!", "success", { title: "Story Deleted" });
      if (onStoryDeleted) {
        onStoryDeleted(realStoryId);
      }
      onClose();
    } catch (err) {
      showToast(
        err.response?.data?.message || err.message || "Failed to delete story.",
        "error",
        { title: "Delete Failed" }
      );
      setIsPaused(false);
    }
  };

  const handleOpenInsights = async (e) => {
    e.stopPropagation();
    setIsPaused(true);
    setShowInsights(true);
    setLoadingInsights(true);

    const realStoryId = currentSlide.storyId || story.id;
    if (typeof realStoryId === "number") {
      try {
        const res = await api.get(`/stories/${realStoryId}/insights`);
        setInsightsList(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        console.error("Error loading story insights:", err);
        setInsightsList([]);
      } finally {
        setLoadingInsights(false);
      }
    } else {
      setInsightsList([]);
      setLoadingInsights(false);
    }
  };

  const displayName = story.isSelf ? (currentUser?.username || "Your story") : story.username;
  const slideTimestamp = currentSlide.createdAt || story.createdAt;
  const slideTitle = currentSlide.title;
  const slideDescription = currentSlide.description || currentSlide.caption;

  return (
    <div className="modal-overlay-bg story-modal-overlay" onClick={onClose}>
      <div className="story-viewer-content" onClick={(e) => e.stopPropagation()}>
        {/* Story progress bars */}
        <div className="story-progress-bar-list">
          {slides.map((_, idx) => (
            <div key={idx} className="story-progress-bar-bg">
              <div
                className="story-progress-bar-fill"
                style={{
                  width: idx === slideIdx ? `${progress}%` : idx < slideIdx ? "100%" : "0%",
                  transition: idx === slideIdx ? "width 0.1s linear" : "none",
                }}
              />
            </div>
          ))}
        </div>

        {/* Viewer Header */}
        <div className="story-viewer-header">
          <div
            className="story-viewer-user cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              if (story.username && !story.isSelf) {
                window.navigateTo(`/profile?username=${story.username}`);
              } else {
                window.navigateTo("/profile");
              }
            }}
          >
            <img
              src={formatMediaUrl(story.avatar, DEFAULT_AVATAR)}
              alt=""
              className="story-viewer-avatar"
              onError={handleAvatarError}
            />
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="story-viewer-name">{displayName}</span>
                {slideTimestamp && (
                  <span className="story-viewer-time">
                    {formatRelativeTime(slideTimestamp, nowTick)}
                  </span>
                )}
              </div>
              {isPaused && <span className="story-paused-pill">Paused</span>}
            </div>
          </div>

          <div className="story-header-controls">
            <button
              type="button"
              className="story-ctrl-btn"
              onClick={togglePause}
              title={isPaused ? "Resume story" : "Pause story"}
              aria-label={isPaused ? "Resume story" : "Pause story"}
            >
              {isPaused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </button>
            {isOwner && (
              <button
                type="button"
                className="story-ctrl-btn danger"
                onClick={handleDeleteStory}
                title="Delete story"
                aria-label="Delete story"
              >
                <Trash2 className="size-4" />
              </button>
            )}
            <button
              type="button"
              className="story-ctrl-btn"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Close story"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Media Display (Click center to Pause/Resume) */}
        <div className="story-media-stage" onClick={togglePause}>
          {currentSlide.mediaType?.startsWith("video/") ? (
            <video
              ref={videoRef}
              src={currentSlide.mediaUrl}
              autoPlay
              playsInline
              className="story-viewer-media-img"
            />
          ) : (
            <img
              src={currentSlide.mediaUrl}
              alt="Story media"
              className="story-viewer-media-img"
              onError={handleImageError}
            />
          )}

          {/* Heart burst animation when liking */}
          {likeAnim && (
            <div className="story-heart-burst">
              <Heart className="size-20 fill-red-500 text-red-500 drop-shadow-2xl" />
            </div>
          )}

          {/* Left / Right navigation tap strips (outer 22% each side, middle 56% pauses/resumes!) */}
          <button
            type="button"
            className="story-nav-zone left"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous slide"
          >
            {slideIdx > 0 && <ChevronLeft className="size-5 opacity-70" />}
          </button>
          <button
            type="button"
            className="story-nav-zone right"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next slide"
          >
            <ChevronRight className="size-5 opacity-70" />
          </button>
        </div>

        {/* Bottom Overlay: Title / Description + Actions Bar */}
        <div className="story-viewer-bottom-stack" onClick={(e) => e.stopPropagation()}>
          {(currentSlide.tag || slideTitle || slideDescription) && (
            <div className="story-interactive-overlay-v2">
              {currentSlide.tag && <span className="story-interactive-tag">{currentSlide.tag}</span>}
              {slideTitle && <h4 className="story-interactive-title">{slideTitle}</h4>}
              {slideDescription && <p className="story-interactive-caption">{slideDescription}</p>}
            </div>
          )}

          <div className="story-viewer-footer-bar">
            {isOwner ? (
              <button
                type="button"
                className="story-insights-trigger-btn"
                onClick={handleOpenInsights}
              >
                <Eye className="size-4" />
                <span>
                  {currentSlide.viewsCount || 0} {(currentSlide.viewsCount || 0) === 1 ? "view" : "views"}
                </span>
                <span className="opacity-40">•</span>
                <Heart className="size-3.5 text-red-400 fill-red-400" />
                <span>{currentSlide.likesCount || 0}</span>
              </button>
            ) : (
              <span className="text-xs text-white/60">
                Tap center to {isPaused ? "resume" : "pause"}
              </span>
            )}

            <button
              type="button"
              className={`story-like-pill-btn ${currentSlide.isLiked ? "liked" : ""}`}
              onClick={handleToggleLike}
              aria-label="Like story"
            >
              <Heart className={`size-5 ${currentSlide.isLiked ? "fill-red-500 text-red-500" : ""}`} />
              {(currentSlide.likesCount || 0) > 0 && <span>{currentSlide.likesCount}</span>}
            </button>
          </div>
        </div>

        {/* Story Insights Drawer (Who Viewed & Who Liked — Owner Only) */}
        {showInsights && isOwner && (
          <div className="story-insights-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="story-insights-sheet-header">
              <div className="flex items-center gap-2">
                <Eye className="size-4 text-lime-400" />
                <span className="font-semibold text-sm text-white">
                  Story Activity ({insightsList.length})
                </span>
              </div>
              <button
                type="button"
                className="story-ctrl-btn"
                onClick={() => {
                  setShowInsights(false);
                  setIsPaused(false);
                }}
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="story-insights-list">
              {loadingInsights ? (
                <div className="text-center py-8 text-xs text-white/50">Loading viewers & likes...</div>
              ) : insightsList.length === 0 ? (
                <div className="text-center py-8 text-xs text-white/50">
                  No viewers yet. When friends view or like your story, they’ll appear here.
                </div>
              ) : (
                insightsList.map((viewer) => (
                  <div
                    key={viewer.user_id || viewer.userId || viewer.username}
                    className="story-insight-row"
                    onClick={() => {
                      onClose();
                      window.navigateTo(`/profile?username=${viewer.username}`);
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={formatMediaUrl(viewer.profile_picture_url || viewer.profilePictureUrl, DEFAULT_AVATAR)}
                        alt=""
                        className="size-9 rounded-full object-cover border border-white/10"
                        onError={handleAvatarError}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {viewer.full_name || viewer.fullName || viewer.username}
                        </div>
                        <div className="text-xs text-white/50 truncate">
                          @{viewer.username}
                          {viewer.viewed_at && ` • ${formatRelativeTime(viewer.viewed_at, nowTick)}`}
                        </div>
                      </div>
                    </div>
                    {viewer.liked && (
                      <div className="story-insight-liked-badge" title="Liked your story">
                        <Heart className="size-4 fill-red-500 text-red-500" />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
