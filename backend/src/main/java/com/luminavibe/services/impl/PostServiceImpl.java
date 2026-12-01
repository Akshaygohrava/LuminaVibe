package com.luminavibe.services.impl;

import com.luminavibe.dtos.PostDto;
import com.luminavibe.entities.Post;
import com.luminavibe.entities.PostMedia;
import com.luminavibe.entities.User;
import com.luminavibe.repositories.PostRepository;
import com.luminavibe.repositories.UserRepository;
import com.luminavibe.services.PostService;
import org.modelmapper.ModelMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import com.luminavibe.entities.TargetType;
import com.luminavibe.entities.Comment;
import com.luminavibe.dtos.CommentDto;
import com.luminavibe.repositories.LikeRepository;
import com.luminavibe.repositories.CommentRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

@Service
public class PostServiceImpl implements PostService {

    private static final org.slf4j.Logger logger = org.slf4j.LoggerFactory.getLogger(PostServiceImpl.class);

    private static final String DEFAULT_POST_DUMMY_IMAGE = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop";
    private static final String DEFAULT_USER_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop";

    @Autowired
    private PostRepository postRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private com.luminavibe.repositories.FollowRepository followRepository;

    @Autowired
    private ModelMapper modelMapper;

    @Autowired
    private LikeRepository likeRepository;

    @Autowired
    private CommentRepository commentRepository;

    @Autowired
    private com.luminavibe.repositories.BookmarkRepository bookmarkRepository;

    @Autowired
    private com.luminavibe.services.BaseUrlService baseUrlService;

    @Autowired
    private com.luminavibe.services.FileStorageService fileStorageService;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    @Override
    public PostDto createPost(Integer userId, String content, String location, MultipartFile[] files) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Post post = new Post();
        post.setUser(user);
        post.setContent(content);
        post.setLocation(location);
        post.setIsArchived(false);

        List<PostMedia> mediaList = new ArrayList<>();

        if (files != null && files.length > 0) {
            for (MultipartFile file : files) {
                if (file == null || file.isEmpty()) continue;
                try {
                    String fileUrl = fileStorageService.storeFile(file, "posts");
                    String contentType = file.getContentType();
                    if (contentType == null || contentType.isEmpty()) {
                        contentType = "image/jpeg"; // default fallback
                    }

                    PostMedia media = new PostMedia();
                    media.setPost(post);
                    media.setMediaUrl(fileUrl);
                    media.setMediaType(contentType);
                    mediaList.add(media);
                } catch (Exception e) {
                    logger.error("Error storing post media: {}", e.getMessage(), e);
                }
            }
        }

        post.setMediaList(mediaList);
        Post savedPost = postRepository.save(post);

        return convertToDto(savedPost);
    }

    @Override
    public List<PostDto> getAllPosts() {
        List<Post> posts = postRepository.findAllByOrderByCreatedAtDesc();

        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Integer viewerId = null;
        if (auth != null && auth.getPrincipal() instanceof User) {
            viewerId = ((User) auth.getPrincipal()).getUserId();
        }

        // Pre-fetch following IDs with status ACCEPTED for privacy check
        java.util.Set<Integer> acceptedFollowingIds = new java.util.HashSet<>();
        if (viewerId != null) {
            List<com.luminavibe.entities.Follow> follows = followRepository.findByFollowerUserIdAndStatus(viewerId, "ACCEPTED");
            for (com.luminavibe.entities.Follow f : follows) {
                if (f.getFollowing() != null) {
                    acceptedFollowingIds.add(f.getFollowing().getUserId());
                }
            }
        }

        // Privacy filter: no one can see private user's posts until they follow them and are accepted
        List<Post> visiblePosts = new ArrayList<>();
        for (Post p : posts) {
            User author = p.getUser();
            if (author == null) continue;

            boolean isPrivate = Boolean.TRUE.equals(author.getIsPrivate());
            boolean isOwn = viewerId != null && viewerId.equals(author.getUserId());
            boolean isFollowed = viewerId != null && acceptedFollowingIds.contains(author.getUserId());

            if (!isPrivate || isOwn || isFollowed) {
                visiblePosts.add(p);
            }
        }

        // Sorting & Shuffling Rule:
        // When a user creates a new post, it is at the TOP for all users (posts created within the last 10 minutes)
        // All older posts (including real users and own past posts) are SHUFFLED dynamically on every refresh/relogin
        java.time.LocalDateTime newPostCutoff = java.time.LocalDateTime.now().minusMinutes(10);
        List<Post> brandNewPosts = new ArrayList<>();
        List<Post> regularPosts = new ArrayList<>();

        for (Post p : visiblePosts) {
            if (p.getCreatedAt() != null && p.getCreatedAt().isAfter(newPostCutoff)) {
                brandNewPosts.add(p);
            } else {
                regularPosts.add(p);
            }
        }

        // Sort brand new posts newest first
        brandNewPosts.sort((a, b) -> {
            if (a.getCreatedAt() == null) return 1;
            if (b.getCreatedAt() == null) return -1;
            return b.getCreatedAt().compareTo(a.getCreatedAt());
        });

        // Dynamic shuffle of all regular/community posts so every refresh or relogin mixes them up
        java.util.Collections.shuffle(regularPosts);

        List<Post> combined = new ArrayList<>(brandNewPosts);
        combined.addAll(regularPosts);

        return combined.stream().map(this::convertToDto).collect(Collectors.toList());
    }

    @Override
    public PostDto getPostById(Integer postId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        User author = post.getUser();
        if (author != null && Boolean.TRUE.equals(author.getIsPrivate())) {
            Integer viewerId = null;
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof User) {
                viewerId = ((User) auth.getPrincipal()).getUserId();
            }
            boolean isOwn = viewerId != null && viewerId.equals(author.getUserId());
            boolean isFollowed = viewerId != null && followRepository
                    .findByFollowerUserIdAndStatus(viewerId, "ACCEPTED")
                    .stream()
                    .anyMatch(f -> f.getFollowing() != null && f.getFollowing().getUserId().equals(author.getUserId()));
            if (!isOwn && !isFollowed) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This post belongs to a private account");
            }
        }

        return convertToDto(post);
    }

    @Override
    public List<PostDto> getPostsByUser(Integer userId) {
        User targetUser = userRepository.findById(userId).orElse(null);
        if (targetUser != null && Boolean.TRUE.equals(targetUser.getIsPrivate())) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            Integer viewerId = (auth != null && auth.getPrincipal() instanceof User) ? ((User) auth.getPrincipal()).getUserId() : null;
            boolean canView = (viewerId != null && (viewerId.equals(userId) || 
                               followRepository.existsByFollowerUserIdAndFollowingUserIdAndStatus(viewerId, userId, "ACCEPTED")));
            if (!canView) {
                return java.util.Collections.emptyList();
            }
        }

        List<Post> posts = postRepository.findByUserUserIdOrderByCreatedAtDesc(userId);
        return posts.stream().map(this::convertToDto).collect(Collectors.toList());
    }

    @Override
    public PostDto updatePost(Integer userId, Integer postId, String content, String location) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));
        if (!post.getUser().getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to update this post");
        }
        post.setContent(content);
        post.setLocation(location);
        Post updated = postRepository.save(post);
        return convertToDto(updated);
    }

    @Override
    @org.springframework.transaction.annotation.Transactional
    public void deletePost(Integer userId, Integer postId) {
        Post post = postRepository.findById(postId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));
        if (post.getUser() == null || !post.getUser().getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to delete this post");
        }

        // 1. Delete media files from storage (persistent DB + disk cache)
        try {
            if (post.getMediaList() != null) {
                for (PostMedia media : post.getMediaList()) {
                    if (media.getMediaUrl() != null) {
                        fileStorageService.deleteFile(media.getMediaUrl());
                    }
                }
            }
        } catch (Exception ignored) {
            // Ignore file deletion error so database transaction succeeds
        }

        // 2. Clear persistence context before executing bulk direct SQL to prevent stale entity conflicts
        if (entityManager != null) {
            entityManager.clear();
        }

        // 3. Delete bookmarks referencing this post
        jdbcTemplate.update("DELETE FROM bookmarks WHERE post_id = ?", postId);

        // 4. Delete notifications associated with this post or comments on this post
        jdbcTemplate.update("DELETE FROM notifications WHERE (target_id = ? AND type IN ('LIKE', 'COMMENT')) " +
                "OR (type IN ('LIKE', 'COMMENT') AND target_id IN (SELECT comment_id FROM comments WHERE post_id = ?))", postId, postId);

        // 5. Delete likes on comments belonging to this post
        jdbcTemplate.update("DELETE FROM likes WHERE target_type = 'comment' AND target_id IN (SELECT comment_id FROM comments WHERE post_id = ?)", postId);

        // 6. Delete likes on the post itself
        jdbcTemplate.update("DELETE FROM likes WHERE target_type = 'post' AND target_id = ?", postId);

        // 7. Clear parent_comment_id to avoid self-referential foreign key constraint issues
        jdbcTemplate.update("UPDATE comments SET parent_comment_id = NULL WHERE post_id = ?", postId);

        // 8. Delete comments for this post
        jdbcTemplate.update("DELETE FROM comments WHERE post_id = ?", postId);

        // 9. Delete post media records
        jdbcTemplate.update("DELETE FROM post_media WHERE post_id = ?", postId);

        // 10. Delete the post record itself
        jdbcTemplate.update("DELETE FROM posts WHERE post_id = ?", postId);
    }

    @Override
    public PostDto convertToDto(Post post) {
        if (post == null) return null;
        PostDto dto = modelMapper.map(post, PostDto.class);
        if (dto.getUser() != null) {
            if (post.getUser() != null) {
                dto.getUser().setUsername(post.getUser().getActualUsername());
            }
            String avatar = baseUrlService.fixUrl(dto.getUser().getProfilePictureUrl());
            if (avatar == null || avatar.trim().isEmpty()) {
                avatar = DEFAULT_USER_AVATAR;
            }
            dto.getUser().setProfilePictureUrl(avatar);
        }

        if (dto.getMediaList() == null || dto.getMediaList().isEmpty()) {
            dto.setMediaList(new ArrayList<>());
        } else {
            for (com.luminavibe.dtos.PostMediaDto m : dto.getMediaList()) {
                String fixed = baseUrlService.fixUrl(m.getMediaUrl());
                if (fixed != null && !fixed.trim().isEmpty()) {
                    m.setMediaUrl(fixed);
                }
            }
        }

        // Populate likes count & recent likers (real users!)
        List<com.luminavibe.entities.Like> postLikes = likeRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc(TargetType.post, post.getPostId());
        dto.setLikesCount(postLikes.size());

        List<com.luminavibe.dtos.LikerDto> recentLikers = postLikes.stream()
                .filter(l -> l.getUser() != null)
                .limit(5)
                .map(l -> {
                    User u = l.getUser();
                    String av = baseUrlService.fixUrl(u.getProfilePictureUrl());
                    if (av == null || av.trim().isEmpty()) av = DEFAULT_USER_AVATAR;
                    return new com.luminavibe.dtos.LikerDto(u.getUserId(), u.getActualUsername(), u.getFullName(), av);
                })
                .collect(Collectors.toList());
        dto.setRecentLikers(recentLikers);

        // Populate isLiked
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof User) {
            User currentUser = (User) auth.getPrincipal();
            boolean isLiked = likeRepository.existsByUserUserIdAndTargetTypeAndTargetId(currentUser.getUserId(), TargetType.post, post.getPostId());
            dto.setIsLiked(isLiked);

            boolean isBookmarked = bookmarkRepository.existsByUserUserIdAndPostPostId(currentUser.getUserId(), post.getPostId());
            dto.setIsBookmarked(isBookmarked);
        } else {
            dto.setIsLiked(false);
            dto.setIsBookmarked(false);
        }

        // Populate comments (only top level, which recursively contain replies)
        List<Comment> topLevelComments = commentRepository.findByPostPostIdAndParentCommentIsNullOrderByCreatedAtAsc(post.getPostId());
        List<CommentDto> commentDtos = topLevelComments.stream()
                .map(this::convertCommentToDto)
                .collect(Collectors.toList());
        dto.setComments(commentDtos);

        return dto;
    }

    private CommentDto convertCommentToDto(Comment comment) {
        if (comment == null) return null;
        CommentDto dto = new CommentDto();
        dto.setCommentId(comment.getCommentId());
        dto.setPostId(comment.getPost().getPostId());
        dto.setUserId(comment.getUser().getUserId());
        dto.setUsername(comment.getUser().getActualUsername());
        dto.setUserAvatar(baseUrlService.fixUrl(comment.getUser().getProfilePictureUrl()));
        dto.setParentCommentId(comment.getParentComment() != null ? comment.getParentComment().getCommentId() : null);
        dto.setContent(comment.getContent());
        dto.setCreatedAt(comment.getCreatedAt());

        // Recursive population of nested replies
        List<Comment> replies = commentRepository.findByParentCommentCommentIdOrderByCreatedAtAsc(comment.getCommentId());
        List<CommentDto> replyDtos = replies.stream()
                .map(this::convertCommentToDto)
                .collect(Collectors.toList());
        dto.setReplies(replyDtos);

        return dto;
    }
}
