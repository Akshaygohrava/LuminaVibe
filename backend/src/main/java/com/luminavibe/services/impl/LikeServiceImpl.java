package com.luminavibe.services.impl;

import com.luminavibe.dtos.LikeResponseDto;
import com.luminavibe.dtos.LikerDto;
import com.luminavibe.entities.Like;
import com.luminavibe.entities.TargetType;
import com.luminavibe.entities.User;
import com.luminavibe.repositories.LikeRepository;
import com.luminavibe.repositories.UserRepository;
import com.luminavibe.services.BaseUrlService;
import com.luminavibe.services.LikeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class LikeServiceImpl implements LikeService {

    private static final String DEFAULT_USER_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop";

    @Autowired
    private LikeRepository likeRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BaseUrlService baseUrlService;

    @Autowired
    private com.luminavibe.services.NotificationService notificationService;

    @Autowired
    private com.luminavibe.repositories.PostRepository postRepository;

    @Autowired
    private com.luminavibe.repositories.CommentRepository commentRepository;

    @Override
    public LikeResponseDto toggleLike(Integer userId, TargetType targetType, Integer targetId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Optional<Like> existing = likeRepository.findByUserUserIdAndTargetTypeAndTargetId(userId, targetType, targetId);
        boolean liked;
        if (existing.isPresent()) {
            likeRepository.delete(existing.get());
            liked = false;
        } else {
            Like like = new Like();
            like.setUser(user);
            like.setTargetType(targetType);
            like.setTargetId(targetId);
            likeRepository.save(like);
            liked = true;

            // Trigger notification
            try {
                if (targetType == TargetType.post) {
                    postRepository.findById(targetId).ifPresent(post -> {
                        if (!post.getUser().getUserId().equals(userId)) {
                            notificationService.createNotification(
                                    post.getUser().getUserId(),
                                    userId,
                                    "LIKE",
                                    post.getPostId(),
                                    user.getActualUsername() + " liked your vibe."
                            );
                        }
                    });
                } else if (targetType == TargetType.comment) {
                    commentRepository.findById(targetId).ifPresent(comment -> {
                        if (!comment.getUser().getUserId().equals(userId)) {
                            Integer postId = comment.getPost() != null ? comment.getPost().getPostId() : comment.getCommentId();
                            notificationService.createNotification(
                                    comment.getUser().getUserId(),
                                    userId,
                                    "LIKE",
                                    postId,
                                    user.getActualUsername() + " liked your comment."
                            );
                        }
                    });
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        List<Like> allLikes = likeRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc(targetType, targetId);
        List<LikerDto> recentLikers = allLikes.stream()
                .filter(l -> l.getUser() != null)
                .limit(5)
                .map(l -> {
                    User u = l.getUser();
                    String av = baseUrlService.fixUrl(u.getProfilePictureUrl());
                    if (av == null || av.trim().isEmpty()) av = DEFAULT_USER_AVATAR;
                    return new LikerDto(u.getUserId(), u.getActualUsername(), u.getFullName(), av);
                })
                .collect(Collectors.toList());

        return new LikeResponseDto(liked, allLikes.size(), recentLikers);
    }
}
