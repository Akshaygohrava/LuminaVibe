import { useState, useEffect, useRef } from "react";
import api from "../services/api";
import { X, Heart, MessageCircle, Send, Bookmark, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { formatMediaUrl, handleAvatarError, handleImageError, DEFAULT_AVATAR } from "../utils/mediaUrl";
import { formatRelativeTime } from "../utils/timeUtils";
import { useFeedback } from "../context/FeedbackContext";
import LikesSummary from "./LikesSummary";
import SharePostModal from "./SharePostModal";

export default function PostDetailModal({ postId, initialPost = null, currentUser, onClose, onPostChanged }) {
  const { showToast } = useFeedback();
  const [post, setPost] = useState(initialPost);
  const [loading, setLoading] = useState(!initialPost && !!postId);
  const [error, setError] = useState(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const lastTapRef = useRef(0);

  const normalizePost = (p) => {
    if (!p) return null;
    const mappedMedia = (p.media_list || []).map((m) => ({
      mediaId: m.media_id || m.mediaId,
      mediaUrl: formatMediaUrl(m.media_url || m.mediaUrl),
      mediaType: m.media_type || m.mediaType || "image/jpeg",
    }));
    return {
      id: p.post_id || p.id,
      user: {
        userId: p.user?.userId || p.user?.user_id || p.user?.id,
        name: p.user?.full_name || p.user?.fullName || p.user?.name || "Lumina Creator",
        username: p.user?.username || "creator",
        avatar: formatMediaUrl(p.user?.profile_picture_url || p.user?.profilePictureUrl || p.user?.avatar, DEFAULT_AVATAR),
      },
      location: p.location || "",
      created_at: p.created_at || p.createdAt,
      mediaList: mappedMedia,
      likesCount: p.likes_count ?? p.likesCount ?? 0,
      isLiked: p.is_liked ?? p.isLiked ?? false,
      isBookmarked: p.is_bookmarked ?? p.isBookmarked ?? false,
      recentLikers: p.recent_likers || p.recentLikers || [],
      caption: p.content ?? p.caption ?? "",
      comments: (p.comments || []).map((c) => ({
        id: c.commentId || c.id,
        username: c.username,
        avatar: formatMediaUrl(c.userAvatar || c.avatar, DEFAULT_AVATAR),
        text: c.content || c.text,
        createdAt: c.createdAt || c.created_at,
      })),
    };
  };

  const fetchPost = async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/posts/${postId}`);
      setPost(normalizePost(res.data));
    } catch (err) {
      setError(err.response?.data?.message || "This post could not be loaded or is private.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (postId) {
      fetchPost();
    } else if (initialPost) {
      setPost(initialPost);
    }
  }, [postId]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  if (!postId && !initialPost) return null;

  const triggerLike = async (forceLikeOnly = false) => {
    if (!post) return;
    if (forceLikeOnly && post.isLiked) return;

    const prevLiked = !!post.isLiked;
    const prevCount = post.likesCount || 0;
    const prevLikers = post.recentLikers || [];
    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);

    const myUsername = currentUser?.username;
    let nextLikers = [...prevLikers];
    if (nextLiked && myUsername) {
      nextLikers = [
        {
          user_id: currentUser?.userId,
          username: myUsername,
          full_name: currentUser?.fullName || currentUser?.name,
          profile_picture_url: currentUser?.profile_picture_url || currentUser?.profilePictureUrl,
        },
        ...nextLikers.filter((l) => l.username?.toLowerCase() !== myUsername.toLowerCase()),
      ].slice(0, 5);
    } else if (!nextLiked && myUsername) {
      nextLikers = nextLikers.filter((l) => l.username?.toLowerCase() !== myUsername.toLowerCase());
    }

    setPost((prev) => ({ ...prev, isLiked: nextLiked, likesCount: nextCount, recentLikers: nextLikers }));

    try {
      const res = await api.post("/likes/toggle", { targetType: "post", targetId: post.id });
      const data = res.data;
      setPost((prev) => ({
        ...prev,
        isLiked: data.liked,
        likesCount: typeof data.count === "number" ? data.count : nextCount,
        recentLikers: Array.isArray(data.recentLikers) ? data.recentLikers : nextLikers,
      }));
      if (onPostChanged) onPostChanged();
    } catch (err) {
      setPost((prev) => ({ ...prev, isLiked: prevLiked, likesCount: prevCount, recentLikers: prevLikers }));
    }
  };

  const handleMediaDoubleTap = () => {
    setHeartBurst(true);
    setTimeout(() => setHeartBurst(false), 850);
    triggerLike(true);
  };

  const handleMediaClick = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      handleMediaDoubleTap();
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  };

  const handleToggleBookmark = async () => {
    if (!post) return;
    try {
      const res = await api.post(`/bookmarks/toggle/${post.id}`);
      setPost((prev) => ({ ...prev, isBookmarked: res.data?.bookmarked }));
      if (onPostChanged) onPostChanged();
    } catch (err) {
      showToast("Failed to update bookmark.", "error");
    }
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !post) return;
    setSubmittingComment(true);
    try {
      await api.post(`/posts/${post.id}/comments`, { content: commentText.trim() });
      setCommentText("");
      await fetchPost();
      if (onPostChanged) onPostChanged();
      showToast("Comment added!", "success", { title: "Comment Posted" });
    } catch (err) {
      showToast(err.response?.data?.message || "Failed to post comment.", "error", { title: "Comment Failed" });
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <>
      <div className="modal-overlay-bg" onClick={onClose}>
        <div className="modal-content-panel post-detail-modal-panel" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            {post ? (
              <div
                className="flex items-center gap-3 cursor-pointer"
                onClick={() => {
                  onClose();
                  window.navigateTo(`/profile?username=${post.user.username}`);
                }}
              >
                <img
                  src={post.user.avatar}
                  alt=""
                  className="size-9 rounded-full object-cover border border-white/10"
                  onError={handleAvatarError}
                />
                <div>
                  <div className="text-sm font-bold text-white leading-tight">{post.user.name}</div>
                  <div className="text-xs text-white/50 flex items-center gap-1.5">
                    <span>@{post.user.username}</span>
                    <span>•</span>
                    <span>{formatRelativeTime(post.created_at, nowTick)}</span>
                    {post.location && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="size-3" /> {post.location}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <span className="modal-title">Post Details</span>
            )}
            <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close">
              <X className="size-5" />
            </button>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-white/50">Loading post...</div>
          ) : error ? (
            <div className="py-12 text-center text-sm text-red-400">{error}</div>
          ) : post ? (
            <div className="post-detail-body">
              {post.mediaList && post.mediaList.length > 0 && (
                <div
                  className="post-media-container relative select-none"
                  onClick={handleMediaClick}
                  onDoubleClick={handleMediaDoubleTap}
                >
                  {post.mediaList[slideIdx]?.mediaType?.startsWith("video/") ? (
                    <video
                      src={post.mediaList[slideIdx].mediaUrl}
                      controls
                      playsInline
                      className="post-media-video"
                    />
                  ) : (
                    <img
                      src={post.mediaList[slideIdx]?.mediaUrl}
                      alt="Post content"
                      className="post-media-img"
                      onError={handleImageError}
                    />
                  )}

                  {heartBurst && (
                    <div className="double-tap-heart-overlay">
                      <Heart className="double-tap-heart-svg" />
                    </div>
                  )}

                  {post.mediaList.length > 1 && (
                    <>
                      <div className="carousel-counter-badge">
                        {slideIdx + 1} / {post.mediaList.length}
                      </div>
                      {slideIdx > 0 && (
                        <button
                          type="button"
                          className="carousel-nav-btn prev"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideIdx((s) => Math.max(0, s - 1));
                          }}
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                      )}
                      {slideIdx < post.mediaList.length - 1 && (
                        <button
                          type="button"
                          className="carousel-nav-btn next"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideIdx((s) => Math.min(post.mediaList.length - 1, s + 1));
                          }}
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="card-interactions mt-3">
                <div className="interaction-group">
                  <button
                    type="button"
                    className={`interaction-btn like-btn ${post.isLiked ? "active" : ""}`}
                    onClick={() => triggerLike(false)}
                  >
                    <Heart className="size-5" />
                    <span>{post.likesCount}</span>
                  </button>
                  <span className="interaction-btn">
                    <MessageCircle className="size-5" />
                    <span>{post.comments.length}</span>
                  </span>
                  <button
                    type="button"
                    className="interaction-btn"
                    onClick={() => setShowShareModal(true)}
                    aria-label="Share post"
                  >
                    <Send className="size-5" />
                  </button>
                </div>
                <button
                  type="button"
                  className={`interaction-btn bookmark-btn ${post.isBookmarked ? "active" : ""}`}
                  onClick={handleToggleBookmark}
                >
                  <Bookmark className="size-5" />
                </button>
              </div>

              <LikesSummary
                likesCount={post.likesCount}
                isLiked={post.isLiked}
                recentLikers={post.recentLikers}
                currentUser={currentUser}
              />

              {post.caption && (
                <div className="card-caption-block mt-2">
                  <span className="caption-username">{post.user.username}</span>
                  <span>{post.caption}</span>
                </div>
              )}

              <div className="post-detail-comments mt-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-white/40 mb-2">
                  Comments ({post.comments.length})
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2.5 pr-1">
                  {post.comments.length === 0 ? (
                    <div className="text-xs text-white/40 py-2">No comments yet. Be the first!</div>
                  ) : (
                    post.comments.map((c) => (
                      <div key={c.id} className="comment-row">
                        <img
                          src={c.avatar}
                          alt=""
                          className="comment-avatar cursor-pointer"
                          onClick={() => {
                            onClose();
                            window.navigateTo(`/profile?username=${c.username}`);
                          }}
                          onError={handleAvatarError}
                        />
                        <div className="comment-bubble">
                          <div>
                            <span
                              className="comment-user cursor-pointer hover:underline"
                              onClick={() => {
                                onClose();
                                window.navigateTo(`/profile?username=${c.username}`);
                              }}
                            >
                              {c.username}
                            </span>
                            <span className="comment-text">{c.text}</span>
                          </div>
                          {c.createdAt && (
                            <span className="comment-time">
                              {formatRelativeTime(c.createdAt, nowTick)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleCommentSubmit} className="comment-input-form mt-3">
                  <input
                    type="text"
                    placeholder="Add a comment..."
                    className="comment-input-field"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="comment-submit-btn"
                    disabled={submittingComment || !commentText.trim()}
                  >
                    {submittingComment ? "..." : "Post"}
                  </button>
                </form>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <SharePostModal
        isOpen={showShareModal}
        post={post}
        onClose={() => setShowShareModal(false)}
      />
    </>
  );
}
