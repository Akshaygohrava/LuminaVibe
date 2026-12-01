import { useState, useEffect } from "react";
import api from "../services/api";
import { X, Search, Send, Check, Sparkles } from "lucide-react";
import { formatMediaUrl, handleAvatarError, DEFAULT_AVATAR } from "../utils/mediaUrl";
import { useFeedback } from "../context/FeedbackContext";

export default function SharePostModal({ isOpen, post, onClose }) {
  const { showToast } = useFeedback();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentToIds, setSentToIds] = useState({});
  const [sendingId, setSendingId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearch("");
    setNote("");
    setSentToIds({});
    setLoading(true);

    api
      .get("/messages/users")
      .then((res) => {
        setUsers(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        console.error("Failed to load users for sharing:", err);
        setUsers([]);
      })
      .finally(() => setLoading(false));
  }, [isOpen, post?.id]);

  if (!isOpen || !post) return null;

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.fullName && u.fullName.toLowerCase().includes(q))
    );
  });

  const handleSendToUser = async (user) => {
    if (sendingId || sentToIds[user.userId]) return;
    setSendingId(user.userId);
    try {
      await api.post("/messages", {
        receiverId: user.userId,
        content: note.trim() || "Shared a post",
        sharedPostId: post.id,
      });
      setSentToIds((prev) => ({ ...prev, [user.userId]: true }));
      showToast(`Post sent to @${user.username}!`, "success", { title: "Shared" });
    } catch (err) {
      showToast(
        err.response?.data?.message || err.message || "Could not share post.",
        "error",
        { title: "Share Failed" }
      );
    } finally {
      setSendingId(null);
    }
  };

  const thumbUrl = post.mediaList?.[0]?.mediaUrl || post.imageUrl;
  const isVideo = post.mediaList?.[0]?.mediaType?.startsWith("video/");

  return (
    <div className="modal-overlay-bg" onClick={onClose}>
      <div className="modal-content-panel share-post-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title flex items-center gap-2">
            <Send className="size-4 text-lime-400" />
            Share Post
          </span>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        {/* Mini post preview */}
        <div className="share-post-mini-preview">
          {thumbUrl ? (
            isVideo ? (
              <video src={thumbUrl} className="share-preview-thumb" muted />
            ) : (
              <img src={thumbUrl} alt="" className="share-preview-thumb" />
            )
          ) : (
            <div className="share-preview-thumb flex items-center justify-center bg-white/5 text-lime-400">
              <Sparkles className="size-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">
              @{post.user?.username || "creator"}
            </div>
            <div className="text-xs text-white/60 line-clamp-2">
              {post.caption || "Check out this vibe on LuminaVibe"}
            </div>
          </div>
        </div>

        {/* Optional note */}
        <input
          type="text"
          className="form-text-input mb-3"
          placeholder="Write a message (optional)..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {/* Search friends */}
        <div className="share-search-box">
          <Search className="size-4 opacity-50" />
          <input
            type="text"
            placeholder="Search friends by name or @username..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="share-search-input"
          />
        </div>

        {/* Users list */}
        <div className="share-users-list">
          {loading ? (
            <div className="text-center py-8 text-xs text-white/50">Loading friends...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-8 text-xs text-white/50">No matching users found.</div>
          ) : (
            filteredUsers.map((user) => {
              const isSent = !!sentToIds[user.userId];
              const isSending = sendingId === user.userId;
              return (
                <div key={user.userId} className="share-user-row">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={formatMediaUrl(user.profilePictureUrl || user.profile_picture_url, DEFAULT_AVATAR)}
                      alt=""
                      className="size-10 rounded-full object-cover border border-white/10 shrink-0"
                      onError={handleAvatarError}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {user.fullName || user.username}
                      </div>
                      <div className="text-xs text-white/50 truncate">@{user.username}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`share-send-btn ${isSent ? "sent" : ""}`}
                    disabled={isSent || isSending}
                    onClick={() => handleSendToUser(user)}
                  >
                    {isSent ? (
                      <>
                        <Check className="size-3.5" />
                        Sent
                      </>
                    ) : isSending ? (
                      "Sending..."
                    ) : (
                      <>
                        <Send className="size-3.5" />
                        Send
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
