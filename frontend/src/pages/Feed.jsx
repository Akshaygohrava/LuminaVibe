import { useState, useEffect, useRef } from "react";
import api from "../services/api";
import {
  Home,
  Compass,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Bell,
  MessageSquare,
  Plus,
  Search,
  LogOut,
  MoreHorizontal,
  Settings,
  MapPin,
  X,
  Check,
  Globe,
  Flame,
  User,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import "../assets/styles/Feed.css";
import logoIcon from "../assets/icons/logo-icon.jpg";
import CreatePostModal from "../components/CreatePostModal";
import StoryViewerModal from "../components/StoryViewerModal";
import SharePostModal from "../components/SharePostModal";
import PostDetailModal from "../components/PostDetailModal";
import LikesSummary from "../components/LikesSummary";
import { useFeedback } from "../context/FeedbackContext";
import { formatRelativeTime } from "../utils/timeUtils";
import { clearSession } from "../utils/sessionManager";
import { formatMediaUrl, handleImageError, handleAvatarError, DEFAULT_AVATAR } from "../utils/mediaUrl";
import { getCuratedStories, getCuratedFeedPosts, DUMMY_USERS } from "../data/dummyFeedData";

export default function FeedPage() {
  const { showToast, confirm } = useFeedback();
  // Authentication & User state
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const userStr = localStorage.getItem("user");
      if (userStr && userStr !== "undefined") {
        const parsed = JSON.parse(userStr);
        if (parsed && parsed.username) {
          return {
            ...parsed,
            profile_picture_url: formatMediaUrl(parsed.profile_picture_url || parsed.profilePictureUrl || "", "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop"),
          };
        }
      }
    } catch (e) {
      console.error("Error parsing user data from localStorage", e);
    }
    // Fallback user if not found
    return {
      username: "creator_prime",
      name: "Creator Prime",
      profile_picture_url: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop",
    };
  });

  // Tabs: "Home" or "For You"
  const [activeTab, setActiveTab] = useState("Home");

  // Bottom menu navigation state (for active class on mobile/sidebar)
  const [activeNav, setActiveNav] = useState("Home");
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem("theme") !== "light");

  useEffect(() => {
    setDarkMode(localStorage.getItem("theme") !== "light");
  }, []);

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const [followRequests, setFollowRequests] = useState([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(true);
  const [suggestedCreators, setSuggestedCreators] = useState([
    { userId: 101, username: "randybchtr", fullName: "Randy Bachtiar", profilePictureUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&auto=format&fit=crop", bio: "Creator & Visual Director", followStatus: "NOT_FOLLOWING" },
    { userId: 102, username: "sarah_c", fullName: "Sarah Connor", profilePictureUrl: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&auto=format&fit=crop", bio: "Tech & Coding Enthusiast", followStatus: "NOT_FOLLOWING" },
    { userId: 103, username: "calire.gd", fullName: "Calire GD", profilePictureUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop", bio: "Motion designer & photographer", followStatus: "NOT_FOLLOWING" }
  ]);

  useEffect(() => {
    if (activeTab === "For You") {
      loadFollowRequests();
    }
  }, [activeTab]);

  const loadFollowRequests = async () => {
    setIsLoadingRequests(true);
    try {
      const res = await api.get("/follows/requests");
      setFollowRequests(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingRequests(false);
    }
  };

  const handleAcceptRequest = async (followerId) => {
    try {
      await api.post(`/follows/accept/${followerId}`);
      loadFollowRequests();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRejectRequest = async (followerId) => {
    try {
      await api.post(`/follows/reject/${followerId}`);
      loadFollowRequests();
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleFollowSuggestion = async (userId, idx) => {
    try {
      const res = await api.post(`/follows/toggle/${userId}`);
      setSuggestedCreators(prev => prev.map((item, i) => {
        if (i === idx) {
          return { ...item, followStatus: res.data.status };
        }
        return item;
      }));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const loadUnreadCounts = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) return;

        const notifRes = await api.get("/notifications/unread-count");
        setUnreadNotifications(notifRes.data.count);

        const msgRes = await api.get("/messages/unread-count");
        setUnreadMessages(msgRes.data.count);
      } catch (e) {
        console.error(e);
      }
    };

    loadUnreadCounts();
    const interval = setInterval(loadUnreadCounts, 10000);
    return () => clearInterval(interval);
  }, []);

  // Search input state
  const [searchQuery, setSearchQuery] = useState("");

  // Create post modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);

  // Share post & Post Detail (from notification deep link) states
  const [sharePostTarget, setSharePostTarget] = useState(null);
  const [deepLinkPostId, setDeepLinkPostId] = useState(null);

  // Double-tap heart burst animation state
  const [heartBurstPostId, setHeartBurstPostId] = useState(null);
  const lastTapMapRef = useRef({});

  // Live relative timestamp ticker (updates every 15 seconds)
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  // Check URL for ?postId= (e.g. redirected from Notifications)
  useEffect(() => {
    const checkDeepLink = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const pid = params.get("postId");
        if (pid) {
          const parsed = parseInt(pid, 10);
          if (!isNaN(parsed)) {
            setDeepLinkPostId(parsed);
          }
        }
      } catch (e) {}
    };
    checkDeepLink();
    window.addEventListener("navigate", checkDeepLink);
    window.addEventListener("popstate", checkDeepLink);
    return () => {
      window.removeEventListener("navigate", checkDeepLink);
      window.removeEventListener("popstate", checkDeepLink);
    };
  }, []);

  // Post management states
  const [activePostMenuId, setActivePostMenuId] = useState(null);
  const [editingPost, setEditingPost] = useState(null);
  const [editCaption, setEditCaption] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [activeReplyCommentId, setActiveReplyCommentId] = useState(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (!event.target.closest(".post-options-container")) {
        setActivePostMenuId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Carousel slider active index tracking per post
  const [carouselIndices, setCarouselIndices] = useState({});

  // Stories viewer state
  const [selectedStory, setSelectedStory] = useState(null);
  const [storyProgress, setStoryProgress] = useState(0);

  // Suggested follow list state with real creator profiles
  const [suggestions, setSuggestions] = useState([
    { id: 101, name: DUMMY_USERS.aria_tech.fullName, handle: DUMMY_USERS.aria_tech.username, avatar: DUMMY_USERS.aria_tech.avatar, isFollowing: false },
    { id: 102, name: DUMMY_USERS.kaito_visuals.fullName, handle: DUMMY_USERS.kaito_visuals.username, avatar: DUMMY_USERS.kaito_visuals.avatar, isFollowing: false },
    { id: 103, name: DUMMY_USERS.elena_wellness.fullName, handle: DUMMY_USERS.elena_wellness.username, avatar: DUMMY_USERS.elena_wellness.avatar, isFollowing: false },
    { id: 104, name: DUMMY_USERS.marcus_film.fullName, handle: DUMMY_USERS.marcus_film.username, avatar: DUMMY_USERS.marcus_film.avatar, isFollowing: false },
    { id: 105, name: DUMMY_USERS.sophia_brews.fullName, handle: DUMMY_USERS.sophia_brews.username, avatar: DUMMY_USERS.sophia_brews.avatar, isFollowing: false },
  ]);

  // Feed posts state (fetched dynamically from backend database)
  const [posts, setPosts] = useState([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);

  // Live stories list state
  const [stories, setStories] = useState(() => getCuratedStories(currentUser, []));
  const [showCreateStoryModal, setShowCreateStoryModal] = useState(false);
  const [storyFiles, setStoryFiles] = useState([]);
  const [storyPreviews, setStoryPreviews] = useState([]);
  const [storyTitle, setStoryTitle] = useState("");
  const [storyDescription, setStoryDescription] = useState("");
  const [isUploadingStory, setIsUploadingStory] = useState(false);

  // Track watched story IDs in localStorage so watched stories fade out like Instagram
  const watchedStorageKey = `lumina_watched_stories_${currentUser?.username || "guest"}`;
  const [watchedStoryIds, setWatchedStoryIds] = useState(() => {
    try {
      const saved = localStorage.getItem(watchedStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const markStoryWatched = (story, slideStoryId) => {
    const idsToAdd = [];
    if (slideStoryId) idsToAdd.push(String(slideStoryId));
    if (story?.id) idsToAdd.push(String(story.id));
    if (idsToAdd.length === 0) return;

    setWatchedStoryIds((prev) => {
      const next = Array.from(new Set([...prev, ...idsToAdd]));
      try {
        localStorage.setItem(watchedStorageKey, JSON.stringify(next.slice(-300)));
      } catch (e) {}
      return next;
    });
  };

  const isStoryWatched = (story) => {
    if (!story || story.isSelf || !story.mediaList || story.mediaList.length === 0) return false;
    if (story.hasUnwatched === false) return true;
    const allSlidesWatched = story.mediaList.every((m) =>
      m.isViewed || watchedStoryIds.includes(String(m.storyId || story.id))
    );
    return allSlidesWatched;
  };

  const loadStories = async () => {
    try {
      const res = await api.get("/stories");
      const data = Array.isArray(res.data) ? res.data : [];
      const normalized = data.map(item => ({
        id: item.story_id,
        userId: item.user_id,
        username: item.username,
        fullName: item.full_name,
        avatar: formatMediaUrl(item.profile_picture_url, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop"),
        createdAt: item.created_at,
        hasUnwatched: item.has_unwatched,
        isSelf: item.user_id === (currentUser?.userId || currentUser?.user_id) || (currentUser?.username && item.username?.toLowerCase() === currentUser?.username?.toLowerCase()),
        mediaList: (item.media_list || []).map(m => ({
          mediaId: m.media_id || m.mediaId,
          storyId: m.story_id || m.storyId || item.story_id,
          mediaUrl: formatMediaUrl(m.media_url || m.mediaUrl),
          mediaType: m.media_type || m.mediaType || "image/jpeg",
          title: m.title || "",
          description: m.description || "",
          createdAt: m.created_at || item.created_at,
          likesCount: m.likes_count || 0,
          isLiked: !!m.is_liked,
          viewsCount: m.views_count || 0,
          isViewed: !!m.is_viewed
        }))
      }));

      const finalStories = getCuratedStories(currentUser, normalized);
      setStories(finalStories);
    } catch (e) {
      console.error("Error loading stories:", e);
      setStories(getCuratedStories(currentUser, []));
    }
  };

  const handleOpenStoryPlayer = (story) => {
    setSelectedStory(story);
  };

  // Helper to format post timestamps live
  const formatPostTime = (timeStr) => formatRelativeTime(timeStr, nowTick);

  // Fetch posts from backend database with dynamic mixing & real user top priority
  const loadAllPosts = async () => {
    try {
      const res = await api.get("/posts");
      const data = Array.isArray(res.data) ? res.data : [];
      
      const normalizeComment = (c) => {
        if (!c) return null;
        return {
          id: c.commentId,
          username: c.username,
          avatar: formatMediaUrl(c.userAvatar, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop"),
          text: c.content,
          createdAt: c.createdAt,
          time: formatRelativeTime(c.createdAt, Date.now()),
          replies: (c.replies || []).map(r => normalizeComment(r)).filter(Boolean)
        };
      };

      const normalized = data.map(p => {
        const mappedMedia = (p.media_list || []).map(m => ({
          mediaId: m.media_id || m.mediaId,
          mediaUrl: formatMediaUrl(m.media_url || m.mediaUrl),
          mediaType: m.media_type || m.mediaType || "image/jpeg"
        }));

        const isSelf = (currentUser?.userId && (p.user?.userId === currentUser.userId || p.user?.id === currentUser.userId)) ||
                       (currentUser?.username && p.user?.username && p.user.username.toLowerCase() === currentUser.username.toLowerCase());

        return {
          id: p.post_id,
          isSelf,
          user: {
            userId: p.user?.userId || p.user?.user_id || p.user?.id,
            name: p.user?.full_name || p.user?.fullName || "Lumina Creator",
            username: p.user?.username || "creator",
            avatar: formatMediaUrl(p.user?.profile_picture_url || p.user?.profilePictureUrl, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop"),
          },
          location: p.location || "",
          time: formatRelativeTime(p.created_at, Date.now()),
          created_at: p.created_at,
          mediaList: mappedMedia,
          imageUrl: mappedMedia.length > 0 ? mappedMedia[0].mediaUrl : null,
          likesCount: p.likes_count || 0,
          isLiked: p.is_liked || false,
          recentLikers: Array.isArray(p.recent_likers) ? p.recent_likers : [],
          isBookmarked: p.is_bookmarked || false,
          caption: p.content || "",
          comments: (p.comments || []).map(c => normalizeComment(c)).filter(Boolean),
          showComments: false
        };
      });

      // Extract unique real creator suggestions from database posts
      const uniqueCreators = [];
      const seenUsernames = new Set();
      if (currentUser?.username) seenUsernames.add(currentUser.username.toLowerCase());

      data.forEach(p => {
        const u = p.user;
        if (u && (u.userId || u.user_id || u.id) && u.username) {
          const uname = u.username.toLowerCase();
          if (!seenUsernames.has(uname)) {
            seenUsernames.add(uname);
            uniqueCreators.push({
              id: u.userId || u.user_id || u.id,
              userId: u.userId || u.user_id || u.id,
              name: u.fullName || u.full_name || u.username,
              handle: u.username,
              avatar: formatMediaUrl(u.profilePictureUrl || u.profile_picture_url, DEFAULT_AVATAR),
              isFollowing: false
            });
          }
        }
      });

      if (uniqueCreators.length > 0) {
        setSuggestions(uniqueCreators.slice(0, 5));
      }

      // Proactively clear any legacy session storage key
      try {
        sessionStorage.removeItem("lumina_session_new_post");
      } catch (err) {}

      // Brand new posts stay strictly at the TOP; all other posts (including real users) are dynamically shuffled on refresh/relogin
      const curated = getCuratedFeedPosts(currentUser, normalized, []);
      setPosts(curated);
    } catch (err) {
      console.error("Error loading posts:", err);
      try {
        sessionStorage.removeItem("lumina_session_new_post");
      } catch (e) {}
      const fallbackCurated = getCuratedFeedPosts(currentUser, [], []);
      setPosts(fallbackCurated);
    } finally {
      setIsLoadingPosts(false);
    }
  };

  useEffect(() => {
    loadAllPosts();
    loadStories();
  }, []);

  const handleStoryFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    setStoryFiles(prev => [...prev, ...files]);

    const newPreviews = files.map(file => ({
      url: URL.createObjectURL(file),
      type: file.type
    }));
    setStoryPreviews(prev => [...prev, ...newPreviews]);
  };

  const removeStoryFile = (index) => {
    setStoryFiles(prev => prev.filter((_, i) => i !== index));
    setStoryPreviews(prev => {
      URL.revokeObjectURL(prev[index].url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleCreateStory = async (e) => {
    e.preventDefault();
    if (storyFiles.length === 0) return;
    setIsUploadingStory(true);

    const formData = new FormData();
    for (let i = 0; i < storyFiles.length; i++) {
      formData.append("files", storyFiles[i]);
    }
    if (storyTitle.trim()) {
      formData.append("title", storyTitle.trim());
    }
    if (storyDescription.trim()) {
      formData.append("description", storyDescription.trim());
    }

    try {
      await api.post("/stories", formData);
      setShowCreateStoryModal(false);
      storyPreviews.forEach((p) => {
        try { URL.revokeObjectURL(p.url); } catch (e) {}
      });
      setStoryFiles([]);
      setStoryPreviews([]);
      setStoryTitle("");
      setStoryDescription("");
      await loadStories();
      showToast("Story added successfully!", "success", { title: "Story Published" });
    } catch (err) {
      console.error("Story upload error:", err);
      const errMsg = err.response?.data?.message || err.message || "Failed to publish story.";
      showToast(errMsg, "error", { title: "Story Creation Failed!" });
    } finally {
      setIsUploadingStory(false);
    }
  };

  // Action handlers — Instant optimistic update + backend sync
  const handleLikePost = async (postId, forceLikeOnly = false) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;
    if (forceLikeOnly && targetPost.isLiked) return;

    const prevLiked = !!targetPost.isLiked;
    const prevCount = Number(targetPost.likesCount) || 0;
    const prevLikers = Array.isArray(targetPost.recentLikers) ? targetPost.recentLikers : [];

    const nextLiked = !prevLiked;
    const nextCount = nextLiked ? prevCount + 1 : Math.max(0, prevCount - 1);
    const myUsername = currentUser?.username;
    let optimisticLikers = [...prevLikers];
    if (nextLiked && myUsername) {
      optimisticLikers = [
        {
          user_id: currentUser?.userId,
          username: myUsername,
          full_name: currentUser?.fullName || currentUser?.name,
          profile_picture_url: currentUser?.profile_picture_url || currentUser?.profilePictureUrl,
        },
        ...optimisticLikers.filter((l) => l.username?.toLowerCase() !== myUsername.toLowerCase()),
      ].slice(0, 5);
    } else if (!nextLiked && myUsername) {
      optimisticLikers = optimisticLikers.filter((l) => l.username?.toLowerCase() !== myUsername.toLowerCase());
    }

    // Instant UI update near like icon AND in Liked by summary
    setPosts((prevPosts) =>
      prevPosts.map((post) =>
        post.id === postId
          ? { ...post, isLiked: nextLiked, likesCount: nextCount, recentLikers: optimisticLikers }
          : post
      )
    );

    try {
      const response = await api.post("/likes/toggle", {
        targetType: "post",
        targetId: postId
      });

      const data = response.data;
      setPosts((prevPosts) =>
        prevPosts.map((post) => {
          if (post.id === postId) {
            const newCount = typeof data.count === "number"
              ? data.count
              : (data.liked ? prevCount + 1 : Math.max(0, prevCount - 1));
            return {
              ...post,
              isLiked: data.liked,
              likesCount: newCount,
              recentLikers: Array.isArray(data.recentLikers) ? data.recentLikers : optimisticLikers
            };
          }
          return post;
        })
      );
    } catch (err) {
      console.error("Error toggling like:", err);
      // Roll back optimistic state on error
      setPosts((prevPosts) =>
        prevPosts.map((post) =>
          post.id === postId
            ? { ...post, isLiked: prevLiked, likesCount: prevCount, recentLikers: prevLikers }
            : post
        )
      );
      showToast("Could not update like. Please try again.", "error", { title: "Like Failed" });
    }
  };

  // Double-tap / double-click on post media -> Instagram heart burst + like
  const triggerDoubleTapLike = (postId) => {
    setHeartBurstPostId(postId);
    setTimeout(() => {
      setHeartBurstPostId((curr) => (curr === postId ? null : curr));
    }, 850);
    handleLikePost(postId, true);
  };

  const handleMediaTap = (postId) => {
    const now = Date.now();
    const last = lastTapMapRef.current[postId] || 0;
    if (now - last < 320) {
      triggerDoubleTapLike(postId);
      lastTapMapRef.current[postId] = 0;
    } else {
      lastTapMapRef.current[postId] = now;
    }
  };

  const handleBookmarkPost = async (postId) => {
    try {
      const res = await api.post(`/bookmarks/toggle/${postId}`);
      const data = res.data;
      setPosts((prevPosts) =>
        prevPosts.map((post) => {
          if (post.id === postId) {
            return { ...post, isBookmarked: data.bookmarked };
          }
          return post;
        })
      );
      showToast(data.bookmarked ? "Saved to your bookmarks!" : "Removed from bookmarks.", "info", {
        title: data.bookmarked ? "Saved" : "Unsaved",
        duration: 2200
      });
    } catch (err) {
      console.error("Error toggling bookmark:", err);
      showToast("Could not update bookmark.", "error");
    }
  };

  const toggleCommentsAccordion = (postId) => {
    setPosts((prevPosts) =>
      prevPosts.map((post) => {
        if (post.id === postId) {
          return { ...post, showComments: !post.showComments };
        }
        return post;
      })
    );
  };

  const handleAddComment = async (e, postId, commentText, parentCommentId = null) => {
    if (e) e.preventDefault();
    if (!commentText.trim()) return;

    try {
      await api.post(`/posts/${postId}/comments`, {
        content: commentText.trim(),
        parentCommentId: parentCommentId
      });

      await loadAllPosts();
      setActiveReplyCommentId(null);
      showToast("Comment posted successfully!", "success", { title: "Comment Added", duration: 2400 });
    } catch (err) {
      showToast(err.response?.data?.message || err.message || "Could not add comment.", "error", {
        title: "Comment Failed!"
      });
    }
  };

  const togglePostMenu = (postId) => {
    setActivePostMenuId((prev) => (prev === postId ? null : postId));
  };

  const handleStartEditPost = (post) => {
    setEditingPost(post);
    setEditCaption(post.caption || "");
    setEditLocation(post.location || "");
    setShowEditModal(true);
    setActivePostMenuId(null);
  };

  const handleUpdatePost = async (e) => {
    e.preventDefault();
    if (!editCaption.trim() || !editingPost) return;

    setIsEditSubmitting(true);
    try {
      await api.put(`/posts/${editingPost.id}`, {
        content: editCaption.trim(),
        location: editLocation.trim(),
      });

      setShowEditModal(false);
      setEditingPost(null);
      setEditCaption("");
      setEditLocation("");

      // Refresh posts
      await loadAllPosts();
      showToast("Post updated successfully!", "success", { title: "Post Updated" });
    } catch (err) {
      showToast(err.response?.data?.message || err.message || "Could not update post.", "error", {
        title: "Post Update Failed!"
      });
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const handleDeletePostClick = async (postId) => {
    setActivePostMenuId(null);
    const confirmed = await confirm({
      title: "Delete Post?",
      message: "Are you sure you want to delete this post? This action cannot be undone.",
      confirmText: "Delete Post",
      cancelText: "Cancel",
      danger: true,
    });
    if (!confirmed) return;

    try {
      // Remove immediately from state
      setPosts(prev => prev.filter(p => p.id !== postId));

      try {
        sessionStorage.removeItem("lumina_session_new_post");
      } catch (e) {}

      // Remove from user cache if present
      try {
        const cacheKey = `lumina_user_posts_${currentUser?.username || "default"}`;
        const existingStr = localStorage.getItem(cacheKey);
        if (existingStr) {
          const updated = JSON.parse(existingStr).filter(p => p.id !== postId);
          localStorage.setItem(cacheKey, JSON.stringify(updated));
        }
      } catch (e) {}

      if (!String(postId).startsWith("local-") && !String(postId).startsWith("dummy-")) {
        await api.delete(`/posts/${postId}`);
      }

      showToast("Post deleted successfully!", "success", { title: "Post Deleted" });
      await loadAllPosts();
    } catch (err) {
      showToast(err.response?.data?.message || err.message || "Could not delete post.", "error", {
        title: "Post Deletion Failed!"
      });
      await loadAllPosts();
    }
  };

  const toggleFollowSuggestion = async (suggestionId) => {
    try {
      const res = await api.post(`/follows/toggle/${suggestionId}`);
      const isAccepted = res.data?.status === "ACCEPTED" || res.data?.status === "PENDING";
      setSuggestions((prev) =>
        prev.map((sugg) => {
          if (sugg.id === suggestionId || sugg.userId === suggestionId) {
            return { ...sugg, isFollowing: isAccepted };
          }
          return sugg;
        })
      );
    } catch (err) {
      console.error("Error toggling follow:", err);
      // Fallback toggle
      setSuggestions((prev) =>
        prev.map((sugg) => {
          if (sugg.id === suggestionId || sugg.userId === suggestionId) {
            return { ...sugg, isFollowing: !sugg.isFollowing };
          }
          return sugg;
        })
      );
    }
  };

  const handleLogout = () => {
    clearSession();
    showToast("You have been signed out.", "info", { title: "Signed Out", duration: 2500 });
    window.navigateTo("/");
  };

  // Expandable caption states
  const [expandedCaptions, setExpandedCaptions] = useState({});
  const toggleCaptionExpand = (postId) => {
    setExpandedCaptions((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const renderComment = (comment, postId) => {
    if (!comment) return null;
    return (
      <div key={comment.id} className="comment-thread-container">
        <div className="comment-row">
          <img
            src={comment.avatar}
            alt=""
            className="comment-avatar cursor-pointer"
            onClick={() => comment.username && window.navigateTo(`/profile?username=${comment.username}`)}
            onError={handleAvatarError}
          />
          <div className="comment-bubble">
            <div>
              <span
                className="comment-user cursor-pointer hover:underline"
                onClick={() => comment.username && window.navigateTo(`/profile?username=${comment.username}`)}
              >
                {comment.username}
              </span>
              <span className="comment-text">{comment.text}</span>
            </div>
            <div className="comment-meta-actions">
              <span className="comment-time">
                {comment.createdAt ? formatRelativeTime(comment.createdAt, nowTick) : comment.time}
              </span>
              <button 
                type="button"
                className="comment-reply-btn"
                onClick={() => setActiveReplyCommentId(prev => prev === comment.id ? null : comment.id)}
              >
                Reply
              </button>
            </div>
          </div>
        </div>

        {/* Nested replies */}
        {comment.replies && comment.replies.length > 0 && (
          <div className="comment-replies-list">
            {comment.replies.map(reply => renderComment(reply, postId))}
          </div>
        )}

        {/* Reply input field */}
        {activeReplyCommentId === comment.id && (
          <div className="reply-input-form-wrapper">
            <CommentForm
              placeholder={`Reply to @${comment.username}...`}
              onSubmitComment={(text) => handleAddComment(null, postId, text, comment.id)}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`feed-page-container ${darkMode ? "dark" : "light-theme"}`}>
      {/* MOBILE TOP HEADER */}
      <header className="mobile-top-header" style={{ borderBottom: darkMode ? "1px solid rgba(255,255,255,0.03)" : "1px solid rgba(0,0,0,0.05)" }}>
        <div
          className="flex items-center gap-2 cursor-pointer"
          onClick={() => window.navigateTo("/feed")}
          title="Go to Home"
        >
          <img src={logoIcon} alt="" className="size-7 rounded-lg object-cover" />
          <span className="mobile-logo">
            LuminaVibe<span className="sidebar-logo-dot">.</span>
          </span>
        </div>
        <div className="mobile-header-actions">
          <button className="icon-badge-btn" aria-label="Notifications" onClick={() => window.navigateTo("/notifications")}>
            <Bell className="size-5" />
            {unreadNotifications > 0 && <span className="icon-badge">{unreadNotifications}</span>}
          </button>
          <button className="icon-badge-btn" aria-label="Messages" onClick={() => window.navigateTo("/messages")}>
            <MessageSquare className="size-5" />
            {unreadMessages > 0 && <span className="icon-badge">{unreadMessages}</span>}
          </button>
        </div>
      </header>

      <div className="feed-layout">
        {/* LEFT SIDEBAR (Desktop/Tablet) */}
        <aside className="sidebar-left">
          <div
            className="sidebar-logo flex items-center gap-2.5 cursor-pointer"
            onClick={() => window.navigateTo("/feed")}
            title="Go to Home"
          >
            <img src={logoIcon} alt="" className="size-8 rounded-lg object-cover" />
            <span>LuminaVibe<span className="sidebar-logo-dot">.</span></span>
          </div>

          <nav className="sidebar-nav-list">
            {[
              { name: "Home", path: "/feed", icon: <Home className="size-5" /> },
              { name: "Explore", path: "/explore", icon: <Compass className="size-5" /> },
              { name: "Notifications", path: "/notifications", icon: <Bell className="size-5" />, badge: unreadNotifications },
              { name: "Messages", path: "/messages", icon: <MessageSquare className="size-5" />, badge: unreadMessages },
              { name: "Profile", path: "/profile", icon: <User className="size-5" /> },
              { name: "Settings", path: "/settings", icon: <Settings className="size-5" /> },
            ].map((item) => (
              <div
                key={item.name}
                className={`sidebar-nav-item ${activeNav === item.name ? "active" : ""}`}
                onClick={() => {
                  setActiveNav(item.name);
                  window.navigateTo(item.path);
                }}
              >
                <div className="relative flex items-center">
                  {item.icon}
                  {item.badge > 0 && <span className="sidebar-badge">{item.badge}</span>}
                </div>
                <span>{item.name}</span>
              </div>
            ))}
          </nav>

          <button
            className="sidebar-btn-create"
            onClick={() => setShowCreateModal(true)}
            aria-label="Create Post"
          >
            <Plus className="size-5" />
            <span>Create Post</span>
          </button>

          <div className="sidebar-profile">
            <img
              src={currentUser?.profile_picture_url || currentUser?.profile_picture || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop"}
              alt="Profile avatar"
              className="sidebar-avatar"
              onError={handleAvatarError}
            />
            <div className="sidebar-profile-info">
              <div className="sidebar-profile-name">{currentUser?.full_name || currentUser?.name || "Creator Profile"}</div>
              <div className="sidebar-profile-handle">@{currentUser?.username || "creator"}</div>
            </div>
            <button className="sidebar-logout-btn" onClick={handleLogout} title="Log Out">
              <LogOut className="size-5" />
            </button>
          </div>
        </aside>

        {/* CENTER COLUMN (Stories + Main Feed) */}
        <main className="main-feed-column">
          {/* Tabs for Home / For You */}
          <div className="feed-tabs">
            <div
              className={`feed-tab ${activeTab === "Home" ? "active" : ""}`}
              onClick={() => setActiveTab("Home")}
            >
              Home
            </div>
            <div
              className={`feed-tab ${activeTab === "For You" ? "active" : ""}`}
              onClick={() => setActiveTab("For You")}
            >
              For You
            </div>
          </div>

          {activeTab === "Home" ? (
            <>
              {/* Stories Horizontal Bar — unwatched highlighted, watched faded like Instagram */}
              <section className="stories-section">
                <div className="stories-carousel">
                  {[...stories]
                    .sort((a, b) => {
                      if (a.isSelf) return -1;
                      if (b.isSelf) return 1;
                      const aWatched = isStoryWatched(a) ? 1 : 0;
                      const bWatched = isStoryWatched(b) ? 1 : 0;
                      return aWatched - bWatched;
                    })
                    .map((story) => {
                      const hasMedia = story.mediaList && story.mediaList.length > 0;
                      const watched = hasMedia && isStoryWatched(story);
                      return (
                        <div
                          key={story.id || story.userId || story.username}
                          className={`story-item ${watched ? "story-watched" : ""}`}
                          onClick={() => {
                            if (hasMedia) {
                              handleOpenStoryPlayer(story);
                            } else if (story.isSelf) {
                              setShowCreateStoryModal(true);
                            }
                          }}
                        >
                          <div className="story-ring-container">
                            <div
                              className={`story-ring-gradient ${
                                hasMedia
                                  ? watched
                                    ? "story-ring-watched"
                                    : "story-ring-live"
                                  : "story-ring-none"
                              }`}
                            />
                            <img
                              src={story.avatar}
                              alt={story.username}
                              className="story-avatar-img"
                              onError={handleAvatarError}
                            />
                            {story.isSelf && (
                              <div className="story-self-add" onClick={(e) => {
                                e.stopPropagation();
                                setShowCreateStoryModal(true);
                              }}>
                                +
                              </div>
                            )}
                          </div>
                          <span className="story-user-name story-username">{story.username}</span>
                        </div>
                      );
                    })}
                </div>
              </section>

          {/* Posts Feed Vertical List */}
          <section className="feed-posts-list">
            {posts.map((post) => {
              const postCaption = post.caption || "";
              const isExpanded = !!expandedCaptions[post.id];
              const shouldShowMoreButton = postCaption.length > 90;
              const displayedCaption = isExpanded
                ? postCaption
                : postCaption.substring(0, 90);

              return (
                <article key={post.id} className="feed-card-item">
                  {/* Card Header */}
                  <div className="card-header">
                    <div
                      className="card-header-left"
                      style={{ cursor: "pointer" }}
                      onClick={() => window.navigateTo(`/profile?username=${post.user.username}`)}
                    >
                      <img
                        src={post.user.avatar}
                        alt={`${post.user.name}'s avatar`}
                        className="user-avatar-circle"
                        onError={handleAvatarError}
                      />
                      <div>
                        <div className="user-name-title">{post.user.name}</div>
                        <div className="post-meta-row">
                          <span>@{post.user.username}</span>
                          <span>•</span>
                          <span>{formatRelativeTime(post.created_at, nowTick)}</span>
                          <span>•</span>
                          <Globe className="size-3" />
                        </div>
                      </div>
                    </div>
                    <div className="post-options-container">
                      <button 
                        className="card-header-right-btn" 
                        aria-label="More options"
                        onClick={() => togglePostMenu(post.id)}
                      >
                        <MoreHorizontal className="size-5" />
                      </button>

                      {activePostMenuId === post.id && (
                        <div className="post-options-menu">
                          {(post.isSelf || currentUser?.username?.toLowerCase() === post.user.username?.toLowerCase() || (currentUser?.userId && (post.user.userId === currentUser.userId || post.user.id === currentUser.userId))) ? (
                            <>
                              <button type="button" onClick={() => handleStartEditPost(post)}>Edit Post</button>
                              <button type="button" onClick={() => handleDeletePostClick(post.id)} className="delete-option">Delete Post</button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActivePostMenuId(null);
                                showToast("Post reported. Thank you for keeping LuminaVibe safe.", "info", { title: "Reported" });
                              }}
                            >
                              Report Post
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Post Media Image / Carousel (supports Instagram double-tap to like!) */}
                  {post.mediaList && post.mediaList.length > 0 && (
                    <div
                      className="post-media-container relative select-none"
                      onClick={() => handleMediaTap(post.id)}
                      onDoubleClick={() => triggerDoubleTapLike(post.id)}
                    >
                      {post.mediaList.length === 1 ? (
                        /* Single media view: full display, no cropping */
                        post.mediaList[0].mediaType?.startsWith("video/") ? (
                          <video
                            src={post.mediaList[0].mediaUrl}
                            controls
                            playsInline
                            className="post-media-video"
                          />
                        ) : (
                          <img
                            src={post.mediaList[0].mediaUrl}
                            alt="Post media content"
                            className="post-media-img"
                            loading="lazy"
                            onError={handleImageError}
                          />
                        )
                      ) : (
                        /* Multi-media carousel view: full display, no cropping */
                        <div className="post-carousel-wrapper">
                          {/* Slide counter pill badge */}
                          <div className="carousel-counter-badge">
                            {(carouselIndices[post.id] || 0) + 1} / {post.mediaList.length}
                          </div>

                          <div
                            className="post-carousel-track"
                            style={{
                              transform: `translateX(-${(carouselIndices[post.id] || 0) * 100}%)`,
                              transition: "transform 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)",
                              display: "flex",
                              width: `${post.mediaList.length * 100}%`
                            }}
                          >
                            {post.mediaList.map((media, idx) => (
                              <div
                                key={media.mediaId || idx}
                                className="post-carousel-slide"
                                style={{ width: `${100 / post.mediaList.length}%` }}
                              >
                                {media.mediaType?.startsWith("video/") ? (
                                  <video
                                    src={media.mediaUrl}
                                    controls
                                    playsInline
                                    className="post-carousel-video"
                                  />
                                ) : (
                                  <img
                                    src={media.mediaUrl}
                                    alt={`Post slide ${idx + 1}`}
                                    className="post-carousel-img"
                                    loading="lazy"
                                    onError={handleImageError}
                                  />
                                )}
                              </div>
                            ))}
                          </div>

                          {/* Left Arrow */}
                          {(carouselIndices[post.id] || 0) > 0 && (
                            <button
                              type="button"
                              className="carousel-nav-btn prev"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCarouselIndices((prev) => ({
                                  ...prev,
                                  [post.id]: Math.max((prev[post.id] || 0) - 1, 0)
                                }));
                              }}
                              aria-label="Previous slide"
                            >
                              <ChevronLeft className="size-4" />
                            </button>
                          )}

                          {/* Right Arrow */}
                          {(carouselIndices[post.id] || 0) < post.mediaList.length - 1 && (
                            <button
                              type="button"
                              className="carousel-nav-btn next"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCarouselIndices((prev) => ({
                                  ...prev,
                                  [post.id]: Math.min((prev[post.id] || 0) + 1, post.mediaList.length - 1)
                                }));
                              }}
                              aria-label="Next slide"
                            >
                              <ChevronRight className="size-4" />
                            </button>
                          )}

                          {/* Dots Indicators */}
                          <div className="carousel-dots-indicator">
                            {post.mediaList.map((_, idx) => (
                              <span
                                key={idx}
                                className={`carousel-dot ${
                                  (carouselIndices[post.id] || 0) === idx ? "active" : ""
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCarouselIndices((prev) => ({ ...prev, [post.id]: idx }));
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Double-tap glowing heart animation */}
                      {heartBurstPostId === post.id && (
                        <div className="double-tap-heart-overlay">
                          <Heart className="double-tap-heart-svg" />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactions Button Bar */}
                  <div className="card-interactions">
                    <div className="interaction-group">
                      <button
                        className={`interaction-btn like-btn ${post.isLiked ? "active" : ""}`}
                        onClick={() => handleLikePost(post.id)}
                      >
                        <Heart className={`size-5 ${post.isLiked ? "fill-current" : ""}`} />
                        <span>{post.likesCount}</span>
                      </button>
                      <button
                        className="interaction-btn"
                        onClick={() => toggleCommentsAccordion(post.id)}
                      >
                        <MessageCircle className="size-5" />
                        <span>{post.comments.length}</span>
                      </button>
                      <button
                        className="interaction-btn"
                        aria-label="Share post to a friend"
                        title="Share post with friends"
                        onClick={() => setSharePostTarget(post)}
                      >
                        <Send className="size-5" />
                      </button>
                    </div>

                    <button
                      className={`interaction-btn bookmark-btn ${post.isBookmarked ? "active" : ""}`}
                      onClick={() => handleBookmarkPost(post.id)}
                      aria-label="Bookmark post"
                    >
                      <Bookmark className="size-5" />
                    </button>
                  </div>

                  {/* Instagram-style real likers summary (0 likes -> nothing shown) */}
                  <LikesSummary
                    likesCount={post.likesCount}
                    isLiked={post.isLiked}
                    recentLikers={post.recentLikers}
                    currentUser={currentUser}
                  />

                  {/* Caption */}
                  <div className="card-caption-block">
                    <span className="caption-username">{post.user.username}</span>
                    <span>{displayedCaption}</span>
                    {shouldShowMoreButton && (
                      <button
                        className="caption-toggle-more"
                        onClick={() => toggleCaptionExpand(post.id)}
                      >
                        {isExpanded ? "less" : "...more"}
                      </button>
                    )}
                  </div>

                  {/* Comments accordion drawer */}
                  {post.showComments && (
                    <div className="post-comments-section">
                      <div className="comments-scroller">
                        {post.comments.length === 0 ? (
                          <div className="text-center py-4 text-xs text-foreground/40">
                            No comments yet. Start the conversation!
                          </div>
                        ) : (
                          post.comments.map((comment) => renderComment(comment, post.id))
                        )}
                      </div>

                      {/* Add comment form */}
                      <CommentForm
                        onSubmitComment={(text) => handleAddComment(null, post.id, text, null)}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </>
      ) : (
        <div className="for-you-feed-content" style={{ padding: "0 8px" }}>
          {/* Pending Follow Requests */}
          <div className="for-you-requests-section" style={{ marginBottom: "32px" }}>
            <h3 className="section-title-label" style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "rgba(255, 255, 255, 0.45)", fontWeight: "700", marginBottom: "16px" }}>
              Pending Follow Requests
            </h3>
            {isLoadingRequests ? (
              <div className="text-center py-6 text-slate-500 text-sm">Loading requests...</div>
            ) : followRequests.length === 0 ? (
              <div className="empty-requests-card" style={{ padding: "20px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--glass-border)", borderRadius: "16px", textAlign: "center", fontSize: "0.85rem", color: "rgba(255, 255, 255, 0.4)" }}>
                No pending requests. Your profile is active and fully visible.
              </div>
            ) : (
              <div className="requests-vertical-list" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {followRequests.map((req) => (
                  <div key={req.follower.userId} className="request-card-row" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid rgba(255, 255, 255, 0.04)", borderRadius: "16px" }}>
                    <img 
                      src={req.follower.profilePictureUrl || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop"} 
                      alt="" 
                      className="request-avatar"
                      style={{ width: "38px", height: "38px", borderRadius: "50%", objectFit: "cover" }}
                    />
                    <div className="request-info" style={{ flexGrow: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <span className="request-fullname" style={{ fontWeight: 600, color: "#ffffff", fontSize: "0.85rem" }}>{req.follower.fullName || req.follower.username}</span>
                      <span className="request-username" style={{ fontSize: "0.72rem", color: "rgba(255, 255, 255, 0.4)" }}>@{req.follower.username}</span>
                    </div>
                    <div className="request-actions" style={{ display: "flex", gap: "8px" }}>
                      <button 
                        className="btn-action-accept" 
                        style={{ border: "none", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justify: "center", background: "var(--lime-neon)", color: "#000000", boxShadow: "0 2px 8px var(--lime-neon-glow)", cursor: "pointer" }}
                        onClick={() => handleAcceptRequest(req.follower.userId)}
                        title="Accept Request"
                      >
                        <Check className="size-4" />
                      </button>
                      <button 
                        className="btn-action-reject" 
                        style={{ border: "none", width: "32px", height: "32px", borderRadius: "50%", display: "flex", alignItems: "center", justify: "center", background: "rgba(255, 255, 255, 0.05)", border: "1px solid var(--glass-border)", color: "#ffffff", cursor: "pointer" }}
                        onClick={() => handleRejectRequest(req.follower.userId)}
                        title="Decline Request"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Suggested Creators */}
          <div className="for-you-suggestions-section">
            <div className="suggestions-header-bar flex items-center gap-2" style={{ marginBottom: "16px" }}>
              <Sparkles className="size-4 text-lime-400" />
              <h3 className="section-title-label m-0" style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "rgba(255, 255, 255, 0.45)", fontWeight: "700" }}>
                Suggested Creators
              </h3>
            </div>
            <div className="suggestions-card-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "16px" }}>
              {suggestedCreators.map((item, idx) => (
                <div key={item.userId} className="suggestion-grid-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "20px 16px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--glass-border)", borderRadius: "20px" }}>
                  <img src={item.profilePictureUrl} alt="" className="suggestion-card-avatar" style={{ width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", marginBottom: "12px" }} />
                  <span className="suggestion-card-name" style={{ fontWeight: 600, color: "#ffffff", fontSize: "0.85rem", marginBottom: "2px" }}>{item.fullName}</span>
                  <span className="suggestion-card-handle" style={{ fontSize: "0.72rem", color: "rgba(255, 255, 255, 0.4)", marginBottom: "8px" }}>@{item.username}</span>
                  <p className="suggestion-card-bio" style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.5)", marginBottom: "16px", height: "32px", overflow: "hidden" }}>{item.bio}</p>
                  <button 
                    className={`btn-follow-suggestion ${item.followStatus !== "NOT_FOLLOWING" ? "following" : "follow"}`}
                    style={{ width: "100%", border: "none", padding: "8px 0", borderRadius: "10px", fontWeight: "600", fontSize: "0.8rem", cursor: "pointer", background: item.followStatus !== "NOT_FOLLOWING" ? "rgba(255, 255, 255, 0.05)" : "var(--lime-neon)", color: item.followStatus !== "NOT_FOLLOWING" ? "#ffffff" : "#000000" }}
                    onClick={() => handleToggleFollowSuggestion(item.userId, idx)}
                  >
                    {item.followStatus === "ACCEPTED" ? "Following" : item.followStatus === "PENDING" ? "Requested" : "Follow"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>

        {/* RIGHT SIDEBAR (Search, Trends, Follows) */}
        <aside className="sidebar-right">
          {/* Search bar */}
          <div className="search-bar-container">
            <Search className="size-4" />
            <input
              type="text"
              placeholder="Search vibe..."
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Trends panel */}
          <div className="right-sidebar-panel">
            <h3 className="panel-title">Trending Vibes</h3>
            <div className="trends-list">
              {[
                { category: "Creator Tech", tag: "#LuminaVibe", volume: "125K posts" },
                { category: "Design • Trending", tag: "#LimeNeonStyle", volume: "84K posts" },
                { category: "Travel", tag: "#BaliCafes", volume: "42K posts" },
                { category: "Entertainment", tag: "#DoomScrollFree", volume: "19K posts" },
              ].map((trend) => (
                <div key={trend.tag} className="trend-item-row">
                  <span className="trend-category">{trend.category}</span>
                  <span className="trend-tag-name">{trend.tag}</span>
                  <span className="trend-volume">{trend.volume}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Who to Follow panel */}
          <div className="right-sidebar-panel">
            <h3 className="panel-title">Who to Follow</h3>
            <div className="follow-suggestions-list">
              {suggestions.map((sugg) => (
                <div key={sugg.id} className="suggestion-row">
                  <div 
                    className="suggestion-left"
                    style={{ cursor: "pointer" }}
                    onClick={() => window.navigateTo(`/profile?username=${sugg.handle}`)}
                  >
                    <img
                      src={sugg.avatar}
                      alt={sugg.name}
                      className="suggestion-avatar"
                      onError={handleAvatarError}
                    />
                    <div className="suggestion-info">
                      <span className="suggestion-name">{sugg.name}</span>
                      <span className="suggestion-handle">@{sugg.handle}</span>
                    </div>
                  </div>
                  <button
                    className={`btn-follow-action ${sugg.isFollowing ? "following" : "follow"}`}
                    onClick={() => toggleFollowSuggestion(sugg.id)}
                  >
                    {sugg.isFollowing ? "Following" : "Follow"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="mobile-bottom-nav">
        <button
          className={`mobile-nav-btn ${activeNav === "Home" ? "active" : ""}`}
          onClick={() => {
            setActiveNav("Home");
            window.navigateTo("/feed");
          }}
          aria-label="Home"
        >
          <Home className="size-5" />
        </button>
        <button
          className={`mobile-nav-btn ${activeNav === "Explore" ? "active" : ""}`}
          onClick={() => {
            setActiveNav("Explore");
            window.navigateTo("/explore");
          }}
          aria-label="Explore"
        >
          <Compass className="size-5" />
        </button>
        <button
          className="mobile-nav-btn-fab"
          onClick={() => setShowCreateModal(true)}
          aria-label="Create Post"
        >
          <Plus className="size-6" />
        </button>
        <button
          className={`mobile-nav-btn ${activeNav === "Notifications" ? "active" : ""}`}
          onClick={() => {
            setActiveNav("Notifications");
            window.navigateTo("/notifications");
          }}
          aria-label="Notifications"
        >
          <div className="relative">
            <Bell className="size-5" />
            {unreadNotifications > 0 && <span className="mobile-badge-bubble">{unreadNotifications}</span>}
          </div>
        </button>
        <button
          className={`mobile-nav-btn ${activeNav === "Profile" ? "active" : ""}`}
          onClick={() => {
            setActiveNav("Profile");
            window.navigateTo("/profile");
          }}
          aria-label="Profile"
        >
          <User className="size-5" />
        </button>
      </nav>

      {/* MODAL: CREATE POST */}
      <CreatePostModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onPostCreated={() => loadAllPosts()}
        darkMode={darkMode}
      />

      {/* MODAL: EDIT POST */}
      {showEditModal && editingPost && (
        <div className="modal-overlay-bg" onClick={() => { setShowEditModal(false); setEditingPost(null); }}>
          <div className="modal-content-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Edit Vibe</span>
              <button className="modal-close-btn" onClick={() => { setShowEditModal(false); setEditingPost(null); }}>
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleUpdatePost}>
              <div className="form-field-wrapper">
                <label className="form-label-title">Caption</label>
                <textarea
                  className="form-textarea"
                  placeholder="Update your caption..."
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  required
                />
              </div>

              <div className="form-field-wrapper">
                <label className="form-label-title">Location</label>
                <input
                  type="text"
                  className="form-text-input"
                  placeholder="e.g. Jakarta, Indonesia"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                />
              </div>

              <div className="form-submit-btn-bar">
                <button
                  type="submit"
                  className="btn-submit-post"
                  disabled={isEditSubmitting || !editCaption.trim()}
                >
                  <Sparkles className="size-4" />
                  {isEditSubmitting ? "Updating Vibe..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENHANCED STORIES VIEWER */}
      {selectedStory && selectedStory.mediaList && selectedStory.mediaList.length > 0 && (
        <StoryViewerModal
          story={selectedStory}
          currentUser={currentUser}
          onClose={() => setSelectedStory(null)}
          onStoryViewed={(storyObj, slideStoryId) => markStoryWatched(storyObj, slideStoryId)}
          onStoryDeleted={() => {
            setSelectedStory(null);
            loadStories();
          }}
          onStoryUpdated={() => loadStories()}
        />
      )}

      {/* MODAL: SHARE POST TO FRIENDS */}
      <SharePostModal
        isOpen={!!sharePostTarget}
        post={sharePostTarget}
        onClose={() => setSharePostTarget(null)}
      />

      {/* MODAL: POST DETAIL (Deep link from Notifications) */}
      {deepLinkPostId && (
        <PostDetailModal
          postId={deepLinkPostId}
          currentUser={currentUser}
          onClose={() => {
            setDeepLinkPostId(null);
            if (window.location.search.includes("postId=")) {
              window.history.replaceState({}, "", "/feed");
            }
          }}
          onPostChanged={() => loadAllPosts()}
        />
      )}

      {/* MODAL: CREATE STORY (with Title & Description!) */}
      {showCreateStoryModal && (
        <div className="modal-overlay-bg" onClick={() => setShowCreateStoryModal(false)}>
          <div className="modal-content-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Create Story</span>
              <button className="modal-close-btn" onClick={() => setShowCreateStoryModal(false)}>
                <X className="size-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStory}>
              <div className="form-field-wrapper">
                <label className="form-label-title">Photos or Videos (Select multiple files)</label>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={handleStoryFileChange}
                  className="form-text-input"
                  style={{ display: "none" }}
                  id="story-file-upload-input"
                />
                <button
                  type="button"
                  onClick={() => document.getElementById("story-file-upload-input").click()}
                  className="form-text-input text-left flex items-center justify-between"
                  style={{ 
                    background: darkMode ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)", 
                    color: darkMode ? "rgba(255,255,255,0.45)" : "rgba(0,0,0,0.45)",
                    borderColor: darkMode ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)"
                  }}
                >
                  <span>
                    {storyFiles.length > 0 ? `${storyFiles.length} file(s) selected` : "Select media files for story..."}
                  </span>
                  <span className="text-[10px] bg-indigo-600 text-white py-1 px-2.5 rounded-md font-semibold">Browse</span>
                </button>

                {/* Previews scroll list */}
                {storyPreviews.length > 0 && (
                  <div className="create-post-previews-bar mt-3">
                    {storyPreviews.map((prev, idx) => (
                      <div key={idx} className="create-post-preview-card">
                        {prev.type.startsWith("video/") ? (
                          <video src={prev.url} className="w-full h-full object-cover" />
                        ) : (
                          <img src={prev.url} alt="" className="w-full h-full object-cover" />
                        )}
                        <button
                          type="button"
                          className="create-post-preview-remove"
                          onClick={() => removeStoryFile(idx)}
                          aria-label="Remove media"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-field-wrapper">
                <label className="form-label-title">Story Title (Optional)</label>
                <input
                  type="text"
                  className="form-text-input"
                  placeholder="e.g. Golden Hour in Tokyo ✨"
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                  maxLength={120}
                />
              </div>

              <div className="form-field-wrapper">
                <label className="form-label-title">Story Description (Optional)</label>
                <textarea
                  className="form-textarea"
                  rows={2}
                  placeholder="Add a caption, tip, or story behind this moment..."
                  value={storyDescription}
                  onChange={(e) => setStoryDescription(e.target.value)}
                />
              </div>

              <div className="form-submit-btn-bar">
                <button
                  type="submit"
                  className="btn-submit-post"
                  disabled={isUploadingStory || storyFiles.length === 0}
                >
                  <Sparkles className="size-4" />
                  {isUploadingStory ? "Uploading Story..." : "Add to Story"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Sub-component for adding comments with its own text field state
function CommentForm({ onSubmitComment, placeholder = "Write a comment..." }) {
  const [commentText, setCommentText] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onSubmitComment(commentText);
    setCommentText("");
  };

  return (
    <form onSubmit={handleSubmit} className="comment-input-form">
      <input
        type="text"
        placeholder={placeholder}
        className="comment-input-field"
        value={commentText}
        onChange={(e) => setCommentText(e.target.value)}
      />
      <button
        type="submit"
        className="comment-submit-btn"
        disabled={!commentText.trim()}
      >
        Post
      </button>
    </form>
  );
}
