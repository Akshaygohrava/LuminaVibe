package com.luminavibe.services.impl;

import com.luminavibe.dtos.StoryDto;
import com.luminavibe.dtos.StoryMediaDto;
import com.luminavibe.dtos.StoryViewerDto;
import com.luminavibe.entities.Follow;
import com.luminavibe.entities.Story;
import com.luminavibe.entities.StoryLike;
import com.luminavibe.entities.StoryMedia;
import com.luminavibe.entities.StoryView;
import com.luminavibe.entities.User;
import com.luminavibe.repositories.FollowRepository;
import com.luminavibe.repositories.StoryLikeRepository;
import com.luminavibe.repositories.StoryRepository;
import com.luminavibe.repositories.StoryViewRepository;
import com.luminavibe.repositories.UserRepository;
import com.luminavibe.services.NotificationService;
import com.luminavibe.services.StoryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class StoryServiceImpl implements StoryService {

    private static final org.slf4j.Logger logger = org.slf4j.LoggerFactory.getLogger(StoryServiceImpl.class);

    private static final String DEFAULT_STORY_DUMMY_IMAGE = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop";
    private static final String DEFAULT_USER_AVATAR = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop";

    @Autowired
    private StoryRepository storyRepository;

    @Autowired
    private StoryViewRepository storyViewRepository;

    @Autowired
    private StoryLikeRepository storyLikeRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private FollowRepository followRepository;

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private com.luminavibe.services.BaseUrlService baseUrlService;

    @Autowired
    private com.luminavibe.services.FileStorageService fileStorageService;

    @Override
    public StoryDto createStory(Integer userId, MultipartFile[] files, String title, String description) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        if (files == null || files.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At least one media file is required for a story");
        }

        Story story = new Story();
        story.setUser(user);
        story.setTitle(title != null && !title.trim().isEmpty() ? title.trim() : null);
        story.setDescription(description != null && !description.trim().isEmpty() ? description.trim() : null);
        story.setCreatedAt(LocalDateTime.now());
        story.setExpiresAt(LocalDateTime.now().plusDays(1)); // Expires in 24 hours

        List<StoryMedia> mediaList = new ArrayList<>();

        for (MultipartFile file : files) {
            if (file.isEmpty()) continue;
            try {
                String fileUrl = fileStorageService.storeFile(file, "stories");
                String contentType = file.getContentType();
                if (contentType == null) {
                    contentType = "image/jpeg";
                }

                StoryMedia media = new StoryMedia();
                media.setStory(story);
                media.setMediaUrl(fileUrl);
                media.setMediaType(contentType);
                mediaList.add(media);

            } catch (Exception e) {
                logger.error("Could not store story media file: {}", e.getMessage(), e);
            }
        }

        if (mediaList.isEmpty()) {
            StoryMedia media = new StoryMedia();
            media.setStory(story);
            media.setMediaUrl(DEFAULT_STORY_DUMMY_IMAGE);
            media.setMediaType("image/jpeg");
            mediaList.add(media);
        }

        story.setMediaList(mediaList);
        Story saved = storyRepository.save(story);

        return buildGroupedDto(Collections.singletonList(saved), userId);
    }

    @Override
    public List<StoryDto> getActiveStories(Integer userId) {
        List<Follow> followings = followRepository.findByFollowerUserIdAndStatus(userId, "ACCEPTED");
        List<Integer> creatorIds = followings.stream()
                .map(f -> f.getFollowing().getUserId())
                .collect(Collectors.toList());

        creatorIds.add(userId);
        Set<Integer> allowedPrivateViewerIds = new HashSet<>(creatorIds);

        List<Story> activeStories = storyRepository.findByUserUserIdInAndExpiresAtAfterOrderByCreatedAtAsc(creatorIds, LocalDateTime.now());

        List<Story> allActive = storyRepository.findByExpiresAtAfterOrderByCreatedAtAsc(LocalDateTime.now());
        Set<Integer> seenStoryIds = activeStories.stream().map(Story::getStoryId).collect(Collectors.toSet());
        for (Story s : allActive) {
            if (s.getUser() == null) continue;
            boolean isPrivate = Boolean.TRUE.equals(s.getUser().getIsPrivate());
            boolean canView = !isPrivate || allowedPrivateViewerIds.contains(s.getUser().getUserId());
            if (canView && !seenStoryIds.contains(s.getStoryId())) {
                activeStories.add(s);
                seenStoryIds.add(s.getStoryId());
            }
        }

        Map<Integer, List<Story>> grouped = new LinkedHashMap<>();
        for (Story story : activeStories) {
            if (story.getUser().getUserId().equals(userId)) {
                grouped.computeIfAbsent(userId, k -> new ArrayList<>()).add(story);
            }
        }
        for (Story story : activeStories) {
            if (!story.getUser().getUserId().equals(userId)) {
                grouped.computeIfAbsent(story.getUser().getUserId(), k -> new ArrayList<>()).add(story);
            }
        }

        List<StoryDto> result = new ArrayList<>();
        for (Map.Entry<Integer, List<Story>> entry : grouped.entrySet()) {
            List<Story> userStories = entry.getValue();
            if (userStories.isEmpty()) continue;
            result.add(buildGroupedDto(userStories, userId));
        }

        return result;
    }

    @Override
    public StoryDto getStoriesByUser(Integer viewerId, Integer targetUserId) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        boolean isOwn = viewerId != null && viewerId.equals(targetUserId);
        if (Boolean.TRUE.equals(target.getIsPrivate()) && !isOwn) {
            boolean isFollowed = followRepository.findByFollowerUserIdAndStatus(viewerId, "ACCEPTED")
                    .stream()
                    .anyMatch(f -> f.getFollowing() != null && f.getFollowing().getUserId().equals(targetUserId));
            if (!isFollowed) {
                return null;
            }
        }

        List<Story> userStories = storyRepository.findByUserUserIdAndExpiresAtAfterOrderByCreatedAtAsc(targetUserId, LocalDateTime.now());
        if (userStories.isEmpty()) {
            return null;
        }
        return buildGroupedDto(userStories, viewerId);
    }

    @Override
    public void deleteStory(Integer userId, Integer storyId) {
        Story story = storyRepository.findById(storyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Story not found"));

        if (!story.getUser().getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only delete your own stories");
        }

        jdbcTemplate.update("DELETE FROM story_views WHERE story_id = ?", storyId);
        jdbcTemplate.update("DELETE FROM story_likes WHERE story_id = ?", storyId);
        jdbcTemplate.update("DELETE FROM story_media WHERE story_id = ?", storyId);
        jdbcTemplate.update("DELETE FROM stories WHERE story_id = ?", storyId);
    }

    @Override
    public void recordStoryView(Integer viewerId, Integer storyId) {
        Story story = storyRepository.findById(storyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Story not found"));

        // Don't record owner viewing their own story in the viewers list
        if (story.getUser().getUserId().equals(viewerId)) {
            return;
        }

        if (!storyViewRepository.existsByStoryStoryIdAndUserUserId(storyId, viewerId)) {
            User viewer = userRepository.findById(viewerId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
            StoryView view = new StoryView();
            view.setStory(story);
            view.setUser(viewer);
            storyViewRepository.save(view);
        }
    }

    @Override
    public Map<String, Object> toggleStoryLike(Integer userId, Integer storyId) {
        Story story = storyRepository.findById(storyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Story not found"));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Optional<StoryLike> existing = storyLikeRepository.findByStoryStoryIdAndUserUserId(storyId, userId);
        boolean liked;
        if (existing.isPresent()) {
            storyLikeRepository.delete(existing.get());
            liked = false;
        } else {
            StoryLike like = new StoryLike();
            like.setStory(story);
            like.setUser(user);
            storyLikeRepository.save(like);
            liked = true;

            // Ensure viewer is also recorded if not owner
            if (!story.getUser().getUserId().equals(userId)) {
                recordStoryView(userId, storyId);
                try {
                    notificationService.createNotification(
                            story.getUser().getUserId(),
                            userId,
                            "STORY_LIKE",
                            story.getStoryId(),
                            user.getActualUsername() + " liked your story."
                    );
                } catch (Exception e) {
                    logger.warn("Failed to create story like notification: {}", e.getMessage());
                }
            }
        }

        int likesCount = storyLikeRepository.countByStoryStoryId(storyId);
        Map<String, Object> resp = new HashMap<>();
        resp.put("liked", liked);
        resp.put("likesCount", likesCount);
        return resp;
    }

    @Override
    public List<StoryViewerDto> getStoryInsights(Integer requesterId, Integer storyId) {
        Story story = storyRepository.findById(storyId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Story not found"));

        if (!story.getUser().getUserId().equals(requesterId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the story author can view story insights");
        }

        List<StoryView> views = storyViewRepository.findByStoryStoryIdOrderByViewedAtDesc(storyId);
        List<StoryLike> likes = storyLikeRepository.findByStoryStoryIdOrderByCreatedAtDesc(storyId);

        Set<Integer> likerUserIds = likes.stream()
                .filter(l -> l.getUser() != null)
                .map(l -> l.getUser().getUserId())
                .collect(Collectors.toSet());

        Map<Integer, StoryViewerDto> merged = new LinkedHashMap<>();

        // Add likers first so people who liked appear right at the top
        for (StoryLike l : likes) {
            User u = l.getUser();
            if (u == null) continue;
            if (u.getUserId().equals(requesterId)) continue;
            String av = baseUrlService.fixUrl(u.getProfilePictureUrl());
            if (av == null || av.trim().isEmpty()) av = DEFAULT_USER_AVATAR;
            merged.put(u.getUserId(), new StoryViewerDto(
                    u.getUserId(),
                    u.getActualUsername(),
                    u.getFullName(),
                    av,
                    true,
                    l.getCreatedAt()
            ));
        }

        // Add viewers
        for (StoryView v : views) {
            User u = v.getUser();
            if (u == null) continue;
            if (u.getUserId().equals(requesterId)) continue;
            if (merged.containsKey(u.getUserId())) {
                merged.get(u.getUserId()).setViewedAt(v.getViewedAt());
            } else {
                String av = baseUrlService.fixUrl(u.getProfilePictureUrl());
                if (av == null || av.trim().isEmpty()) av = DEFAULT_USER_AVATAR;
                merged.put(u.getUserId(), new StoryViewerDto(
                        u.getUserId(),
                        u.getActualUsername(),
                        u.getFullName(),
                        av,
                        likerUserIds.contains(u.getUserId()),
                        v.getViewedAt()
                ));
            }
        }

        return new ArrayList<>(merged.values());
    }

    private StoryDto buildGroupedDto(List<Story> userStories, Integer viewerId) {
        Story firstStory = userStories.get(0);
        Story latestStory = userStories.get(userStories.size() - 1);
        User creator = firstStory.getUser();

        StoryDto dto = new StoryDto();
        dto.setStoryId(firstStory.getStoryId());
        dto.setUserId(creator.getUserId());
        dto.setUsername(creator.getActualUsername());
        dto.setFullName(creator.getFullName());
        String avatar = baseUrlService.fixUrl(creator.getProfilePictureUrl());
        dto.setProfilePictureUrl(avatar != null && !avatar.trim().isEmpty() ? avatar : DEFAULT_USER_AVATAR);
        dto.setCreatedAt(latestStory.getCreatedAt());
        dto.setExpiresAt(latestStory.getExpiresAt());

        boolean anyUnwatched = false;
        List<StoryMediaDto> mediaDtos = new ArrayList<>();
        for (Story s : userStories) {
            int likesCount = storyLikeRepository.countByStoryStoryId(s.getStoryId());
            boolean isLiked = viewerId != null && storyLikeRepository.existsByStoryStoryIdAndUserUserId(s.getStoryId(), viewerId);
            int viewsCount = storyViewRepository.countByStoryStoryId(s.getStoryId());
            boolean isViewed = viewerId != null && (creator.getUserId().equals(viewerId) || storyViewRepository.existsByStoryStoryIdAndUserUserId(s.getStoryId(), viewerId));
            if (!isViewed) {
                anyUnwatched = true;
            }

            List<StoryMedia> mList = s.getMediaList() != null ? s.getMediaList() : Collections.emptyList();
            for (StoryMedia sm : mList) {
                StoryMediaDto smDto = new StoryMediaDto();
                smDto.setMediaId(sm.getMediaId());
                smDto.setStoryId(s.getStoryId());
                String smUrl = baseUrlService.fixUrl(sm.getMediaUrl());
                smDto.setMediaUrl(smUrl != null && !smUrl.trim().isEmpty() ? smUrl : DEFAULT_STORY_DUMMY_IMAGE);
                smDto.setMediaType(sm.getMediaType() != null ? sm.getMediaType() : "image/jpeg");
                smDto.setTitle(s.getTitle());
                smDto.setDescription(s.getDescription());
                smDto.setCreatedAt(s.getCreatedAt());
                smDto.setLikesCount(likesCount);
                smDto.setIsLiked(isLiked);
                smDto.setViewsCount(viewsCount);
                smDto.setIsViewed(isViewed);
                mediaDtos.add(smDto);
            }
        }

        dto.setMediaList(mediaDtos);
        dto.setHasUnwatched(anyUnwatched);
        return dto;
    }
}
