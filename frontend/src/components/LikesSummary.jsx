import { formatMediaUrl, handleAvatarError, DEFAULT_AVATAR } from "../utils/mediaUrl";

/**
 * Instagram-style likes summary:
 * - 0 likes: renders nothing
 * - 1+ likes: renders real liker avatars + "Liked by @real_user and X others"
 */
export default function LikesSummary({ likesCount = 0, isLiked = false, recentLikers = [], currentUser }) {
  const count = Number(likesCount) || 0;
  if (count <= 0) return null;

  const myUsername = currentUser?.username?.toLowerCase();
  const likers = Array.isArray(recentLikers) ? recentLikers.filter(Boolean) : [];

  // Prefer displaying another real user's username first (like Instagram), or current user if they're the only liker
  const otherLikers = likers.filter((l) => l.username && l.username.toLowerCase() !== myUsername);
  const leadLiker = otherLikers[0] || likers[0] || null;
  const displayAvatars = likers.slice(0, 3);
  const othersCount = Math.max(0, count - 1);

  return (
    <div className="likes-indicator">
      {displayAvatars.length > 0 && (
        <div className="likes-avatar-stack">
          {displayAvatars.map((liker, idx) => (
            <img
              key={liker.user_id || liker.userId || liker.username || idx}
              src={formatMediaUrl(liker.profile_picture_url || liker.profilePictureUrl, DEFAULT_AVATAR)}
              className="likes-stack-avatar"
              alt={liker.username || ""}
              onError={handleAvatarError}
              onClick={(e) => {
                if (liker.username) {
                  e.stopPropagation();
                  window.navigateTo(`/profile?username=${liker.username}`);
                }
              }}
              style={{ cursor: liker.username ? "pointer" : "default" }}
            />
          ))}
        </div>
      )}
      <span className="likes-text">
        {leadLiker && leadLiker.username ? (
          count === 1 ? (
            <>
              Liked by{" "}
              <strong
                className="cursor-pointer hover:underline"
                onClick={(e) => {
                  e.stopPropagation();
                  window.navigateTo(`/profile?username=${leadLiker.username}`);
                }}
              >
                {leadLiker.username.toLowerCase() === myUsername ? "you" : leadLiker.username}
              </strong>
            </>
          ) : othersCount === 1 ? (
            <>
              Liked by{" "}
              <strong
                className="cursor-pointer hover:underline"
                onClick={(e) => {
                  e.stopPropagation();
                  window.navigateTo(`/profile?username=${leadLiker.username}`);
                }}
              >
                {leadLiker.username.toLowerCase() === myUsername ? "you" : leadLiker.username}
              </strong>{" "}
              and <strong>1 other</strong>
            </>
          ) : (
            <>
              Liked by{" "}
              <strong
                className="cursor-pointer hover:underline"
                onClick={(e) => {
                  e.stopPropagation();
                  window.navigateTo(`/profile?username=${leadLiker.username}`);
                }}
              >
                {leadLiker.username.toLowerCase() === myUsername ? "you" : leadLiker.username}
              </strong>{" "}
              and <strong>{othersCount.toLocaleString()} others</strong>
            </>
          )
        ) : isLiked ? (
          count === 1 ? (
            <>Liked by <strong>you</strong></>
          ) : othersCount === 1 ? (
            <>Liked by <strong>you</strong> and <strong>1 other</strong></>
          ) : (
            <>Liked by <strong>you</strong> and <strong>{othersCount.toLocaleString()} others</strong></>
          )
        ) : count === 1 ? (
          "1 like"
        ) : (
          `${count.toLocaleString()} likes`
        )}
      </span>
    </div>
  );
}
